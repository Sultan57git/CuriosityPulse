import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Latest } from '../src/collect.ts';
import { buildDrafts, countryPhrase } from '../src/drafts.ts';
import { about, escapeHtml } from '../src/lib/format.ts';
import { onFailure } from '../src/lib/heal.ts';
import type { SourceResult } from '../src/lib/types.ts';
import { pickNext, type SocialLog } from '../src/post-facebook.ts';
import { isGoodMatch, parseTrendsRss } from '../src/sources/google-trends.ts';
import { looksLikeArticle } from '../src/sources/wikipedia.ts';
import { parseArxiv } from '../src/sources/worldwide.ts';

const NOW = new Date('2026-12-14T06:00:00Z');

const src = (over: Partial<SourceResult>): SourceResult => ({
  key: 'wikipedia-country:GB',
  source: 'Wikipedia',
  label: 'Most-read on Wikipedia in United Kingdom',
  scope: 'country',
  geo: 'GB',
  status: 'ok',
  fetchedAt: NOW.toISOString(),
  credit: 'Data: Wikimedia (CC0)',
  creditUrl: 'https://wikimedia.org/',
  sourceUrl: 'https://pageviews.wmcloud.org/',
  items: Array.from({ length: 6 }, (_, i) => ({ title: `Topic ${i + 1}`, url: `https://en.wikipedia.org/wiki/T${i}`, detail: 'about 1,000 views', qid: `Q${i + 100}` })),
  ...over,
});

test('Wikimedia counts are shown as approximate', () => {
  assert.equal(about(109_876), 'about 110,000');
  assert.equal(about(87), 'about 87');
  assert.equal(about(1_234), 'about 1,200');
});

test('HTML is escaped', () => {
  assert.equal(escapeHtml(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
});

test('non-article titles are dropped before lookup', () => {
  assert.ok(!looksLikeArticle('Main_Page'));
  assert.ok(!looksLikeArticle('Special:Search'));
  assert.ok(!looksLikeArticle('বিশেষ:অনুসন্ধান'));
  assert.ok(looksLikeArticle('Tyson_Fury'));
});

test('failed source keeps last good data marked stale, then unavailable after 48 h', () => {
  const prev = src({});
  const skel = { key: prev.key, source: prev.source, label: prev.label, scope: prev.scope, credit: prev.credit, creditUrl: prev.creditUrl, sourceUrl: prev.sourceUrl };
  const later = new Date(NOW.getTime() + 24 * 3_600_000);
  const stale = onFailure(prev, skel, 'HTTP 500', later);
  assert.equal(stale.status, 'stale');
  assert.equal(stale.items.length, 6);
  assert.equal(stale.staleSince, later.toISOString());
  const muchLater = new Date(NOW.getTime() + 49 * 3_600_000);
  const gone = onFailure(stale, skel, 'HTTP 500', muchLater);
  assert.equal(gone.status, 'unavailable');
  assert.equal(gone.items.length, 0);
  assert.equal(gone.staleSince, later.toISOString());
  assert.equal(onFailure(undefined, skel, 'x', NOW).status, 'unavailable');
});

test('drafts use only published lists, carry credits and a link', () => {
  const latest: Latest = {
    generatedAt: NOW.toISOString(),
    sources: {
      'wikipedia-country:GB': src({}),
      'wikipedia-country:US': src({ key: 'wikipedia-country:US', status: 'stale' }),
      'wikipedia-country:BD': src({ key: 'wikipedia-country:BD', status: 'no-data', items: [] }),
    },
  };
  const drafts = buildDrafts(latest, '2026-12-14');
  assert.equal(drafts.length, 1);
  const d = drafts[0];
  assert.match(d.text, /Data: Wikimedia \(CC0\)/);
  assert.match(d.text, /\/c\/gb\//);
  assert.match(d.title, /the United Kingdom/);
  assert.match(d.text, /5\. Topic 5/);
  assert.doesNotMatch(d.text, /Topic 6/);
  assert.equal(countryPhrase('Bangladesh'), 'Bangladesh');
});

test('social: off by default, gap of 2 h, no repeat within 7 days, daily cap', () => {
  const drafts = buildDrafts({ generatedAt: '', sources: { 'wikipedia-country:GB': src({}) } }, '2026-12-14');
  const empty: SocialLog = { posts: [] };
  assert.equal(pickNext(drafts, empty, NOW)?.id, '2026-12-14:wikipedia-country:GB');

  const justPosted: SocialLog = { posts: [{ draftId: 'x:hackernews:top', postId: '1', at: new Date(NOW.getTime() - 3_600_000).toISOString(), topics: [], text: '', link: '' }] };
  assert.equal(pickNext(drafts, justPosted, NOW), null);

  const sameTopic: SocialLog = { posts: [{ draftId: '2026-12-10:wikipedia-country:US', postId: '1', at: '2026-12-10T06:00:00Z', topics: ['Q100'], text: '', link: '' }] };
  assert.equal(pickNext(drafts, sameTopic, NOW), null);

  const full: SocialLog = { posts: Array.from({ length: 6 }, (_, i) => ({ draftId: `d${i}:x`, postId: `${i}`, at: `2026-12-14T0${i}:00:00Z`, topics: [], text: '', link: '' })).reverse() };
  assert.equal(pickNext(drafts, full, new Date('2026-12-14T09:00:00Z')), null);
  assert.equal(process.env.SOCIAL_POSTING_ENABLED ?? 'false', 'false');
});

test('Google Trends RSS is parsed and matched strictly', () => {
  const xml = `<?xml version="1.0"?><rss xmlns:ht="x"><channel><item><title>Tyson Fury</title><ht:approx_traffic>200+</ht:approx_traffic></item><item><title>weather</title></item></channel></rss>`;
  assert.deepEqual(parseTrendsRss(xml), [{ query: 'Tyson Fury', traffic: '200+' }, { query: 'weather', traffic: undefined }]);
  assert.ok(isGoodMatch('tyson fury', 'Tyson Fury'));
  assert.ok(isGoodMatch('arsenal', 'Arsenal F.C.'));
  assert.ok(!isGoodMatch('news', 'News'));
  assert.ok(!isGoodMatch('c', 'C (programming language)'));
  assert.ok(!isGoodMatch('weather tomorrow', 'Weather forecasting'));
  assert.ok(!isGoodMatch('fury', 'The Fury of the Ancient Gods Part Two'));
});

test('arXiv entries are parsed; future-dated entries are skipped', () => {
  const xml = `<feed><entry><id>http://arxiv.org/abs/2612.00001v2</id><title>A  Paper\n Title</title><published>2026-12-10T00:00:00Z</published></entry><entry><id>http://arxiv.org/abs/2612.00002v1</id><title>Future</title><published>2099-01-01T00:00:00Z</published></entry></feed>`;
  const items = parseArxiv(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'A Paper Title');
  assert.equal(items[0].url, 'https://arxiv.org/abs/2612.00001');
});
