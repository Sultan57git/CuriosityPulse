// Tomorrow's post plan (owner decision 2026-12-14):
// - Every evening (ready by 21:00 Dhaka at the latest) the admin gets up to 8 candidate posts for the next day.
// - The admin picks 4 (first month), at least 2 of them with a photo; nothing is posted without approval.
// - Times move 1–10 minutes a day inside four Dhaka windows (src/schedule.ts).
// Usage: node src/plan.ts <YYYY-MM-DD Dhaka date> <issue-body.md>

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { envNumber } from './config.ts';
import { photoFor } from './lib/photos.ts';
import { paths, readJson, writeJson } from './lib/store.ts';
import type { Draft, Photo } from './lib/types.ts';
import { addDays, hhmm, nextTimes } from './schedule.ts';

export const MAX_CANDIDATES = 8;
export const POSTS_PER_DAY = envNumber('POSTS_PER_DAY', 4); // first month: 4 a day
export const MIN_PHOTO_POSTS = envNumber('MIN_PHOTO_POSTS', 2);
const LETTERS = 'ABCDEFGH';

/** How widely a topic interests people (higher first). Reviewed by the owner over time. */
export const TOPIC_WEIGHT: Record<string, number> = {
  reading: 10, searching: 9, sport: 9, space: 9, health: 8, research: 7, tech: 7, earth: 7, history: 7,
  climate: 6, eu: 6, safety: 6, learn: 6, books: 5, economy: 5, travel: 5, community: 4, civic: 3, dev: 3,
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
  approved?: { id: string; slot: number; at: string; status: string; postId?: string; error?: string }[];
  approvedAt?: string;
}

/** Rank drafts: topic weight, +2 with a photo, -4 if the same topic went out yesterday. */
export function rank(drafts: Draft[], hasPhoto: (d: Draft) => boolean, yesterdayTypes: Set<string>): Draft[] {
  const score = (d: Draft) => (TOPIC_WEIGHT[d.type] ?? 4) + (hasPhoto(d) ? 2 : 0) - (yesterdayTypes.has(d.type) ? 4 : 0);
  return [...drafts].sort((a, b) => score(b) - score(a));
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
  return photo ? `${d.text}\n📷 ${photoOf ? `${photoOf}. ` : ''}${photo.credit}` : d.text;
}

export function issueBody(plan: Plan): string {
  const [y, m, d] = plan.date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const photos = plan.candidates.filter((c) => c.photo).length;
  const lines = [
    `<!-- plan:${plan.date} -->`,
    `## Posts for ${day} (Dhaka time)`,
    '',
    `**Pick ${plan.postsPerDay}**, at least ${Math.min(plan.minPhotoPosts, photos)} with 📷: tick the boxes, then press **Close issue**.`,
    `Nothing is posted without your approval. Please approve before **${plan.times[0] ? subtract(plan.times[0], 30) : '03:30'} Dhaka**.`,
    '',
    '| Post | Time (Dhaka) |',
    '|---|---|',
    ...plan.times.map((t, i) => `| ${i + 1} | ${t} |`),
    '',
    'Ticked posts go out in the order shown here.',
    '',
    '### Candidates',
    '',
  ];
  for (const c of plan.candidates) {
    lines.push(`- [ ] **${c.id}** ${c.photo ? '📷' : '📝'} ${c.title}`);
    lines.push('');
    lines.push('<details><summary>Show the full post</summary>');
    lines.push('');
    if (c.photo) lines.push(`<img src="${c.photo.url}" width="360" alt="">`, '');
    lines.push('```text', c.text, '```', '</details>', '');
  }
  return lines.join('\n');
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
    const yesterday = new Set((prev?.approved ?? []).map((a) => prev!.candidates.find((c) => c.id === a.id)?.type).filter((x): x is string => !!x));

    // Look up photos for the most interesting drafts first (bounded number of API calls).
    const photos = new Map<string, { photo: Photo; title: string }>();
    for (const d of rank(drafts, () => false, yesterday).slice(0, 14)) {
      const hit = await photoFor(d.items ?? []);
      if (hit) photos.set(d.id, { photo: hit.photo, title: hit.item.title });
    }
    const hasPhoto = (d: Draft) => photos.has(d.id);
    const chosen = choose(rank(drafts, hasPhoto, yesterday), hasPhoto, Math.max(MIN_PHOTO_POSTS * 2, 4));
    plan = {
      date,
      createdAt: new Date().toISOString(),
      postsPerDay: POSTS_PER_DAY,
      minPhotoPosts: MIN_PHOTO_POSTS,
      times: nextTimes(prev?.times.map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))), Math.random, POSTS_PER_DAY).map(hhmm),
      candidates: chosen.map((d, i) => {
        const p = photos.get(d.id);
        const t = p ? p.title.replace(/^(Art of the day|Picture of the day|Earth from space|\d{3,4}):\s*/, '') : '';
        const photoOf = p ? (t.length > 80 ? t.slice(0, 77).replace(/\s+\S*$/, '') + '…' : t) : undefined;
        return { id: LETTERS[i], draftId: d.id, type: d.type, title: d.title, text: caption(d, p?.photo, photoOf), link: d.link, topics: d.topics, photo: p?.photo, photoOf };
      }),
    };
    if (plan.candidates.length < plan.postsPerDay) throw new Error(`only ${plan.candidates.length} drafts available; need ${plan.postsPerDay}`);
    await writeJson(paths.plan(date), plan);
  }
  await mkdir(dirname(bodyPath), { recursive: true });
  await writeFile(bodyPath, issueBody(plan), 'utf8');
  console.log(`plan for ${date}: ${plan.candidates.map((c) => `${c.id}=${c.type}${c.photo ? '📷' : ''}`).join(' ')} · times ${plan.times.join(', ')}`);
}

if (import.meta.main) await main();
