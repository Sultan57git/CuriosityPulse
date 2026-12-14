import assert from 'node:assert/strict';
import { test } from 'node:test';
import { about, factLine, firstSentences, makeStory, metaDescription } from '../src/story.ts';
import type { Draft, Item } from '../src/lib/types.ts';

const it = (title: string, url = `https://en.wikipedia.org/wiki/${title.replace(/ /g, '_')}`, detail?: string): Item => ({ title, url, detail });
const draft = (type: string, items: Item[], title = 'What the United States is reading on Wikipedia (13 Dec 2026)'): Draft =>
  ({ id: `d:${type}`, date: '2026-12-14', type, title, text: 'list', link: items[0].url, topics: [], items, credit: 'Data: Wikimedia (CC0)', tags: ['#Wikipedia'] });

test('story: sentences, relevance and facts', () => {
  assert.equal(firstSentences('The U.S. Army was founded in 1775. It is old. And this sentence is far too long to fit in the limit.', 60), 'The U.S. Army was founded in 1775. It is old.');
  assert.ok(about('Coleman Owen', 'Coleman Owen is an American football player.'));
  assert.ok(!about('Karen Velez', 'The following is a list of magazine models of 1984.'));
  assert.ok(!about('Global temperature in November 2026', 'Historical and spatial comparisons of meteorological data.'));
  assert.equal(metaDescription('<meta property="og:description" content="Tropical cyclones Kaani and Bertrand spun over the Indian Ocean.">'), 'Tropical cyclones Kaani and Bertrand spun over the Indian Ocean.');
  assert.equal(factLine(it('Earthquake M5.9 - western Indian-Antarctic Ridge', 'https://usgs', '9 Dec 2026')), 'A magnitude 5.9 earthquake struck the western Indian-Antarctic Ridge on 9 Dec 2026.');
  assert.match(factLine(it('Asteroid 2026 XT4 passes Earth', 'https://jpl', "0.6 times the Moon's distance · 2026-Dec-14")), /flies past Earth on 14 Dec 2026, at 0\.6 times the Earth–Moon distance/);
});

test('story: one item told in plain words; politics, adult and unexplained names are never shown', async () => {
  const items = [it('Gadi Eisenkot'), it('Karen Velez'), it('Coleman Owen'), it('Jeremiah Smith (American football)')];
  const words: Record<string, string | null> = {
    'Gadi Eisenkot': 'Gadi Eisenkot is an Israeli politician who has served as prime minister.',
    'Karen Velez': null,
    'Coleman Owen': 'Coleman Owen is an American football wide receiver for the Green Bay Packers.',
    'Jeremiah Smith (American football)': 'Jeremiah Smith is an American college football wide receiver.',
  };
  const s = await makeStory(draft('reading', items), undefined, async (i) => (words[i.title] ? { text: words[i.title]!, from: 'Wikipedia (CC BY-SA)', url: i.url } : null));
  assert.equal(s.told, true);
  assert.equal(s.lead.title, 'Coleman Owen');
  assert.match(s.text, /^👀 Why is the United States reading about Coleman Owen\?\n\nColeman Owen is an American football/);
  assert.match(s.text, /Also trending:\n• Jeremiah Smith/);
  assert.doesNotMatch(s.text, /Eisenkot|Velez/);
  assert.match(s.text, /Summary: Wikipedia \(CC BY-SA\)\n#TechUpdateDaily #Wikipedia$/);

  const none = await makeStory(draft('reading', [it('Karen Velez')]), undefined, async () => null);
  assert.equal(none.skip, true);

  const earth = await makeStory(draft('earth', [it('Earthquake M5.9 - western Indian-Antarctic Ridge', 'https://earthquake.usgs.gov/x', '9 Dec 2026')]), undefined, async () => null);
  assert.match(earth.text, /^✨|^🌍 A magnitude 5\.9 earthquake struck/);
});

test('cards: our own image for tech posts, no emoji, security prefix dropped, short source', async () => {
  const { cardHtml } = await import('../src/cards.ts');
  const html = cardHtml({ kind: 'Security alert', headline: '🔐 Security alert: Vite flaw under active attack', sub: 'x'.repeat(300), source: 'CISA Known Exploited Vulnerabilities (CC0)', also: ['A', 'B', 'C'] });
  assert.match(html, /<h1>Vite flaw under active attack<\/h1>/);
  assert.match(html, /Source: CISA</);
  assert.match(html, /More alerts<\/b>• A<br>• B<\/div>/);
  assert.doesNotMatch(html, /🔐/);
});
