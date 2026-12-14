import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXCLUDED_OCCUPATIONS, EXCLUDED_TYPES, excludedReason } from '../src/lib/filter/excluded-types.ts';
import { factsFromEntity } from '../src/lib/filter/wikidata.ts';
import { isSensitiveCategory, sensitiveReason, sensitiveTitle, type EntityFacts } from '../src/lib/filter/sensitive.ts';

const NOW = new Date('2026-12-14T00:00:00Z');
const person = (extra: Partial<EntityFacts> = {}): EntityFacts => ({
  qid: 'Q1',
  p31: ['Q5'],
  p106: ['Q937857'], // association football player
  p360: [],
  dob: '+1990-05-12T00:00:00Z',
  convicted: false,
  ...extra,
});

test('every excluded type removes the page', () => {
  for (const q of Object.keys(EXCLUDED_TYPES)) assert.match(excludedReason([q], []) ?? '', /^type:/, q);
});

test('every excluded occupation removes the person', () => {
  for (const q of Object.keys(EXCLUDED_OCCUPATIONS)) assert.match(excludedReason(['Q5'], [q]) ?? '', /^occupation:/, q);
});

test('known song, film, band and actor are removed', () => {
  assert.equal(excludedReason(['Q7366'], []), 'type:song');
  assert.equal(excludedReason(['Q11424'], []), 'type:film');
  assert.equal(excludedReason(['Q215380'], []), 'type:musical group');
  assert.equal(excludedReason(['Q5'], ['Q33999']), 'occupation:actor');
});

test('sport passes: athlete, club, competition', () => {
  assert.equal(excludedReason(['Q5'], ['Q937857']), null); // footballer
  assert.equal(excludedReason(['Q476028'], []), null); // association football club
  assert.equal(excludedReason(['Q27020041'], []), null); // sports season
  assert.equal(sensitiveReason(person(), ['Category:Living people', 'Category:English footballers'], NOW), null);
});

test('recently deceased person is hidden; long-dead is not', () => {
  assert.equal(sensitiveReason(person({ dod: '+2026-11-30T00:00:00Z' }), [], NOW), 'recent-death');
  assert.equal(sensitiveReason(person({ dob: '+1869-10-02T00:00:00Z', dod: '+1948-01-30T00:00:00Z' }), ['Category:1948 deaths'], NOW), null);
});

test('convicted person is hidden', () => {
  assert.equal(sensitiveReason(person({ convicted: true }), [], NOW), 'convicted');
});

test('minor is hidden', () => {
  assert.equal(sensitiveReason(person({ dob: '+2010-01-01T00:00:00Z' }), [], NOW), 'minor');
});

test('no birth date and no occupation is hidden', () => {
  assert.equal(sensitiveReason(person({ dob: undefined, p106: [] }), [], NOW), 'no-birth-date-no-occupation');
});

test('failed lookup is hidden', () => {
  assert.equal(sensitiveReason(undefined, [], NOW), 'lookup-failed');
  assert.equal(sensitiveReason(person(), undefined, NOW), 'categories-unknown');
});

test('sensitive categories hide a person; year-deaths and look-alike words do not', () => {
  assert.equal(sensitiveReason(person(), ['Category:People convicted of fraud'], NOW), 'sensitive-category');
  assert.ok(isSensitiveCategory('Category:Assassinated politicians'));
  assert.ok(isSensitiveCategory('Category:Missing person cases'));
  assert.ok(!isSensitiveCategory('Category:1948 deaths'));
  assert.ok(!isSensitiveCategory('Category:20th-century deaths'));
  assert.ok(!isSensitiveCategory('Category:Industrial designers'));
});

test('pages about killings, deaths and disasters are hidden', () => {
  assert.ok(sensitiveTitle('Killing_of_JonBenét_Ramsey'));
  assert.ok(sensitiveTitle('Deaths_in_2026'));
  assert.ok(sensitiveTitle('Shooting of Someone'));
  assert.ok(sensitiveTitle('Murder of Someone'));
  assert.ok(!sensitiveTitle('Tyson_Fury'));
  assert.ok(!sensitiveTitle('2027_PDC_World_Darts_Championship'));
  assert.match(sensitiveReason({ qid: 'Q2', p31: ['Q132821'], p106: [], p360: [], convicted: false }, undefined, NOW) ?? '', /^event:/);
});

test('Wikidata entity facts are read from claims', () => {
  const f = factsFromEntity('Q9', {
    claims: {
      P31: [{ mainsnak: { datavalue: { value: { id: 'Q5' } } } }],
      P106: [{ mainsnak: { datavalue: { value: { id: 'Q177220' } } } }],
      P569: [{ mainsnak: { datavalue: { value: { time: '+1989-12-13T00:00:00Z' } } } }],
      P1399: [{ mainsnak: { datavalue: { value: { id: 'Q123' } } } }],
    },
  });
  assert.deepEqual(f.p31, ['Q5']);
  assert.deepEqual(f.p106, ['Q177220']);
  assert.equal(f.dob, '+1989-12-13T00:00:00Z');
  assert.equal(f.convicted, true);
});

import { adultOrGambling } from '../src/lib/filter/sensitive.ts';

test('adult, abuse and gambling pages are hidden in English, Bangla and Hindi', () => {
  assert.ok(adultOrGambling('.xxx'));
  assert.ok(adultOrGambling('TamilRockers', ['Category:Copyright infringement']));
  assert.ok(adultOrGambling('1337x', ['Category:BitTorrent websites']));
  assert.ok(adultOrGambling('শিশুদের বাণিজ্যিক যৌন শোষণ'));
  assert.ok(adultOrGambling('सट्टा'));
  assert.ok(adultOrGambling('Some page', ['Category:Online gambling companies']));
  assert.ok(adultOrGambling('Some page', ['বিষয়শ্রেণী:যৌনতা']));
  assert.ok(!adultOrGambling('Sussex'));
  assert.ok(!adultOrGambling('Tyson Fury', ['Category:English male boxers']));
});

test('list articles about films or music are removed', () => {
  assert.equal(excludedReason(['Q13406463'], [], [], 'List of highest-grossing Indian films'), 'list:music-or-film');
  assert.equal(excludedReason(['Q13406463'], [], ['Q11424'], 'Some list'), 'list:music-or-film');
  assert.equal(excludedReason(['Q13406463'], [], [], 'List of Olympic medalists in athletics'), null);
});
