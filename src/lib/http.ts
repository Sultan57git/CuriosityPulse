// Polite fetching: User-Agent on every request, timeouts, backoff on 429/5xx,
// one request at a time per host, and a minimum gap per host (arXiv: 3 s).

import { USER_AGENT } from '../config.ts';

const MIN_GAP_MS: Record<string, number> = {
  'export.arxiv.org': 3100,
  'wikimedia.org': 350,
  'www.wikidata.org': 350,
  'api.github.com': 1000,
  'trends.google.com': 1000,
  'huggingface.co': 500,
};
const DEFAULT_GAP_MS = 250;

const hostQueues = new Map<string, Promise<unknown>>();
const lastRequestAt = new Map<string, number>();

function gapFor(host: string): number {
  if (MIN_GAP_MS[host] !== undefined) return MIN_GAP_MS[host];
  if (host.endsWith('.wikipedia.org')) return 350;
  return DEFAULT_GAP_MS;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class HttpError extends Error {
  status: number;
  constructor(status: number, url: string) {
    super(`HTTP ${status} for ${url}`);
    this.status = status;
  }
}

export interface FetchOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  /** POST with a JSON body (used only where an API asks for it, e.g. BLS). */
  jsonBody?: unknown;
}

async function doFetch(url: string, opts: FetchOptions): Promise<Response> {
  const retries = opts.retries ?? 3;
  let attempt = 0;
  for (;;) {
    let res: Response;
    try {
      res = await fetch(url, {
        method: opts.jsonBody === undefined ? 'GET' : 'POST',
        body: opts.jsonBody === undefined ? undefined : JSON.stringify(opts.jsonBody),
        headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT, ...(opts.jsonBody === undefined ? {} : { 'Content-Type': 'application/json' }), ...opts.headers },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      });
    } catch (e) {
      // Timeouts and network errors: back off and retry, like a 5xx.
      if (attempt >= retries) throw e;
      await sleep(3000 * 2 ** attempt);
      attempt++;
      continue;
    }
    if (res.ok) return res;
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= retries) throw new HttpError(res.status, url);
    const retryAfter = Number(res.headers.get('retry-after'));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5000 * 2 ** attempt;
    await sleep(Math.min(wait, 60_000));
    attempt++;
  }
}

/** Fetch serially per host, respecting the host's minimum gap. */
export function politeFetch(url: string, opts: FetchOptions = {}): Promise<Response> {
  const host = new URL(url).host;
  const prev = hostQueues.get(host) ?? Promise.resolve();
  const run = prev
    .catch(() => undefined)
    .then(async () => {
      const wait = (lastRequestAt.get(host) ?? 0) + gapFor(host) - Date.now();
      if (wait > 0) await sleep(wait);
      try {
        return await doFetch(url, opts);
      } finally {
        lastRequestAt.set(host, Date.now());
      }
    });
  hostQueues.set(host, run);
  return run;
}

export async function getJson<T = unknown>(url: string, opts: FetchOptions = {}): Promise<T> {
  const res = await politeFetch(url, { ...opts, headers: { Accept: 'application/json', ...opts.headers } });
  return (await res.json()) as T;
}

export async function getText(url: string, opts: FetchOptions = {}): Promise<string> {
  const res = await politeFetch(url, opts);
  return res.text();
}
