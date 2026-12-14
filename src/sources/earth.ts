// Earth and nature: USGS earthquakes, NASA EONET natural events, NASA Earth Observatory image,
// and iNaturalist's most-observed species (🟠 non-commercial). Public data, facts and links only.

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { niceDate, num } from '../lib/format.ts';
import { getJson, getText } from '../lib/http.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import type { Item, SourceResult } from '../lib/types.ts';
import { parseFeed } from './learn.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

// ---------- USGS: strongest earthquakes of the past 7 days (M4.5+) ----------

const Quake = z.object({ properties: z.object({ mag: z.number().nullable(), title: z.string(), url: z.string(), time: z.number(), tsunami: z.number().optional() }) });

export function strongestQuakes(features: z.infer<typeof Quake>[]): Item[] {
  return features
    .filter((f) => f.properties.mag !== null)
    .sort((a, b) => b.properties.mag! - a.properties.mag!)
    .slice(0, TOP_N)
    .map((f) => ({
      title: `Earthquake ${f.properties.title.replace(/^M\s*/, 'M')}`,
      url: f.properties.url,
      detail: `${niceDate(new Date(f.properties.time).toISOString().slice(0, 10))}${f.properties.tsunami ? ' · tsunami message issued' : ''}`,
      value: f.properties.mag!,
    }));
}

export async function earthquakes(now = new Date()): Promise<SourceResult> {
  const r = z.object({ features: z.array(Quake) }).parse(await getJson('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson'));
  return {
    ...base('earth:quakes', 'USGS', 'Strongest earthquakes this week', 'Data: U.S. Geological Survey', 'https://earthquake.usgs.gov/', 'https://earthquake.usgs.gov/earthquakes/map/', now),
    items: strongestQuakes(r.features),
  };
}

// ---------- NASA EONET: wildfires, volcanoes and storms tracked this week ----------

export async function naturalEvents(now = new Date()): Promise<SourceResult> {
  const Ev = z.object({ id: z.string(), title: z.string(), categories: z.array(z.object({ id: z.string(), title: z.string() })), geometry: z.array(z.object({ date: z.string() })) });
  const r = z.object({ events: z.array(Ev) }).parse(
    await getJson('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=10&category=wildfires,volcanoes,severeStorms', { timeoutMs: 60_000 }),
  );
  const items = r.events
    .filter((e) => !/prescribed|\bRX\b/i.test(e.title))
    .map((e) => ({ e, last: e.geometry.at(-1)?.date ?? '' }))
    .sort((a, b) => b.last.localeCompare(a.last))
    .slice(0, TOP_N)
    .map(({ e, last }) => ({
      title: e.title,
      url: `https://eonet.gsfc.nasa.gov/api/v3/events/${e.id}`,
      detail: `${e.categories[0]?.title ?? 'Natural event'}${last ? ` · ${niceDate(last.slice(0, 10))}` : ''}`,
    }));
  return { ...base('earth:events', 'NASA EONET', 'Wildfires, volcanoes and storms tracked now', 'Data: NASA EONET', 'https://eonet.gsfc.nasa.gov/', 'https://eonet.gsfc.nasa.gov/', now), items };
}

// ---------- NASA Earth Observatory: image of the day ----------

/** Main 2048-px image of each Earth Observatory story (NASA images are public domain). */
export function earthImages(xml: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const block of xml.split('<item>').slice(1)) {
    const link = block.match(/<link>([^<]+)<\/link>/)?.[1]?.trim();
    const src = block.match(/src="(https:\/\/assets\.science\.nasa\.gov\/[^"]+?\.(?:jpe?g|png)\?w=2048[^"]*)"/i)?.[1];
    if (link && src) out.set(link, src.replace(/&amp;/g, '&').replace(/&#038;/g, '&'));
  }
  return out;
}

export async function earthImage(now = new Date()): Promise<SourceResult> {
  const xml = await getText('https://earthobservatory.nasa.gov/feeds/image-of-the-day.rss');
  const images = earthImages(xml);
  return {
    ...base('earth:image', 'NASA Earth Observatory', 'Earth from space: image of the day', 'Data: NASA Earth Observatory', 'https://science.nasa.gov/earth/earth-observatory/', 'https://science.nasa.gov/earth/earth-observatory/', now),
    items: parseFeed(xml).map((i) => ({
      ...i,
      title: `Earth from space: ${i.title}`,
      photo: images.has(i.url) ? { url: images.get(i.url)!, credit: 'Image: NASA Earth Observatory', page: i.url } : undefined,
    })),
  };
}

// ---------- iNaturalist: most-observed species this week (🟠 non-commercial) ----------

export async function species(now = new Date()): Promise<SourceResult> {
  const T = z.object({ count: z.number(), taxon: z.object({ id: z.number(), name: z.string(), preferred_common_name: z.string().optional() }) });
  const r = z.object({ results: z.array(T) }).parse(
    await getJson(`https://api.inaturalist.org/v1/observations/species_counts?d1=${isoDate(daysAgo(7, now))}&quality_grade=research&per_page=${TOP_N}`, { timeoutMs: 60_000 }),
  );
  return {
    ...base('earth:species', 'iNaturalist', 'Most-observed wildlife this week', 'Data: iNaturalist', 'https://www.inaturalist.org/pages/api+recommended+practices', 'https://www.inaturalist.org/observations', now),
    items: r.results.map((x) => ({
      title: `${x.taxon.preferred_common_name ? x.taxon.preferred_common_name.replace(/^./, (c) => c.toUpperCase()) + ' ' : ''}(${x.taxon.name})`,
      url: `https://www.inaturalist.org/taxa/${x.taxon.id}`,
      detail: `${num(x.count)} sightings this week`,
      value: x.count,
    })),
  };
}
