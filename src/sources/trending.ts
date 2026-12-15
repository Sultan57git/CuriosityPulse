// Trending sources added 2026-12-14 (owner: the page is about what is trending, tech included).
// - Wikipedia "In the news" (CC BY-SA): the main stories people look up, picked by Wikipedia editors.
// - TVmaze (CC BY-SA): new shows, season premieres and returning series in the US, on TV and streaming.
// - Product Hunt (🟠 its terms forbid commercial use of its data): the day's top new tech products.

import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { getJson, getText } from '../lib/http.ts';
import { adultOrGambling } from '../lib/filter/sensitive.ts';
import type { Item, SourceResult } from '../lib/types.ts';
import { VIOLENT } from './learn.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

const clean = (s: string) =>
  s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;|&#8217;/g, '’').replace(/&quot;/g, '"').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();

/** Parse the "In the news" box: one item per story, linked to its bold (main) article. */
export function itnItems(html: string): Item[] {
  const list = html.match(/<ul>([\s\S]*?)<\/ul>/)?.[1] ?? '';
  const file = html.match(/href="\/wiki\/(File:[^"]+)"/)?.[1];
  return [...list.matchAll(/<li>([\s\S]*?)<\/li>/g)].flatMap((m) => {
    const li = m[1];
    const main = li.match(/<b><a href="\/wiki\/([^"#]+)"/)?.[1] ?? li.match(/<a href="\/wiki\/([^"#]+)"/)?.[1];
    const text = clean(li).replace(/\s*\(pictured\)/, '');
    if (!main || !text || VIOLENT.test(text) || adultOrGambling(text)) return [];
    const item: Item = { title: text, url: `https://en.wikipedia.org/wiki/${main}` };
    if (/\(pictured\)/.test(li) && file) item.commonsFile = decodeURIComponent(file);
    return [item];
  });
}

export async function inTheNews(now = new Date()): Promise<SourceResult> {
  const r = z.object({ parse: z.object({ text: z.string() }) })
    .parse(await getJson('https://en.wikipedia.org/w/api.php?action=parse&page=Template:In_the_news&prop=text&format=json&formatversion=2'));
  return {
    ...base('news:itn', 'Wikipedia', 'In the news (Wikipedia main page)', 'Data: Wikipedia, In the news (CC BY-SA)', 'https://en.wikipedia.org/wiki/Wikipedia:Copyrights', 'https://en.wikipedia.org/wiki/Main_Page', now),
    items: itnItems(r.parse.text),
  };
}

const Episode = z.object({
  season: z.number().nullable().optional(),
  number: z.number().nullable().optional(),
  airdate: z.string().optional(),
  show: z.object({
    name: z.string(), url: z.string(), type: z.string().nullable().optional(), language: z.string().nullable().optional(),
    genres: z.array(z.string()).optional(), weight: z.number().nullable().optional(), summary: z.string().nullable().optional(),
    network: z.object({ name: z.string() }).nullable().optional(), webChannel: z.object({ name: z.string() }).nullable().optional(),
  }).optional(),
  _embedded: z.object({ show: z.any() }).optional(),
});
type Ep = z.infer<typeof Episode>;
const SKIP_TYPES = /^(News|Talk Show|Sports|Game Show|Panel Show)$/;

/** Premieres and returning seasons first, then the most popular shows; one entry per show. */
export function tvItems(eps: Ep[]): Item[] {
  const seen = new Set<string>();
  const shows = eps
    .map((e) => ({ e, s: e.show ?? (e._embedded?.show as Ep['show']) }))
    .filter((x): x is { e: Ep; s: NonNullable<Ep['show']> } => !!x.s && x.s.language === 'English' && !SKIP_TYPES.test(x.s.type ?? '') && !adultOrGambling(x.s.name))
    .sort((a, b) => Number(b.e.number === 1) - Number(a.e.number === 1) || (b.s.weight ?? 0) - (a.s.weight ?? 0));
  const out: Item[] = [];
  for (const { e, s } of shows) {
    if (seen.has(s.url)) continue;
    seen.add(s.url);
    const where = s.webChannel?.name ?? s.network?.name;
    const what = e.number === 1 ? (e.season === 1 ? 'series premiere' : `season ${e.season} premiere`) : 'new episode';
    out.push({
      title: `${s.name}: ${what}${where ? ` on ${where}` : ''}`,
      url: s.url,
      detail: [e.airdate, s.genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · '),
      value: s.weight ?? 0,
      summary: s.summary ? clean(s.summary) : undefined,
    });
    if (out.length >= TOP_N) break;
  }
  return out;
}

export async function tvTonight(now = new Date()): Promise<SourceResult> {
  // Posts go out the next day, so list tomorrow's (US) schedule.
  const day = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
  const [tv, web] = await Promise.all([
    getJson(`https://api.tvmaze.com/schedule?country=US&date=${day}`),
    getJson(`https://api.tvmaze.com/schedule/web?date=${day}&country=US`),
  ]);
  const eps = [...z.array(Episode).parse(tv), ...z.array(Episode).parse(web)];
  return {
    ...base('tv:tvmaze', 'TVmaze', 'New on TV and streaming in the US', 'Data: TVmaze (CC BY-SA)', 'https://www.tvmaze.com/api#licensing', 'https://www.tvmaze.com/schedule', now),
    dataDate: day,
    items: tvItems(eps),
  };
}

/** Product Hunt Atom feed → items with the product's tagline. */
export function productHuntItems(xml: string): Item[] {
  const p = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@' }).parse(xml);
  const raw = p?.feed?.entry;
  const list: Record<string, unknown>[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.flatMap((e) => {
    const title = String(typeof e.title === 'string' ? e.title : (e.title as { '#text'?: string })?.['#text'] ?? '');
    const link = (e.link as { '@href'?: string })?.['@href'];
    const content = typeof e.content === 'string' ? e.content : String((e.content as { '#text'?: string })?.['#text'] ?? '');
    const tagline = clean(content.replace(/&lt;/g, '<').replace(/&gt;/g, '>').split(/<\/p>/)[0] ?? '');
    if (!title || !link || adultOrGambling(title + ' ' + tagline)) return [];
    return [{ title: clean(title), url: link.split('?')[0], summary: tagline ? `${clean(title)}: ${tagline}.` : undefined }];
  }).slice(0, TOP_N);
}

export async function productHunt(now = new Date()): Promise<SourceResult> {
  return {
    ...base('tech:producthunt', 'Product Hunt', 'New tech products on Product Hunt', 'Data: Product Hunt', 'https://www.producthunt.com/', 'https://www.producthunt.com/', now),
    items: productHuntItems(await getText('https://www.producthunt.com/feed')),
  };
}

// ---------- YouTube (owner decision 2026-12-15: tech videos trending in the US) ----------
// 🟠 YouTube Developer Policies limit showing API data off YouTube; off with NONCOMMERCIAL_SOURCES_ENABLED.
// Needs the YOUTUBE_API_KEY secret (set by the owner). 1 quota unit per day. Names, counts and links only.

const Video = z.object({
  id: z.string(),
  snippet: z.object({ title: z.string(), channelTitle: z.string(), publishedAt: z.string(), description: z.string().optional(), defaultAudioLanguage: z.string().optional() }),
  statistics: z.object({ viewCount: z.string().optional(), likeCount: z.string().optional() }).optional(),
});
type YtVideo = z.infer<typeof Video>;
const latinText = (s: string) => (s.match(/[A-Za-z]/g)?.length ?? 0) >= s.replace(/\s/g, '').length * 0.6;

/** Most popular Science & Technology videos → items (English titles, nothing adult or gambling). */
export function youtubeItems(videos: YtVideo[]): Item[] {
  return videos.flatMap((v) => {
    const s = v.snippet;
    const lang = s.defaultAudioLanguage ?? 'en';
    if (!/^en/.test(lang) || !latinText(s.title) || adultOrGambling(`${s.title} ${s.channelTitle}`)) return [];
    const views = Number(v.statistics?.viewCount ?? 0);
    return [{
      title: clean(s.title), url: `https://www.youtube.com/watch?v=${v.id}`, value: views,
      detail: `${s.channelTitle} · ${views.toLocaleString('en-US')} views`,
      facts: { channel: s.channelTitle, views: String(views), likes: v.statistics?.likeCount ?? '', published: s.publishedAt.slice(0, 10) },
    }];
  }).slice(0, TOP_N);
}

export async function youtubeTech(now = new Date()): Promise<SourceResult> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error('YOUTUBE_API_KEY is not set');
  const r = z.object({ items: z.array(Video) }).parse(await getJson(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=US&videoCategoryId=28&maxResults=25&key=${encodeURIComponent(key)}`));
  return {
    ...base('tech:youtube', 'YouTube', 'Trending tech videos on YouTube (US)', 'Data: YouTube', 'https://www.youtube.com/t/terms', 'https://www.youtube.com/', now),
    items: youtubeItems(r.items),
  };
}
