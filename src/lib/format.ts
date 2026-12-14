/** Wikimedia counts are bucketed: always show them as approximate. */
export function about(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return 'about 0';
  const digits = Math.floor(Math.log10(n)) + 1;
  const keep = digits <= 2 ? digits : 2;
  const factor = 10 ** (digits - keep);
  return `about ${(Math.round(n / factor) * factor).toLocaleString('en-US')}`;
}

export function num(n: number): string {
  return n.toLocaleString('en-US');
}

export function wikiTitle(article: string): string {
  return article.replace(/_/g, ' ');
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function niceDate(isoDay: string): string {
  const d = new Date(`${isoDay}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
