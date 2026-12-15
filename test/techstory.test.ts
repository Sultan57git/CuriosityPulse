import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advisory } from '../src/sources/tech.ts';
import { roundDown, shortDate, techPost, type Fetchers } from '../src/techstory.ts';
import type { Draft, Item } from '../src/lib/types.ts';

const draft = (type: string, items: Item[]): Draft => ({ id: `d:${type}`, date: '2026-12-15', type, title: type, text: '', link: '', topics: [], items });
const none: Fetchers = { json: async () => { throw new Error('offline'); }, html: async () => '' };

test('tech posts: plain numbers, dates and vendor advisories', () => {
  assert.equal(shortDate('2026-12-10'), 'Dec 10');
  assert.equal(roundDown(488), '450+');
  assert.equal(roundDown(12_368), '12,300+');
  assert.equal(advisory('see: ; https://github.com/vitejs/vite/security/advisories/GHSA-x ; BOD: https://www.cisa.gov/x ; https://nvd.nist.gov/y'), 'https://github.com/vitejs/vite/security/advisories/GHSA-x');
});

test('security: who is affected and what to do first, calm wording, no link in the caption', async () => {
  const p = await techPost(draft('security', [{ title: 'x', url: 'https://github.com/vitejs/vite/security/advisories/GHSA-x', summary: 'Vite contains a flaw that allows code execution. What to do: Apply mitigations.',
    facts: { product: 'Vite', cve: 'CVE-2026-1', added: '2026-12-11', ransomware: 'no', cisa: 'https://www.cisa.gov/kev?CVE-2026-1' } }]), none);
  assert.ok(p);
  assert.match(p.text, /^🔐 If you use Vite, update it now/);
  assert.match(p.text, /What to do: install the vendor's fix/);
  assert.doesNotMatch(p.text, /https?:\/\//);
  assert.match(p.comment, /^Source: https:\/\/github\.com\/vitejs.*\nMore: https:\/\/www\.cisa\.gov/);
  assert.equal(p.card.headline, 'Update Vite now');
  const old = await techPost(draft('security', [{ title: 'x', url: 'u', facts: { product: 'Old', cve: 'C', added: '2026-10-01', ransomware: 'no', cisa: 'c' } }]), none);
  assert.equal(old, null, 'alerts older than 10 days are not news');
});

test('GitHub and Hacker News: spam, copies, first-person titles and unexplained stories are dropped', async () => {
  const gh = await techPost(draft('github', [
    { title: 'a/awesome-claude-trading', url: 'u1', facts: { stars: '4542', description: 'trading bots' } },
    { title: 'b/zh', url: 'u2', facts: { stars: '3000', description: '开源 WebGL2 动画与本地面捕工作台' } },
    { title: 'tiann/iDroid', url: 'https://github.com/tiann/iDroid', facts: { stars: '12368', description: 'Run iOS apps on Android', language: 'C++', license: 'GPL-3.0', created: '2026-12-09', topics: 'android,ios' } },
  ]), none);
  assert.ok(gh);
  assert.match(gh.text, /^⭐ iDroid by tiann got 12,368 stars on GitHub in its first week\./);
  assert.match(gh.text, /Licence: GPL 3\.0/);
  assert.doesNotMatch(gh.text, /awesome|开源/);

  const html = '<meta name="description" content="Daniele Procida explains why he is leaving Canonical after many years of documentation work.">';
  const hn = await techPost(draft('hn', [
    { title: 'I’m leaving Canonical', url: 'https://news.ycombinator.com/item?id=1', facts: { origin: 'https://example.org/post', points: '488', comments: '119' } },
    { title: 'Leaving Canonical after ten years', url: 'https://news.ycombinator.com/item?id=2', facts: { origin: 'https://example.org/post?utm_source=hn', points: '320', comments: '40' } },
    { title: 'Tiny thing', url: 'https://news.ycombinator.com/item?id=3', facts: { origin: 'https://x.org', points: '20', comments: '1' } },
  ]), { json: none.json, html: async () => html });
  assert.ok(hn);
  assert.match(hn.text, /Leaving Canonical after ten years/);
  assert.doesNotMatch(hn.text, /I’m leaving|Tiny thing/);
  assert.match(hn.text, /300\+ points and 40 comments on Hacker News/);
  assert.match(hn.comment, /^Source: https:\/\/example\.org\/post\nMore: https:\/\/news\.ycombinator\.com/);
  assert.equal(await techPost(draft('hn', [{ title: 'No summary', url: 'u', facts: { origin: 'https://x.org', points: '500', comments: '1' } }]), none), null);
});

test('YouTube: English tech videos with real view counts, link only in the first comment', async () => {
  const { youtubeItems } = await import('../src/sources/trending.ts');
  const items = youtubeItems([
    { id: 'abc', snippet: { title: 'I tested every AI phone', channelTitle: 'TechChan', publishedAt: '2026-12-12T10:00:00Z', defaultAudioLanguage: 'en' }, statistics: { viewCount: '1234567', likeCount: '45678' } },
    { id: 'def', snippet: { title: 'नया फोन', channelTitle: 'X', publishedAt: '2026-12-12T10:00:00Z', defaultAudioLanguage: 'hi' }, statistics: { viewCount: '9999999' } },
    { id: 'ghi', snippet: { title: 'Small video', channelTitle: 'Y', publishedAt: '2026-12-12T10:00:00Z' }, statistics: { viewCount: '5000' } },
  ]);
  assert.equal(items.length, 2, 'non-English videos are dropped');
  const p = await techPost(draft('youtube', items), none);
  assert.ok(p);
  assert.match(p.text, /"I tested every AI phone" from TechChan/);
  assert.match(p.text, /1,234,500\+ views since it was posted on Dec 12/);
  assert.doesNotMatch(p.text, /https?:\/\/|Small video/);
  assert.equal(p.comment, 'Source: https://www.youtube.com/watch?v=abc');
});
