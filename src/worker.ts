// Cloudflare Worker: serves the static site, plus the private admin page at /admin where the admin
// approves tomorrow's posts (owner decision 2026-12-14: approve on our own Cloudflare site).
//
// - Plans (8 candidates, times) are built by GitHub Actions and shipped with the site at /plans/DATE.json.
// - Approvals are stored in Cloudflare itself (a SQLite Durable Object, free plan): no GitHub token.
// - When the Meta token is set, approved posts are scheduled on Facebook right away
//   (scheduled_publish_time: Facebook publishes at the exact minute). Until then the page lists
//   the texts, photos and times to schedule by hand.
// - /api/approvals?date=… is public and read-only (approved posts become public anyway); the daily
//   jobs read it for the 7-day no-repeat rule and the reminders.
//
// The only required secret is ADMIN_PASSWORD (set in the Cloudflare dashboard, never in git).
// Optional, for automatic scheduling: secret META_PAGE_TOKEN, variables META_PAGE_ID, META_GRAPH_VERSION.

interface Env {
  ASSETS: { fetch(request: Request | string): Promise<Response> };
  APPROVALS: { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request | string, init?: RequestInit): Promise<Response> } };
  ADMIN_PASSWORD?: string;
  META_PAGE_TOKEN?: string;
  META_PAGE_ID?: string;
  META_GRAPH_VERSION?: string;
}

interface Candidate { id: string; draftId: string; type: string; title: string; text: string; link: string; topics: string[]; photo?: { url: string; credit: string; page?: string; card?: boolean }; comment?: string }
interface Plan { date: string; postsPerDay: number; minPhotoPosts: number; times: string[]; candidates: Candidate[] }
export interface ApprovedPost { id: string; slot: number; time: string; at: string; status: 'manual' | 'scheduled' | 'missed' | 'failed'; postId?: string; error?: string; draftId: string; topics: string[] }
export interface Approval { date: string; approvedAt: string; posts: ApprovedPost[] }

const COOKIE = 'cp_admin';
const SESSION_DAYS = 365; // owner decision 2026-12-14: stay logged in for a year on the same browser
const MIN_LEAD_MS = 15 * 60_000;
const enc = new TextEncoder();

const h = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

async function hmac(key: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}

/** Constant-time comparison (through HMACs of both strings). */
async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([hmac('cmp', a), hmac('cmp', b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

export async function sessionValue(password: string, expires: number): Promise<string> {
  return `${expires}.${await hmac(`${password}:session`, String(expires))}`;
}

async function loggedIn(req: Request, env: Env): Promise<boolean> {
  if (!env.ADMIN_PASSWORD) return false;
  const v = (req.headers.get('Cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const exp = Number(v?.split('.')[0]);
  if (!v || !Number.isFinite(exp) || exp < Date.now()) return false;
  return same(v, await sessionValue(env.ADMIN_PASSWORD, exp));
}

const dhakaDate = (offsetDays = 0) => new Date(Date.now() + 6 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
/** UTC instant of a Dhaka date and HH:MM. */
export const dhakaInstant = (date: string, hhmm: string) => new Date(Date.parse(`${date}T${hhmm}:00+06:00`));

export function checkPick(p: Plan, ids: string[]): string | null {
  const chosen = p.candidates.filter((c) => ids.includes(c.id));
  const need = Math.min(p.minPhotoPosts, p.candidates.filter((c) => c.photo).length);
  if (chosen.length !== p.postsPerDay) return `Please choose exactly ${p.postsPerDay} posts (you chose ${chosen.length}).`;
  if (chosen.filter((c) => c.photo).length < need) return `Please choose at least ${need} posts with a photo.`;
  return null;
}

// ---------- storage: one SQLite Durable Object holds every approval ----------

interface DoState { storage: { get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void> } }

export class Approvals {
  state: DoState;
  constructor(state: DoState) {
    this.state = state;
  }
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const date = url.searchParams.get('date') ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'bad date' }, 400);
    if (req.method === 'PUT') {
      await this.state.storage.put(`approval:${date}`, await req.json());
      return json({ ok: true });
    }
    return json((await this.state.storage.get<Approval>(`approval:${date}`)) ?? null);
  }
}

const store = (env: Env) => env.APPROVALS.get(env.APPROVALS.idFromName('approvals'));
async function getApproval(env: Env, date: string): Promise<Approval | null> {
  return (await (await store(env).fetch(`https://do/approval?date=${date}`)).json()) as Approval | null;
}
async function putApproval(env: Env, a: Approval): Promise<void> {
  await store(env).fetch(`https://do/approval?date=${a.date}`, { method: 'PUT', body: JSON.stringify(a) });
}

async function getPlan(env: Env, date: string): Promise<Plan | null> {
  const r = await env.ASSETS.fetch(`https://assets.local/plans/${date}.json`);
  return r.ok ? ((await r.json()) as Plan) : null;
}

// ---------- Facebook (only when the Meta token is set) ----------

const autoPosting = (env: Env) => !!(env.META_PAGE_TOKEN && env.META_PAGE_ID && env.META_GRAPH_VERSION);

async function schedule(env: Env, c: Candidate, at: Date): Promise<string> {
  const when = String(Math.floor(at.getTime() / 1000));
  const params: Record<string, string> = c.photo
    ? { url: c.photo.url, caption: c.text, published: 'false', scheduled_publish_time: when, access_token: env.META_PAGE_TOKEN! }
    : { message: c.text, link: c.link, published: 'false', scheduled_publish_time: when, access_token: env.META_PAGE_TOKEN! };
  const res = await fetch(`https://graph.facebook.com/${env.META_GRAPH_VERSION}/${env.META_PAGE_ID}/${c.photo ? 'photos' : 'feed'}`, { method: 'POST', body: new URLSearchParams(params) });
  const out = (await res.json().catch(() => ({}))) as { id?: string; post_id?: string; error?: { message?: string } };
  if (!res.ok || !(out.post_id ?? out.id)) throw new Error(out.error?.message ?? `HTTP ${res.status}`);
  return (out.post_id ?? out.id)!;
}

// ---------- HTML ----------

const STYLE = `*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#f6f5f2;color:#1d1d1f}
main{max-width:760px;margin:0 auto;padding:16px 16px 90px}h1{font-size:22px;margin:8px 0}h2{font-size:18px;margin:24px 0 8px}
.card{display:block;background:#fff;border:1px solid #e4e2dc;border-radius:12px;padding:14px;margin:10px 0}.card.on{border-color:#d9480f;box-shadow:0 0 0 2px #d9480f33}
.card img{width:100%;max-height:340px;object-fit:cover;border-radius:8px;margin:8px 0}.row{display:flex;gap:10px;align-items:flex-start}
.row input{width:26px;height:26px;margin-top:2px;accent-color:#d9480f;flex:none}pre{white-space:pre-wrap;font:14px/1.45 system-ui,sans-serif;background:#f6f5f2;border-radius:8px;padding:10px;margin:8px 0 0}
.bar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #e4e2dc;padding:12px 16px;display:flex;gap:12px;align-items:center;justify-content:center}
button,.btn{background:#d9480f;color:#fff;border:0;border-radius:10px;padding:10px 16px;font:600 15px system-ui;cursor:pointer;text-decoration:none;display:inline-block;margin:4px 4px 0 0}
button[disabled]{background:#bbb}.muted{color:#6b6b6b;font-size:14px}.ok{color:#0b7a3b}.err{color:#b42318}
details summary{cursor:pointer;color:#d9480f}input[type=password]{width:100%;padding:12px;font-size:16px;border:1px solid #ccc;border-radius:10px;margin:8px 0}`;

function page(title: string, body: string): Response {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${h(title)}</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' },
  });
}

const loginPage = (msg = '') => page('Admin login', `<h1>TechUpdate Daily admin</h1>${msg ? `<p class="err">${h(msg)}</p>` : ''}
<form method="post" action="/admin/login"><input type="password" name="password" autocomplete="current-password" placeholder="Password" required autofocus><button>Log in</button></form>`);

const STATE: Record<ApprovedPost['status'], string> = {
  scheduled: '<span class="ok">✅ scheduled on Facebook</span>',
  manual: '🕒 schedule it in Meta Business Suite',
  missed: '<span class="err">⏰ time already passed</span>',
  failed: '<span class="err">❌ Facebook refused it: schedule by hand</span>',
};

function approvedView(p: Plan, a: Approval): string {
  const cards = a.posts.map((x) => {
    const c = p.candidates.find((y) => y.id === x.id)!;
    return `<div class="card"><b>Post ${x.slot} · ${h(x.time)} Dhaka</b> · ${STATE[x.status]}${x.error ? `<div class="err muted">${h(x.error)}</div>` : ''}<div>${h(c.title)}</div>
${c.photo ? `<img src="${h(c.photo.url)}" alt="" loading="lazy"><a class="btn" href="${h(c.photo.url)}" target="_blank" rel="noopener">Download photo</a>` : ''}<button type="button" class="copy" data-t="${h(c.text)}">Copy text</button>${c.comment ? `<button type="button" class="copy" data-t="${h(c.comment)}">Copy first comment (source link)</button>` : ''}
<details><summary>Show text</summary><pre>${h(c.text)}${c.comment ? `\n\n— first comment —\n${h(c.comment)}` : ''}</pre></details></div>`;
  });
  const manual = a.posts.some((x) => x.status !== 'scheduled');
  return `<h2>${h(p.date)}: approved ✓</h2>${manual ? '<p class="muted">To schedule by hand: Meta Business Suite → Planner → Create post → paste the text → add the photo → Schedule → the date and time shown.</p>' : ''}<p class="muted">After each post goes live, add its first comment (the source link). Captions carry no links: Meta shows link-free captions more, and the source stays one tap away.</p>${cards.join('')}`;
}

function chooseView(p: Plan, error = ''): string {
  const need = Math.min(p.minPhotoPosts, p.candidates.filter((c) => c.photo).length);
  const cards = p.candidates.map((c) => `<label class="card"><div class="row"><input type="checkbox" name="id" value="${c.id}" data-photo="${c.photo ? 1 : 0}">
<div><b>${c.id}</b> ${c.photo ? '📷' : '📝'} ${h(c.title)}</div></div>${c.photo ? `<img src="${h(c.photo.url)}" alt="" loading="lazy"><div class="muted">${h(c.photo.credit)}</div>` : ''}
<details><summary>Show the full post</summary><pre>${h(c.text)}${c.comment ? `\n\n— first comment —\n${h(c.comment)}` : ''}</pre></details></label>`).join('');
  return `<h2>Choose ${p.postsPerDay} posts for ${h(p.date)}</h2>
<p class="muted">Times (Dhaka): ${p.times.map((t, i) => `${i + 1}) ${h(t)}`).join(' · ')}. At least ${need} with 📷. Chosen posts go out in the order shown.</p>
${error ? `<p class="err">${h(error)}</p>` : ''}
<form method="post" action="/admin/approve" id="f"><input type="hidden" name="date" value="${h(p.date)}">${cards}
<div class="bar"><span id="n">0 of ${p.postsPerDay} chosen · 0 with photo</span><button id="go" disabled>Approve</button></div></form>
<script>const f=document.getElementById('f'),n=document.getElementById('n'),go=document.getElementById('go');
f.addEventListener('change',()=>{const on=[...f.querySelectorAll('input[name=id]:checked')];const ph=on.filter(x=>x.dataset.photo==='1').length;
f.querySelectorAll('label.card').forEach(l=>l.classList.toggle('on',l.querySelector('input').checked));
n.textContent=on.length+' of ${p.postsPerDay} chosen · '+ph+' with photo';go.disabled=!(on.length===${p.postsPerDay}&&ph>=${need});});</script>`;
}

const COPY_JS = `<script>document.addEventListener('click',async e=>{const b=e.target.closest('button.copy');if(!b)return;try{await navigator.clipboard.writeText(b.dataset.t);b.textContent='Copied ✓'}catch{b.textContent='Copy failed'}setTimeout(()=>b.textContent='Copy text',2000)});</script>`;

async function adminHome(env: Env, url: URL): Promise<Response> {
  const parts = [`<h1>TechUpdate Daily admin</h1><p class="muted">Dhaka today: ${dhakaDate()} · ${autoPosting(env) ? 'Facebook auto-scheduling: on' : 'Facebook auto-scheduling: off (schedule by hand)'} · <a href="/admin/logout">Log out</a></p>`];
  const error = url.searchParams.get('error') ?? '';
  if (error) parts.push(`<p class="err">${h(error)}</p>`);
  let waiting = false;
  for (const d of [dhakaDate(1), dhakaDate()]) {
    const p = await getPlan(env, d);
    if (!p) continue;
    const a = await getApproval(env, d);
    if (a) parts.push(approvedView(p, a));
    else if (d === dhakaDate(1)) {
      parts.push(chooseView(p));
      waiting = true;
    }
  }
  if (!waiting && !(await getPlan(env, dhakaDate(1)))) parts.push(`<div class="card">Tomorrow's list is not ready yet. It arrives by 18:00 Dhaka (21:00 at the latest).</div>`);
  return page('Admin', parts.join('') + COPY_JS);
}

async function approve(env: Env, form: FormData): Promise<Response> {
  const date = String(form.get('date') ?? '');
  const ids = form.getAll('id').map(String).filter((x) => /^[A-H]$/.test(x));
  const p = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await getPlan(env, date) : null;
  if (!p) return redirect(`/admin?error=${encodeURIComponent('That list was not found.')}`);
  if (await getApproval(env, date)) return redirect('/admin');
  const problem = checkPick(p, ids);
  if (problem) return redirect(`/admin?error=${encodeURIComponent(problem)}`);
  const chosen = p.candidates.filter((c) => ids.includes(c.id));
  const posts: ApprovedPost[] = [];
  for (const [i, c] of chosen.entries()) {
    const at = dhakaInstant(date, p.times[i]);
    const post: ApprovedPost = { id: c.id, slot: i + 1, time: p.times[i], at: at.toISOString(), status: 'manual', draftId: c.draftId, topics: c.topics };
    if (at.getTime() - Date.now() < MIN_LEAD_MS) post.status = 'missed';
    else if (autoPosting(env)) {
      try {
        post.postId = await schedule(env, c, at);
        post.status = 'scheduled';
      } catch (e) {
        post.status = 'failed';
        post.error = e instanceof Error ? e.message : String(e);
      }
    }
    posts.push(post);
  }
  await putApproval(env, { date, approvedAt: new Date().toISOString(), posts });
  return redirect('/admin');
}

const redirect = (to: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { Location: to, ...headers } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/approvals') {
      const date = url.searchParams.get('date') ?? '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'date=YYYY-MM-DD required' }, 400);
      return json(await getApproval(env, date));
    }
    if (!url.pathname.startsWith('/admin')) return env.ASSETS.fetch(req);
    if (!env.ADMIN_PASSWORD) return page('Admin', '<h1>One step left</h1><p>In Cloudflare: Workers &amp; Pages → curiositypulse → Settings → Variables and Secrets → Add → type <b>Secret</b>, name <b>ADMIN_PASSWORD</b>, value: your password. Then reload this page.</p>');
    // Same-site check: Origin must match, or (browsers that send Origin: null) Sec-Fetch-Site must be same-origin.
    if (req.method === 'POST' && req.headers.get('Origin') !== url.origin && req.headers.get('Sec-Fetch-Site') !== 'same-origin') return new Response('Forbidden', { status: 403 });

    if (url.pathname === '/admin/login' && req.method === 'POST') {
      const pw = String((await req.formData()).get('password') ?? '');
      if (!(await same(pw.trim(), env.ADMIN_PASSWORD.trim()))) { // ignore spaces or a newline pasted around the password
        await new Promise((r) => setTimeout(r, 1500)); // slow down guessing
        return loginPage('Wrong password.');
      }
      const exp = Date.now() + SESSION_DAYS * 86_400_000;
      return redirect('/admin', { 'Set-Cookie': `${COOKIE}=${await sessionValue(env.ADMIN_PASSWORD, exp)}; Path=/admin; Max-Age=${SESSION_DAYS * 86_400}; HttpOnly; Secure; SameSite=Strict` });
    }
    if (url.pathname === '/admin/logout') return redirect('/admin', { 'Set-Cookie': `${COOKIE}=; Path=/admin; Max-Age=0; HttpOnly; Secure; SameSite=Strict` });
    if (!(await loggedIn(req, env))) return loginPage();
    try {
      if (url.pathname === '/admin/approve' && req.method === 'POST') return await approve(env, await req.formData());
      return await adminHome(env, url);
    } catch (e) {
      return page('Admin', `<h1>Something went wrong</h1><p class="err">${h(e instanceof Error ? e.message : e)}</p><p><a href="/admin">Try again</a></p>`);
    }
  },
};
