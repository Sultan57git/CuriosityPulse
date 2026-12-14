// Photos for posts: only free licences (public domain, CC0, CC BY, CC BY-SA), checked on
// Wikimedia Commons for every file, with the author and licence in the credit line.
// Non-free files (fair use on English Wikipedia), NC/ND licences and files with extra
// restrictions (personality rights, trademarks) are never used.

import { z } from 'zod';
import { getJson } from './http.ts';
import type { Item, Photo } from './types.ts';

export const MIN_WIDTH = 1080; // "high quality": at least Facebook's full feed width

const strip = (html = '') => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

/** True for licences we may post with a credit line. */
export function freeLicence(short: string): boolean {
  const s = short.trim();
  if (/\b(NC|ND)\b|non-?commercial|no ?deriv|fair use|non-free/i.test(s)) return false;
  return /^(public domain|pd\b|cc0|cc[ -]by(-sa)?\b)/i.test(s);
}

const Info = z.object({
  query: z.object({
    pages: z.array(z.object({
      missing: z.boolean().optional(),
      imageinfo: z.array(z.object({
        mime: z.string().optional(),
        width: z.number(),
        height: z.number(),
        thumburl: z.string().optional(),
        url: z.string(),
        descriptionurl: z.string(),
        extmetadata: z.record(z.string(), z.object({ value: z.unknown() })).optional(),
      })).optional(),
    })),
  }),
});

/** Commons file → Photo, or null when the licence, size or type is not suitable. */
export async function commonsPhoto(file: string): Promise<Photo | null> {
  const title = file.startsWith('File:') ? file : `File:${file}`;
  const r = Info.parse(await getJson(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=2048&titles=${encodeURIComponent(title)}`,
  ));
  const ii = r.query.pages[0]?.imageinfo?.[0];
  if (!ii || !/^image\/(jpeg|png)$/.test(ii.mime ?? '') || ii.width < MIN_WIDTH) return null;
  const meta = (k: string) => strip(String(ii.extmetadata?.[k]?.value ?? ''));
  const licence = meta('LicenseShortName');
  if (!freeLicence(licence) || meta('Restrictions') || meta('NonFree')) return null;
  const artist = meta('Artist') || meta('Credit') || 'Unknown author';
  const scale = Math.min(1, 2048 / ii.width);
  return {
    url: ii.thumburl ?? ii.url,
    credit: `Photo: ${artist.length > 80 ? artist.slice(0, 77) + '…' : artist} via Wikimedia Commons, ${licence}`,
    page: ii.descriptionurl,
    width: Math.round(ii.width * scale),
    height: Math.round(ii.height * scale),
  };
}

/** Main image (Wikidata P18) of an entity: always a Commons file. */
export async function wikidataImage(qid: string): Promise<string | null> {
  const r = await getJson<{ claims?: { P18?: { mainsnak?: { datavalue?: { value?: string } } }[] } }>(
    `https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&property=P18&entity=${encodeURIComponent(qid)}`,
  );
  return r.claims?.P18?.[0]?.mainsnak?.datavalue?.value ?? null;
}

/** Wikidata ID of an English Wikipedia article. */
export async function articleQid(title: string): Promise<string | null> {
  const r = await getJson<{ query?: { pages?: { pageprops?: { wikibase_item?: string } }[] } }>(
    `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=pageprops&ppprop=wikibase_item&redirects=1&titles=${encodeURIComponent(title)}`,
  );
  return r.query?.pages?.[0]?.pageprops?.wikibase_item ?? null;
}

const WIKI = /^https:\/\/en\.wikipedia\.org\/wiki\/(.+)$/;

/** First item with a usable photo: its own photo, its Commons file, or its Wikidata image. */
export async function photoFor(items: Item[]): Promise<{ photo: Photo; item: Item } | null> {
  for (const item of items.slice(0, 5)) {
    try {
      if (item.photo) return { photo: item.photo, item };
      let file = item.commonsFile ?? null;
      if (!file) {
        let qid = item.qid ?? null;
        const m = item.url.match(WIKI);
        if (!qid && m) qid = await articleQid(decodeURIComponent(m[1]).replace(/_/g, ' '));
        if (qid) file = await wikidataImage(qid);
      }
      if (!file) continue;
      const photo = await commonsPhoto(file);
      if (photo) return { photo, item };
    } catch {
      // one failed lookup must not stop the plan; try the next item
    }
  }
  return null;
}
