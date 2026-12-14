// Tech sources beyond GitHub/HF/HN: CISA KEV (CC0), npm downloads, pypistats.

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { niceDate } from '../lib/format.ts';
import { getJson } from '../lib/http.ts';
import type { Item, SourceResult } from '../lib/types.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

// ---------- CISA Known Exploited Vulnerabilities: newest additions ----------

/** First vendor advisory URL in CISA's notes (not CISA's own directives, not NVD). */
export function advisory(notes = ''): string | null {
  return (notes.match(/https?:\/\/[^\s;]+/g) ?? []).find((u) => !/cisa\.gov|nvd\.nist\.gov/.test(u)) ?? null;
}

export async function cisaKev(now = new Date()): Promise<SourceResult> {
  const r = z
    .object({
      vulnerabilities: z.array(z.object({ cveID: z.string(), vendorProject: z.string(), product: z.string(), dateAdded: z.string(), knownRansomwareCampaignUse: z.string().optional(), shortDescription: z.string().optional(), requiredAction: z.string().optional(), notes: z.string().optional(), dueDate: z.string().optional() })),
    })
    .parse(await getJson('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', { timeoutMs: 60_000 }));
  const items = [...r.vulnerabilities]
    .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded))
    .slice(0, TOP_N)
    .map((v) => ({
      title: `Security alert: ${v.product.toLowerCase().startsWith(v.vendorProject.toLowerCase()) ? v.product : `${v.vendorProject} ${v.product}`} flaw under active attack (${v.cveID})`,
      // Link the vendor's own advisory (from CISA's notes) first; CISA's catalog entry otherwise. Never NVD alone.
      url: advisory(v.notes) ?? `https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext=${v.cveID}`,
      facts: {
        product: v.product.toLowerCase().startsWith(v.vendorProject.toLowerCase()) ? v.product : `${v.vendorProject} ${v.product}`,
        cve: v.cveID, added: v.dateAdded, ransomware: v.knownRansomwareCampaignUse === 'Known' ? 'yes' : 'no',
        cisa: `https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext=${v.cveID}`,
      },
      detail: `added ${niceDate(v.dateAdded)}${v.knownRansomwareCampaignUse === 'Known' ? ' · used by ransomware' : ''}`,
      // CISA's own words (CC0): what the flaw does and what to do.
      summary: v.shortDescription ? `${v.shortDescription.trim().replace(/\.?$/, '.')}${v.requiredAction ? ` What to do: ${v.requiredAction.trim().replace(/\.?$/, '.')}` : ''}` : undefined,
    }));
  return {
    ...base('tech:security', 'CISA', 'Software flaws under active attack', 'Data: CISA Known Exploited Vulnerabilities (CC0)', 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog', 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog', now),
    items,
  };
}

// ---------- npm: fastest-growing popular packages, last 7 days vs the 7 before ----------

export const NPM_PACKAGES = [
  'react', 'next', 'vue', 'svelte', 'astro', 'vite', 'typescript', 'tailwindcss', 'openai', 'ai', 'langchain', 'zod',
  'express', 'hono', 'drizzle-orm', 'prisma', 'playwright', 'vitest', 'eslint', 'three', 'd3', 'axios',
  '@anthropic-ai/sdk', '@modelcontextprotocol/sdk', '@google/genai', '@biomejs/biome',
];

export function growth(days: { downloads: number; day: string }[]): number | null {
  if (days.length < 14) return null;
  const sorted = [...days].sort((a, b) => a.day.localeCompare(b.day));
  const last = sorted.slice(-7).reduce((n, d) => n + d.downloads, 0);
  const prev = sorted.slice(-14, -7).reduce((n, d) => n + d.downloads, 0);
  return prev > 0 ? last / prev - 1 : null;
}

export async function npmRising(now = new Date()): Promise<SourceResult> {
  const Range = z.object({ downloads: z.array(z.object({ downloads: z.number(), day: z.string() })) });
  const unscoped = NPM_PACKAGES.filter((p) => !p.startsWith('@'));
  const scoped = NPM_PACKAGES.filter((p) => p.startsWith('@'));
  const series = new Map<string, { downloads: number; day: string }[]>();
  const bulk = z.record(z.string(), Range.nullable()).parse(await getJson(`https://api.npmjs.org/downloads/range/last-month/${unscoped.join(',')}`));
  for (const [p, r] of Object.entries(bulk)) if (r) series.set(p, r.downloads);
  for (const p of scoped) {
    const r = Range.safeParse(await getJson(`https://api.npmjs.org/downloads/range/last-month/${p}`).catch(() => null));
    if (r.success) series.set(p, r.data.downloads);
  }
  const items = [...series]
    .map(([p, d]) => ({ p, g: growth(d), week: d.slice(-7).reduce((n, x) => n + x.downloads, 0) }))
    .filter((x): x is { p: string; g: number; week: number } => x.g !== null)
    .sort((a, b) => b.g - a.g)
    .slice(0, TOP_N)
    .map((x) => ({
      title: x.p,
      url: `https://www.npmjs.com/package/${x.p}`,
      detail: `${x.g >= 0 ? '+' : ''}${Math.round(x.g * 100)}% downloads this week`,
      value: x.g,
    }));
  return { ...base('tech:npm', 'npm', 'Fastest-growing JavaScript packages this week', 'Data: npm', 'https://www.npmjs.com/', 'https://www.npmjs.com/', now), items };
}

// ---------- PyPI (pypistats): fastest-growing popular Python packages ----------

export const PYPI_PACKAGES = [
  'numpy', 'pandas', 'torch', 'transformers', 'openai', 'anthropic', 'langchain', 'fastapi', 'pydantic', 'requests',
  'scikit-learn', 'polars', 'uv', 'ruff', 'mcp', 'google-genai', 'vllm', 'huggingface-hub',
];

export async function pypiRising(now = new Date()): Promise<SourceResult> {
  const Recent = z.object({ data: z.object({ last_week: z.number(), last_month: z.number() }) });
  const rows: { p: string; g: number }[] = [];
  for (const p of PYPI_PACKAGES) {
    const r = Recent.safeParse(await getJson(`https://pypistats.org/api/packages/${p}/recent`).catch(() => null));
    if (!r.success || r.data.data.last_month === 0) continue;
    // last week against the average week of the last 30 days
    rows.push({ p, g: r.data.data.last_week / (r.data.data.last_month * (7 / 30)) - 1 });
  }
  const items = rows
    .sort((a, b) => b.g - a.g)
    .slice(0, TOP_N)
    .map((x) => ({ title: x.p, url: `https://pypi.org/project/${x.p}/`, detail: `${x.g >= 0 ? '+' : ''}${Math.round(x.g * 100)}% vs a usual week`, value: x.g }));
  return { ...base('tech:pypi', 'PyPI', 'Fastest-growing Python packages this week', 'Data: pypistats.org', 'https://pypistats.org/', 'https://pypistats.org/', now), items };
}
