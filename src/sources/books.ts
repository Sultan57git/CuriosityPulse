// Books: Project Gutenberg's most-downloaded free books (public domain, via Gutendex)
// and Open Library trending books (🟠 non-commercial).

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { num } from '../lib/format.ts';
import { getJson } from '../lib/http.ts';
import { adultOrGambling } from '../lib/filter/sensitive.ts';
import type { SourceResult } from '../lib/types.ts';

const base = (key: string, source: string, label: string, credit: string, creditUrl: string, sourceUrl: string, now: Date) => ({
  key, source, label, scope: 'worldwide' as const, status: 'ok' as const, fetchedAt: now.toISOString(), credit, creditUrl, sourceUrl,
});

/** "Austen, Jane" -> "Jane Austen" */
export const authorName = (n: string) => n.replace(/^([^,]+),\s*(.+)$/, '$2 $1');

export async function gutenberg(now = new Date()): Promise<SourceResult> {
  const r = z.object({ results: z.array(z.object({ id: z.number(), title: z.string(), authors: z.array(z.object({ name: z.string() })), download_count: z.number(), copyright: z.boolean().nullable() })) })
    .parse(await getJson('https://gutendex.com/books/?sort=popular&languages=en', { timeoutMs: 60_000 }));
  return {
    ...base('books:gutenberg', 'Project Gutenberg', 'Most-downloaded free books (public domain)', 'Data: Project Gutenberg (via Gutendex)', 'https://www.gutenberg.org/policy/', 'https://www.gutenberg.org/browse/scores/top', now),
    items: r.results
      .filter((b) => b.copyright === false && !adultOrGambling(b.title))
      .slice(0, TOP_N * 2)
      .map((b) => ({
        title: `${b.title.split(/[;:]/)[0].trim()}${b.authors[0] ? ` by ${authorName(b.authors[0].name)}` : ''}`,
        url: `https://www.gutenberg.org/ebooks/${b.id}`,
        detail: `free to read · ${num(b.download_count)} recent downloads`,
        value: b.download_count,
      })),
  };
}

export async function openLibrary(now = new Date()): Promise<SourceResult> {
  const r = z.object({ works: z.array(z.object({ key: z.string(), title: z.string(), author_name: z.array(z.string()).optional(), first_publish_year: z.number().optional() })) })
    .parse(await getJson(`https://openlibrary.org/trending/daily.json?limit=${TOP_N * 2}`, { timeoutMs: 60_000 }));
  return {
    ...base('books:openlibrary', 'Open Library', 'Trending books on Open Library today', 'Data: Open Library (Internet Archive)', 'https://openlibrary.org/developers/api', 'https://openlibrary.org/trending/daily', now),
    items: r.works
      .filter((w) => !adultOrGambling(w.title))
      .slice(0, TOP_N)
      .map((w) => ({
        title: `${w.title}${w.author_name?.[0] ? ` by ${w.author_name[0]}` : ''}`,
        url: `https://openlibrary.org${w.key}`,
        detail: w.first_publish_year ? `first published ${w.first_publish_year}` : 'trending on Open Library',
      })),
  };
}
