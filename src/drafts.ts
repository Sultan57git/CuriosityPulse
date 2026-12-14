// Ready-to-post Facebook drafts, built only from items already published on the site
// (every filter has run). Fixed templates, no AI. English, worldwide audience.

import type { Latest } from './collect.ts';
import { COUNTRIES, LANGUAGES, SITE_URL } from './config.ts';
import { niceDate } from './lib/format.ts';
import { isoDate, paths, readJson, writeJson } from './lib/store.ts';
import type { Draft, Item, SourceResult } from './lib/types.ts';

const POST_ITEMS = 5;

export function countryPhrase(name: string): string {
  return /^(United |Philippines|Netherlands|Czech Republic)/.test(name) ? `the ${name}` : name;
}

function usable(s: SourceResult | undefined, min: number): s is SourceResult {
  return !!s && s.status === 'ok' && s.items.length >= min;
}

function list(items: Item[]): string {
  return items
    .slice(0, POST_ITEMS)
    .map((it, i) => `${i + 1}. ${it.title}${it.detail ? ` (${it.detail.split(' · ')[0]})` : ''}`)
    .join('\n');
}

function draft(date: string, type: string, title: string, body: string, link: string, credit: string, tags: string[], items: Item[]): Draft {
  const text = `${title}\n\n${body}\n\nFull list: ${link}\n\n${credit}\n${['#CuriosityPulse', ...tags].join(' ')}`;
  return {
    id: `${date}:${type}`,
    date,
    type,
    title,
    text,
    link,
    topics: items.slice(0, POST_ITEMS).map((i) => i.qid ?? i.title),
  };
}

export function buildDrafts(latest: Latest, today: string): Draft[] {
  const s = latest.sources;
  const out: Draft[] = [];

  for (const c of COUNTRIES) {
    const w = s[`wikipedia-country:${c.iso2}`];
    if (usable(w, 5)) {
      const when = w.dataDate ? ` (${niceDate(w.dataDate)})` : '';
      out.push(
        draft(today, `wikipedia-country:${c.iso2}`, `📖 Most-read on Wikipedia in ${countryPhrase(c.name)}${when}`, list(w.items),
          `${SITE_URL}/c/${c.iso2.toLowerCase()}/`, w.credit, ['#Wikipedia', `#${c.name.replace(/\s+/g, '')}`], w.items),
      );
    }
    const g = s[`google-trends:${c.iso2}`];
    if (usable(g, 3)) {
      out.push(
        draft(today, `google-trends:${c.iso2}`, `🔎 Trending searches in ${countryPhrase(c.name)} today`, list(g.items),
          `${SITE_URL}/c/${c.iso2.toLowerCase()}/`, `${g.credit} (trends.google.com)`, ['#GoogleTrends', `#${c.name.replace(/\s+/g, '')}`], g.items),
      );
    }
  }

  for (const l of LANGUAGES) {
    const w = s[`wikipedia-language:${l.code}`];
    if (usable(w, 5)) {
      const when = w.dataDate ? ` (${niceDate(w.dataDate)})` : '';
      out.push(
        draft(today, `wikipedia-language:${l.code}`, `📚 Most-read on ${l.name} Wikipedia${when}`, list(w.items),
          `${SITE_URL}/worldwide/#lang-${l.code}`, w.credit, ['#Wikipedia', `#${l.name}`], w.items),
      );
    }
  }

  const arxivItems = Object.values(s)
    .filter((x) => x.source === 'arXiv' && x.status === 'ok')
    .flatMap((x) => x.items.slice(0, 2).map((it) => ({ ...it, detail: x.label.replace('New on arXiv: ', '') })));
  if (arxivItems.length >= 3) {
    out.push(
      draft(today, 'arxiv', '🔬 New on arXiv today', list(arxivItems), `${SITE_URL}/worldwide/#research`,
        'arXiv metadata (CC0). Not endorsed by arXiv.', ['#arXiv', '#Science'], arxivItems),
    );
  }

  const simple: [string, string, string, string[]][] = [
    ['github:rising', '🚀 Rising on GitHub this week', 'building', ['#GitHub', '#OpenSource']],
    ['huggingface:models', '🤖 Trending AI models on Hugging Face', 'building', ['#HuggingFace', '#AI']],
    ['hackernews:top', '💬 Top on Hacker News right now', 'building', ['#HackerNews', '#Tech']],
  ];
  for (const [key, title, anchor, tags] of simple) {
    const src = s[key];
    if (usable(src, 5)) out.push(draft(today, key, title, list(src.items), `${SITE_URL}/worldwide/#${anchor}`, src.credit, tags, src.items));
  }
  return out;
}

async function main() {
  const latest = await readJson<Latest>(paths.latest, { generatedAt: '', sources: {} });
  const today = isoDate(new Date());
  const drafts = buildDrafts(latest, today);
  await writeJson(paths.drafts, { date: today, drafts });
  console.log(`${drafts.length} drafts for ${today}`);
}

if (import.meta.main) await main();
