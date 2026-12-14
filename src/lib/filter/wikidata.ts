// Classify Wikipedia pages through Wikidata (README sections 3–4).
// Facts for non-humans are cached for 7 days. People are always looked up fresh,
// because a death or conviction must hide them on the very next run.
// Categories (the page's own and its English page's) are fetched every run.

import { getJson } from '../http.ts';
import { paths, readJson, writeJson } from '../store.ts';
import { excludedReason } from './excluded-types.ts';
import { adultOrGambling, HUMAN, sensitiveReason, sensitiveTitle, type EntityFacts } from './sensitive.ts';

const CACHE_DAYS = 7;

interface CacheEntry {
  facts: EntityFacts;
  enwiki?: string;
  checkedAt: string;
}

export interface PageRef {
  /** e.g. "en.wikipedia" */
  project: string;
  title: string;
}

export interface PageVerdict {
  ok: boolean;
  qid?: string;
  reason?: string;
  sport?: boolean;
}

// Athlete occupations, for pages without a "sport" (P641) statement.
export const ATHLETE_OCCUPATIONS = new Set([
  'Q2066131', // athlete
  'Q937857', // association football player
  'Q3665646', // basketball player
  'Q19204627', // American football player
  'Q10871364', // baseball player
  'Q11338576', // boxer
  'Q11774891', // ice hockey player
  'Q10833314', // tennis player
  'Q12299841', // cricketer
  'Q11303721', // golfer
  'Q378622', // racing driver
  'Q13474373', // professional wrestler
  'Q11607585', // mixed martial artist
  'Q15972912', // darts player
  'Q11513337', // athletics competitor
  'Q10843402', // swimmer
  'Q628099', // association football manager
]);

export function isSport(f: EntityFacts): boolean {
  return (f.p641?.length ?? 0) > 0 || f.p106.some((q) => ATHLETE_OCCUPATIONS.has(q));
}

type Claims = Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]>;

function claimIds(claims: Claims | undefined, prop: string): string[] {
  return (claims?.[prop] ?? [])
    .map((c) => (c.mainsnak?.datavalue?.value as { id?: string } | undefined)?.id)
    .filter((x): x is string => typeof x === 'string');
}

function claimTime(claims: Claims | undefined, prop: string): string | undefined {
  const v = claims?.[prop]?.[0]?.mainsnak?.datavalue?.value as { time?: string } | undefined;
  return v?.time;
}

export function factsFromEntity(qid: string, entity: { claims?: Claims }): EntityFacts {
  return {
    qid,
    p31: claimIds(entity.claims, 'P31'),
    p106: claimIds(entity.claims, 'P106'),
    p360: claimIds(entity.claims, 'P360'),
    p641: claimIds(entity.claims, 'P641'),
    dob: claimTime(entity.claims, 'P569'),
    dod: claimTime(entity.claims, 'P570'),
    convicted: (entity.claims?.P1399 ?? []).length > 0,
  };
}

const chunk = <T>(arr: T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

interface MwPage {
  title: string;
  ns: number;
  missing?: boolean;
  pageprops?: { wikibase_item?: string; disambiguation?: string };
  categories?: { title: string }[];
}

interface MwQuery {
  query?: {
    pages?: MwPage[];
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    general?: { mainpage?: string };
  };
  continue?: Record<string, string>;
}

const mainPages = new Map<string, string>();

async function mainPageOf(project: string): Promise<string> {
  if (!mainPages.has(project)) {
    const r = await getJson<MwQuery>(
      `https://${project}.org/w/api.php?action=query&meta=siteinfo&siprop=general&format=json&formatversion=2`,
    );
    mainPages.set(project, r.query?.general?.mainpage ?? 'Main Page');
  }
  return mainPages.get(project)!;
}

interface TitleInfo {
  ns: number;
  qid?: string;
  disambiguation: boolean;
  /** undefined when the category list could not be read completely */
  categories?: string[];
}

/** Titles on one project -> page info with categories. Follows redirects. */
async function lookupTitles(project: string, titles: string[]): Promise<Map<string, TitleInfo>> {
  const out = new Map<string, TitleInfo>();
  for (const group of chunk(titles, 50)) {
    const pages = new Map<string, MwPage & { cats: string[] }>();
    const alias = new Map<string, string>();
    let cont: Record<string, string> | undefined;
    let complete = false;
    for (let i = 0; i < 15; i++) {
      const extra = cont ? '&' + new URLSearchParams(cont).toString() : '';
      const url =
        `https://${project}.org/w/api.php?action=query&prop=pageprops|categories&ppprop=wikibase_item|disambiguation` +
        `&cllimit=max&clshow=!hidden&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(group.join('|'))}${extra}`;
      const r = await getJson<MwQuery>(url);
      for (const n of r.query?.normalized ?? []) alias.set(n.from, n.to);
      for (const n of r.query?.redirects ?? []) alias.set(n.from, n.to);
      for (const p of r.query?.pages ?? []) {
        const known = pages.get(p.title);
        if (known) {
          known.cats.push(...(p.categories ?? []).map((c) => c.title));
          known.pageprops ??= p.pageprops;
        } else pages.set(p.title, { ...p, cats: (p.categories ?? []).map((c) => c.title) });
      }
      cont = r.continue;
      if (!cont) {
        complete = true;
        break;
      }
    }
    for (const t of group) {
      let resolved = t;
      for (let i = 0; i < 3 && alias.has(resolved); i++) resolved = alias.get(resolved)!;
      const p = pages.get(resolved);
      if (p && !p.missing) {
        out.set(t, {
          ns: p.ns,
          qid: p.pageprops?.wikibase_item,
          disambiguation: p.pageprops?.disambiguation !== undefined,
          categories: complete ? p.cats : undefined,
        });
      }
    }
  }
  return out;
}

async function fetchEntities(qids: string[]) {
  const out = new Map<string, { facts: EntityFacts; enwiki?: string }>();
  for (const group of chunk(qids, 50)) {
    const url =
      `https://www.wikidata.org/w/api.php?action=wbgetentities&props=claims|sitelinks&sitefilter=enwiki` +
      `&format=json&ids=${group.join('|')}`;
    const r = await getJson<{ entities?: Record<string, { claims?: Claims; sitelinks?: { enwiki?: { title: string } } }> }>(url);
    for (const [qid, e] of Object.entries(r.entities ?? {})) {
      if (!e.claims) continue;
      out.set(qid, { facts: factsFromEntity(qid, e), enwiki: e.sitelinks?.enwiki?.title });
    }
  }
  return out;
}

/** English categories for English titles; titles whose list is incomplete are left out. */
async function englishCategories(titles: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (titles.length === 0) return out;
  try {
    const info = await lookupTitles('en.wikipedia', titles);
    for (const [t, i] of info) if (i.categories) out.set(t, i.categories);
  } catch {
    /* unknown -> treated as missing */
  }
  return out;
}

/**
 * Classify pages. Pages that fail any step are hidden (never shown unclassified).
 * Returns verdicts keyed by `${project}|${title}`.
 */
export async function classifyPages(pages: PageRef[], now = new Date()): Promise<Map<string, PageVerdict>> {
  const verdicts = new Map<string, PageVerdict>();
  const key = (p: PageRef) => `${p.project}|${p.title}`;
  const cache = await readJson<Record<string, CacheEntry>>(paths.wikidataCache, {});

  // 1. Titles -> QIDs and local categories, per project.
  const qidOf = new Map<string, string>();
  const localCats = new Map<string, string[] | undefined>();
  const byProject = new Map<string, string[]>();
  for (const p of pages) byProject.set(p.project, [...(byProject.get(p.project) ?? []), p.title]);
  for (const [project, titles] of byProject) {
    let info: Map<string, TitleInfo>;
    let main: string;
    try {
      main = (await mainPageOf(project)).replace(/ /g, '_');
      info = await lookupTitles(project, titles.map((t) => t.replace(/_/g, ' ')));
    } catch {
      for (const t of titles) verdicts.set(key({ project, title: t }), { ok: false, reason: 'lookup-failed' });
      continue;
    }
    for (const t of titles) {
      const k = key({ project, title: t });
      const i = info.get(t.replace(/_/g, ' '));
      if (t.replace(/ /g, '_') === main) verdicts.set(k, { ok: false, reason: 'main-page' });
      else if (sensitiveTitle(t)) verdicts.set(k, { ok: false, reason: 'sensitive-title' });
      else if (adultOrGambling(t)) verdicts.set(k, { ok: false, reason: 'adult-or-gambling' });
      else if ([...t.replace(/_/g, ' ')].length <= 1) verdicts.set(k, { ok: false, reason: 'single-character' });
      else if (!i) verdicts.set(k, { ok: false, reason: 'lookup-failed' });
      else if (i.ns !== 0) verdicts.set(k, { ok: false, reason: 'not-an-article' });
      else if (i.disambiguation) verdicts.set(k, { ok: false, reason: 'disambiguation' });
      else if (!i.qid) verdicts.set(k, { ok: false, reason: 'no-wikidata-item' });
      else if (i.qid === 'Q52') verdicts.set(k, { ok: false, reason: 'self-reference' }); // Wikipedia itself
      else {
        qidOf.set(k, i.qid);
        localCats.set(k, i.categories);
      }
    }
  }

  // 2. QIDs -> facts. Fresh for anything not cached, stale, or human.
  const fresh = (e: CacheEntry | undefined) =>
    e && !e.facts.p31.includes(HUMAN) && now.getTime() - Date.parse(e.checkedAt) < CACHE_DAYS * 86_400_000;
  const need = [...new Set(qidOf.values())].filter((q) => !fresh(cache[q]));
  const known = new Map<string, { facts: EntityFacts; enwiki?: string }>();
  for (const q of qidOf.values()) if (fresh(cache[q])) known.set(q, cache[q]);
  try {
    for (const [q, v] of await fetchEntities(need)) {
      known.set(q, v);
      cache[q] = { ...v, checkedAt: now.toISOString() };
    }
  } catch {
    /* every unfetched QID ends up hidden below */
  }

  // 3. English categories for every page that has an English article.
  const enTitles = [...new Set([...known.values()].map((v) => v.enwiki).filter((x): x is string => !!x))];
  const enCats = await englishCategories(enTitles);

  // 4. Verdicts.
  for (const [k, q] of qidOf) {
    const v = known.get(q);
    if (!v) {
      verdicts.set(k, { ok: false, qid: q, reason: 'lookup-failed' });
      continue;
    }
    const title = k.slice(k.indexOf('|') + 1);
    const excluded = excludedReason(v.facts.p31, v.facts.p106, v.facts.p360, v.enwiki ?? title);
    if (excluded) {
      verdicts.set(k, { ok: false, qid: q, reason: excluded });
      continue;
    }
    const local = localCats.get(k);
    const english = v.enwiki ? enCats.get(v.enwiki) : [];
    if (local === undefined || english === undefined) {
      verdicts.set(k, { ok: false, qid: q, reason: 'categories-unknown' });
      continue;
    }
    if (adultOrGambling(v.enwiki ?? '', [...local, ...english])) {
      verdicts.set(k, { ok: false, qid: q, reason: 'adult-or-gambling' });
      continue;
    }
    const isEnglish = k.startsWith('en.wikipedia|');
    const personCats = v.enwiki ? english : isEnglish ? local : undefined;
    const sensitive = sensitiveReason(v.facts, personCats, now);
    verdicts.set(k, sensitive ? { ok: false, qid: q, reason: sensitive } : { ok: true, qid: q, sport: isSport(v.facts) });
  }

  // Keep only non-human entries in the cache file.
  for (const [q, e] of Object.entries(cache)) if (e.facts.p31.includes(HUMAN)) delete cache[q];
  await writeJson(paths.wikidataCache, cache);
  return verdicts;
}
