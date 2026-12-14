// Wikimedia Analytics API (CC0). One request at a time, User-Agent required.

import { TOP_N, type Country } from '../config.ts';
import { classifyPages, type PageRef } from '../lib/filter/wikidata.ts';
import { about, wikiTitle } from '../lib/format.ts';
import { getJson, HttpError } from '../lib/http.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const API = 'https://wikimedia.org/api/rest_v1/metrics/pageviews';
const CREDIT = 'Data: Wikimedia (CC0)';
const CREDIT_URL = 'https://wikimedia.org/api/rest_v1/';

export class NoDataError extends Error {}

function ymd(d: Date): string {
  return isoDate(d).replace(/-/g, '/');
}

/** Try yesterday, then the day before (Wikimedia publishes with a delay). */
async function latestDay<T>(build: (ymdPath: string) => string, now: Date): Promise<{ data: T; date: string }> {
  let lastErr: unknown;
  for (const back of [1, 2]) {
    const d = daysAgo(back, now);
    try {
      return { data: await getJson<T>(build(ymd(d)), { retries: 1 }), date: isoDate(d) };
    } catch (e) {
      lastErr = e;
      if (!(e instanceof HttpError && e.status === 404)) throw e;
    }
  }
  throw new NoDataError(String(lastErr));
}

interface Hidden {
  hiddenCount: number;
  hiddenReasons: Record<string, number>;
}

/** Classify candidates, keep the first TOP_N allowed, and count what was hidden. */
export async function filterArticles(
  candidates: { project: string; article: string; views: number }[],
  hiddenTitles: Set<string>,
  now: Date,
): Promise<{ items: Item[] } & Hidden> {
  const refs: PageRef[] = candidates.map((c) => ({ project: c.project, title: c.article }));
  const verdicts = await classifyPages(refs, now);
  const items: Item[] = [];
  const hiddenReasons: Record<string, number> = {};
  let hiddenCount = 0;
  for (const c of candidates) {
    if (items.length >= TOP_N) break;
    const v = verdicts.get(`${c.project}|${c.article}`);
    const reason = !v ? 'lookup-failed' : hiddenTitles.has(c.article) || (v.qid && hiddenTitles.has(v.qid)) ? 'takedown' : v.ok ? null : v.reason!;
    if (reason) {
      hiddenCount++;
      hiddenReasons[reason] = (hiddenReasons[reason] ?? 0) + 1;
      continue;
    }
    items.push({
      title: wikiTitle(c.article),
      url: `https://${c.project}.org/wiki/${encodeURIComponent(c.article)}`,
      detail: `${about(c.views)} views` + (c.project.startsWith('en.') ? '' : ` · ${c.project}`),
      value: c.views,
      qid: v!.qid,
    });
  }
  return { items, hiddenCount, hiddenReasons };
}

// Cheap first pass: obvious non-articles never reach the Wikidata lookup.
export function looksLikeArticle(article: string): boolean {
  if (article === '-' || article === 'Main_Page') return false;
  return !/^(Special|Wikipedia|File|Portal|Help|Category|Template|Talk|User|বিশেষ|উইকিপিডিয়া|প্রধান_পাতা)[:_]/i.test(article) &&
    !article.startsWith('বিশেষ:');
}

export async function wikipediaCountry(country: Country, hiddenTitles: Set<string>, now = new Date()): Promise<SourceResult> {
  const base: Omit<SourceResult, 'status' | 'items'> = {
    key: `wikipedia-country:${country.iso2}`,
    source: 'Wikipedia',
    label: `Most-read on Wikipedia in ${country.name}`,
    scope: 'country',
    geo: country.iso2,
    credit: CREDIT,
    creditUrl: CREDIT_URL,
    sourceUrl: 'https://pageviews.wmcloud.org/topviews/',
  };
  type Resp = { items: { articles: { article: string; project: string; views_ceil: number; rank: number }[] }[] };
  try {
    const { data, date } = await latestDay<Resp>((p) => `${API}/top-per-country/${country.iso2}/all-access/${p}`, now);
    const candidates = (data.items[0]?.articles ?? [])
      .filter((a) => a.project.endsWith('.wikipedia') && looksLikeArticle(a.article))
      .slice(0, 40)
      .map((a) => ({ project: a.project, article: a.article, views: a.views_ceil }));
    if (candidates.length === 0) throw new NoDataError('only non-article pages published');
    const f = await filterArticles(candidates, hiddenTitles, now);
    return { ...base, status: 'ok', fetchedAt: now.toISOString(), dataDate: date, ...f };
  } catch (e) {
    if (e instanceof NoDataError) return { ...base, status: 'no-data', fetchedAt: now.toISOString(), items: [] };
    throw e;
  }
}

export async function wikipediaLanguage(lang: { code: string; name: string }, hiddenTitles: Set<string>, now = new Date()): Promise<SourceResult> {
  const project = `${lang.code}.wikipedia`;
  const base: Omit<SourceResult, 'status' | 'items'> = {
    key: `wikipedia-language:${lang.code}`,
    source: 'Wikipedia',
    label: `Most-read on ${lang.name} Wikipedia`,
    scope: 'language',
    geo: lang.code,
    credit: CREDIT,
    creditUrl: CREDIT_URL,
    sourceUrl: `https://pageviews.wmcloud.org/topviews/?project=${project}.org`,
  };
  type Resp = { items: { articles: { article: string; views: number; rank: number }[] }[] };
  try {
    const { data, date } = await latestDay<Resp>((p) => `${API}/top/${project}/all-access/${p}`, now);
    const candidates = (data.items[0]?.articles ?? [])
      .filter((a) => looksLikeArticle(a.article))
      .slice(0, 40)
      .map((a) => ({ project, article: a.article, views: a.views }));
    const f = await filterArticles(candidates, hiddenTitles, now);
    return { ...base, status: 'ok', fetchedAt: now.toISOString(), dataDate: date, ...f };
  } catch (e) {
    if (e instanceof NoDataError) return { ...base, status: 'no-data', fetchedAt: now.toISOString(), items: [] };
    throw e;
  }
}
