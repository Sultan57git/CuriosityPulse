// Learning sources: Wikipedia's featured article and picture of the day, "On this day" history,
// a Met Museum public-domain artwork of the day, The Conversation (academics, CC BY-ND) and NSF news.
// Titles and links only.

import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { getJson, getText } from '../lib/http.ts';
import { adultOrGambling, sensitiveTitle } from '../lib/filter/sensitive.ts';
import { isoDate } from '../lib/store.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

const clean = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;|&#8217;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

// ---------- Wikimedia featured feed (yesterday in UTC, so the day is complete) ----------

interface FeaturedFeed {
  tfa?: { titles?: { normalized?: string }; content_urls?: { desktop?: { page?: string } }; description?: string };
  image?: { title?: string; description?: { text?: string }; file_page?: string };
}

const featuredCache = new Map<string, Promise<FeaturedFeed>>();
function featuredFeed(now: Date): Promise<FeaturedFeed> {
  const day = isoDate(now).replace(/-/g, '/');
  if (!featuredCache.has(day)) featuredCache.set(day, getJson<FeaturedFeed>(`https://api.wikimedia.org/feed/v1/wikipedia/en/featured/${day}`));
  return featuredCache.get(day)!;
}

export async function featuredArticle(now = new Date()): Promise<SourceResult> {
  const f = await featuredFeed(now);
  const t = f.tfa;
  const items: Item[] = t?.titles?.normalized && t.content_urls?.desktop?.page && !sensitiveTitle(t.titles.normalized) && !adultOrGambling(t.titles.normalized)
    ? [{ title: `Featured Wikipedia article: ${t.titles.normalized}`, url: t.content_urls.desktop.page, detail: t.description ? clean(t.description) : 'chosen by Wikipedia editors' }]
    : [];
  return { ...base('learn:featured', 'Wikipedia', "Today's featured article", 'Data: Wikipedia (CC BY-SA)', 'https://en.wikipedia.org/wiki/Wikipedia:Today%27s_featured_article', 'https://en.wikipedia.org/wiki/Main_Page', now), dataDate: isoDate(now), items };
}

export async function pictureOfTheDay(now = new Date()): Promise<SourceResult> {
  const f = await featuredFeed(now);
  const img = f.image;
  const text = img?.description?.text ? clean(img.description.text) : '';
  const items: Item[] = img?.file_page && text && !adultOrGambling(text)
    ? [{ title: `Wikimedia picture: ${text.length > 140 ? text.slice(0, 137).replace(/\s+\S*$/, '') + '…' : text}`, url: img.file_page, detail: 'Wikimedia Commons', commonsFile: img.title }]
    : [];
  return { ...base('learn:picture', 'Wikimedia Commons', 'Picture of the day', 'Data: Wikimedia Commons', 'https://commons.wikimedia.org/wiki/Commons:Picture_of_the_day', 'https://commons.wikimedia.org/wiki/Commons:Picture_of_the_day', now), dataDate: isoDate(now), items };
}

// ---------- Wikipedia "On this day": selected events, violent ones left out ----------

export const VIOLENT = /\b(kill|killed|killing|shoot|shooting|shot|gunman|massacre|bomb|bombing|terror|murder|assassinat|genocide|execut|suicide|hostage|rape|lynch|casualt|dead|deaths?|die[sd]?|crash|attack|war\b|invasion|coup|riot|stabb|abduct|kidnap)/i;

// No politics in posts (owner decision 2026-12-14): protests, elections, laws and parties are left out.
const POLITICAL = /\b(protest|demonstrat|election|elected|referendum|parliament|congress|senate|citizenship|political|politician|party leader|impeach|sanction|regime|dictator)/i;

export function historyEvents(events: { text: string; year: number; pages?: { titles?: { normalized?: string }; content_urls?: { desktop?: { page?: string } } }[] }[]): Item[] {
  return events
    .filter((e) => !VIOLENT.test(e.text) && !POLITICAL.test(e.text) && !adultOrGambling(e.text) && e.pages?.[0]?.content_urls?.desktop?.page)
    .map((e) => ({ title: `${e.year}: ${clean(e.text).length > 170 ? clean(e.text).slice(0, 167).replace(/\s+\S*$/, '') + '…' : clean(e.text)}`, url: e.pages![0].content_urls!.desktop!.page!, value: e.year }))
    .slice(0, TOP_N);
}

export async function onThisDay(now = new Date()): Promise<SourceResult> {
  // Posts are approved the evening before and go out the next day, so fetch tomorrow's anniversaries.
  const day = isoDate(new Date(now.getTime() + 86_400_000));
  const [, m, d] = day.split('-');
  const Ev = z.object({ text: z.string(), year: z.number(), pages: z.array(z.any()).optional() });
  const r = z.object({ selected: z.array(Ev).optional(), events: z.array(Ev).optional() })
    .parse(await getJson(`https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/all/${m}/${d}`, { timeoutMs: 60_000 }));
  return {
    ...base('history:onthisday', 'Wikipedia', 'On this day in history', 'Data: Wikipedia (CC BY-SA)', 'https://en.wikipedia.org/wiki/Wikipedia:Selected_anniversaries', 'https://en.wikipedia.org/wiki/Wikipedia:Selected_anniversaries', now),
    dataDate: day,
    items: historyEvents([...(r.selected ?? []), ...(r.events ?? [])].filter((e, i, a) => a.findIndex((x) => x.text === e.text) === i)),
  };
}

// ---------- The Met: one public-domain highlight per day (Open Access, CC0) ----------

export async function metArtwork(now = new Date()): Promise<SourceResult> {
  const searchUrl = 'https://collectionapi.metmuseum.org/public/collection/v1.1/search?isHighlight=true&hasImages=true&isPublicDomain=true&q=*';
  const { total } = z.object({ total: z.number() }).parse(await getJson(`${searchUrl}&limit=1`));
  const day = Math.floor(now.getTime() / 86_400_000);
  const ids: Item[] = [];
  for (let k = 0; k < 3 && total > 0; k++) {
    const { objectIDs } = z.object({ objectIDs: z.array(z.number()).nullable() }).parse(await getJson(`${searchUrl}&limit=1&offset=${(day * 7 + k * 101) % total}`));
    const id = objectIDs?.[0];
    if (!id) continue;
    const o = z.object({ title: z.string(), artistDisplayName: z.string().optional(), objectDate: z.string().optional(), objectURL: z.string(), primaryImageSmall: z.string().optional(), isPublicDomain: z.boolean().optional() })
      .parse(await getJson(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`));
    if (!o.title || adultOrGambling(o.title)) continue;
    ids.push({ title: `Art of the day: ${clean(o.title)}${o.artistDisplayName ? `, by ${o.artistDisplayName}` : ''}`, url: o.objectURL, detail: [o.objectDate, 'The Met, public domain'].filter(Boolean).join(' · '),
      photo: o.isPublicDomain && o.primaryImageSmall ? { url: o.primaryImageSmall, credit: 'Image: The Metropolitan Museum of Art, public domain (CC0)', page: o.objectURL } : undefined });
  }
  return { ...base('learn:art', 'The Met', 'Artwork of the day (public domain)', 'Data: The Metropolitan Museum of Art (Open Access, CC0)', 'https://metmuseum.github.io/', 'https://www.metmuseum.org/art/collection', now), items: ids };
}

// ---------- RSS/Atom feeds (titles and links only) ----------

export function parseFeed(xml: string): Item[] {
  const p = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@' }).parse(xml);
  const rss = p?.rss?.channel?.item;
  const atom = p?.feed?.entry;
  const raw = rss ?? atom;
  const list: Record<string, unknown>[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.flatMap((e) => {
    const title = typeof e.title === 'string' ? e.title : (e.title as { '#text'?: string })?.['#text'];
    const linkRaw = e.link as unknown;
    const link = typeof linkRaw === 'string' ? linkRaw
      : Array.isArray(linkRaw) ? (linkRaw.find((l) => l['@rel'] === 'alternate' || !l['@rel']) ?? linkRaw[0])?.['@href']
      : (linkRaw as { '@href'?: string })?.['@href'];
    if (!title || !link || adultOrGambling(String(title))) return [];
    const date = String(e.pubDate ?? e.published ?? e.updated ?? '');
    const iso = date && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString().slice(0, 10) : undefined;
    return [{ title: clean(String(title)), url: String(link).trim(), detail: iso ? `published ${iso}` : undefined }];
  }).slice(0, TOP_N);
}

export async function conversation(now = new Date()): Promise<SourceResult> {
  return {
    ...base('learn:conversation', 'The Conversation', 'Science and tech explained by researchers', 'Data: The Conversation (CC BY-ND)', 'https://theconversation.com/us/republishing-guidelines', 'https://theconversation.com/us/technology', now),
    items: parseFeed(await getText('https://theconversation.com/us/technology/articles.atom')),
  };
}

export async function nsfNews(now = new Date()): Promise<SourceResult> {
  return {
    ...base('learn:nsf', 'NSF', 'U.S. National Science Foundation news', 'Data: U.S. National Science Foundation', 'https://www.nsf.gov/', 'https://www.nsf.gov/news', now),
    items: parseFeed(await getText('https://www.nsf.gov/rss/rss_www_news.xml')).filter((i) => !/^podcast/i.test(i.title)),
  };
}

// ---------- Wiktionary: word of the day (CC BY-SA) ----------

export function parseWordOfTheDay(html: string): Item[] {
  const t = html.match(/id="WOTD-rss-title"[^>]*>([^<]+)</);
  const i = html.indexOf('id="WOTD-rss-description"');
  if (!t || i < 0) return [];
  const end = html.indexOf('</li>', i);
  const meaning = clean(html.slice(html.indexOf('>', i) + 1, end > i ? end : i + 2000)).replace(/\s+([,.;:)])/g, '$1').replace(/\(\s+/g, '(');
  const word = clean(t[1]);
  return [{
    title: `Word to know: ${word}${meaning ? `, ${meaning.length > 140 ? meaning.slice(0, 137).replace(/\s+\S*$/, '') + '…' : meaning}` : ''}`,
    url: `https://en.wiktionary.org/wiki/${encodeURIComponent(word.replace(/ /g, '_'))}`,
    detail: 'Wiktionary',
  }];
}

export async function wordOfTheDay(now = new Date()): Promise<SourceResult> {
  return {
    ...base('learn:word', 'Wiktionary', 'Word of the day', 'Data: Wiktionary (CC BY-SA)', 'https://en.wiktionary.org/wiki/Wiktionary:Word_of_the_day', 'https://en.wiktionary.org/wiki/Wiktionary:Word_of_the_day', now),
    dataDate: isoDate(now),
    items: parseWordOfTheDay(await getText('https://en.wiktionary.org/api/rest_v1/page/html/Wiktionary%3AWord_of_the_day')),
  };
}

// ---------- Lichess daily chess puzzle (puzzles are CC0) ----------

export async function chessPuzzle(now = new Date()): Promise<SourceResult> {
  const r = z.object({ puzzle: z.object({ id: z.string(), rating: z.number(), themes: z.array(z.string()) }) }).parse(await getJson('https://lichess.org/api/puzzle/daily'));
  const words = (t: string) => t.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase();
  const themes = r.puzzle.themes.filter((t) => !/^(short|long|veryLong|oneMove|crushing|advantage|equality|middlegame|opening)$/.test(t)).slice(0, 2).map(words);
  return {
    ...base('learn:puzzle', 'Lichess', 'Chess puzzle of the day', 'Data: Lichess (CC0)', 'https://database.lichess.org/', 'https://lichess.org/training/daily', now),
    dataDate: isoDate(now),
    items: [{ title: `Chess puzzle (rating ${r.puzzle.rating})${themes.length ? `: ${themes.join(', ')}` : ''}`, url: `https://lichess.org/training/${r.puzzle.id}`, detail: 'free on Lichess' }],
  };
}

// ---------- xkcd: newest comic (CC BY-NC 2.5: 🟠 non-commercial only) ----------

export async function xkcd(now = new Date()): Promise<SourceResult> {
  const r = z.object({ num: z.number(), safe_title: z.string(), year: z.string(), month: z.string(), day: z.string() }).parse(await getJson('https://xkcd.com/info.0.json'));
  return {
    ...base('learn:xkcd', 'xkcd', 'Newest xkcd comic (science humour)', 'xkcd by Randall Munroe (CC BY-NC 2.5)', 'https://xkcd.com/license.html', 'https://xkcd.com/', now),
    items: [{ title: `xkcd: ${r.safe_title}`, url: `https://xkcd.com/${r.num}/`, detail: `${r.year}-${r.month.padStart(2, '0')}-${r.day.padStart(2, '0')}` }],
  };
}

// ---------- OpenStax: a free, peer-reviewed textbook each day (CC BY) ----------

export async function freeTextbook(now = new Date()): Promise<SourceResult> {
  const r = z.object({ items: z.array(z.object({ title: z.string(), book_state: z.string().optional(), meta: z.object({ slug: z.string() }) })) }).parse(
    await getJson('https://openstax.org/apps/cms/api/v2/pages/?type=books.Book&fields=title,book_state&limit=250'),
  );
  const live = r.items.filter((b) => b.book_state === 'live').sort((a, b) => a.meta.slug.localeCompare(b.meta.slug));
  const day = Math.floor(now.getTime() / 86_400_000);
  const picks = live.length ? [0, 1, 2].map((k) => live[(day * 3 + k) % live.length]) : [];
  return {
    ...base('learn:textbook', 'OpenStax', 'Free textbooks (Rice University, CC BY)', 'Data: OpenStax, Rice University', 'https://openstax.org/license', 'https://openstax.org/subjects', now),
    items: picks.map((b) => ({ title: `Free textbook: ${b.title}`, url: `https://openstax.org/details/books/${b.meta.slug}`, detail: 'OpenStax, free to read online' })),
  };
}
