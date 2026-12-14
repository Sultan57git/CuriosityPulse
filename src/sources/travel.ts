// Travel safety (US Government, public domain): State Department travel advisories and CDC travel
// health notices. Facts and links only.

import { XMLParser } from 'fast-xml-parser';
import { TOP_N } from '../config.ts';
import { niceDate } from '../lib/format.ts';
import { getText } from '../lib/http.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

const decode = (s: string) => s.replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** RSS items sorted newest first: title, link, date. */
export function rssNewest(xml: string): { title: string; link: string; date: string }[] {
  const raw = new XMLParser().parse(xml)?.rss?.channel?.item;
  const list: Record<string, unknown>[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list
    .map((i) => {
      const d = Date.parse(String(i.pubDate ?? ''));
      return { title: decode(String(i.title ?? '')), link: String(i.link ?? '').trim(), date: Number.isNaN(d) ? '' : new Date(d).toISOString().slice(0, 10) };
    })
    .filter((i) => i.title && i.link)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function advisoryItems(xml: string): Item[] {
  return rssNewest(xml).slice(0, TOP_N).map((i) => ({
    title: `US travel advisory: ${i.title}`,
    url: i.link,
    detail: i.date ? `updated ${niceDate(i.date)}` : 'U.S. Department of State',
  }));
}

export async function travelAdvisories(now = new Date()): Promise<SourceResult> {
  return {
    ...base('travel:advisories', 'U.S. State Department', 'Latest US travel advisories', 'Data: U.S. Department of State', 'https://travel.state.gov/', 'https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html', now),
    items: advisoryItems(await getText('https://travel.state.gov/_res/rss/TAsTWs.xml', { timeoutMs: 60_000 })),
  };
}

export async function cdcTravelNotices(now = new Date()): Promise<SourceResult> {
  const items = rssNewest(await getText('https://wwwnc.cdc.gov/travel/rss/notices.xml'))
    .filter((i) => /^Level \d/.test(i.title))
    .slice(0, TOP_N)
    .map((i) => ({ title: `Travel health notice: ${i.title}`, url: i.link, detail: i.date ? `CDC, ${niceDate(i.date)}` : 'CDC' }));
  return { ...base('travel:health', 'CDC', 'Travel health notices', "Data: CDC Travelers' Health", 'https://wwwnc.cdc.gov/travel/notices', 'https://wwwnc.cdc.gov/travel/notices', now), items };
}
