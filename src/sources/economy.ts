// US economy in numbers, from official statistics (public domain): BLS inflation, unemployment and
// jobs, and the Treasury's national debt. Numbers only, never financial advice.

import { z } from 'zod';
import { niceDate, num } from '../lib/format.ts';
import { getJson } from '../lib/http.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

type Point = { year: string; period: string; periodName: string; value: string };
const monthly = (data: Point[]) => data.filter((d) => /^M(0[1-9]|1[0-2])$/.test(d.period)); // drop M13 (annual average)

export function blsItems(series: Record<string, Point[]>): Item[] {
  const items: Item[] = [];
  const cpi = monthly(series.CUUR0000SA0 ?? []);
  if (cpi.length) {
    const now = cpi[0];
    const ago = cpi.find((d) => d.period === now.period && Number(d.year) === Number(now.year) - 1);
    if (ago) {
      const pct = (Number(now.value) / Number(ago.value) - 1) * 100;
      items.push({ title: `US prices rose ${pct.toFixed(1)}% over the past year (${now.periodName} ${now.year})`, url: 'https://www.bls.gov/cpi/', detail: 'Consumer Price Index, all items', value: pct });
    }
  }
  const un = monthly(series.LNS14000000 ?? []);
  if (un.length) {
    const prev = un[1] ? ` (${un[1].value}% the month before)` : '';
    items.push({ title: `US unemployment rate: ${un[0].value}% in ${un[0].periodName} ${un[0].year}${prev}`, url: 'https://www.bls.gov/cps/', detail: 'seasonally adjusted', value: Number(un[0].value) });
  }
  const jobs = monthly(series.CES0000000001 ?? []);
  if (jobs.length > 1) {
    const change = (Number(jobs[0].value) - Number(jobs[1].value)) * 1000;
    items.push({ title: `US employers ${change >= 0 ? 'added' : 'cut'} ${num(Math.abs(change))} jobs in ${jobs[0].periodName} ${jobs[0].year}`, url: 'https://www.bls.gov/ces/', detail: 'nonfarm payrolls, seasonally adjusted', value: change });
  }
  return items;
}

export async function bls(now = new Date()): Promise<SourceResult> {
  // One request for all three series (the keyless API allows 25 requests a day).
  const Series = z.object({ seriesID: z.string(), data: z.array(z.object({ year: z.string(), period: z.string(), periodName: z.string(), value: z.string() })) });
  const r = z.object({ status: z.string(), Results: z.object({ series: z.array(Series) }) }).parse(
    await getJson('https://api.bls.gov/publicAPI/v1/timeseries/data/', { jsonBody: { seriesid: ['CUUR0000SA0', 'LNS14000000', 'CES0000000001'] }, timeoutMs: 60_000 }),
  );
  if (r.status !== 'REQUEST_SUCCEEDED') throw new Error(`BLS: ${r.status}`);
  return {
    ...base('economy:bls', 'BLS', 'US prices, jobs and unemployment', 'Data: U.S. Bureau of Labor Statistics', 'https://www.bls.gov/bls/linksite.htm', 'https://www.bls.gov/', now),
    items: blsItems(Object.fromEntries(r.Results.series.map((s) => [s.seriesID, s.data]))),
  };
}

export async function nationalDebt(now = new Date()): Promise<SourceResult> {
  const r = z.object({ data: z.array(z.object({ record_date: z.string(), tot_pub_debt_out_amt: z.string() })) }).parse(
    await getJson('https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page%5Bsize%5D=1'),
  );
  const d = r.data[0];
  const items: Item[] = d
    ? [{ title: `US national debt: $${(Number(d.tot_pub_debt_out_amt) / 1e12).toFixed(2)} trillion`, url: 'https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/', detail: `as of ${niceDate(d.record_date)}`, value: Number(d.tot_pub_debt_out_amt) }]
    : [];
  return { ...base('economy:debt', 'U.S. Treasury', 'US national debt', 'Data: U.S. Treasury, Fiscal Data', 'https://fiscaldata.treasury.gov/', 'https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/', now), items };
}
