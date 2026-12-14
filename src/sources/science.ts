// Science sources beyond arXiv: OpenAlex (CC0), Hugging Face Daily Papers, openFDA (CC0).

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { niceDate, num } from '../lib/format.ts';
import { getJson } from '../lib/http.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

// ---------- OpenAlex: most-cited research published in the last 30 days ----------

export async function openAlex(now = new Date()): Promise<SourceResult> {
  const since = isoDate(daysAgo(30, now));
  const key = process.env.OPENALEX_API_KEY ? `&api_key=${process.env.OPENALEX_API_KEY}` : '';
  const url =
    `https://api.openalex.org/works?filter=from_publication_date:${since},to_publication_date:${isoDate(now)},type:article` +
    `&sort=cited_by_count:desc&per-page=${TOP_N}&select=id,display_name,cited_by_count,doi,publication_date${key}`;
  const r = z
    .object({ results: z.array(z.object({ id: z.string(), display_name: z.string().nullable(), cited_by_count: z.number(), doi: z.string().nullable() })) })
    .parse(await getJson(url));
  return {
    ...base('science:openalex', 'OpenAlex', 'Most-cited new research this month', 'Data: OpenAlex (CC0)', 'https://openalex.org/', 'https://openalex.org/', now),
    items: r.results
      .filter((w) => w.display_name)
      .map((w) => ({ title: w.display_name!.replace(/<[^>]+>/g, ''), url: w.doi ?? w.id, detail: `${num(w.cited_by_count)} citations already`, value: w.cited_by_count })),
  };
}

// ---------- Hugging Face Daily Papers: AI papers ranked by community upvotes ----------

export async function hfPapers(now = new Date()): Promise<SourceResult> {
  const list = z
    .array(z.object({ paper: z.object({ id: z.string(), title: z.string(), upvotes: z.number().optional() }) }))
    .parse(await getJson('https://huggingface.co/api/daily_papers?limit=50'));
  const items = list
    .map((p) => p.paper)
    .sort((a, b) => (b.upvotes ?? 0) - (a.upvotes ?? 0))
    .slice(0, TOP_N)
    .map((p) => ({ title: p.title.replace(/\s+/g, ' ').trim(), url: `https://arxiv.org/abs/${p.id}`, detail: `${num(p.upvotes ?? 0)} upvotes on Hugging Face Papers`, value: p.upvotes }));
  return { ...base('science:hf-papers', 'Hugging Face Papers', 'Most-upvoted AI papers today', 'Data: Hugging Face Papers', 'https://huggingface.co/papers', 'https://huggingface.co/papers', now), items };
}

// ---------- openFDA: newly approved medicines (new molecular entities, "TYPE 1") ----------

interface FdaApp {
  application_number: string;
  products?: { brand_name?: string; active_ingredients?: { name: string }[] }[];
  submissions?: { submission_type?: string; submission_status?: string; submission_class_code?: string; submission_status_date?: string }[];
}

export function newDrugApprovals(results: FdaApp[], now: Date, days = 60): Item[] {
  const since = isoDate(daysAgo(days, now)).replace(/-/g, '');
  const rows = results.flatMap((r) =>
    (r.submissions ?? [])
      .filter((s) => s.submission_type === 'ORIG' && s.submission_status === 'AP' && s.submission_class_code === 'TYPE 1' && (s.submission_status_date ?? '') >= since)
      .map((s) => ({ r, date: s.submission_status_date! })),
  );
  rows.sort((a, b) => b.date.localeCompare(a.date));
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const { r, date } of rows) {
    if (seen.has(r.application_number)) continue;
    seen.add(r.application_number);
    const brand = r.products?.[0]?.brand_name ?? r.application_number;
    const generic = (r.products?.[0]?.active_ingredients ?? []).map((a) => a.name.toLowerCase()).join(', ');
    const appNo = r.application_number.replace(/^\D+/, '');
    const iso = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    items.push({
      title: `New medicine approved by the FDA: ${brand.charAt(0) + brand.slice(1).toLowerCase()}${generic ? ` (${generic})` : ''}`,
      url: `https://www.accessdata.fda.gov/scripts/cder/daf/index.cfm?event=overview.process&ApplNo=${appNo}`,
      detail: `approved ${niceDate(iso)}`,
    });
  }
  return items.slice(0, TOP_N);
}

export async function fdaApprovals(now = new Date()): Promise<SourceResult> {
  const key = process.env.OPENFDA_API_KEY ? `&api_key=${process.env.OPENFDA_API_KEY}` : '';
  const r = await getJson<{ results?: FdaApp[] }>(
    `https://api.fda.gov/drug/drugsfda.json?search=application_number:NDA*+AND+submissions.submission_class_code:%22TYPE%201%22&sort=submissions.submission_status_date:desc&limit=100${key}`,
  );
  return {
    ...base('science:fda', 'openFDA', 'New medicines approved in the US', 'Data provided by the U.S. Food and Drug Administration', 'https://open.fda.gov/', 'https://www.fda.gov/drugs/development-approval-process-drugs/novel-drug-approvals-fda', now),
    items: newDrugApprovals(r.results ?? [], now),
  };
}

