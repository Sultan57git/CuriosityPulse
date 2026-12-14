// Climate and weather (US government data, public domain): NOAA CO₂ at Mauna Loa, NOAA global
// temperature, National Weather Service warnings and FEMA disaster declarations. Facts and links only.

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { niceDate, num } from '../lib/format.ts';
import { getJson, getText } from '../lib/http.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ---------- NOAA GML: weekly CO₂ at Mauna Loa ----------

/** Weekly CSV columns: year, month, day, decimal, ppm, days, 1 year ago, 10 years ago, since 1800. */
export function co2Items(csv: string): Item[] {
  const rows = csv.split('\n').filter((l) => /^\d{4},/.test(l)).map((l) => l.split(',').map(Number)).filter((r) => r[4] > 0);
  const r = rows.at(-1);
  if (!r) return [];
  const date = `${r[0]}-${String(r[1]).padStart(2, '0')}-${String(r[2]).padStart(2, '0')}`;
  const yearAgo = r[6] > 0 ? r[4] - r[6] : NaN;
  return [{
    title: `CO₂ in the air at Mauna Loa: ${r[4].toFixed(1)} ppm${Number.isFinite(yearAgo) ? ` (${yearAgo >= 0 ? '+' : ''}${yearAgo.toFixed(1)} ppm in a year)` : ''}`,
    url: 'https://gml.noaa.gov/ccgg/trends/weekly.html',
    detail: `week starting ${niceDate(date)}`,
    value: r[4],
  }];
}

export async function co2(now = new Date()): Promise<SourceResult> {
  return {
    ...base('climate:co2', 'NOAA GML', 'Carbon dioxide in the air (Mauna Loa)', 'Data: NOAA Global Monitoring Laboratory', 'https://gml.noaa.gov/ccgg/trends/data.html', 'https://gml.noaa.gov/ccgg/trends/', now),
    items: co2Items(await getText('https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_weekly_mlo.csv', { timeoutMs: 60_000 })),
  };
}

// ---------- NOAA NCEI: global temperature, latest month, with its rank ----------

export function globalTempItems(data: Record<string, { departure: number }>): Item[] {
  const keys = Object.keys(data).sort();
  const last = keys.at(-1);
  if (!last) return [];
  const month = last.slice(4);
  const same = keys.filter((k) => k.slice(4) === month).map((k) => data[k].departure).sort((a, b) => b - a);
  const rank = same.indexOf(data[last].departure) + 1;
  const d = data[last].departure;
  const name = `${MONTHS[Number(month) - 1]} ${last.slice(0, 4)}`;
  return [{
    title: `Global temperature in ${name}: ${d >= 0 ? '+' : ''}${d.toFixed(2)} °C above the 20th-century average`,
    url: 'https://www.ncei.noaa.gov/access/monitoring/global-temperature-anomalies/',
    detail: rank > 0 && rank <= 10 ? `${rank === 1 ? 'warmest' : `${rank}${rank === 2 ? 'nd' : rank === 3 ? 'rd' : 'th'} warmest`} ${MONTHS[Number(month) - 1]} since 1850` : `${MONTHS[Number(month) - 1]} rank ${rank} since 1850`,
    value: d,
  }];
}

export async function globalTemperature(now = new Date()): Promise<SourceResult> {
  const r = z.object({ data: z.record(z.string(), z.object({ departure: z.number() })) }).parse(
    await getJson(`https://www.ncei.noaa.gov/access/monitoring/climate-at-a-glance/global/time-series/globe/land_ocean/1/0/1850-${now.getUTCFullYear()}/data.json`, { timeoutMs: 60_000 }),
  );
  return {
    ...base('climate:temperature', 'NOAA NCEI', 'Global temperature, latest month', 'Data: NOAA National Centers for Environmental Information', 'https://www.ncei.noaa.gov/', 'https://www.ncei.noaa.gov/access/monitoring/climate-at-a-glance/', now),
    items: globalTempItems(r.data),
  };
}

// ---------- National Weather Service: active severe and extreme warnings, by type ----------

export function warningCounts(events: string[]): Item[] {
  const counts = new Map<string, number>();
  for (const e of events) counts.set(e, (counts.get(e) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_N)
    .map(([event, n]) => ({
      title: `${event}: ${num(n)} active in the US`,
      url: `https://alerts.weather.gov/#${encodeURIComponent(event)}`,
      detail: 'National Weather Service',
      value: n,
    }));
}

export async function weatherWarnings(now = new Date()): Promise<SourceResult> {
  const r = z.object({ features: z.array(z.object({ properties: z.object({ event: z.string() }) })) }).parse(
    await getJson('https://api.weather.gov/alerts/active?status=actual&severity=Extreme,Severe', { headers: { Accept: 'application/geo+json' }, timeoutMs: 60_000 }),
  );
  return {
    ...base('climate:warnings', 'NWS', 'US weather warnings right now', 'Data: NOAA National Weather Service', 'https://www.weather.gov/', 'https://alerts.weather.gov/', now),
    items: warningCounts(r.features.map((f) => f.properties.event)),
  };
}

// ---------- FEMA: newest US disaster declarations ----------

const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  DC: 'Washington, D.C.', PR: 'Puerto Rico', GU: 'Guam', VI: 'the U.S. Virgin Islands', AS: 'American Samoa', MP: 'the Northern Mariana Islands',
};

export async function femaDisasters(now = new Date()): Promise<SourceResult> {
  const D = z.object({ disasterNumber: z.number(), declarationDate: z.string(), declarationTitle: z.string(), state: z.string(), incidentType: z.string(), declarationType: z.string() });
  const r = z.object({ DisasterDeclarationsSummaries: z.array(D) }).parse(
    await getJson(`https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries?$orderby=declarationDate%20desc&$top=200&$filter=declarationDate%20ge%20'${isoDate(daysAgo(45, now))}'`, { timeoutMs: 60_000 }),
  );
  const seen = new Set<string>();
  const kind: Record<string, string> = { DR: 'Major disaster', EM: 'Emergency', FM: 'Fire emergency' };
  const title = (d: z.infer<typeof D>) =>
    `${kind[d.declarationType] ?? 'Disaster'} declared in ${STATES[d.state] ?? d.state}: ${d.declarationTitle.toLowerCase().replace(/^./, (c) => c.toUpperCase())}`;
  const items = r.DisasterDeclarationsSummaries.filter((d) => !seen.has(title(d)) && seen.add(title(d))).slice(0, TOP_N).map((d) => ({
    title: title(d),
    url: `https://www.fema.gov/disaster/${d.disasterNumber}`,
    detail: `${d.incidentType} · ${niceDate(d.declarationDate.slice(0, 10))}`,
  }));
  return { ...base('climate:fema', 'FEMA', 'New US disaster declarations', 'Data: FEMA (OpenFEMA)', 'https://www.fema.gov/about/openfema/terms-conditions', 'https://www.fema.gov/disaster/declarations', now), items };
}
