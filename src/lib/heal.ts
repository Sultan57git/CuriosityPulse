import type { SourceResult } from './types.ts';

export const UNAVAILABLE_AFTER_HOURS = 48;

/**
 * Self-healing: on failure keep the last good data marked "stale since",
 * and "temporarily unavailable" (no items) after 48 hours.
 */
export function onFailure(
  prev: SourceResult | undefined,
  skeleton: Omit<SourceResult, 'status' | 'items'>,
  error: string,
  now: Date,
): SourceResult {
  if (!prev || prev.items.length === 0 || !prev.fetchedAt) {
    return { ...skeleton, status: 'unavailable', error, items: [] };
  }
  const staleSince = prev.staleSince ?? now.toISOString();
  const ageHours = (now.getTime() - Date.parse(prev.fetchedAt)) / 3_600_000;
  if (ageHours > UNAVAILABLE_AFTER_HOURS) {
    return { ...prev, status: 'unavailable', staleSince, error, items: [] };
  }
  return { ...prev, status: 'stale', staleSince, error };
}
