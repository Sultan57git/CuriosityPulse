// Developers and learners: Lobsters (curated tech links), Stack Overflow's top questions this week
// (CC BY-SA), and trending Hugging Face datasets and demo apps (Spaces).

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { num } from '../lib/format.ts';
import { getJson } from '../lib/http.ts';
import type { SourceResult } from '../lib/types.ts';
import { safeTech } from './worldwide.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

const unescape = (s: string) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export async function lobsters(now = new Date()): Promise<SourceResult> {
  const r = z.array(z.object({ title: z.string(), score: z.number(), comments_url: z.string(), tags: z.array(z.string()).optional() }))
    .parse(await getJson('https://lobste.rs/hottest.json'));
  return {
    ...base('dev:lobsters', 'Lobsters', 'Hottest on Lobsters (tech links picked by developers)', 'Data: Lobsters', 'https://lobste.rs/about', 'https://lobste.rs/', now),
    items: r.filter((x) => safeTech(x.title)).slice(0, TOP_N).map((x) => ({
      title: x.title, url: x.comments_url, detail: `${num(x.score)} points${x.tags?.length ? ` · ${x.tags.join(', ')}` : ''}`, value: x.score,
    })),
  };
}

export async function stackOverflow(now = new Date()): Promise<SourceResult> {
  const from = Math.floor(now.getTime() / 1000) - 7 * 86_400;
  const r = z.object({ items: z.array(z.object({ title: z.string(), link: z.string(), score: z.number(), tags: z.array(z.string()), is_answered: z.boolean() })) })
    .parse(await getJson(`https://api.stackexchange.com/2.3/questions?order=desc&sort=votes&site=stackoverflow&pagesize=${TOP_N * 2}&fromdate=${from}`));
  return {
    ...base('dev:stackoverflow', 'Stack Overflow', 'Top programming questions this week', 'Data: Stack Overflow (CC BY-SA)', 'https://stackoverflow.com/legal/terms-of-service/public', 'https://stackoverflow.com/questions?tab=Votes', now),
    items: r.items.filter((x) => x.is_answered && safeTech(x.title)).slice(0, TOP_N).map((x) => ({
      title: unescape(x.title), url: x.link, detail: `${num(x.score)} votes · ${x.tags.slice(0, 3).join(', ')}`, value: x.score,
    })),
  };
}

const HfRepo = z.array(z.object({ id: z.string(), likes: z.number().optional(), trendingScore: z.number().optional() }));
const hfHeaders = () => (process.env.HF_TOKEN ? { Authorization: `Bearer ${process.env.HF_TOKEN}` } : undefined);

export async function hfDatasets(now = new Date()): Promise<SourceResult> {
  const r = HfRepo.parse(await getJson(`https://huggingface.co/api/datasets?sort=trendingScore&limit=${TOP_N * 2}`, { headers: hfHeaders() }));
  return {
    ...base('dev:hf-datasets', 'Hugging Face', 'Trending open datasets on Hugging Face', 'Data: Hugging Face', 'https://huggingface.co/', 'https://huggingface.co/datasets?sort=trending', now),
    items: r.filter((x) => safeTech(x.id)).slice(0, TOP_N).map((x) => ({ title: `Dataset ${x.id}`, url: `https://huggingface.co/datasets/${x.id}`, detail: `${num(x.likes ?? 0)} likes`, value: x.trendingScore })),
  };
}

export async function hfSpaces(now = new Date()): Promise<SourceResult> {
  const r = HfRepo.parse(await getJson(`https://huggingface.co/api/spaces?sort=trendingScore&limit=${TOP_N * 2}`, { headers: hfHeaders() }));
  return {
    ...base('dev:hf-spaces', 'Hugging Face', 'Trending AI demo apps (Spaces)', 'Data: Hugging Face', 'https://huggingface.co/', 'https://huggingface.co/spaces', now),
    items: r.filter((x) => safeTech(x.id)).slice(0, TOP_N).map((x) => ({ title: `AI app ${x.id}`, url: `https://huggingface.co/spaces/${x.id}`, detail: `${num(x.likes ?? 0)} likes`, value: x.trendingScore })),
  };
}
