// New US federal rules from the Federal Register (public domain). Official titles and links only.

import { z } from 'zod';
import { TOP_N } from '../config.ts';
import { niceDate } from '../lib/format.ts';
import { getJson } from '../lib/http.ts';
import type { SourceResult } from '../lib/types.ts';

export async function federalRules(now = new Date()): Promise<SourceResult> {
  const D = z.object({ title: z.string(), html_url: z.string(), publication_date: z.string(), agencies: z.array(z.object({ name: z.string().optional() })).optional() });
  const r = z.object({ results: z.array(D) }).parse(
    await getJson(`https://www.federalregister.gov/api/v1/documents.json?conditions%5Bsignificant%5D=1&conditions%5Btype%5D%5B%5D=RULE&order=newest&per_page=${TOP_N * 2}`),
  );
  const items = r.results
    .filter((d) => !/;\s*Correction$|^Technical (amendment|correction)/i.test(d.title))
    .slice(0, TOP_N)
    .map((d) => {
      const t = d.title.replace(/\s+/g, ' ').trim();
      const agency = d.agencies?.[0]?.name?.replace(/,\s*$/, '');
      return {
        title: `New federal rule${agency ? ` (${agency})` : ''}: ${t.length > 120 ? t.slice(0, 117).replace(/\s+\S*$/, '') + '…' : t}`,
        url: d.html_url,
        detail: `published ${niceDate(d.publication_date)}`,
      };
    });
  return {
    key: 'civic:rules', source: 'Federal Register', label: 'New significant US federal rules', scope: 'worldwide', status: 'ok', fetchedAt: now.toISOString(),
    credit: 'Data: Federal Register (federalregister.gov)', creditUrl: 'https://www.federalregister.gov/reader-aids/developer-resources', sourceUrl: 'https://www.federalregister.gov/documents/search?conditions%5Bsignificant%5D=1', items,
  };
}
