// Ways to help: new citizen-science projects on Zooniverse, and beginner-friendly open-source
// tasks ("good first issue") at well-known projects. Titles and links only.

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { niceDate } from '../lib/format.ts';
import { getJson } from '../lib/http.ts';
import { adultOrGambling } from '../lib/filter/sensitive.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import type { SourceResult } from '../lib/types.ts';
import { safeTech } from './worldwide.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

export async function zooniverse(now = new Date()): Promise<SourceResult> {
  const P = z.object({ display_name: z.string(), slug: z.string(), launch_date: z.string().nullable().optional(), description: z.string().nullable().optional() });
  const r = z.object({ projects: z.array(P) }).parse(
    await getJson(`https://www.zooniverse.org/api/projects?launch_approved=true&state=live&sort=-launch_date&page_size=${TOP_N}`, {
      headers: { Accept: 'application/vnd.api+json; version=1', 'Content-Type': 'application/json' },
    }),
  );
  return {
    ...base('community:zooniverse', 'Zooniverse', 'New citizen-science projects anyone can join', 'Data: Zooniverse', 'https://www.zooniverse.org/', 'https://www.zooniverse.org/projects', now),
    items: r.projects.filter((p) => !adultOrGambling(p.display_name)).map((p) => ({
      title: `Help science online: ${p.display_name}`,
      url: `https://www.zooniverse.org/projects/${p.slug}`,
      detail: [p.description?.replace(/\s+/g, ' ').trim(), p.launch_date ? `launched ${niceDate(p.launch_date.slice(0, 10))}` : ''].filter(Boolean).join(' · '),
    })),
  };
}

/** Well-known organisations whose "good first issue" labels are curated by maintainers. */
export const FIRST_ISSUE_ORGS = ['python', 'rust-lang', 'mozilla', 'microsoft', 'google', 'nodejs', 'kubernetes', 'apache', 'facebook', 'vercel', 'pytorch', 'huggingface', 'django', 'golang', 'electron', 'freeCodeCamp', 'wikimedia', 'openstreetmap'];

export async function goodFirstIssues(now = new Date()): Promise<SourceResult> {
  const q = `label:"good first issue" is:open is:issue no:assignee created:>${isoDate(daysAgo(14, now))} ${FIRST_ISSUE_ORGS.map((o) => `org:${o}`).join(' ')}`;
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const r = z.object({ items: z.array(z.object({ title: z.string(), html_url: z.string(), repository_url: z.string(), created_at: z.string() })) }).parse(
    await getJson(`https://api.github.com/search/issues?q=${encodeURIComponent(q)}&sort=created&order=desc&per_page=${TOP_N * 2}`, { headers }),
  );
  return {
    ...base('community:first-issues', 'GitHub', 'Beginner-friendly open-source tasks', 'Data: GitHub', 'https://github.com/', 'https://github.com/topics/good-first-issue', now),
    items: r.items.filter((i) => safeTech(i.title)).slice(0, TOP_N).map((i) => ({
      title: `${i.repository_url.split('/repos/')[1]}: ${((t) => (t.length > 90 ? t.slice(0, 87).replace(/\s+\S*$/, '') + '…' : t))(i.title.replace(/\s+/g, ' ').trim())}`,
      url: i.html_url,
      detail: `good first issue · opened ${niceDate(i.created_at.slice(0, 10))}`,
    })),
  };
}
