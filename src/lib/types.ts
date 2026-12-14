export interface Item {
  title: string;
  url: string;
  /** Short extra line, e.g. "about 120,000 views" or "1,204 stars". */
  detail?: string;
  /** Numeric value used for ranking/rising checks. */
  value?: number;
  /** Wikidata ID when classified. */
  qid?: string;
  /** Sport topic (athlete, team, competition, season). */
  sport?: boolean;
  /** A photo whose licence is already known (e.g. NASA APOD without copyright, The Met CC0). */
  photo?: Photo;
  /** A Wikimedia Commons file ("File:…"); its licence is checked before use. */
  commonsFile?: string;
  /** The source's own one- or two-sentence description (e.g. a GitHub repo or TV show summary). */
  summary?: string;
  /** Raw facts from the source used by the tech post templates (src/techstory.ts), e.g. { points: '488' }. */
  facts?: Record<string, string>;
}

/** A photo we may post: free licence checked, credit line ready. */
export interface Photo {
  /** Direct image URL (at most about 2048 px wide). */
  url: string;
  /** Credit line shown under the post, e.g. "Photo: Jane Doe via Wikimedia Commons, CC BY-SA 4.0". */
  credit: string;
  /** Page that shows the licence. */
  page?: string;
  width?: number;
  height?: number;
  /** Our own designed image card (src/cards.ts), not a photo. */
  card?: boolean;
}

export type SourceStatus = 'ok' | 'stale' | 'unavailable' | 'no-data';

export interface SourceResult {
  /** e.g. "wikipedia-country:GB", "arxiv:cs.AI" */
  key: string;
  source: string;
  label: string;
  scope: 'country' | 'language' | 'worldwide';
  geo?: string;
  status: SourceStatus;
  /** ISO time of the last successful fetch. */
  fetchedAt?: string;
  /** Date the data describes (YYYY-MM-DD), when the source says. */
  dataDate?: string;
  staleSince?: string;
  error?: string;
  credit: string;
  creditUrl: string;
  /** Link to see the full list at the source. */
  sourceUrl: string;
  items: Item[];
  hiddenCount?: number;
  hiddenReasons?: Record<string, number>;
}

export interface Draft {
  id: string;
  date: string;
  type: string;
  title: string;
  text: string;
  link: string;
  /** Wikidata IDs or titles shown, for the 7-day no-repeat rule. */
  topics: string[];
  /** Items shown in the post (used to find a photo and the story). */
  items?: Item[];
  /** Credit line(s), including any "not advice" note. */
  credit?: string;
  /** Hashtags after the brand hashtag (config HASHTAG). */
  tags?: string[];
}
