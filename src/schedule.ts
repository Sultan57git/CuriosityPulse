// Posting times (owner decision 2026-12-14), Dhaka time (UTC+6, no daylight saving):
//   1) 04:00–05:00  2) 14:00–15:00  3) 19:00–20:00  4) 21:00–22:00
// Never the exact same time: each slot moves 1–10 minutes earlier or later than the day before,
// and always stays inside its window.

export const DHAKA_OFFSET_MIN = 6 * 60;

/** Windows in minutes after midnight, Dhaka time. */
export const SLOTS: [number, number][] = [
  [4 * 60, 5 * 60],
  [14 * 60, 15 * 60],
  [19 * 60, 20 * 60],
  [21 * 60, 22 * 60],
];

/** Next day's minute for each slot: previous ± 1–10 minutes, reflected back into the window. */
export function nextTimes(prev: number[] | undefined, rand: () => number = Math.random, count = SLOTS.length): number[] {
  return SLOTS.slice(0, count).map(([lo, hi], i) => {
    const before = prev?.[i];
    if (before === undefined || before < lo || before > hi) return lo + Math.floor(rand() * (hi - lo + 1));
    const step = 1 + Math.floor(rand() * 10);
    const dir = rand() < 0.5 ? -1 : 1;
    let t = before + dir * step;
    if (t < lo || t > hi) t = before - dir * step;
    return t;
  });
}

export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const fromHhmm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

/** UTC instant of a Dhaka date (YYYY-MM-DD) and minute of the day. */
export function dhakaToUtc(date: string, min: number): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) + (min - DHAKA_OFFSET_MIN) * 60_000);
}

/** Dhaka calendar date of an instant. */
export function dhakaDate(at: Date): string {
  return new Date(at.getTime() + DHAKA_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
