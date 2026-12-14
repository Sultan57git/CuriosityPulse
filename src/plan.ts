// Tomorrow's post plan (owner decision 2026-12-14):
// - Every evening (ready by 21:00 Dhaka at the latest) the admin gets up to 8 candidate posts for the next day.
// - The admin picks 4 (first month), at least 2 of them with a photo; nothing is posted without approval.
// - Times move 1–10 minutes a day inside four Dhaka windows (src/schedule.ts).
// Usage: node src/plan.ts <YYYY-MM-DD Dhaka date> <issue-body.md>

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CARDS_URL, SITE_URL, envNumber } from './config.ts';
import { CARD_CREDIT, KIND, cardFile, renderCard } from './cards.ts';
import { fetchApproval } from './lib/approvals.ts';
import { photoFor } from './lib/photos.ts';
import { makeStory } from './story.ts';
import { paths, readJson, writeJson } from './lib/store.ts';
import type { Draft, Item, Photo } from './lib/types.ts';
import { addDays, hhmm, nextTimes } from './schedule.ts';

export const MAX_CANDIDATES = 8;
export const POSTS_PER_DAY = envNumber('POSTS_PER_DAY', 4); // first month: 4 a day
export const MIN_PHOTO_POSTS = envNumber('MIN_PHOTO_POSTS', 2);
const LETTERS = 'ABCDEFGH';

/**
 * How much a topic fits the page (higher first; 0 = never offered). Owner decision 2026-12-14: the most
 * trending tech page. Tech first, then what everyone is talking about, then big events now and then.
 * Based on two independent research reviews (Meta originality rules, Pew, Reuters, Google Year in Search).
 */
// Owner decision 2026-12-14 (later the same day): TechUpdate Daily is tech and AI only. Every other topic
// is still collected for the private site but never offered as a post (weight 0 or missing).
export const TOPIC_WEIGHT: Record<string, number> = {
  ai: 10, launches: 10, github: 9, hn: 9, security: 8, packages: 6, dev: 6,
};

export interface Candidate {
  id: string; // A–H
  draftId: string;
  type: string;
  title: string;
  /** Post text (photo posts end with the photo credit). */
  text: string;
  link: string;
  topics: string[];
  photo?: Photo;
  photoOf?: string;
}

export interface Plan {
  date: string; // Dhaka date the posts go out
  createdAt: string;
  postsPerDay: number;
  minPhotoPosts: number;
  times: string[]; // Dhaka HH:MM per slot
  candidates: Candidate[];
}

/** Rank drafts: topic weight, +2 with a photo, +3 when a real story was found, -4 if the same topic went out yesterday. */
export function rank(drafts: Draft[], hasPhoto: (d: Draft) => boolean, yesterdayTypes: Set<string>, told: (d: Draft) => boolean = () => false): Draft[] {
  const score = (d: Draft) => (TOPIC_WEIGHT[d.type] ?? 0) + (hasPhoto(d) ? 2 : 0) + (told(d) ? 3 : 0) - (yesterdayTypes.has(d.type) ? 4 : 0);
  return drafts.filter((d) => (TOPIC_WEIGHT[d.type] ?? 0) > 0).sort((a, b) => score(b) - score(a));
}

/** Pick up to 8, making sure at least `minPhotos` candidates have a photo when possible. */
export function choose(ranked: Draft[], hasPhoto: (d: Draft) => boolean, minPhotos: number, max = MAX_CANDIDATES): Draft[] {
  const chosen = ranked.slice(0, max);
  const photos = ranked.filter(hasPhoto);
  for (const p of photos) {
    if (chosen.filter(hasPhoto).length >= minPhotos) break;
    if (chosen.includes(p)) continue;
    const drop = [...chosen].reverse().find((d) => !hasPhoto(d));
    if (!drop) break;
    chosen[chosen.indexOf(drop)] = p;
  }
  return chosen;
}

export function caption(d: Draft, photo?: Photo, photoOf?: string): string {
  return photo && !photo.card ? `${d.text}\n📷 ${photoOf ? `${photoOf}. ` : ''}${photo.credit}` : d.text;
}

export function issueBody(plan: Plan): string {
  const [y, m, d] = plan.date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const photos = plan.candidates.filter((c) => c.photo).length;
  return [
    `<!-- plan:${plan.date} -->`,
    `## ${plan.candidates.length} posts are ready for ${day}`,
    '',
    `👉 **Approve them here: ${SITE_URL}/admin**`,
    `Choose ${plan.postsPerDay}, at least ${Math.min(plan.minPhotoPosts, photos)} with 📷, before **${plan.times[0] ? subtract(plan.times[0], 30) : '03:30'} Dhaka**. Nothing is posted without your approval.`,
    '',
    `Times (Dhaka): ${plan.times.map((t, i) => `${i + 1}) ${t}`).join(' · ')}`,
    '',
    ...plan.candidates.map((c) => `- **${c.id}** ${c.photo ? '📷' : '📝'} ${c.title}`),
    '',
    'This issue closes itself once the posts are approved.',
    '',
  ].join('\n');
}

function subtract(t: string, min: number): string {
  const x = Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) - min;
  return hhmm((x + 1440) % 1440);
}

async function main() {
  const [date, bodyPath] = process.argv.slice(2);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || !bodyPath) throw new Error('usage: node src/plan.ts <YYYY-MM-DD> <issue-body.md>');
  const existing = await readJson<Plan | null>(paths.plan(date), null);
  let plan: Plan;
  if (existing) {
    plan = existing; // idempotent: a second run (backup schedule) re-uses the same plan
  } else {
    const { drafts } = await readJson<{ drafts: Draft[] }>(paths.drafts, { drafts: [] });
    const prev = await readJson<Plan | null>(paths.plan(addDays(date, -1)), null);
    const approvedYesterday = await fetchApproval(addDays(date, -1));
    const yesterday = new Set((approvedYesterday?.posts ?? []).map((a) => prev?.candidates.find((c) => c.id === a.id)?.type).filter((x): x is string => !!x));

    // Look up photos and stories for the most interesting drafts first (bounded number of API calls).
    // Each post tells one story (src/story.ts): the photo's item when there is a photo.
    const photos = new Map<string, { photo: Photo; title: string }>();
    const stories = new Map<string, { text: string; told: boolean; lead: Item; summary?: string }>();
    const pool = rank(drafts, () => false, yesterday).slice(0, 20); // every topic on the page, so photo posts are found
    for (const d of pool) {
      const hit = await photoFor(d.items ?? []);
      if (hit) photos.set(d.id, { photo: hit.photo, title: hit.item.title });
      const s = await makeStory(d, hit?.item);
      if (s.skip) continue; // nothing safe and explained to tell
      stories.set(d.id, { text: s.text, told: s.told, lead: s.lead, summary: s.summary });
      if (hit && s.lead !== hit.item) photos.delete(d.id); // the photo must show what the story is about
    }
    const hasPhoto = (d: Draft) => photos.has(d.id);
    const told = (d: Draft) => !!stories.get(d.id)?.told;
    const storyDrafts = pool.filter((d) => stories.has(d.id)).map((d) => ({ ...d, text: stories.get(d.id)!.text }));
    const chosen = choose(rank(storyDrafts, hasPhoto, yesterday, told), hasPhoto, Math.max(MIN_PHOTO_POSTS * 2, 4));
    plan = {
      date,
      createdAt: new Date().toISOString(),
      postsPerDay: POSTS_PER_DAY,
      minPhotoPosts: MIN_PHOTO_POSTS,
      times: nextTimes(prev?.times.map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))), Math.random, POSTS_PER_DAY).map(hhmm),
      candidates: chosen.map((d, i) => {
        const p = photos.get(d.id);
        const t = p ? p.title.replace(/^(Art of the day|Wikimedia picture|Earth from space|\d{3,4}):\s*/, '') : '';
        const photoOf = p ? (t.length > 80 ? t.slice(0, 77).replace(/\s+\S*$/, '') + '…' : t) : undefined;
        return { id: LETTERS[i], draftId: d.id, type: d.type, title: d.title, text: caption(d, p?.photo, photoOf), link: d.link, topics: d.topics, photo: p?.photo, photoOf };
      }),
    };
    // Tech stories rarely have a free photo: give every candidate without one our own image card.
    for (const c of plan.candidates) {
      if (c.photo) continue;
      const d = chosen.find((x) => x.id === c.draftId)!;
      const st = stories.get(d.id);
      const lead = st?.lead ?? d.items?.[0];
      if (!lead) continue;
      const ok = await renderCard({
        kind: KIND[c.type] ?? 'Tech',
        headline: lead.title,
        sub: st?.summary,
        also: (d.items ?? []).filter((i) => i !== lead).slice(0, 2).map((i) => i.title.replace(/^Security alert:\s*/i, '')),
        stat: lead.detail?.split(' · ')[0],
        source: (d.credit ?? '').split('\n')[0].replace(/^Data( source)?:\s*/i, '').split(' · ')[0] || 'public data',
      }, cardFile(date, c.id));
      if (ok) c.photo = { url: `${CARDS_URL}/${date}-${c.id}.png`, credit: CARD_CREDIT, card: true, width: 1080, height: 1350 };
    }
    if (plan.candidates.length < plan.postsPerDay) throw new Error(`only ${plan.candidates.length} drafts available; need ${plan.postsPerDay}`);
    await writeJson(paths.plan(date), plan);
  }
  await mkdir(dirname(bodyPath), { recursive: true });
  await writeFile(bodyPath, issueBody(plan), 'utf8');
  console.log(`plan for ${date}: ${plan.candidates.map((c) => `${c.id}=${c.type}${c.photo ? '📷' : ''}`).join(' ')} · times ${plan.times.join(', ')}`);
}

if (import.meta.main) await main();
