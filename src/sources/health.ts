// Health: WHO Disease Outbreak News (🟠 non-commercial), serious US recalls of medicines and food
// (openFDA, Class I), and new medRxiv preprints (not peer-reviewed). Facts and links only, no advice.

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { niceDate } from '../lib/format.ts';
import { getJson } from '../lib/http.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

// ---------- WHO Disease Outbreak News ----------

export async function whoOutbreaks(now = new Date()): Promise<SourceResult> {
  const r = z.object({ value: z.array(z.object({ Title: z.string(), UrlName: z.string(), PublicationDate: z.string() })) }).parse(
    await getJson(`https://www.who.int/api/news/diseaseoutbreaknews?sf_culture=en&$orderby=PublicationDateAndTime%20desc&$top=${TOP_N}`, { timeoutMs: 60_000 }),
  );
  return {
    ...base('health:who', 'WHO', 'WHO disease outbreak news', 'Data: World Health Organization', 'https://www.who.int/about/policies/publishing/copyright', 'https://www.who.int/emergencies/disease-outbreak-news', now),
    items: r.value.map((x) => ({
      title: `Outbreak update: ${x.Title.replace(/\s+/g, ' ').trim()}`,
      url: `https://www.who.int/emergencies/disease-outbreak-news/item/${x.UrlName}`,
      detail: `WHO, ${niceDate(x.PublicationDate.slice(0, 10))}`,
    })),
  };
}

// ---------- openFDA: Class I recalls (the most serious kind) of medicines and food ----------

interface Recall { recall_number: string; report_date: string; product_description: string; reason_for_recall: string; recalling_firm?: string }

function shorten(s: string, max: number): string {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length <= max ? one : one.slice(0, max).replace(/[\s,;:]+\S*$/, '') + '…';
}

export function recallItems(rows: (Recall & { kind: string })[], now: Date, days = 45): Item[] {
  const since = isoDate(daysAgo(days, now)).replace(/-/g, '');
  const seen = new Set<string>();
  return rows
    .filter((r) => r.report_date >= since)
    .sort((a, b) => b.report_date.localeCompare(a.report_date))
    .filter((r) => {
      const k = r.product_description.slice(0, 40) + r.reason_for_recall.slice(0, 40);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, TOP_N)
    .map((r) => ({
      title: `Serious US ${r.kind} recall: ${shorten(r.product_description.split(/[,;(]/)[0], 60)}`,
      url: `https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts#${r.recall_number}`,
      detail: `${shorten(r.reason_for_recall, 80)} · ${r.recalling_firm ? r.recalling_firm + ' · ' : ''}${niceDate(`${r.report_date.slice(0, 4)}-${r.report_date.slice(4, 6)}-${r.report_date.slice(6, 8)}`)}`,
    }));
}

export async function recalls(now = new Date()): Promise<SourceResult> {
  const key = process.env.OPENFDA_API_KEY ? `&api_key=${process.env.OPENFDA_API_KEY}` : '';
  const get = async (kind: string, path: string) => {
    const r = await getJson<{ results?: Recall[] }>(`https://api.fda.gov/${path}/enforcement.json?search=classification:%22Class+I%22&sort=report_date:desc&limit=25${key}`);
    return (r.results ?? []).map((x) => ({ ...x, kind }));
  };
  const rows = [...(await get('medicine', 'drug')), ...(await get('food', 'food'))];
  return {
    ...base('health:recalls', 'openFDA', 'Serious US recalls: medicines and food', 'Data provided by the U.S. Food and Drug Administration', 'https://open.fda.gov/', 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts', now),
    items: recallItems(rows, now),
  };
}

// ---------- medRxiv: newest health preprints (not yet peer-reviewed) ----------

export async function medrxiv(now = new Date()): Promise<SourceResult> {
  const r = z.object({ collection: z.array(z.object({ title: z.string(), doi: z.string(), category: z.string().optional(), date: z.string() })) }).parse(
    await getJson(`https://api.biorxiv.org/details/medrxiv/${isoDate(daysAgo(2, now))}/${isoDate(now)}/0`, { timeoutMs: 60_000 }),
  );
  const seen = new Set<string>();
  const items = r.collection
    .filter((p) => !seen.has(p.doi) && seen.add(p.doi))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, TOP_N)
    .map((p) => ({ title: p.title.replace(/\s+/g, ' ').trim(), url: `https://doi.org/${p.doi}`, detail: `preprint, not yet peer-reviewed${p.category ? ` · ${p.category}` : ''}` }));
  return { ...base('health:medrxiv', 'medRxiv', 'New health research preprints', 'Data: medRxiv (preprints, not peer-reviewed)', 'https://www.medrxiv.org/', 'https://www.medrxiv.org/', now), items };
}

// ---------- openFDA: medicines newly in shortage in the US ----------

export async function drugShortages(now = new Date()): Promise<SourceResult> {
  const key = process.env.OPENFDA_API_KEY ? `&api_key=${process.env.OPENFDA_API_KEY}` : '';
  const r = await getJson<{ results?: { generic_name?: string; initial_posting_date?: string; shortage_reason?: string; therapeutic_category?: string[] }[] }>(
    `https://api.fda.gov/drug/shortages.json?search=status:%22Current%22&limit=1000${key}`, { timeoutMs: 60_000 },
  );
  const iso = (us = '') => { const [m, d, y] = us.split('/'); return y ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : ''; };
  const seen = new Set<string>();
  const items = (r.results ?? [])
    .map((x) => ({ ...x, date: iso(x.initial_posting_date) }))
    .filter((x) => x.generic_name && x.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((x) => { const k = x.generic_name!.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, TOP_N)
    .map((x) => ({
      title: `Medicine in short supply in the US: ${x.generic_name}`,
      url: `https://dps.fda.gov/drugshortages/search?term=${encodeURIComponent(x.generic_name!.split(' ')[0])}`,
      detail: [x.therapeutic_category?.[0], `listed ${niceDate(x.date)}`].filter(Boolean).join(' · '),
    }));
  return {
    ...base('health:shortages', 'openFDA', 'Medicines newly in short supply (US)', 'Data provided by the U.S. Food and Drug Administration', 'https://open.fda.gov/', 'https://dps.fda.gov/drugshortages', now),
    items,
  };
}
