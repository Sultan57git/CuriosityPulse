// Ready-to-post Facebook drafts: one post per topic per day, US-centric (owner decision 2026-12-14).
// Built only from items already published on the site (every filter has run).
// Fixed templates, no AI. English only.

import type { Latest } from './collect.ts';
import { COUNTRIES, HASHTAG, SITE_URL } from './config.ts';
import { niceDate } from './lib/format.ts';
import { fetchApproval } from './lib/approvals.ts';
import { isoDate, paths, readJson, writeJson } from './lib/store.ts';
import type { Draft, Item, SourceResult } from './lib/types.ts';

const POST_ITEMS = 5;
const NO_REPEAT_DAYS = 7;

/** Country order for each topic: the US first, then other large English-speaking audiences. */
export const FOCUS = ['US', 'GB', 'CA', 'AU'];

export function countryPhrase(name: string): string {
  return /^(United |Philippines|Netherlands|Czech Republic)/.test(name) ? `the ${name}` : name;
}

const countryName = (iso2: string) => COUNTRIES.find((c) => c.iso2 === iso2)?.name ?? iso2;
const ok = (s: SourceResult | undefined): s is SourceResult => !!s && s.status === 'ok';
const topicKey = (i: Item) => i.qid ?? i.title.toLowerCase();

function list(items: Item[]): string {
  return items
    .slice(0, POST_ITEMS)
    .map((it, i) => `${i + 1}. ${it.title}${it.detail ? ` (${it.detail.split(' · ')[0]})` : ''}`)
    .join('\n');
}

// The website stays private (owner decision 2026-12-14: no public website for at least two years),
// so posts link to the original source of the first item, never to our site.
function draft(date: string, type: string, title: string, items: Item[], _siteLink: string, credit: string, tags: string[]): Draft {
  const shown = items.slice(0, POST_ITEMS);
  const link = shown[0]?.url ?? '';
  const text = `${title}\n\n${list(shown)}\n\nRead more: ${link}\n\n${credit}\n${[HASHTAG, ...tags].join(' ')}`;
  return { id: `${date}:${type}`, date, type, title, text, link, topics: shown.map(topicKey), items: shown, credit, tags };
}

/** First list in FOCUS order that has at least `min` usable items. */
function firstWith(
  latest: Latest,
  prefix: string,
  pick: (s: SourceResult) => Item[],
  min: number,
): { iso2: string; src: SourceResult; items: Item[] } | null {
  for (const iso2 of FOCUS) {
    const src = latest.sources[`${prefix}:${iso2}`];
    if (!ok(src)) continue;
    const items = pick(src);
    if (items.length >= min) return { iso2, src, items };
  }
  return null;
}

export function buildDrafts(latest: Latest, today: string, recentTopics: Set<string> = new Set()): Draft[] {
  const s = latest.sources;
  const fresh = (items: Item[]) => items.filter((i) => !recentTopics.has(topicKey(i)));
  const out: Draft[] = [];

  // 1. Reading: most-read (non-sport) Wikipedia pages, US first, then English Wikipedia worldwide.
  const reading = firstWith(latest, 'wikipedia-country', (x) => fresh(x.items.filter((i) => !i.sport)), 5);
  if (reading) {
    const when = reading.src.dataDate ? ` (${niceDate(reading.src.dataDate)})` : '';
    out.push(draft(today, 'reading', `📖 What ${countryPhrase(countryName(reading.iso2))} is reading on Wikipedia${when}`, reading.items,
      `${SITE_URL}/c/${reading.iso2.toLowerCase()}/`, reading.src.credit, ['#Wikipedia', '#Trending']));
  } else {
    const en = s['wikipedia-language:en'];
    const items = ok(en) ? fresh(en.items.filter((i) => !i.sport)) : [];
    if (en && items.length >= 5) {
      out.push(draft(today, 'reading', '📖 What the world is reading on Wikipedia', items, `${SITE_URL}/worldwide/#reading`, en.credit, ['#Wikipedia', '#Trending']));
    }
  }

  // 2. Searching: trending searches, US first.
  const searching = firstWith(latest, 'google-trends', (x) => fresh(x.items), 3);
  if (searching) {
    out.push(draft(today, 'searching', `🔎 What ${countryPhrase(countryName(searching.iso2))} searched on ${niceDate((searching.src.fetchedAt ?? today).slice(0, 10))}`, searching.items,
      `${SITE_URL}/c/${searching.iso2.toLowerCase()}/`, `${searching.src.credit} (trends.google.com)`, ['#GoogleTrends', '#Trending']));
  }

  // 3. Sport: sport pages and searches, US first, deduplicated.
  const sportItems: Item[] = [];
  const credits = new Set<string>();
  const seen = new Set<string>(searching ? searching.items.slice(0, POST_ITEMS).map(topicKey) : []);
  for (const key of [...FOCUS.flatMap((c) => [`wikipedia-country:${c}`, `google-trends:${c}`]), 'wikipedia-language:en']) {
    const src = s[key];
    if (!ok(src)) continue;
    for (const it of fresh(src.items.filter((i) => i.sport))) {
      if (seen.has(topicKey(it)) || sportItems.length >= POST_ITEMS) continue;
      seen.add(topicKey(it));
      sportItems.push(it);
      credits.add(src.credit);
    }
  }
  if (sportItems.length >= 3) {
    out.push(draft(today, 'sport', '⚽ Trending in sports', sportItems, `${SITE_URL}/c/us/`,
      [...credits].join(' · '), ['#Sports', '#Trending']));
  }

  // Helper: first fresh item of a source (skips items posted in the last 7 days).
  const first = (key: string, n = 1): Item[] => (ok(s[key]) ? fresh(s[key].items).slice(0, n) : []);
  const creditOf = (keys: string[], items: Item[]) =>
    'Data: ' +
    [...new Set(keys.filter((k) => s[k]?.items.some((i) => items.includes(i))).map((k) => s[k].credit.replace(/^Data( provided by the| source)?:?\s*/i, '')))].join(' · ');
  const mixed = (parts: [string, Item[]][]) => {
    const items: Item[] = [];
    const used: string[] = [];
    for (const [key, list] of parts) for (const it of list) if (items.length < POST_ITEMS && !items.some((x) => x.url === it.url)) { items.push(it); used.push(key); }
    return { items, keys: used };
  };

  // 4. Science: top AI paper, most-cited new research, newest arXiv papers (FDA moved to Health).
  const arxivKeys = Object.keys(s).filter((k) => k.startsWith('arxiv:'));
  const arxivFirst = arxivKeys.map((k) => [k, first(k)] as [string, Item[]]);
  const science = mixed([
    ['science:hf-papers', first('science:hf-papers')],
    ['science:openalex', first('science:openalex', 2)],
    ...arxivFirst,
  ]);
  if (science.items.length >= 3) {
    out.push(draft(today, 'research', '🔬 New in science', science.items, `${SITE_URL}/worldwide/#research`,
      creditOf([...new Set(science.keys)], science.items).replace('arXiv metadata (CC0)', 'arXiv metadata (CC0), not endorsed by arXiv'), ['#Science', '#Research']));
  }

  // 5. Tech (owner decision 2026-12-14: the most trending tech page). One post per kind of tech story,
  // so a day can carry several tech posts: AI, GitHub, launches, what developers discuss, security.
  const techPost = (type: string, title: string, parts: [string, Item[]][], tags: string[], min = 3) => {
    const m = mixed(parts);
    if (m.items.length < min) return;
    out.push(draft(today, type, title, m.items, `${SITE_URL}/worldwide/#building`, creditOf([...new Set(m.keys)], m.items), type === 'news' || type === 'tv' ? tags : ['#Tech', ...tags]));
  };
  techPost('ai', '🤖 Trending in AI', [
    ['huggingface:models', first('huggingface:models', 2)],
    ['science:hf-papers', first('science:hf-papers', 2)],
    ['dev:hf-spaces', first('dev:hf-spaces', 1)],
  ], ['#AI', '#MachineLearning']);
  techPost('github', '⭐ Rising on GitHub this week', [['github:rising', first('github:rising', 5)]], ['#GitHub', '#OpenSource']);
  techPost('launches', '🚀 New tech launches', [
    ['tech:producthunt', first('tech:producthunt', 3)],
    ['tech:showhn', first('tech:showhn', 2)],
  ], ['#ProductHunt', '#Startups']);
  techPost('hn', '🔥 What the tech world is talking about', [
    ['hackernews:top', first('hackernews:top', 3)],
    ['dev:lobsters', first('dev:lobsters', 2)],
  ], ['#HackerNews', '#TechNews']);
  techPost('youtube', '🎬 Trending tech on YouTube', [['tech:youtube', first('tech:youtube', 3)]], ['#YouTube'], 1);
  techPost('security','🔐 Security alert: update now', [['tech:security', first('tech:security', 3)]], ['#CyberSecurity', '#InfoSec'], 1);
  techPost('packages', '📦 Fastest-growing developer tools', [
    ['tech:npm', first('tech:npm', 2)],
    ['tech:pypi', first('tech:pypi', 2)],
  ], ['#JavaScript', '#Python']);

  // Trending beyond tech: the main news stories (Wikipedia "In the news") and new TV and streaming shows.
  techPost('news', '📰 In the news', [['news:itn', first('news:itn', 4)]], ['#News'], 1);
  techPost('tv', '📺 New on TV and streaming', [['tv:tvmaze', first('tv:tvmaze', 4)]], ['#TV', '#Streaming']);

  // 6. Space: picture of the day, closest asteroid, next launch, newest planet, aurora alert.
  const space = mixed([
    ['space:weather', first('space:weather')],
    ['space:apod', first('space:apod')],
    ['space:asteroids', first('space:asteroids')],
    ['space:launches', first('space:launches')],
    ['space:exoplanets', first('space:exoplanets')],
    ['space:esa', first('space:esa')],
    ['space:people', first('space:people')],
    ['space:moon', first('space:moon')],
    ['space:launches', first('space:launches', 2).slice(1)],
  ]);
  if (space.items.length >= 3) {
    out.push(draft(today, 'space', '🛰️ Space this week', space.items, `${SITE_URL}/worldwide/#space`,
      creditOf([...new Set(space.keys)], space.items), ['#Space', '#Astronomy']));
  }

  // Topics added on 2026-12-14 (owner: more credible science, tech and learning topics).
  const topic = (type: string, title: string, parts: [string, Item[]][], anchor: string, tags: string[], note = '') => {
    const m = mixed(parts);
    if (m.items.length < 3) return;
    out.push(draft(today, type, title, m.items, `${SITE_URL}/worldwide/#${anchor}`, creditOf([...new Set(m.keys)], m.items) + note, tags));
  };

  // 7. Health: new medicine, outbreak news, serious recalls, a new preprint. Facts only, no advice.
  topic('health', '🩺 Health watch', [
    ['science:fda', first('science:fda')],
    ['health:who', first('health:who')],
    ['health:shortages', first('health:shortages')],
    ['health:recalls', first('health:recalls', 2)],
    ['health:medrxiv', first('health:medrxiv')],
  ], 'health', ['#Health', '#PublicHealth'], '\nInformation only, not medical advice.');

  // 8. Earth & nature: strongest quake, storms/volcanoes/fires, image from space, wildlife.
  topic('earth', '🌍 Earth & nature this week', [
    ['earth:image', first('earth:image')],
    ['earth:quakes', first('earth:quakes')],
    ['earth:events', first('earth:events', 2)],
    ['earth:species', first('earth:species')],
  ], 'earth', ['#Earth', '#Nature']);

  // 9. History: selected "On this day" events (violent events are left out).
  // The history list is fetched for the day the post goes out (tomorrow), see onThisDay().
  const day = niceDate(s['history:onthisday']?.dataDate ?? today).replace(/\s*\d{4}$/, '');
  topic('history', `📜 On this day, ${day}`, [['history:onthisday', first('history:onthisday', 5)]], 'history', ['#History', '#OnThisDay']);

  // 10. Learn (no puzzles: owner wants useful stories, 2026-12-14): featured article, picture of the day, artwork, researchers explain, NSF news.
  topic('learn', '🎓 Learn something new', [
    ['learn:word', first('learn:word')],
    ['learn:art', first('learn:art')],
    ['learn:featured', first('learn:featured')],
    ['learn:conversation', first('learn:conversation')],
    ['learn:textbook', first('learn:textbook')],
    ['learn:picture', first('learn:picture')],
    ['learn:xkcd', first('learn:xkcd')],
    ['learn:nsf', first('learn:nsf')],
  ], 'learn', ['#Learning', '#Knowledge']);

  // 11. Books: free public-domain classics and today's trending books.
  topic('books', '📚 Books people are reading', [
    ['books:openlibrary', first('books:openlibrary', 2)],
    ['books:gutenberg', first('books:gutenberg', 3)],
  ], 'books', ['#Books', '#Reading']);

  // 12. Developers: links picked by developers and the top programming questions.
  topic('dev', '💻 For developers', [
    ['dev:releases', first('dev:releases', 2)],
    ['dev:lobsters', first('dev:lobsters', 2)],
    ['dev:stackoverflow', first('dev:stackoverflow', 2)],
  ], 'dev', ['#Programming', '#Developers']);

  // 13. Climate & weather: CO₂, global temperature, US disaster declarations and warnings.
  topic('climate', '🌡️ Climate & weather', [
    ['climate:hurricanes', first('climate:hurricanes')],
    ['climate:co2', first('climate:co2')],
    ['climate:temperature', first('climate:temperature')],
    ['climate:drought', first('climate:drought')],
    ['climate:volcanoes', first('climate:volcanoes')],
    ['climate:fema', first('climate:fema')],
    ['climate:warnings', first('climate:warnings', 2)],
  ], 'climate', ['#Climate', '#Weather']);

  // 14. Safety: newest US product recalls (CPSC), then a serious food or medicine recall.
  topic('safety', '🛡️ Safety recalls in the US', [
    ['safety:cpsc', first('safety:cpsc', 4)],
    ['health:recalls', first('health:recalls', 3).slice(2)],
  ], 'safety', ['#Safety', '#Recall'], '\nCheck the link for model numbers and what to do.');

  // 15. US economy in numbers (official statistics; never financial advice).
  topic('economy', '📊 The US economy in numbers', [
    ['economy:bls', first('economy:bls', 3)],
    ['economy:debt', first('economy:debt')],
  ], 'economy', ['#Economy', '#Data'], '\nOfficial statistics, not financial advice.');

  // 16. Travel safety: newest US travel advisories and CDC travel health notices.
  topic('travel', '✈️ Travel safety updates', [
    ['travel:advisories', first('travel:advisories', 3)],
    ['travel:health', first('travel:health', 2)],
  ], 'travel', ['#Travel', '#TravelSafety'], '\nAlways check the official page before you travel.');

  // 17. Ways to help: citizen science anyone can join, and beginner-friendly open-source tasks.
  topic('community', '🤝 Ways to help science and open source', [
    ['community:zooniverse', first('community:zooniverse', 3)],
    ['community:first-issues', first('community:first-issues', 2)],
  ], 'community', ['#CitizenScience', '#OpenSource']);

  // 18. New significant US federal rules (official titles only, no opinion).
  topic('civic', '🏛️ New US federal rules', [['civic:rules', first('civic:rules', 4)]], 'civic', ['#USGov', '#FederalRegister']);

  // 19. Europe: new medicine, disease news, product and food alerts, euro-area numbers (official EU data).
  topic('eu', '🇪🇺 Europe this week', [
    ['eu:ema', first('eu:ema')],
    ['eu:ecdc', first('eu:ecdc')],
    ['eu:safety-gate', first('eu:safety-gate')],
    ['eu:rasff', first('eu:rasff')],
    ['eu:eurostat', first('eu:eurostat')],
    ['eu:ecb', first('eu:ecb')],
  ], 'eu', ['#EU', '#Europe'], '\nInformation only, not medical or financial advice.');
  return out;
}

async function main() {
  const latest = await readJson<Latest>(paths.latest, { generatedAt: '', sources: {} });
  const now = new Date();
  const today = isoDate(now);
  // Topics approved in the last 7 days (stored by the admin page on Cloudflare) are left out.
  const recent = new Set<string>();
  for (let i = -1; i < NO_REPEAT_DAYS; i++) {
    const a = await fetchApproval(isoDate(new Date(now.getTime() - i * 86_400_000)));
    for (const p of a?.posts ?? []) for (const t of p.topics) recent.add(t);
  }
  const drafts = buildDrafts(latest, today, recent);
  await writeJson(paths.drafts, { date: today, drafts });
  console.log(`${drafts.length} drafts for ${today}: ${drafts.map((d) => d.type).join(', ')}`);
}

if (import.meta.main) await main();
