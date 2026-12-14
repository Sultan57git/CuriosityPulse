// Space sources (US-centric). Facts and links only; no NASA logos, no implied endorsement.

import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import { niceDate } from '../lib/format.ts';
import { getJson, getText } from '../lib/http.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

// ---------- NASA/JPL close approaches (next 7 days, within 0.05 au) ----------

const AU_PER_LUNAR_DISTANCE = 0.00256955529;

export function parseCloseApproaches(json: unknown): Item[] {
  const r = z.object({ fields: z.array(z.string()), data: z.array(z.array(z.string().nullable())).optional() }).parse(json);
  const at = (name: string) => r.fields.indexOf(name);
  return (r.data ?? []).map((row) => {
    const des = row[at('des')] ?? '';
    const ld = Number(row[at('dist')]) / AU_PER_LUNAR_DISTANCE;
    const when = (row[at('cd')] ?? '').slice(0, 11);
    return {
      title: `Asteroid ${des} passes Earth`,
      url: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(des)}`,
      detail: `${ld < 10 ? ld.toFixed(1) : Math.round(ld)} times the Moon's distance · ${when}`,
      value: ld,
    };
  });
}

export async function closeApproaches(now = new Date()): Promise<SourceResult> {
  const json = await getJson('https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.05&date-min=now&date-max=%2B7&sort=dist');
  return { ...base('space:asteroids', 'NASA/JPL', 'Asteroids passing Earth this week', 'Data: NASA/JPL', 'https://ssd-api.jpl.nasa.gov/', 'https://cneos.jpl.nasa.gov/ca/', now), items: parseCloseApproaches(json) };
}

// ---------- NASA Exoplanet Archive: newest published planets ----------

const METHODS: Record<string, string> = {
  tran: 'Transit', transit: 'Transit', micro: 'Microlensing', microlensing: 'Microlensing', rv: 'Radial velocity',
  'radial velocity': 'Radial velocity', ima: 'Direct imaging', imaging: 'Direct imaging', ttv: 'Transit timing',
  ast: 'Astrometry', astrometry: 'Astrometry', 'eclipse timing variations': 'Eclipse timing', 'pulsar timing': 'Pulsar timing',
};

export function discoveryMethod(m: string | null): string {
  if (!m) return '';
  return METHODS[m.toLowerCase()] ?? m;
}

export async function exoplanets(now = new Date()): Promise<SourceResult> {
  const q = 'select top 10 pl_name,disc_pubdate,disc_facility,disc_method from pscomppars order by disc_pubdate desc';
  const rows = z
    .array(z.object({ pl_name: z.string(), disc_pubdate: z.string().nullable(), disc_facility: z.string().nullable(), disc_method: z.string().nullable() }))
    .parse(await getJson(`https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=${encodeURIComponent(q)}&format=json`, { timeoutMs: 60_000 }));
  const items = rows
    .filter((r) => !r.disc_pubdate || r.disc_pubdate <= isoDate(now).slice(0, 7))
    .map((r) => ({
      title: `New planet ${r.pl_name}`,
      url: `https://exoplanetarchive.ipac.caltech.edu/overview/${encodeURIComponent(r.pl_name)}`,
      detail: [discoveryMethod(r.disc_method), r.disc_facility].filter(Boolean).join(' · '),
    }));
  return {
    ...base('space:exoplanets', 'NASA Exoplanet Archive', 'Newest planets beyond our solar system', 'Data: NASA Exoplanet Archive (Caltech/IPAC)',
      'https://exoplanetarchive.ipac.caltech.edu/docs/acknowledge.html', 'https://exoplanetarchive.ipac.caltech.edu/', now),
    items,
  };
}

// ---------- NASA Astronomy Picture of the Day (API, then NASA RSS as fallback) ----------

export async function apod(now = new Date()): Promise<SourceResult> {
  const b = base('space:apod', 'NASA', 'NASA Astronomy Picture of the Day', 'Data: NASA', 'https://apod.nasa.gov/', 'https://apod.nasa.gov/apod/astropix.html', now);
  try {
    const r = z
      .object({ title: z.string(), date: z.string(), copyright: z.string().optional(), media_type: z.string().optional(), url: z.string().optional(), hdurl: z.string().optional() })
      .parse(await getJson(`https://api.nasa.gov/planetary/apod?api_key=${process.env.NASA_API_KEY || 'DEMO_KEY'}`, { retries: 1 }));
    const [y, m, d] = r.date.split('-');
    return {
      ...b,
      dataDate: r.date,
      items: [{
        title: r.title.trim(),
        url: `https://apod.nasa.gov/apod/ap${y.slice(2)}${m}${d}.html`,
        detail: r.copyright ? `Image © ${r.copyright.replace(/\s+/g, ' ').trim()}` : 'NASA Astronomy Picture of the Day',
        // Only images without a third-party copyright may be posted (NASA media are public domain).
        photo: !r.copyright && r.media_type === 'image' && (r.url || r.hdurl)
          ? { url: (r.url || r.hdurl)!, credit: 'Image: NASA, Astronomy Picture of the Day', page: `https://apod.nasa.gov/apod/ap${y.slice(2)}${m}${d}.html` }
          : undefined,
      }],
    };
  } catch {
    const xml = await getText('https://www.nasa.gov/news-release/feed/');
    const raw = new XMLParser().parse(xml)?.rss?.channel?.item;
    const list: { title?: string; link?: string }[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const hit = list.find((i) => String(i.title ?? '').startsWith('APOD:'));
    if (!hit?.title || !hit.link) throw new Error('APOD unavailable from API and RSS');
    return { ...b, items: [{ title: String(hit.title).replace(/^APOD:\s*\d{4} \w+ \d{1,2}\s*[–-]\s*/, '').trim(), url: String(hit.link), detail: 'NASA Astronomy Picture of the Day' }] };
  }
}

// ---------- Launch Library 2: upcoming launches (15 requests an hour without a key) ----------

export async function launches(now = new Date()): Promise<SourceResult> {
  const Launch = z.object({ name: z.string(), slug: z.string().optional(), net: z.string(), status: z.object({ abbrev: z.string() }).optional() });
  const r = z.object({ results: z.array(Launch) }).parse(await getJson('https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=10&mode=list'));
  const items = r.results
    .filter((l) => Date.parse(l.net) > now.getTime() && (!l.status || !/flight|success|fail/i.test(l.status.abbrev)))
    .map((l) => ({
      title: l.name.replace(' | ', ': '),
      url: l.slug ? `https://spacelaunchnow.app/launch/${l.slug}/` : 'https://thespacedevs.com/llapi',
      detail: `${niceDate(l.net.slice(0, 10))} ${l.net.slice(11, 16)} UTC${l.status ? ` · ${l.status.abbrev}` : ''}`,
    }));
  return { ...base('space:launches', 'Launch Library 2', 'Upcoming rocket launches', 'Data: The Space Devs (Launch Library 2)', 'https://thespacedevs.com/llapi', 'https://thespacedevs.com/llapi', now), items };
}

// ---------- NOAA SWPC: geomagnetic storm (aurora) forecast for the next 3 days ----------

export function stormFromKp(rows: { time_tag: string; kp: number; observed: string }[], now: Date): Item[] {
  const ahead = rows.filter((r) => r.observed === 'predicted' && Date.parse(`${r.time_tag}Z`) >= now.getTime() - 3 * 3_600_000);
  if (ahead.length === 0) return [];
  const top = ahead.reduce((a, b) => (b.kp > a.kp ? b : a));
  if (top.kp < 5) return [];
  const g = top.kp >= 9 ? 5 : top.kp >= 8 ? 4 : top.kp >= 7 ? 3 : top.kp >= 6 ? 2 : 1;
  return [{
    title: `Geomagnetic storm (G${g}) forecast: auroras may be visible further from the poles`,
    url: 'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast',
    detail: `Kp ${top.kp} expected around ${top.time_tag.slice(0, 16).replace('T', ' ')} UTC`,
    value: top.kp,
  }];
}

export async function spaceWeather(now = new Date()): Promise<SourceResult> {
  const rows = z
    .array(z.object({ time_tag: z.string(), kp: z.number(), observed: z.string() }))
    .parse(await getJson('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json'));
  return {
    ...base('space:weather', 'NOAA SWPC', 'Aurora and space weather alert', 'Data: NOAA Space Weather Prediction Center', 'https://www.swpc.noaa.gov/', 'https://www.swpc.noaa.gov/', now),
    items: stormFromKp(rows, now),
  };
}


// ---------- US Naval Observatory: next Moon phases ----------

export async function moonPhases(now = new Date()): Promise<SourceResult> {
  const r = z.object({ phasedata: z.array(z.object({ phase: z.string(), year: z.number(), month: z.number(), day: z.number(), time: z.string() })) }).parse(
    await getJson(`https://aa.usno.navy.mil/api/moon/phases/date?date=${isoDate(now)}&nump=4`),
  );
  const items = r.phasedata.map((p) => {
    const iso = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
    return { title: `Next ${p.phase.toLowerCase()}: ${niceDate(iso)}, ${p.time} UTC`, url: `https://aa.usno.navy.mil/data/MoonPhases#${iso}`, detail: 'US Naval Observatory' };
  });
  return { ...base('space:moon', 'USNO', 'Moon phases ahead', 'Data: U.S. Naval Observatory', 'https://aa.usno.navy.mil/data/api', 'https://aa.usno.navy.mil/data/MoonPhases', now), items };
}

// ---------- Launch Library 2: people in space right now ----------

export async function peopleInSpace(now = new Date()): Promise<SourceResult> {
  const A = z.object({ name: z.string(), agency: z.object({ abbrev: z.string().optional() }).nullable().optional(), type: z.object({ name: z.string() }).optional() });
  const r = z.object({ count: z.number(), results: z.array(A) }).parse(await getJson('https://ll.thespacedevs.com/2.3.0/astronauts/?in_space=true&limit=50&mode=list'));
  const humans = r.results.filter((a) => a.type?.name !== 'Non-Human');
  const agencies = [...new Set(humans.map((a) => a.agency?.abbrev).filter(Boolean))].join(', ');
  const items: Item[] = humans.length
    ? [{ title: `${humans.length} people are in space right now`, url: 'https://spacelaunchnow.app/astronauts/', detail: agencies ? `from ${agencies}` : undefined, value: humans.length }]
    : [];
  return { ...base('space:people', 'Launch Library 2', 'People in space right now', 'Data: The Space Devs (Launch Library 2)', 'https://thespacedevs.com/llapi', 'https://thespacedevs.com/llapi', now), items };
}
