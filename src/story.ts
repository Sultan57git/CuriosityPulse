// Story-style posts (owner decision 2026-12-14): the page is called Curiosity, so each post tells
// one story in plain words instead of a dry list. The story is built from a fixed template plus
// the source's own words (Wikipedia summary, or the official page's description), never written by AI.
// Layout: hook → 2–3 sentences that explain → why it is trending (the data) → also → link → credits.

import { HASHTAG } from './config.ts';
import { getJson, getText } from './lib/http.ts';
import { adultOrGambling } from './lib/filter/sensitive.ts';
import type { Draft, Item } from './lib/types.ts';

const WIKI = /^https:\/\/en\.wikipedia\.org\/wiki\/([^#?]+)/;
/** Official or openly licensed sites whose own page description may be quoted with credit. */
const DESC_HOSTS = /(^|\.)(nasa\.gov|usgs\.gov|noaa\.gov|weather\.gov|nsf\.gov|fda\.gov|cdc\.gov|cpsc\.gov|bls\.gov|state\.gov|theconversation\.com|europa\.eu|who\.int)$/;
const MAX_STORY = 330;

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;|&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** Whole sentences up to `max` characters (at least one sentence, cut with "…" if that is too long). */
export function firstSentences(text: string, max = MAX_STORY): string {
  const parts = decode(text).split(/(?<=[a-z0-9)\]"'”%][.!?])\s+(?=[A-Z0-9"“(])/);
  let out = '';
  for (const p of parts) {
    if (!out) out = p;
    else if (out.length + 1 + p.length <= max) out += ' ' + p;
    else break;
  }
  return out.length > max ? out.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : out;
}

export interface Explanation {
  text: string;
  /** Credit for the words used, e.g. "Wikipedia (CC BY-SA)". */
  from: string;
  /** Page the words come from (used as the link when the item itself links to a list, e.g. Google Trends). */
  url?: string;
}

/** Politicians and politics are not posted (owner decision 2026-12-14: no politics). */
export const POLITICAL = /\b(politician|prime minister|president of|presidential|minister of|member of parliament|senator|congressman|congresswoman|election|political party|protest|referendum|parliament)\b/i;

/** Drop sentences with an email address or a web address (contact details are not repeated in posts). */
const noContacts = (t: string) => t.split(/(?<=[.!?])\s+/).filter((s) => !/@|https?:\/\/|www\./i.test(s)).join(' ');

/** A page description only counts when it is about the item (shares a real word with its title). */
const GENERIC = new Set(['global', 'national', 'average', 'century', 'update', 'report', 'above', 'about', 'health', 'safety', 'january', 'february', 'march', 'april', 'august', 'september', 'october', 'november', 'december', 'earth', 'space', 'world', 'states', 'united', 'american', 'recalls', 'serious', 'medicine', 'outbreak', 'featured', 'article', 'picture', 'today']);
export function about(title: string, text: string): boolean {
  const words = (title.toLowerCase().match(/[a-z]{5,}/g) ?? []).filter((w) => !GENERIC.has(w));
  const t = text.toLowerCase();
  return words.some((w) => t.includes(w.slice(0, 6)));
}

async function wikiSummary(title: string): Promise<Explanation | null> {
  const r = await getJson<{ type?: string; extract?: string }>(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  if (r.type === 'disambiguation' || !r.extract || r.extract.length < 40) return null;
  // The summary must be about the item itself: a redirect to a list ("The following is a list…") is not.
  if (/^The following is a list|^This is a list/i.test(r.extract) || !about(title, r.extract)) return null;
  return { text: firstSentences(r.extract), from: 'Wikipedia (CC BY-SA)', url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` };
}

async function enwikiTitle(qid: string): Promise<string | null> {
  const r = await getJson<{ entities?: Record<string, { sitelinks?: { enwiki?: { title?: string } } }> }>(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&sitefilter=enwiki&ids=${encodeURIComponent(qid)}`,
  );
  return r.entities?.[qid]?.sitelinks?.enwiki?.title ?? null;
}

export function metaDescription(html: string): string | null {
  const m =
    html.match(/<meta[^>]+(?:property|name)=["'](?:og:description|description)["'][^>]*content=["']([^"']{40,})["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']{40,})["'][^>]*(?:property|name)=["'](?:og:description|description)["']/i);
  return m ? decode(m[1]) : null;
}

/** The source's own short explanation of an item, or null. Network errors give null. */
export async function explain(item: Item): Promise<Explanation | null> {
  if (item.summary && item.summary.length >= 20) return { text: firstSentences(item.summary), from: '' };
  try {
    const w = item.url.match(WIKI);
    if (w) return await wikiSummary(decodeURIComponent(w[1]));
    if (item.qid) {
      const t = await enwikiTitle(item.qid);
      if (t) return await wikiSummary(t);
    }
    const host = new URL(item.url).hostname;
    if (DESC_HOSTS.test(host)) {
      const d = metaDescription(await getText(item.url));
      const clean = d ? noContacts(d) : '';
      if (clean.length >= 40 && about(item.title, clean) && !/^(skip to|official website|an official website)/i.test(clean)) return { text: firstSentences(clean), from: host.replace(/^www\./, '') };
    }
  } catch {
    // a failed lookup only means this item has no story; the post falls back to the facts
  }
  return null;
}

const TYPE_EMOJI: Record<string, string> = {
  ai: '🤖', github: '⭐', launches: '🚀', hn: '🔥', security: '🔐', packages: '📦', news: '📰', tv: '📺',
  reading: '👀', searching: '🔎', sport: '⚽', research: '🔬', tech: '🚀', space: '🛰️', health: '🩺', earth: '🌍',
  history: '📜', learn: '🎓', books: '📚', dev: '💻', climate: '🌡️', safety: '🛡️', economy: '📊', travel: '✈️',
  community: '🤝', civic: '🏛️', eu: '🇪🇺',
};

const short = (s: string, n = 90) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);

/** One plain sentence of facts for an item (used as the headline when there is no better hook). */
export function factLine(it: Item): string {
  const d = it.detail?.split(' · ') ?? [];
  let m = it.title.match(/^Asteroid (.+) passes Earth$/);
  if (m) return `☄️ Asteroid ${m[1]} flies past Earth${d[1] ? ` on ${d[1].replace(/^(\d{4})-(\w{3})-(\d{2})$/, '$3 $2 $1')}` : ''}, at ${d[0] ?? 'a safe distance'}.`.replace("the Moon's distance", "the Earth–Moon distance");
  m = it.title.match(/^Earthquake M([\d.]+) - (.+)$/);
  if (m) return `A magnitude ${m[1]} earthquake struck ${/^\d/.test(m[2]) ? '' : 'the '}${m[2]}${d[0] ? ` on ${d[0]}` : ''}.`;
  if (d[0]?.includes('(')) return `${it.title}, ${d[0]}.`;
  return `${it.title}${d[0] && !/^(published|submitted|updated|added)\b/i.test(d[0]) ? ` (${d[0]})` : ''}${/[.!?]$/.test(it.title) ? '' : '.'}`.replace(/\.\.$/, '.');
}

/** "What Canada is reading…" → "Canada"; "What the United States searched…" → "the United States". */
const where = (title: string) => title.match(/What (.+?) (?:is reading|searched)/)?.[1] ?? 'the world';
const when = (title: string) => title.match(/\(([^)]+)\)\s*$/)?.[1] ?? title.match(/searched on (.+)$/)?.[1] ?? '';

/** Hook line: why this matters right now, in plain words, from the data only. */
export function hook(d: Draft, lead: Item): string {
  const name = short(lead.title.replace(/^\d{3,4}: /, '').replace(/ \([^)]*\)$/, ''), 80);
  switch (d.type) {
    case 'reading': return `👀 Why is ${where(d.title)} reading about ${name}?`;
    case 'searching': return `🔎 ${where(d.title).replace(/^the /, 'The ')} is searching for "${name}". Here is why.`;
    case 'sport': return `⚽ ${name} is one of the most-followed sports stories right now.`;
    case 'news': return `📰 ${lead.title}`;
    case 'history': return `📜 On this day, ${lead.title.match(/^(\d{3,4}):/)?.[1] ?? ''}: ${short(lead.title.replace(/^\d{3,4}: /, ''), 200)}`.replace(', :', ':');
    default: return `${TYPE_EMOJI[d.type] ?? '✨'} ${factLine(lead)}`;
  }
}

/** The data line: why it is trending (views, searches, dates), so readers can check it. */
function dataLine(d: Draft, lead: Item): string {
  const detail = lead.detail?.split(' · ')[0] ?? '';
  if (d.type === 'reading' && detail) return `📈 Its Wikipedia page had ${detail} in ${where(d.title)}${when(d.title) ? ` on ${when(d.title)}` : ''}.`;
  if (d.type === 'searching' && detail) return `📈 ${detail.replace(/searches$/, 'searches on Google')} in ${where(d.title)}${when(d.title) ? ` on ${when(d.title)}` : ''}.`;
  if (d.type === 'sport' && detail) return `📈 ${detail.replace(/^about/, 'About').replace(/views$/, 'views on Wikipedia')}${/searches/.test(detail) ? ' on Google' : ''}.`;
  return '';
}

/** Build the story post text. `lead` is the item the story is about; `ex` its explanation (or null). */
export function storyText(d: Draft, lead: Item, ex: Explanation | null, alsoItems?: Item[]): string {
  // "Also" lines are titles only: leave out anything political, adult or gambling there too.
  const others = (alsoItems ?? (d.items ?? []).filter((i) => i !== lead)).filter((i) => !UNSAFE(i.title)).slice(0, 2);
  const headline = hook(d, lead);
  const story = ex?.text && !headline.includes(ex.text.slice(0, 40)) ? ex.text : '';
  const fact = TREND.has(d.type) || d.type === 'history' || d.type === 'news' || headline.includes(factLine(lead)) ? '' : factLine(lead);
  const also = others.length ? `Also ${TREND.has(d.type) ? 'trending' : 'worth knowing'}:\n${others.map((o) => `• ${short(factLine(o).replace(/\.$/, ''), 110)}`).join('\n')}` : '';
  const credit = [d.credit ?? '', ex?.from ? `Summary: ${ex.from}` : ''].filter(Boolean).join('\n');
  const link = ex?.url && /trends\.google/.test(lead.url) ? ex.url : lead.url;
  return [headline, story, fact, dataLine(d, lead), also, `🔗 Read more: ${link}`, `${credit}\n${[HASHTAG, ...(d.tags ?? [])].join(' ')}`]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Pick the item the story is about: the photo's item when there is a photo, otherwise the first
 * item that has an explanation. Returns the text and whether a real story (explanation) was found.
 */
/** Trend topics are about people and events nobody has checked yet: every name shown must be explained and safe. */
const TREND = new Set(['reading', 'searching', 'sport']);
const UNSAFE = (t: string) => POLITICAL.test(t) || adultOrGambling(t) || /\b(playboy|playmate|pornograph|adult film|onlyfans|erotic)/i.test(t);

/**
 * Pick the item the story is about: the photo's item when there is a photo, otherwise the first
 * item that has an explanation. Trend posts (reading, searching, sport) only show items whose
 * summary was found and is safe; with none, `told` is false and the post is not offered.
 */
export async function makeStory(d: Draft, photoItem?: Item, explainFn = explain): Promise<{ text: string; lead: Item; told: boolean; skip?: boolean; summary?: string }> {
  const items = d.items ?? [];
  const order = photoItem ? [photoItem, ...items.filter((i) => i !== photoItem)] : items;
  if (TREND.has(d.type)) {
    const okItems: { it: Item; ex: Explanation }[] = [];
    for (const it of order.slice(0, 6)) {
      const ex = await explainFn(it);
      if (ex && !UNSAFE(ex.text)) okItems.push({ it, ex });
      if (okItems.length >= 3) break;
    }
    if (!okItems.length) return { text: d.text, lead: items[0], told: false, skip: true };
    const [first, ...rest] = okItems;
    return { text: storyText(d, first.it, first.ex, rest.map((r) => r.it)), lead: first.it, told: true, summary: first.ex.text };
  }
  const unsafe = new Set<Item>();
  for (const it of order.slice(0, 4)) {
    const ex = await explainFn(it);
    if (ex && UNSAFE(ex.text)) { unsafe.add(it); continue; } // no politics, nothing adult or gambling
    if (ex) return { text: storyText(d, it, ex), lead: it, told: true, summary: ex.text };
    if (it === photoItem) break; // keep the photo's item as the lead even without a summary
  }
  const lead = order.find((i) => !unsafe.has(i));
  return lead ? { text: storyText(d, lead, null), lead, told: false } : { text: d.text, lead: items[0], told: false, skip: true };
}
