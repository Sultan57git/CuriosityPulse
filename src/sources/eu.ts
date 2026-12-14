// European Union: official EU data only (European Commission reuse policy, credit given).
// Safety Gate (dangerous products), RASFF (serious food alerts), ECDC (disease news), EMA (newly
// authorised medicines), Eurostat (inflation, unemployment), ECB (euro reference rate), ESA news.
// Facts and links only; never medical or financial advice.

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { niceDate } from '../lib/format.ts';
import { getJson, getText } from '../lib/http.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import type { Item, SourceResult } from '../lib/types.ts';
import { parseFeed } from './learn.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

const EC_REUSE = 'https://commission.europa.eu/legal-notice_en';
const lower = (s: string) => s.toLowerCase().replace(/_/g, ' ');

// ---------- Safety Gate: newest alerts on dangerous non-food products ----------

const Alert = z.object({
  id: z.number(),
  publicationDate: z.string(),
  product: z.object({ name: z.string().nullable().optional(), nameSpecific: z.string().nullable().optional(), brands: z.array(z.object({ brand: z.string().nullable().optional() })).nullable().optional() }),
  risk: z.object({ riskType: z.array(z.object({ name: z.string() })).nullable().optional() }).nullable().optional(),
});

export function safetyGateItems(rows: z.infer<typeof Alert>[]): Item[] {
  return rows
    .sort((a, b) => b.publicationDate.localeCompare(a.publicationDate))
    .slice(0, TOP_N)
    .map((a) => {
      const brand = a.product.brands?.map((b) => b.brand).filter(Boolean)[0];
      const model = a.product.nameSpecific?.split(';')[0]?.trim();
      const what = [a.product.name, [brand, model && model.length <= 30 ? model : ''].filter(Boolean).join(' ')].filter(Boolean);
      const risks = (a.risk?.riskType ?? []).map((r) => lower(r.name)).join(', ');
      return {
        title: `EU safety alert: ${what[0] ?? 'product'}${what[1] ? ` (${what[1]})` : ''}${risks ? `, ${risks} risk` : ''}`,
        url: `https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/${a.id}`,
        detail: `Safety Gate, ${niceDate(a.publicationDate.slice(0, 10))}`,
      };
    });
}

export async function safetyGate(now = new Date()): Promise<SourceResult> {
  const r = z.object({ content: z.array(Alert) }).parse(
    await getJson('https://ec.europa.eu/safety-gate-alerts/public/api/notification/carousel/?language=en', { jsonBody: { language: 'en' } }),
  );
  return {
    ...base('eu:safety-gate', 'Safety Gate', 'EU alerts on dangerous products', 'Data: European Commission, Safety Gate', EC_REUSE, 'https://ec.europa.eu/safety-gate-alerts/screen/webReport', now),
    items: safetyGateItems(r.content),
  };
}

// ---------- RASFF: serious food and feed alerts ----------

const Notif = z.object({
  notifId: z.number(),
  ecValidationDate: z.string(),
  subject: z.string(),
  notifyingCountry: z.object({ organizationName: z.string().optional() }).nullable().optional(),
  notificationClassification: z.object({ description: z.string().optional() }).nullable().optional(),
  riskDecision: z.object({ description: z.string().optional() }).nullable().optional(),
});

export function rasffItems(rows: z.infer<typeof Notif>[]): Item[] {
  return rows
    .filter((n) => n.notificationClassification?.description === 'alert notification' && n.riskDecision?.description === 'serious')
    .slice(0, TOP_N)
    .map((n) => {
      const subject = (n.subject.includes('//') ? n.subject.split('//').pop()! : n.subject).replace(/\s+/g, ' ').trim().replace(/\.$/, '');
      const [d, m, y] = n.ecValidationDate.slice(0, 10).split('-');
      return {
        title: `EU food alert: ${subject.charAt(0).toUpperCase() + subject.slice(1)}`,
        url: `https://webgate.ec.europa.eu/rasff-window/screen/notification/${n.notifId}`,
        detail: `${n.notifyingCountry?.organizationName ? `reported by ${n.notifyingCountry.organizationName} · ` : ''}${y ? niceDate(`${y}-${m}-${d}`) : ''}`,
      };
    });
}

export async function rasff(now = new Date()): Promise<SourceResult> {
  const r = z.object({ notifications: z.array(Notif) }).parse(
    await getJson('https://webgate.ec.europa.eu/rasff-window/backend/public/notification/search/consolidated/', { jsonBody: { parameters: { pageNumber: 1, itemsPerPage: 100 } }, timeoutMs: 60_000 }),
  );
  return {
    ...base('eu:rasff', 'RASFF', 'Serious EU food safety alerts', 'Data: European Commission, RASFF', EC_REUSE, 'https://webgate.ec.europa.eu/rasff-window/screen/search', now),
    items: rasffItems(r.notifications),
  };
}

// ---------- ECDC: disease news for Europe ----------

export async function ecdc(now = new Date()): Promise<SourceResult> {
  return {
    ...base('eu:ecdc', 'ECDC', 'European disease prevention news (ECDC)', 'Data: European Centre for Disease Prevention and Control', 'https://www.ecdc.europa.eu/en/copyright', 'https://www.ecdc.europa.eu/en/news-events', now),
    items: parseFeed(await getText('https://www.ecdc.europa.eu/en/taxonomy/term/1307/feed')),
  };
}

// ---------- EMA: medicines newly authorised in the EU (new, non-generic, human) ----------

interface EmaMed {
  category?: string; name_of_medicine?: string; medicine_status?: string; generic?: string; biosimilar?: string;
  international_non_proprietary_name_common_name?: string; active_substance?: string; therapeutic_area_mesh?: string;
  marketing_authorisation_date?: string; medicine_url?: string;
}

const dmy = (s = '') => { const [d, m, y] = s.split('/'); return y ? `${y}-${m}-${d}` : ''; };

export function emaNewMedicines(rows: EmaMed[], now: Date, days = 90): Item[] {
  const since = isoDate(daysAgo(days, now));
  return rows
    .map((r) => ({ r, date: dmy(r.marketing_authorisation_date) }))
    .filter(({ r, date }) => r.category === 'Human' && r.medicine_status === 'Authorised' && r.generic !== 'Yes' && r.biosimilar !== 'Yes' && date >= since && date <= isoDate(now) && r.medicine_url)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, TOP_N)
    .map(({ r, date }) => {
      const inn = r.international_non_proprietary_name_common_name || r.active_substance;
      const area = r.therapeutic_area_mesh?.split(/[;,]/)[0]?.trim();
      return {
        title: `New medicine authorised in the EU: ${r.name_of_medicine}${inn ? ` (${inn.toLowerCase()})` : ''}`,
        url: r.medicine_url!,
        detail: [area ? `for ${area}` : '', `authorised ${niceDate(date)}`].filter(Boolean).join(' · '),
      };
    });
}

export async function emaMedicines(now = new Date()): Promise<SourceResult> {
  const r = await getJson<{ data?: EmaMed[] }>('https://www.ema.europa.eu/en/documents/report/medicines-output-medicines_json-report_en.json', { timeoutMs: 120_000 });
  return {
    ...base('eu:ema', 'EMA', 'New medicines authorised in the EU', 'Data: European Medicines Agency', 'https://www.ema.europa.eu/en/about-us/legal-notice', 'https://www.ema.europa.eu/en/medicines', now),
    items: emaNewMedicines(r.data ?? [], now),
  };
}

// ---------- Eurostat: euro-area inflation and unemployment; ECB euro reference rate ----------

interface JsonStat { value: Record<string, number>; status?: Record<string, string>; dimension: { time: { category: { index: Record<string, number> } } } }

/** Latest value of a one-series JSON-stat answer, with its period. */
export function latestStat(j: JsonStat): { period: string; value: number; prev?: number; estimate: boolean } | null {
  const periods = Object.entries(j.dimension.time.category.index).sort((a, b) => a[1] - b[1]);
  for (let i = periods.length - 1; i >= 0; i--) {
    const v = j.value[String(periods[i][1])];
    if (v === undefined) continue;
    const p = i > 0 ? j.value[String(periods[i - 1][1])] : undefined;
    return { period: periods[i][0], value: v, prev: p, estimate: j.status?.[String(periods[i][1])] === 'e' };
  }
  return null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (p: string) => `${MONTHS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;

export async function eurostat(now = new Date()): Promise<SourceResult> {
  const api = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/';
  const items: Item[] = [];
  const hicp = latestStat(await getJson<JsonStat>(`${api}prc_hicp_minr?geo=EA&unit=RCH_A&coicop18=TOTAL&lastTimePeriod=2`));
  if (hicp) {
    items.push({
      title: `Euro-area prices rose ${hicp.value.toFixed(1)}% over the past year (${monthName(hicp.period)}${hicp.estimate ? ', flash estimate' : ''})`,
      url: 'https://ec.europa.eu/eurostat/web/hicp',
      detail: hicp.prev !== undefined ? `${hicp.prev.toFixed(1)}% the month before` : 'Eurostat HICP',
      value: hicp.value,
    });
  }
  const un = latestStat(await getJson<JsonStat>(`${api}une_rt_m?geo=EA21&s_adj=SA&age=TOTAL&sex=T&unit=PC_ACT&lastTimePeriod=2`));
  if (un) {
    items.push({
      title: `Euro-area unemployment rate: ${un.value.toFixed(1)}% in ${monthName(un.period)}`,
      url: 'https://ec.europa.eu/eurostat/web/lfs/database',
      detail: un.prev !== undefined ? `${un.prev.toFixed(1)}% the month before · seasonally adjusted` : 'seasonally adjusted',
      value: un.value,
    });
  }
  return {
    ...base('eu:eurostat', 'Eurostat', 'Euro-area prices and unemployment', 'Data: Eurostat', 'https://ec.europa.eu/eurostat/about-us/policies/copyright', 'https://ec.europa.eu/eurostat/', now),
    items,
  };
}

export async function ecbRate(now = new Date()): Promise<SourceResult> {
  const r = z.object({
    dataSets: z.array(z.object({ series: z.record(z.string(), z.object({ observations: z.record(z.string(), z.array(z.number().nullable())) })) })),
    structure: z.object({ dimensions: z.object({ observation: z.array(z.object({ values: z.array(z.object({ id: z.string() })) })) }) }),
  }).parse(await getJson('https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?lastNObservations=1&format=jsondata'));
  const obs = Object.values(r.dataSets[0]?.series ?? {})[0]?.observations ?? {};
  const [k, v] = Object.entries(obs)[0] ?? [];
  const date = k !== undefined ? r.structure.dimensions.observation[0]?.values[Number(k)]?.id : undefined;
  const rate = v?.[0];
  const items: Item[] = rate ? [{ title: `1 euro = ${rate.toFixed(4)} US dollars (ECB reference rate)`, url: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html', detail: date ? niceDate(date) : 'ECB', value: rate }] : [];
  return { ...base('eu:ecb', 'ECB', 'Euro reference rate (US dollar)', 'Data: European Central Bank', 'https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html', 'https://data.ecb.europa.eu/', now), items };
}

// ---------- ESA: European Space Agency news ----------

export async function esaNews(now = new Date()): Promise<SourceResult> {
  return {
    ...base('space:esa', 'ESA', 'European Space Agency news', 'Data: European Space Agency', 'https://www.esa.int/ESA_Multimedia/Copyright_Notice_Images', 'https://www.esa.int/', now),
    items: parseFeed(await getText('https://www.esa.int/rss/latest-news-homepage.rss')),
  };
}
