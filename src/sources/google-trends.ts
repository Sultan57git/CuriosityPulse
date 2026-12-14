// Google Trends trending RSS (undocumented feed: the site must survive its loss).
// Items are matched to an English Wikipedia page and filtered like Wikipedia items.
// Unmatched items stay hidden. News images and snippets inside the feed are never used.

import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import { TOP_N, type Country } from '../config.ts';
import { classifyPages } from '../lib/filter/wikidata.ts';
import { getJson, getText } from '../lib/http.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const ItemSchema = z.object({
  title: z.string(),
  'ht:approx_traffic': z.union([z.string(), z.number()]).optional(),
});

export function parseTrendsRss(xml: string): { query: string; traffic?: string }[] {
  const parsed = new XMLParser({ ignoreAttributes: true }).parse(xml);
  const raw = parsed?.rss?.channel?.item;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.flatMap((it: unknown) => {
    const r = ItemSchema.safeParse(it);
    if (!r.success) return [];
    const t = r.data['ht:approx_traffic'];
    return [{ query: String(r.data.title).trim(), traffic: t === undefined ? undefined : String(t) }];
  });
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

// Generic searches say nothing about interest; they are never shown.
const GENERIC = new Set([
  'news', 'weather', 'google', 'youtube', 'facebook', 'instagram', 'whatsapp', 'translate', 'google translate', 'maps',
  'gmail', 'amazon', 'netflix', 'chatgpt', 'live', 'today', 'time', 'calculator', 'login', 'email', 'tiktok', 'x', 'twitter',
]);

/** Accept a Wikipedia search hit only when it clearly names the same thing as the query. */
export function isGoodMatch(query: string, title: string): boolean {
  const q = words(query);
  const t = words(title);
  if (q.length === 0 || q.join(' ').length < 3 || GENERIC.has(q.join(' '))) return false;
  return q.every((w) => t.includes(w)) && t.length <= q.length + 2;
}

async function matchQuery(query: string): Promise<string | null> {
  const url =
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&srnamespace=0&format=json&formatversion=2` +
    `&srsearch=${encodeURIComponent(query)}`;
  const r = await getJson<{ query?: { search?: { title: string }[] } }>(url);
  const hit = r.query?.search?.[0]?.title;
  return hit && isGoodMatch(query, hit) ? hit : null;
}

export async function googleTrends(country: Country, hiddenTitles: Set<string>, now = new Date()): Promise<SourceResult> {
  const xml = await getText(`https://trends.google.com/trending/rss?geo=${country.iso2}`);
  const trends = parseTrendsRss(xml);
  if (trends.length === 0) throw new Error('feed empty or changed shape');

  const matched: { query: string; traffic?: string; title: string }[] = [];
  const hiddenReasons: Record<string, number> = {};
  let hiddenCount = 0;
  const hide = (r: string) => {
    hiddenCount++;
    hiddenReasons[r] = (hiddenReasons[r] ?? 0) + 1;
  };
  for (const t of trends.slice(0, 25)) {
    const title = await matchQuery(t.query).catch(() => null);
    if (title) matched.push({ ...t, title });
    else hide('not-classified');
  }
  const verdicts = await classifyPages(matched.map((m) => ({ project: 'en.wikipedia', title: m.title.replace(/ /g, '_') })), now);
  const items: Item[] = [];
  for (const m of matched) {
    const v = verdicts.get(`en.wikipedia|${m.title.replace(/ /g, '_')}`);
    if (!v?.ok) {
      hide(v?.reason ?? 'lookup-failed');
      continue;
    }
    if (hiddenTitles.has(m.title.replace(/ /g, '_')) || (v.qid && hiddenTitles.has(v.qid))) {
      hide('takedown');
      continue;
    }
    if (items.length >= TOP_N) continue;
    items.push({
      title: m.title,
      url: `https://trends.google.com/trending?geo=${country.iso2}`,
      detail: m.traffic ? `${m.traffic} searches` : undefined,
      qid: v.qid,
      sport: v.sport,
    });
  }
  return {
    key: `google-trends:${country.iso2}`,
    source: 'Google Trends',
    label: `Trending searches in ${country.name}`,
    scope: 'country',
    geo: country.iso2,
    status: 'ok',
    fetchedAt: now.toISOString(),
    credit: 'Data source: Google Trends',
    creditUrl: 'https://trends.google.com/',
    sourceUrl: `https://trends.google.com/trending?geo=${country.iso2}`,
    items,
    hiddenCount,
    hiddenReasons,
  };
}
