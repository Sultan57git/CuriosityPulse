// Read approvals from our Cloudflare Worker (/api/approvals, public and read-only).
// Used for the 7-day no-repeat rule, yesterday's topics and the reminders.

import { SITE_URL } from '../config.ts';
import type { Approval } from '../worker.ts';
import { getJson } from './http.ts';

export async function fetchApproval(date: string): Promise<Approval | null> {
  try {
    return await getJson<Approval | null>(`${SITE_URL}/api/approvals?date=${date}`, { retries: 1, timeoutMs: 20_000 });
  } catch {
    return null; // the site being unreachable must not stop the daily jobs
  }
}
