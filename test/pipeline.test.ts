import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Latest } from '../src/collect.ts';
import { buildDrafts, countryPhrase } from '../src/drafts.ts';
import { about, escapeHtml } from '../src/lib/format.ts';
import { onFailure } from '../src/lib/heal.ts';
import type { SourceResult } from '../src/lib/types.ts';
import { SLOTS, dhakaToUtc, nextTimes, hhmm } from '../src/schedule.ts';
import { choose, issueBody, rank, type Plan } from '../src/plan.ts';
import { picked, validate } from '../src/approve.ts';
import { freeLicence } from '../src/lib/photos.ts';
import { wrap } from '../src/reel.ts';
import { isGoodMatch, parseTrendsRss } from '../src/sources/google-trends.ts';
import { looksLikeArticle } from '../src/sources/wikipedia.ts';
import { parseArxiv } from '../src/sources/worldwide.ts';
import { historyEvents, parseFeed } from '../src/sources/learn.ts';
import { recallItems } from '../src/sources/health.ts';
import { strongestQuakes } from '../src/sources/earth.ts';
import { authorName } from '../src/sources/books.ts';
import { co2Items, globalTempItems, warningCounts } from '../src/sources/climate.ts';
import { blsItems } from '../src/sources/economy.ts';
import { cpscItems } from '../src/sources/safety.ts';
import { parseWordOfTheDay } from '../src/sources/learn.ts';
import { droughtItems } from '../src/sources/climate.ts';
import { advisoryItems } from '../src/sources/travel.ts';
import { emaNewMedicines, latestStat, rasffItems, safetyGateItems } from '../src/sources/eu.ts';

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

test('one post per topic per day, US first, credits and link included', () => {
  const sport = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Athlete ${i + 1}`, url: 'u', detail: 'about 9,000 views', qid: `Q${i + 900}`, sport: true }));
  const latest: Latest = {
    generatedAt: NOW.toISOString(),
    sources: {
      'wikipedia-country:GB': src({}),
      'wikipedia-country:US': src({ key: 'wikipedia-country:US', items: [...src({}).items, ...sport(4)] }),
      'wikipedia-country:IN': src({ key: 'wikipedia-country:IN', status: 'stale' }),
    },
  };
  const drafts = buildDrafts(latest, '2026-12-14');
  assert.deepEqual(drafts.map((d) => d.type), ['reading', 'sport']);
  const reading = drafts[0];
  assert.match(reading.title, /the United States/);
  assert.match(reading.text, /Data: Wikimedia \(CC0\)/);
  assert.match(reading.text, /Read more: https:\/\/en\.wikipedia\.org\/wiki\/T0/);
  assert.doesNotMatch(reading.text, /workers\.dev/);
  assert.match(reading.text, /5\. Topic 5/);
  assert.doesNotMatch(reading.text, /Topic 6|Athlete/);
  assert.match(drafts[1].text, /1\. Athlete 1/);
  assert.equal(countryPhrase('Canada'), 'Canada');
});

test('falls back to the next country when the US list is missing, and skips recent topics', () => {
  const latest: Latest = { generatedAt: '', sources: { 'wikipedia-country:GB': src({}) } };
  const d = buildDrafts(latest, '2026-12-14');
  assert.match(d[0].title, /the United Kingdom/);
  const recent = new Set(['Q100', 'Q101']);
  assert.equal(buildDrafts(latest, '2026-12-14', recent).length, 0); // only 4 fresh items left: below 5
});

test('times: each slot moves 1-10 minutes a day and stays in its Dhaka window', () => {
  let prev = [240, 899, 1140, 1290];
  for (let day = 0; day < 200; day++) {
    const next = nextTimes(prev);
    next.forEach((t, i) => {
      const [lo, hi] = SLOTS[i];
      assert.ok(t >= lo && t <= hi, `slot ${i} at ${t}`);
      const moved = Math.abs(t - prev[i]);
      assert.ok(moved >= 1 && moved <= 10, `slot ${i} moved ${moved}`);
    });
    prev = next;
  }
  assert.equal(dhakaToUtc('2026-12-15', 4 * 60 + 7).toISOString(), '2026-12-14T22:07:00.000Z');
  assert.equal(hhmm(1261), '21:01');
});

test('plan: 8 candidates, photo posts guaranteed when available; approval needs 4 with 2 photos', () => {
  const d = (type: string) => ({ id: `x:${type}`, date: '', type, title: type, text: type, link: 'l', topics: [type] });
  const drafts = ['reading', 'searching', 'sport', 'space', 'health', 'research', 'tech', 'earth', 'history', 'learn', 'books'].map(d);
  const photo = new Set(['x:learn', 'x:books', 'x:history', 'x:reading']);
  const has = (x: { id: string }) => photo.has(x.id);
  const chosen = choose(rank(drafts, has, new Set(['reading'])), has, 4);
  assert.equal(chosen.length, 8);
  assert.ok(chosen.filter(has).length >= 4);
  const plan: Plan = { date: '2026-12-15', createdAt: '', postsPerDay: 4, minPhotoPosts: 2, times: ['04:07', '14:33', '19:12', '21:48'],
    candidates: chosen.map((c, i) => ({ id: 'ABCDEFGH'[i], draftId: c.id, type: c.type, title: c.title, text: c.text, link: 'l', topics: [], photo: has(c) ? { url: 'u', credit: 'c' } : undefined })) };
  const body = issueBody(plan);
  assert.match(body, /<!-- plan:2026-12-15 -->/);
  assert.match(body, /Please approve before \*\*03:37 Dhaka/);
  const withPhoto = plan.candidates.filter((c) => c.photo).map((c) => c.id);
  const without = plan.candidates.filter((c) => !c.photo).map((c) => c.id);
  const tick = (ids: string[]) => ids.reduce((b, id) => b.replace(`- [ ] **${id}**`, `- [x] **${id}**`), body);
  assert.deepEqual(picked(tick(['A', 'C'])), ['A', 'C']);
  assert.match(validate(plan, picked(tick(without.slice(0, 4)))) ?? '', /at least 2 posts with/);
  assert.match(validate(plan, picked(tick([...withPhoto.slice(0, 2), ...without.slice(0, 1)]))) ?? '', /exactly 4/);
  assert.equal(validate(plan, picked(tick([...withPhoto.slice(0, 2), ...without.slice(0, 2)]))), null);
});

test('photos: only free licences; reel captions wrapped without emoji', () => {
  for (const ok of ['CC BY-SA 4.0', 'CC BY 2.0', 'Public domain', 'CC0']) assert.ok(freeLicence(ok), ok);
  for (const no of ['CC BY-NC 2.0', 'CC BY-ND 4.0', 'Fair use', '', 'All rights reserved']) assert.ok(!freeLicence(no), no);
  assert.equal(wrap('🚀 Tech & AI: what is rising today', 12, 2), 'Tech & AI:\nwhat is…');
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

import { safeTech } from '../src/sources/worldwide.ts';

test('tech lists drop uncensored, jailbreak and adult projects', () => {
  assert.ok(!safeTech('51bodila/all-uncensored-ai'));
  assert.ok(!safeTech('someone/Llama-abliterated'));
  assert.ok(!safeTech('tool to jailbreak chatbots'));
  assert.ok(safeTech('Qwen/Qwen4-35B-A3B'));
  assert.ok(safeTech('tiann/iDroid'));
});

import { discoveryMethod, parseCloseApproaches, stormFromKp } from '../src/sources/space.ts';
import { newDrugApprovals } from '../src/sources/science.ts';
import { growth } from '../src/sources/tech.ts';

test('space: close approaches in Moon distances, storm alert only from Kp 5', () => {
  const items = parseCloseApproaches({ fields: ['des', 'cd', 'dist'], data: [['2026 XT4', '2026-Dec-14 01:00', '0.00151469']] });
  assert.equal(items[0].title, 'Asteroid 2026 XT4 passes Earth');
  assert.match(items[0].detail ?? '', /^0\.6 times the Moon's distance/);
  const now = new Date('2026-12-14T00:00:00Z');
  assert.equal(stormFromKp([{ time_tag: '2026-12-14T06:00:00', kp: 4.67, observed: 'predicted' }], now).length, 0);
  assert.match(stormFromKp([{ time_tag: '2026-12-14T06:00:00', kp: 6.33, observed: 'predicted' }], now)[0].title, /G2/);
  assert.equal(discoveryMethod('tran'), 'Transit');
  assert.equal(discoveryMethod('micro'), 'Microlensing');
});

test('science: only new-molecule FDA approvals from the last 60 days', () => {
  const now = new Date('2026-12-14T00:00:00Z');
  const items = newDrugApprovals([
    { application_number: 'NDA219758', products: [{ brand_name: 'VELEXBRU', active_ingredients: [{ name: 'TIRABRUTINIB' }] }], submissions: [{ submission_type: 'ORIG', submission_status: 'AP', submission_class_code: 'TYPE 1', submission_status_date: '20261203' }] },
    { application_number: 'NDA100000', products: [{ brand_name: 'OLDDRUG' }], submissions: [{ submission_type: 'ORIG', submission_status: 'AP', submission_class_code: 'TYPE 1', submission_status_date: '20250101' }] },
    { application_number: 'NDA100001', products: [{ brand_name: 'SUPPLEMENT' }], submissions: [{ submission_type: 'SUPPL', submission_status: 'AP', submission_class_code: 'TYPE 1', submission_status_date: '20261201' }] },
  ], now);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'New medicine approved by the FDA: Velexbru (tirabrutinib)');
  assert.match(items[0].url, /ApplNo=219758$/);
});

test('tech: growth compares the last 7 days with the 7 before', () => {
  const days = Array.from({ length: 14 }, (_, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, downloads: i < 7 ? 100 : 150 }));
  assert.equal(growth(days), 0.5);
  assert.equal(growth(days.slice(0, 10)), null);
});

test('history: violent events are left out of "On this day"', () => {
  const page = { titles: { normalized: 'X' }, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/X' } } };
  const items = historyEvents([
    { year: 2012, text: 'Twenty-eight people are killed in a school shooting.', pages: [page] },
    { year: 2004, text: 'The Millau Viaduct, the tallest bridge in the world, is inaugurated.', pages: [page] },
    { year: 1911, text: 'Roald Amundsen reaches the South Pole.', pages: [] },
  ]);
  assert.deepEqual(items.map((i) => i.title), ['2004: The Millau Viaduct, the tallest bridge in the world, is inaugurated.']);
});

test('health: only recent Class I recalls, short titles, unique links', () => {
  const r = (n: string, date: string, product: string) => ({ recall_number: n, report_date: date, product_description: product, reason_for_recall: 'Undeclared peanuts', recalling_firm: 'Acme', kind: 'food' });
  const items = recallItems([r('F-1', '20261201', 'Cookies, 12 oz box'), r('F-2', '20260901', 'Old cake'), r('F-3', '20261205', 'Bread (white); 1 lb')], NOW);
  assert.deepEqual(items.map((i) => i.title), ['Serious US food recall: Bread', 'Serious US food recall: Cookies']);
  assert.match(items[0].detail ?? '', /^Undeclared peanuts · Acme/);
  assert.notEqual(items[0].url, items[1].url);
});

test('earth: strongest quakes first; feeds parse RSS and Atom', () => {
  const q = (mag: number) => ({ properties: { mag, title: `M ${mag} - near X`, url: `u${mag}`, time: NOW.getTime() } });
  assert.deepEqual(strongestQuakes([q(4.6), q(6.1), q(5)]).map((i) => i.value), [6.1, 5, 4.6]);
  assert.equal(parseFeed('<rss><channel><item><title>A &amp; B</title><link>https://a</link></item></channel></rss>')[0].title, 'A & B');
  assert.equal(parseFeed('<feed><entry><title>T</title><link rel="alternate" href="https://t"/></entry></feed>')[0].url, 'https://t');
  assert.equal(authorName('Austen, Jane'), 'Jane Austen');
  assert.ok(!safeTech('Stop the STOP CSAM Act'));
});

test('new topics: health, earth and history posts, with a medical note', () => {
  const w = (key: string, n: number) => src({ key, scope: 'worldwide', geo: undefined, credit: `Data: ${key}`, items: Array.from({ length: n }, (_, i) => ({ title: `${key} ${i}`, url: `https://x/${key}/${i}` })) });
  const latest: Latest = { generatedAt: '', sources: {
    'science:fda': w('science:fda', 1), 'health:who': w('health:who', 3), 'health:recalls': w('health:recalls', 3),
    'earth:quakes': w('earth:quakes', 2), 'earth:events': w('earth:events', 1),
    'history:onthisday': w('history:onthisday', 6),
  } };
  const d = buildDrafts(latest, '2026-12-14');
  assert.deepEqual(d.map((x) => x.type), ['health', 'history']); // earth has only 2 items: skipped
  assert.match(d[0].text, /not medical advice/);
  assert.match(d[1].title, /On this day, 14 Dec/);
});

test('climate: CO2 vs a year ago, temperature rank, warnings grouped by type', () => {
  const csv = '# header\n2026,11,29,2026.9,430.81,6,427.08,404.65,152\n2026,12,6,2026.93,430.05,7,427.27,404.09,150\n2026,12,13,2026.95,-999.99,0,427.5,404,150\n';
  assert.match(co2Items(csv)[0].title, /430\.1 ppm \(\+2\.8 ppm in a year\)/);
  const t = globalTempItems({ '202411': { departure: 1.4 }, '202510': { departure: 1.5 }, '202511': { departure: 1.63 } });
  assert.match(t[0].title, /November 2025: \+1\.63 °C/);
  assert.equal(t[0].detail, 'warmest November since 1850');
  assert.deepEqual(warningCounts(['Flood Warning', 'Storm Warning', 'Flood Warning']).map((i) => i.title), ['Flood Warning: 2 active in the US', 'Storm Warning: 1 active in the US']);
});

test('economy: inflation over 12 months, annual averages ignored, jobs change', () => {
  const p = (year: string, period: string, value: string) => ({ year, period, periodName: period === 'M11' ? 'November' : 'October', value });
  const items = blsItems({
    CUUR0000SA0: [p('2026', 'M11', '110'), p('2025', 'M13', '99'), p('2025', 'M11', '100')],
    LNS14000000: [p('2026', 'M11', '4.0'), p('2026', 'M10', '4.1')],
    CES0000000001: [p('2026', 'M11', '159209'), p('2026', 'M10', '159215')],
  });
  assert.deepEqual(items.map((i) => i.title), [
    'US prices rose 10.0% over the past year (November 2026)',
    'US unemployment rate: 4.0% in November 2026 (4.1% the month before)',
    'US employers cut 6,000 jobs in November 2026',
  ]);
});

test('safety: CPSC titles are shortened, the hazard goes into the detail', () => {
  const [i] = cpscItems([{ RecallID: 1, RecallDate: '2026-12-10T00:00:00', Title: 'Trek Bicycle Recalls Marlin Bicycles Due to Risk of Serious Injury from Fall Hazard; Sold at Trek', URL: 'https://cpsc.gov/x', Products: [{ NumberOfUnits: 'About 8,730 (In addition, 50 in Canada)' }] }]);
  assert.equal(i.title, 'Trek Bicycle recalls Marlin Bicycles');
  assert.equal(i.detail, 'risk of serious injury from fall hazard · about 8,730 units · 10 Dec 2026');
});

test('learn: Wiktionary word of the day is parsed', () => {
  const html = '<span id="WOTD-rss-title">bestiary</span><li id="WOTD-rss-description"> A medieval <a>treatise</a> of beasts .</li>';
  assert.equal(parseWordOfTheDay(html)[0].title, 'Word of the day: bestiary, A medieval treatise of beasts.');
});

test('drought share and travel advisories, newest first', () => {
  const csv = 'MapDate,AreaOfInterest,None,D0,D1,D2,D3,D4,ValidStart,ValidEnd,StatisticFormatID\n20261208,CONUS,45.42,54.58,34.06,15.88,6.81,1.72,2026-12-08,2026-12-14,1\n20261201,CONUS,41.85,58.15,37.83,17.76,8.16,2.88,2026-12-01,2026-12-07,1';
  assert.equal(droughtItems(csv)[0].title, '34.1% of the lower 48 US states is in drought (37.8% a week before)');
  const rss = '<rss><channel><item><title>Peru - Level 2</title><link>https://a</link><pubDate>Fri, 04 Dec 2026</pubDate></item><item><title>Oman - Level 3</title><link>https://b</link><pubDate>Thu, 10 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>';
  assert.deepEqual(advisoryItems(rss).map((i) => i.title), ['US travel advisory: Oman - Level 3', 'US travel advisory: Peru - Level 2']);
});

test('EU: serious food alerts only, product alerts named with risk, new non-generic medicines, latest stat', () => {
  const n = (id: number, cls: string, risk: string, subject: string) => ({ notifId: id, ecValidationDate: '11-12-2026 16:11:27', subject, notifyingCountry: { organizationName: 'Germany' }, notificationClassification: { description: cls }, riskDecision: { description: risk } });
  const food = rasffItems([n(1, 'alert notification', 'serious', 'Salmonella in flour from Spain'), n(2, 'information notification for follow-up', 'not serious', 'x'), n(3, 'alert notification', 'serious', 'obecność // presence of Salmonella in chicken')]);
  assert.deepEqual(food.map((i) => i.title), ['EU food alert: Salmonella in flour from Spain', 'EU food alert: Presence of Salmonella in chicken']);
  assert.match(food[0].detail ?? '', /reported by Germany · 11 Dec 2026/);
  const [alert] = safetyGateItems([{ id: 7, publicationDate: '2026-12-11T16:41:10Z', product: { name: 'Rainwater harvesting systems', nameSpecific: 'Hya-Rain', brands: [{ brand: 'KSB' }] }, risk: { riskType: [{ name: 'FIRE' }] } }]);
  assert.equal(alert.title, 'EU safety alert: Rainwater harvesting systems (KSB Hya-Rain), fire risk');
  const meds = emaNewMedicines([
    { category: 'Human', name_of_medicine: 'Newmed', medicine_status: 'Authorised', generic: 'No', biosimilar: 'No', active_substance: 'ABC', marketing_authorisation_date: '01/12/2026', medicine_url: 'https://ema/x' },
    { category: 'Human', name_of_medicine: 'Copy', medicine_status: 'Authorised', generic: 'Yes', marketing_authorisation_date: '02/12/2026', medicine_url: 'https://ema/y' },
    { category: 'Human', name_of_medicine: 'Old', medicine_status: 'Authorised', generic: 'No', marketing_authorisation_date: '01/01/2020', medicine_url: 'https://ema/z' },
  ], NOW);
  assert.deepEqual(meds.map((i) => i.title), ['New medicine authorised in the EU: Newmed (abc)']);
  const st = latestStat({ value: { '0': 4.0, '1': 3.7 }, status: { '1': 'e' }, dimension: { time: { category: { index: { '2026-10': 0, '2026-11': 1 } } } } });
  assert.deepEqual(st, { period: '2026-11', value: 3.7, prev: 4.0, estimate: true });
});
