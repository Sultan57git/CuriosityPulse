// Sensitive people are hidden automatically (README section 4). When in doubt, hide.

export const HUMAN = 'Q5';
export const RECENT_DEATH_DAYS = 90;

/** Category words that hide a person (matched case-insensitively in English category names). */
export const SENSITIVE_CATEGORY_WORDS = [
  'death',
  'deaths',
  'killing',
  'killed',
  'murder',
  'crime',
  'criminal',
  'trial',
  'convicted',
  'conviction',
  'arrest',
  'arrested',
  'accident',
  'disaster',
  'terrorism',
  'terrorist',
  'missing person',
  'missing people',
  'assassinat',
  'suicide',
];

// Pages about deaths, crimes and disasters (not people) are hidden too.
export const SENSITIVE_EVENT_TYPES: Record<string, string> = {
  Q132821: 'murder',
  Q149086: 'homicide',
  Q3882219: 'assassination',
  Q21480300: 'mass shooting',
  Q2223653: 'terrorist attack',
  Q744913: 'aviation accident',
  Q9687: 'traffic collision',
  Q3839081: 'disaster',
  Q8065: 'natural disaster',
  Q318296: 'kidnapping',
  Q1520311: 'violent crime',
  Q7884274: 'unexplained disappearance',
  Q750215: 'mass murder',
  Q178561: 'battle',
  Q2001676: 'offensive',
};

const SENSITIVE_TITLE = /^(killing|murder|murders|death|deaths|assassination|shooting|stabbing|disappearance|kidnapping|abduction|massacre|bombing|attack|crash|trial|execution|suicide)s?\b/i;
const LIST_OF_DEATHS = /^(deaths in|list of deaths)\b/i;

export function sensitiveTitle(title: string): boolean {
  const t = title.replace(/_/g, ' ').replace(/^\d{4}(–\d{2,4})? /, '');
  return SENSITIVE_TITLE.test(t) || LIST_OF_DEATHS.test(t) || /\b(killing|murder|massacre|bombing|shooting) of\b/i.test(t);
}

// Adult, sexual-abuse and gambling pages are hidden for everyone (title or any category),
// in English, Bangla and Hindi. When in doubt, hide.
const ADULT_RE = new RegExp(
  [
    '\\bsex(ual|uality|ually|ology)?\\b',
    '\\bporn',
    'pornograph',
    '\\berotic',
    '\\bprostitut',
    '\\bnud(e|ity|ism)\\b',
    '\\bchild (sexual )?abuse',
    '\\bpaedophil|\\bpedophil',
    '\\bgambling\\b',
    '\\bbetting\\b',
    '\\bcasinos?\\b',
    '^\\.xxx$',
    // film and music piracy sites
    '\\bpiracy\\b',
    'copyright infringement',
    '\\bwarez\\b',
    '\\bbittorrent\\b',
    '\\btorrent',
    'যৌন',
    'পর্নো',
    'পতিতা',
    'জুয়া',
    'নগ্ন',
    'यौन',
    'अश्लील',
    'जुआ',
    'सट्टा',
    'वेश्या',
  ].join('|'),
  'i',
);

export function adultOrGambling(title: string, categories: string[] = []): boolean {
  const t = title.replace(/_/g, ' ');
  return ADULT_RE.test(t) || categories.some((c) => ADULT_RE.test(c.replace(/^[^:]+:/, '')));
}

export interface EntityFacts {
  qid: string;
  p31: string[];
  p106: string[];
  /** "is a list of" (P360), for list articles. */
  p360: string[];
  /** "sport" (P641): set on athletes, teams, competitions and seasons. */
  p641?: string[];
  /** Wikidata time strings, e.g. "+1990-05-12T00:00:00Z". */
  dob?: string;
  dod?: string;
  /** "convicted of" (P1399) present. */
  convicted: boolean;
}

/** Parse a Wikidata time; month/day 00 (low precision) become 01. */
export function parseWikidataTime(t: string | undefined): Date | null {
  if (!t) return null;
  const m = /^([+-]\d{1,16})-(\d{2})-(\d{2})/.exec(t);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Math.max(1, Number(m[2]));
  const day = Math.max(1, Number(m[3]));
  const d = new Date(Date.UTC(year, month - 1, day));
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Returns a hide reason, or null if the page may be shown.
 * `facts` undefined means the lookup failed: hide.
 */
export function sensitiveReason(
  facts: EntityFacts | undefined,
  categories: string[] | undefined,
  now: Date = new Date(),
): string | null {
  if (!facts) return 'lookup-failed';
  for (const q of facts.p31) if (SENSITIVE_EVENT_TYPES[q]) return `event:${SENSITIVE_EVENT_TYPES[q]}`;
  if (!facts.p31.includes(HUMAN)) return null;

  if (facts.dod) {
    const dod = parseWikidataTime(facts.dod);
    if (!dod) return 'death-date-unreadable';
    if (now.getTime() - dod.getTime() <= RECENT_DEATH_DAYS * 86_400_000) return 'recent-death';
  }
  if (facts.convicted) return 'convicted';

  const dob = parseWikidataTime(facts.dob);
  if (facts.dob && !dob) return 'birth-date-unreadable';
  if (dob) {
    const eighteen = new Date(Date.UTC(dob.getUTCFullYear() + 18, dob.getUTCMonth(), dob.getUTCDate()));
    if (eighteen.getTime() > now.getTime()) return 'minor';
  } else if (facts.p106.length === 0) {
    return 'no-birth-date-no-occupation';
  }

  if (categories === undefined) return 'categories-unknown';
  for (const c of categories) {
    if (isSensitiveCategory(c)) return 'sensitive-category';
  }
  return null;
}

// "1948 deaths", "20th-century deaths" and "BC deaths" are on every dead person's page:
// recent deaths are already handled by the 90-day rule, so these alone do not hide.
const YEAR_DEATHS = /^(\d{1,4}s?( bc| bce)?|\d{1,2}(st|nd|rd|th)-century( bc| bce)?) deaths$/i;
const SENSITIVE_RE = new RegExp(`\\b(${SENSITIVE_CATEGORY_WORDS.map((w) => w.replace(/ /g, '\\s')).join('|')})`, 'i');

export function isSensitiveCategory(category: string): boolean {
  const c = category.replace(/^Category:/i, '').trim();
  if (YEAR_DEATHS.test(c)) return false;
  return SENSITIVE_RE.test(c);
}
