// Schedule posts on our own Facebook Page through Meta's Graph API.
// Facebook itself publishes at the exact time (scheduled_publish_time), so GitHub's timing does
// not matter. Needs META_PAGE_ID, META_PAGE_TOKEN, META_GRAPH_VERSION; off unless
// SOCIAL_POSTING_ENABLED=true. Scheduled times must be 10 minutes to 30 days ahead.

export interface ScheduleInput {
  text: string;
  link?: string;
  photoUrl?: string;
  at: Date;
}

export async function schedulePost(p: ScheduleInput): Promise<string> {
  const page = process.env.META_PAGE_ID;
  const token = process.env.META_PAGE_TOKEN;
  const version = process.env.META_GRAPH_VERSION;
  if (!page || !token || !version) throw new Error('META_PAGE_ID, META_PAGE_TOKEN and META_GRAPH_VERSION must all be set');
  const when = String(Math.floor(p.at.getTime() / 1000));
  const body = p.photoUrl
    ? new URLSearchParams({ url: p.photoUrl, caption: p.text, published: 'false', scheduled_publish_time: when, access_token: token })
    : new URLSearchParams({ message: p.text, ...(p.link ? { link: p.link } : {}), published: 'false', scheduled_publish_time: when, access_token: token });
  const res = await fetch(`https://graph.facebook.com/${version}/${page}/${p.photoUrl ? 'photos' : 'feed'}`, { method: 'POST', body, signal: AbortSignal.timeout(60_000) });
  const json = (await res.json().catch(() => ({}))) as { id?: string; post_id?: string; error?: { message?: string } };
  if (!res.ok || !(json.post_id ?? json.id)) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
  return (json.post_id ?? json.id)!;
}
