// Worldwide sources (no country dimension). Titles, counts and links only.

import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { num } from '../lib/format.ts';
import { getJson, getText } from '../lib/http.ts';
import { daysAgo, isoDate } from '../lib/store.ts';
import { adultOrGambling } from '../lib/filter/sensitive.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const UNSAFE_TECH = /uncensored|abliterat|nsfw|jailbreak|\bcrack|keygen|\bwarez|\bhentai|\bnude|undress|deepnude|onlyfans|csam|child abuse/i;

/** Hide adult, gambling, piracy and "uncensored" projects from tech lists. */
export function safeTech(text: string): boolean {
  return !UNSAFE_TECH.test(text) && !adultOrGambling(text);
}

// ---------- arXiv (metadata CC0; one request every 3 s; not endorsed by arXiv) ----------

export function parseArxiv(xml: string): Item[] {
  const parsed = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@' }).parse(xml);
  const raw = parsed?.feed?.entry;
  const entries: unknown[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const Entry = z.object({ id: z.string(), title: z.string(), published: z.string() });
  return entries.flatMap((e) => {
    const r = Entry.safeParse(e);
    if (!r.success) return [];
    const published = r.data.published.slice(0, 10);
    if (Date.parse(published) > Date.now() + 86_400_000) return []; // future-dated: skip
    return [
      {
        title: r.data.title.replace(/\s+/g, ' ').trim(),
        url: r.data.id.replace('http://', 'https://').replace(/v\d+$/, ''),
        detail: `submitted ${published}`,
      },
    ];
  });
}

export async function arxiv(cat: { id: string; name: string }, now = new Date()): Promise<SourceResult> {
  const q = cat.id.includes('.') ? `cat:${cat.id}` : `cat:${cat.id}*`;
  const xml = await getText(
    `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(q)}&sortBy=submittedDate&sortOrder=descending&max_results=${TOP_N}`,
    { timeoutMs: 90_000, retries: 2 },
  );
  return {
    key: `arxiv:${cat.id}`,
    source: 'arXiv',
    label: `New on arXiv: ${cat.name}`,
    scope: 'worldwide',
    status: 'ok',
    fetchedAt: now.toISOString(),
    credit: 'arXiv metadata (CC0)',
    creditUrl: 'https://arxiv.org/',
    sourceUrl: `https://arxiv.org/list/${cat.id}/new`,
    items: parseArxiv(xml),
  };
}

// ---------- GitHub (repository names and links only; one token) ----------

export async function githubRising(now = new Date()): Promise<SourceResult> {
  const since = isoDate(daysAgo(7, now));
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const Resp = z.object({
    items: z.array(
      z.object({ full_name: z.string(), html_url: z.string(), stargazers_count: z.number(), description: z.string().nullable(), language: z.string().nullable().optional(), license: z.object({ spdx_id: z.string().nullable().optional() }).nullable().optional(), created_at: z.string().optional(), topics: z.array(z.string()).optional() }),
    ),
  });
  const data = Resp.parse(
    await getJson(`https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=${TOP_N}`, { headers }),
  );
  return {
    key: 'github:rising',
    source: 'GitHub',
    label: 'Rising on GitHub (new this week)',
    scope: 'worldwide',
    status: 'ok',
    fetchedAt: now.toISOString(),
    credit: 'Data: GitHub',
    creditUrl: 'https://github.com/',
    sourceUrl: `https://github.com/search?q=created%3A%3E${since}&s=stars&type=repositories`,
    items: data.items.filter((r) => safeTech(`${r.full_name} ${r.description ?? ''}`)).map((r) => ({
      title: r.full_name,
      url: r.html_url,
      detail: `${num(r.stargazers_count)} stars` + (r.description ? ` · ${r.description.slice(0, 100)}` : ''),
      value: r.stargazers_count,
      summary: r.description ? `${r.full_name.split('/')[1]}: ${r.description.trim().replace(/\.?$/, '.')}` : undefined,
      facts: { stars: String(r.stargazers_count), description: r.description ?? '', language: r.language ?? '', license: r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id : '', created: r.created_at ?? '', topics: (r.topics ?? []).join(',') },
    })),
  };
}

// ---------- Hacker News (titles and links only) ----------

export async function hackerNews(now = new Date()): Promise<SourceResult> {
  const ids = z.array(z.number()).parse(await getJson('https://hacker-news.firebaseio.com/v0/topstories.json'));
  const Story = z.object({ id: z.number(), title: z.string(), score: z.number().optional(), url: z.string().optional(), type: z.string(), descendants: z.number().optional() });
  const items: Item[] = [];
  for (const id of ids.slice(0, TOP_N + 5)) {
    if (items.length >= TOP_N) break;
    const s = Story.safeParse(await getJson(`https://hacker-news.firebaseio.com/v0/item/${id}.json`));
    if (!s.success || s.data.type !== 'story' || !safeTech(s.data.title)) continue;
    items.push({
      title: s.data.title,
      url: `https://news.ycombinator.com/item?id=${s.data.id}`,
      detail: s.data.score ? `${num(s.data.score)} points` : undefined,
      value: s.data.score,
      facts: { origin: s.data.url ?? '', points: String(s.data.score ?? 0), comments: String(s.data.descendants ?? 0) },
    });
  }
  return {
    key: 'hackernews:top',
    source: 'Hacker News',
    label: 'Top on Hacker News',
    scope: 'worldwide',
    status: 'ok',
    fetchedAt: now.toISOString(),
    credit: 'Data: Hacker News',
    creditUrl: 'https://news.ycombinator.com/',
    sourceUrl: 'https://news.ycombinator.com/',
    items,
  };
}

/** Show HN: new projects people built, ranked by Hacker News readers (added 2026-12-14, tech page). */
export async function showHN(now = new Date()): Promise<SourceResult> {
  const ids = z.array(z.number()).parse(await getJson('https://hacker-news.firebaseio.com/v0/showstories.json'));
  const Story = z.object({ id: z.number(), title: z.string(), score: z.number().optional(), type: z.string(), url: z.string().optional(), descendants: z.number().optional() });
  const items: Item[] = [];
  for (const id of ids.slice(0, TOP_N + 5)) {
    if (items.length >= TOP_N) break;
    const s = Story.safeParse(await getJson(`https://hacker-news.firebaseio.com/v0/item/${id}.json`));
    if (!s.success || !safeTech(s.data.title)) continue;
    const title = s.data.title.replace(/^Show HN:\s*/i, '');
    items.push({ title, url: `https://news.ycombinator.com/item?id=${s.data.id}`, detail: s.data.score ? `${num(s.data.score)} points on Show HN` : 'Show HN', value: s.data.score,
      facts: { origin: s.data.url ?? '', points: String(s.data.score ?? 0), comments: String(s.data.descendants ?? 0) } });
  }
  items.sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  return {
    key: 'tech:showhn', source: 'Hacker News', label: 'Show HN: new projects people built', scope: 'worldwide', status: 'ok', fetchedAt: now.toISOString(),
    credit: 'Data: Hacker News', creditUrl: 'https://news.ycombinator.com/', sourceUrl: 'https://news.ycombinator.com/show', items,
  };
}

// ---------- Hugging Face (names, likes and links only; NSFW filtered) ----------

/** Hugging Face task tags in plain words. */
const TASK: Record<string, string> = {
  'text-generation': 'writing and chatting', 'image-text-to-text': 'understanding images and text', 'text-to-image': 'creating images from text',
  'text-to-video': 'creating videos from text', 'image-to-video': 'turning images into video', 'text-to-speech': 'turning text into speech',
  'automatic-speech-recognition': 'turning speech into text', 'feature-extraction': 'search and embeddings', 'sentence-similarity': 'search and embeddings',
  'any-to-any': 'text, images and audio', 'image-to-image': 'editing images', 'text-to-audio': 'creating audio and music', 'translation': 'translation',
};

export async function huggingFace(now = new Date()): Promise<SourceResult> {
  const headers: Record<string, string> = {};
  if (process.env.HF_TOKEN) headers.Authorization = `Bearer ${process.env.HF_TOKEN}`;
  const Model = z.object({ id: z.string(), likes: z.number().optional(), downloads: z.number().optional(), tags: z.array(z.string()).optional(), pipeline_tag: z.string().optional() });
  const list = z.array(Model).parse(await getJson('https://huggingface.co/api/models?sort=trendingScore&limit=30', { headers }));
  const items = list
    .filter((m) => !(m.tags ?? []).includes('not-for-all-audiences') && safeTech(m.id))
    .slice(0, TOP_N)
    .map((m) => ({
      title: m.id,
      url: `https://huggingface.co/${m.id}`,
      detail: [m.likes !== undefined ? `${num(m.likes)} likes` : '', m.downloads !== undefined ? `${num(m.downloads)} downloads` : '']
        .filter(Boolean)
        .join(' · '),
      value: m.likes,
      // A plain description from the model's own Hugging Face data (its task and who published it).
      summary: m.pipeline_tag
        ? `${m.id.split('/')[1]} is an AI model for ${TASK[m.pipeline_tag] ?? m.pipeline_tag.replace(/-/g, ' ')}, published by ${m.id.split('/')[0]} on Hugging Face${m.likes !== undefined ? `, where ${num(m.likes)} people have liked it` : ''}.`
        : undefined,
    }));
  return {
    key: 'huggingface:models',
    source: 'Hugging Face',
    label: 'Trending AI models on Hugging Face',
    scope: 'worldwide',
    status: 'ok',
    fetchedAt: now.toISOString(),
    credit: 'Data: Hugging Face',
    creditUrl: 'https://huggingface.co/',
    sourceUrl: 'https://huggingface.co/models?sort=trending',
    items,
  };
}
