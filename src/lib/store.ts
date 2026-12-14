import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DATA_DIR } from '../config.ts';

export async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

export async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

export async function writeText(path: string, value: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, value, 'utf8');
}

export const paths = {
  latest: join(DATA_DIR, 'latest.json'),
  runs: join(DATA_DIR, 'runs.json'),
  drafts: join(DATA_DIR, 'drafts.json'),
  social: join(DATA_DIR, 'social_posts.json'),
  takedowns: join(DATA_DIR, 'takedowns.json'),
  wikidataCache: join(DATA_DIR, 'cache', 'wikidata.json'),
  snapshot: (date: string) => join(DATA_DIR, 'snapshots', `${date}.json`),
  plan: (date: string) => join(DATA_DIR, 'plans', `${date}.json`),
};

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function daysAgo(n: number, from = new Date()): Date {
  return new Date(from.getTime() - n * 86_400_000);
}
