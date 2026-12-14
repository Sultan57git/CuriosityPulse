// Checks that every Wikidata ID in our filter lists still means what we think it means.
// A wrong ID once hid every "sporting event"; this check fails loudly if labels drift.

import { ATHLETE_OCCUPATIONS } from './lib/filter/wikidata.ts';
import { EXCLUDED_OCCUPATIONS, EXCLUDED_TYPES } from './lib/filter/excluded-types.ts';
import { SENSITIVE_EVENT_TYPES } from './lib/filter/sensitive.ts';
import { getJson } from './lib/http.ts';

const expected: Record<string, string> = { ...EXCLUDED_TYPES, ...EXCLUDED_OCCUPATIONS, ...SENSITIVE_EVENT_TYPES };
const ids = [...new Set([...Object.keys(expected), ...ATHLETE_OCCUPATIONS])];
const problems: string[] = [];

for (let i = 0; i < ids.length; i += 50) {
  const group = ids.slice(i, i + 50);
  const r = await getJson<{ entities: Record<string, { labels?: { en?: { value: string } }; missing?: string }> }>(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&props=labels&languages=en&format=json&ids=${group.join('|')}`,
  );
  for (const id of group) {
    const label = r.entities[id]?.labels?.en?.value;
    if (!label) problems.push(`${id}: no English label (deleted or merged?)`);
    else if (expected[id] && label.toLowerCase() !== expected[id].toLowerCase()) problems.push(`${id}: we say "${expected[id]}", Wikidata says "${label}"`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`all ${ids.length} Wikidata IDs check out`);
}
