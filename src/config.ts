// Central settings. Secrets come only from environment variables (GitHub secrets).

// Brand renamed 2026-12-14 (owner decision): TechUpdate Daily, a trending tech page.
export const SITE_NAME = 'TechUpdate Daily';
export const HASHTAG = '#TechUpdateDaily';
export const SITE_URL = (process.env.SITE_URL || 'https://curiositypulse.sultanpharu23.workers.dev').replace(/\/$/, '');
/** Where image cards are served: the "cards" branch of this repository (kept to the last few days). */
export const CARDS_URL = (process.env.CARDS_URL || `https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY || 'Sultan57git/CuriosityPulse'}/cards`).replace(/\/$/, '');
export const CONTACT_URL = process.env.CONTACT_URL || 'https://www.facebook.com/techupdate365';

// Wikimedia format: <client>/<version> (<contact>) <library>/<version>
export const USER_AGENT = `TechUpdateDaily/0.1 (${CONTACT_URL}) node/${process.versions.node}`;

export const DATA_DIR = 'data';
export const DIST_DIR = 'dist';

export interface Country {
  iso2: string;
  name: string;
}

// ISO codes (GB, not UK). Countries without Wikimedia data show "no data published".
export const COUNTRIES: Country[] = [
  { iso2: 'IN', name: 'India' },
  { iso2: 'PK', name: 'Pakistan' },
  { iso2: 'US', name: 'United States' },
  { iso2: 'GB', name: 'United Kingdom' },
  { iso2: 'CA', name: 'Canada' },
  { iso2: 'AU', name: 'Australia' },
  { iso2: 'NG', name: 'Nigeria' },
  { iso2: 'KE', name: 'Kenya' },
  { iso2: 'ZA', name: 'South Africa' },
  { iso2: 'PH', name: 'Philippines' },
  { iso2: 'IE', name: 'Ireland' },
  { iso2: 'NZ', name: 'New Zealand' },
  { iso2: 'SG', name: 'Singapore' },
];

// Global, English only (owner decision 2026-12-14): every list and post is in English.
export const LANGUAGES: { code: string; name: string }[] = [
  { code: 'en', name: 'English' },
];

export const ARXIV_CATEGORIES: { id: string; name: string }[] = [
  { id: 'cs.AI', name: 'Artificial intelligence' },
  { id: 'cs.CL', name: 'Language and computation' },
  { id: 'astro-ph', name: 'Astrophysics' },
  { id: 'q-bio', name: 'Biology' },
];

export const TOP_N = 10;

export function envFlag(name: string, defaultValue: boolean): boolean {
  const v = process.env[name];
  if (v === undefined || v === '') return defaultValue;
  return v.toLowerCase() === 'true' || v === '1';
}

// 🟠 sources (Open Library, iNaturalist, WHO, Stack Overflow, xkcd) are allowed only while we earn no money.
// Owner enabled them (2026-12-14). Switch this off before ads, sponsorship or Facebook payouts.
export const NONCOMMERCIAL_SOURCES_ENABLED = envFlag('NONCOMMERCIAL_SOURCES_ENABLED', true);

export function envNumber(name: string, defaultValue: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : defaultValue;
}
