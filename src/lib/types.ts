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
}
