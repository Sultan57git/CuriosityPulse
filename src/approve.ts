// Runs when the admin closes a "daily-posts" issue: reads the ticked candidates, checks the rules
// (exactly N posts, at least 2 with a photo), then schedules them on Facebook at the planned Dhaka
// times, or, while auto-posting is off, writes the exact steps for scheduling them by hand.
// Usage: ISSUE_BODY=… node src/approve.ts <comment.md>   Exit code 2 = not approved (issue is reopened).

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { envFlag } from './config.ts';
import { schedulePost } from './lib/facebook.ts';
import { paths, readJson, writeJson } from './lib/store.ts';
import type { Plan } from './plan.ts';
import { dhakaToUtc, fromHhmm } from './schedule.ts';

const MIN_LEAD_MS = 15 * 60_000; // Facebook needs at least 10 minutes; keep a margin

export function picked(body: string): string[] {
  return [...body.matchAll(/^- \[[xX]\] \*\*([A-H])\*\*/gm)].map((m) => m[1]);
}

export function validate(plan: Plan, ids: string[]): string | null {
  const photosAvailable = plan.candidates.filter((c) => c.photo).length;
  const needPhotos = Math.min(plan.minPhotoPosts, photosAvailable);
  const chosen = plan.candidates.filter((c) => ids.includes(c.id));
  if (chosen.length !== plan.postsPerDay) return `Please tick exactly ${plan.postsPerDay} posts (you ticked ${chosen.length}).`;
  const withPhoto = chosen.filter((c) => c.photo).length;
  if (withPhoto < needPhotos) return `Please pick at least ${needPhotos} posts with 📷 (you picked ${withPhoto}).`;
  return null;
}

async function main() {
  const out = process.argv[2] ?? 'out/comment.md';
  const body = process.env.ISSUE_BODY ?? '';
  const date = body.match(/<!-- plan:(\d{4}-\d{2}-\d{2}) -->/)?.[1];
  const say = async (text: string, code = 0) => {
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, text, 'utf8');
    console.log(text);
    process.exitCode = code;
  };
  if (!date) return say('This issue has no plan marker, so nothing was scheduled.', 2);
  const plan = await readJson<Plan | null>(paths.plan(date), null);
  if (!plan) return say(`No plan file was found for ${date}, so nothing was scheduled.`, 2);
  if (plan.approvedAt) return say(`Posts for ${date} were already approved at ${plan.approvedAt}. Nothing changed.`);

  const ids = picked(body);
  const problem = validate(plan, ids);
  if (problem) return say(`⚠️ Not approved yet. ${problem}\n\nI reopened the issue: fix the ticks and close it again.`, 2);

  const now = Date.now();
  const auto = envFlag('SOCIAL_POSTING_ENABLED', false) && !!process.env.META_PAGE_TOKEN;
  const chosen = plan.candidates.filter((c) => ids.includes(c.id));
  plan.approved = [];
  const lines: string[] = [];
  for (const [slot, c] of chosen.entries()) {
    const at = dhakaToUtc(date, fromHhmm(plan.times[slot]));
    const entry: NonNullable<Plan['approved']>[number] = { id: c.id, slot: slot + 1, at: at.toISOString(), status: 'manual' };
    if (at.getTime() - now < MIN_LEAD_MS) {
      entry.status = 'missed';
    } else if (auto) {
      try {
        entry.postId = await schedulePost({ text: c.text, link: c.photo ? undefined : c.link, photoUrl: c.photo?.url, at });
        entry.status = 'scheduled';
      } catch (e) {
        entry.status = 'failed';
        entry.error = e instanceof Error ? e.message : String(e);
      }
    }
    plan.approved.push(entry);
    const state = { scheduled: '✅ scheduled on Facebook', manual: '🕒 schedule it by hand (below)', missed: '⏰ time already passed: post now by hand or skip', failed: `❌ Facebook refused: ${entry.error}` }[entry.status];
    lines.push(`| ${slot + 1} | ${plan.times[slot]} | ${c.id} ${c.photo ? '📷' : '📝'} ${c.title} | ${state} |`);
  }
  plan.approvedAt = new Date(now).toISOString();
  await writeJson(paths.plan(date), plan);

  // Record approved posts for the 7-day no-repeat rule.
  const log = await readJson<{ posts: { draftId: string; postId: string; at: string; topics: string[]; text: string; link: string }[] }>(paths.social, { posts: [] });
  for (const a of plan.approved) {
    const c = plan.candidates.find((x) => x.id === a.id)!;
    log.posts.unshift({ draftId: c.draftId, postId: a.postId ?? '', at: a.at, topics: c.topics, text: c.text, link: c.link });
  }
  log.posts = log.posts.slice(0, 500);
  await writeJson(paths.social, log);

  const manual = chosen.filter((_, i) => plan.approved![i].status !== 'scheduled');
  const parts = [`✅ Approved ${chosen.length} posts for ${date} (Dhaka time).`, '', '| # | Time | Post | State |', '|---|---|---|---|', ...lines];
  if (manual.length) {
    parts.push('', '### Schedule by hand in Meta Business Suite', 'Planner → Create post → paste the text → add the photo (if any) → Schedule → set the date and Dhaka time above.', '');
    for (const c of manual) {
      const slot = chosen.indexOf(c);
      parts.push(`**Post ${slot + 1} at ${plan.times[slot]}**${c.photo ? ` · photo: [download](${c.photo.url}) (licence: ${c.photo.page ?? 'see credit'})` : ''}`, '', '```text', c.text, '```', '');
    }
  }
  return say(parts.join('\n'));
}

if (import.meta.main) await main();
