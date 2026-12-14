// Product safety: US Consumer Product Safety Commission recalls (public domain). Facts and links only.

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { niceDate } from '../lib/format.ts';
import { getJson } from '../lib/http.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const Recall = z.object({
  RecallID: z.number(),
  RecallDate: z.string(),
  Title: z.string(),
  URL: z.string(),
  Products: z.array(z.object({ NumberOfUnits: z.string().nullable().optional() })).optional(),
});

export function cpscItems(rows: z.infer<typeof Recall>[]): Item[] {
  return rows
    .sort((a, b) => b.RecallDate.localeCompare(a.RecallDate) || b.RecallID - a.RecallID)
    .slice(0, TOP_N)
    .map((r) => {
      const units = r.Products?.[0]?.NumberOfUnits?.replace(/\s*\(.*$/, '').trim();
      const t = r.Title.replace(/\s+/g, ' ').trim().split(';')[0];
      const [what, why] = t.split(/\s+Due to\s+/i);
      return {
        title: what.replace(/\bRecalls\b/, 'recalls'),
        url: r.URL,
        detail: [why ? why.toLowerCase() : '', units ? `${units.replace(/^about/i, 'about')} units` : '', niceDate(r.RecallDate.slice(0, 10))].filter(Boolean).join(' · '),
      };
    });
}

export async function cpscRecalls(now = new Date()): Promise<SourceResult> {
  const rows = z.array(Recall).parse(
    await getJson(`https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=${isoDate(daysAgo(30, now))}`, { timeoutMs: 60_000 }),
  );
  return {
    key: 'safety:cpsc', source: 'CPSC', label: 'US product recalls', scope: 'worldwide', status: 'ok', fetchedAt: now.toISOString(),
    credit: 'Data: U.S. Consumer Product Safety Commission', creditUrl: 'https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information',
    sourceUrl: 'https://www.cpsc.gov/Recalls', items: cpscItems(rows),
  };
}
