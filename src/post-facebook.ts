// Automatic posting to our own Facebook Page through Meta's Graph API.
// Off unless SOCIAL_POSTING_ENABLED=true and the Page ID and token are set.
// One post per run, at least 1 hour apart, one post per topic per day (18 topics).
// On any error: record it and stop. Never retry in a loop.

import { envFlag } from './config.ts';
import { paths, readJson, writeJson } from './lib/store.ts';
import type { Draft } from './lib/types.ts';

export interface SocialLog {
  posts: { draftId: string; postId: string; at: string; topics: string[]; text: string; link: string }[];
  lastError?: { at: string; message: string };
}

const NO_REPEAT_DAYS = 7;
const MIN_GAP_HOURS = 1;
const MAX_PER_DAY = 18; // one post per topic per day (18 topics)

/** Pick the next draft: not posted yet, no topic posted in the last 7 days, rotating types. */
export function pickNext(drafts: Draft[], log: SocialLog, now: Date): Draft | null {
  const last = log.posts[0];
  if (last && now.getTime() - Date.parse(last.at) < MIN_GAP_HOURS * 3_600_000) return null;
  const today = now.toISOString().slice(0, 10);
  if (log.posts.filter((p) => p.at.startsWith(today)).length >= MAX_PER_DAY) return null;

  const posted = new Set(log.posts.map((p) => p.draftId));
  const recent = new Set(
    log.posts.filter((p) => now.getTime() - Date.parse(p.at) < NO_REPEAT_DAYS * 86_400_000).flatMap((p) => p.topics),
  );
  const lastFamily = last?.draftId.split(':')[1];
  const candidates = drafts.filter((d) => !posted.has(d.id) && !d.topics.some((t) => recent.has(t)));
  return candidates.find((d) => d.type.split(':')[0] !== lastFamily) ?? candidates[0] ?? null;
}

async function main() {
  if (!envFlag('SOCIAL_POSTING_ENABLED', false)) {
    console.log('Social posting is off (SOCIAL_POSTING_ENABLED is not true).');
    return;
  }
  const pageId = process.env.META_PAGE_ID;
  const token = process.env.META_PAGE_TOKEN;
  const version = process.env.META_GRAPH_VERSION;
  if (!pageId || !token || !version) {
    console.log('META_PAGE_ID, META_PAGE_TOKEN and META_GRAPH_VERSION must all be set.');
    return;
  }

  const log = await readJson<SocialLog>(paths.social, { posts: [] });
  if (log.lastError) {
    // Stopped after an error (one failure email was already sent). A person clears
    // lastError in data/social_posts.json after fixing the token or the cause.
    console.log(`Posting is paused after an error at ${log.lastError.at}: ${log.lastError.message}`);
    return;
  }
  const { drafts } = await readJson<{ drafts: Draft[] }>(paths.drafts, { drafts: [] });
  const now = new Date();
  const next = pickNext(drafts, log, now);
  if (!next) {
    console.log('Nothing to post right now.');
    return;
  }

  const body = new URLSearchParams({ message: next.text, link: next.link, access_token: token });
  const res = await fetch(`https://graph.facebook.com/${version}/${pageId}/feed`, { method: 'POST', body, signal: AbortSignal.timeout(30_000) });
  const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!res.ok || !json.id) {
    log.lastError = { at: now.toISOString(), message: json.error?.message ?? `HTTP ${res.status}` };
    await writeJson(paths.social, log);
    console.error(`Facebook rejected the post: ${log.lastError.message}`);
    process.exitCode = 1; // the workflow failure emails the repo owner once
    return;
  }
  log.posts.unshift({ draftId: next.id, postId: json.id, at: now.toISOString(), topics: next.topics, text: next.text, link: next.link });
  delete log.lastError;
  await writeJson(paths.social, log);
  console.log(`Posted ${next.id} as ${json.id}`);
}

if (import.meta.main) await main();
