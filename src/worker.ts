// Cloudflare Worker: serves the static site, plus a private admin page at /admin where the admin
// picks tomorrow's posts (owner decision 2026-12-14: approve on our own Cloudflare site).
// Approving ticks the boxes on the GitHub issue and closes it, so the same approve.yml then
// schedules the posts. Secrets (set in the Cloudflare dashboard, never in git):
//   ADMIN_PASSWORD  the admin's password for /admin
//   GITHUB_TOKEN    fine-grained token, this repository only, "Issues: read and write" + "Contents: read"

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  ADMIN_PASSWORD?: string;
  GITHUB_TOKEN?: string;
  GITHUB_REPO?: string;
}

interface Candidate { id: string; type: string; title: string; text: string; link: string; photo?: { url: string; credit: string; page?: string }; photoOf?: string }
interface Plan {
  date: string; postsPerDay: number; minPhotoPosts: number; times: string[]; candidates: Candidate[];
  approved?: { id: string; slot: number; at: string; status: string; error?: string }[]; approvedAt?: string;
}
interface Issue { number: number; title: string; body: string | null; state: string; html_url: string }

const COOKIE = 'cp_admin';
const SESSION_DAYS = 30;
const enc = new TextEncoder();

const h = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function hmac(key: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}

/** Constant-time comparison of two strings (through their HMACs). */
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

function dhakaDate(offsetDays = 0): string {
  return new Date(Date.now() + 6 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

async function gh(env: Env, path: string, init: RequestInit = {}, accept = 'application/vnd.github+json'): Promise<Response> {
  return fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: accept, 'User-Agent': 'CuriosityPulse-admin', 'X-GitHub-Api-Version': '2022-11-28', ...(init.headers ?? {}) },
  });
}

async function plan(env: Env, date: string): Promise<Plan | null> {
  const r = await gh(env, `/contents/data/plans/${date}.json?ref=main`, {}, 'application/vnd.github.raw+json');
  return r.ok ? ((await r.json()) as Plan) : null;
}

async function openIssues(env: Env): Promise<Issue[]> {
  const r = await gh(env, '/issues?labels=daily-posts&state=open&per_page=10&sort=created&direction=desc');
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  return (await r.json()) as Issue[];
}

const planDate = (body: string | null) => body?.match(/<!-- plan:(\d{4}-\d{2}-\d{2}) -->/)?.[1];

/** Tick exactly the chosen candidates in the issue body. */
export function tickBody(body: string, ids: string[]): string {
  return body.replace(/^- \[[ xX]\] \*\*([A-H])\*\*/gm, (_m, id: string) => `- [${ids.includes(id) ? 'x' : ' '}] **${id}**`);
}

export function checkPick(p: Plan, ids: string[]): string | null {
  const chosen = p.candidates.filter((c) => ids.includes(c.id));
  const need = Math.min(p.minPhotoPosts, p.candidates.filter((c) => c.photo).length);
  if (chosen.length !== p.postsPerDay) return `Please choose exactly ${p.postsPerDay} posts (you chose ${chosen.length}).`;
  if (chosen.filter((c) => c.photo).length < need) return `Please choose at least ${need} posts with a photo.`;
  return null;
}

// ---------- HTML ----------

const STYLE = `*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#f6f5f2;color:#1d1d1f}
main{max-width:760px;margin:0 auto;padding:16px}h1{font-size:22px;margin:8px 0}h2{font-size:18px;margin:24px 0 8px}
.card{background:#fff;border:1px solid #e4e2dc;border-radius:12px;padding:14px;margin:10px 0}.card.on{border-color:#d9480f;box-shadow:0 0 0 2px #d9480f33}
.card img{width:100%;max-height:340px;object-fit:cover;border-radius:8px;margin:8px 0}.row{display:flex;gap:10px;align-items:flex-start}
.row input{width:26px;height:26px;margin-top:2px;accent-color:#d9480f;flex:none}pre{white-space:pre-wrap;font:14px/1.45 system-ui,sans-serif;background:#f6f5f2;border-radius:8px;padding:10px;margin:8px 0 0}
.bar{position:sticky;bottom:0;background:#fff;border-top:1px solid #e4e2dc;padding:12px 16px;display:flex;gap:12px;align-items:center;justify-content:space-between}
button,.btn{background:#d9480f;color:#fff;border:0;border-radius:10px;padding:12px 18px;font:600 16px system-ui;cursor:pointer;text-decoration:none;display:inline-block}
button[disabled]{background:#bbb}.muted{color:#6b6b6b;font-size:14px}.ok{color:#0b7a3b}.err{color:#b42318}table{border-collapse:collapse}td,th{padding:4px 10px;text-align:left}
details summary{cursor:pointer;color:#d9480f}input[type=password]{width:100%;padding:12px;font-size:16px;border:1px solid #ccc;border-radius:10px;margin:8px 0}`;

function page(title: string, body: string): Response {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${h(title)}</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' },
  });
}

const loginPage = (msg = '') => page('Admin login', `<h1>Curiosity Pulse admin</h1>${msg ? `<p class="err">${h(msg)}</p>` : ''}
<form method="post" action="/admin/login"><input type="password" name="password" autocomplete="current-password" placeholder="Password" required autofocus><button>Log in</button></form>`);

function approvedView(p: Plan): string {
  const rows = (p.approved ?? []).map((a) => {
    const c = p.candidates.find((x) => x.id === a.id)!;
    const state = { scheduled: '<span class="ok">✅ scheduled on Facebook</span>', manual: '🕒 schedule by hand', missed: '<span class="err">⏰ time passed</span>', failed: `<span class="err">❌ ${h(a.error)}</span>` }[a.status] ?? h(a.status);
    return `<div class="card"><b>Post ${a.slot} · ${h(p.times[a.slot - 1])} Dhaka</b> · ${state}<div>${h(c.title)}</div>
${c.photo ? `<img src="${h(c.photo.url)}" alt="" loading="lazy"><a class="btn" href="${h(c.photo.url)}" download target="_blank" rel="noopener">Download photo</a> ` : ''}<button type="button" class="copy" data-t="${h(c.text)}">Copy text</button>
<details><summary>Show text</summary><pre>${h(c.text)}</pre></details></div>`;
  });
  return `<h2>${h(p.date)}: approved</h2><p class="muted">Posts marked "schedule by hand": Meta Business Suite → Planner → Create post → paste → add the photo → Schedule at the time shown.</p>${rows.join('')}`;
}

function chooseView(p: Plan, issue: Issue, error = ''): string {
  const photos = p.candidates.filter((c) => c.photo).length;
  const need = Math.min(p.minPhotoPosts, photos);
  const cards = p.candidates.map((c) => `<label class="card"><div class="row"><input type="checkbox" name="id" value="${c.id}" data-photo="${c.photo ? 1 : 0}">
<div><b>${c.id}</b> ${c.photo ? '📷' : '📝'} ${h(c.title)}</div></div>${c.photo ? `<img src="${h(c.photo.url)}" alt="" loading="lazy"><div class="muted">${h(c.photo.credit)}</div>` : ''}
<details><summary>Show the full post</summary><pre>${h(c.text)}</pre></details></label>`).join('');
  return `<h2>Choose ${p.postsPerDay} posts for ${h(p.date)}</h2>
<p class="muted">Times (Dhaka): ${p.times.map((t, i) => `${i + 1}) ${h(t)}`).join(' · ')}. At least ${need} with 📷. Chosen posts go out in the order shown.</p>
${error ? `<p class="err">${h(error)}</p>` : ''}
<form method="post" action="/admin/approve" id="f"><input type="hidden" name="issue" value="${issue.number}"><input type="hidden" name="date" value="${h(p.date)}">${cards}
<div class="bar"><span id="n">0 of ${p.postsPerDay} chosen · 0 with photo</span><button id="go" disabled>Approve</button></div></form>
<script>const f=document.getElementById('f'),n=document.getElementById('n'),go=document.getElementById('go');
f.addEventListener('change',()=>{const on=[...f.querySelectorAll('input[name=id]:checked')];const ph=on.filter(x=>x.dataset.photo==='1').length;
f.querySelectorAll('label.card').forEach(l=>l.classList.toggle('on',l.querySelector('input').checked));
n.textContent=on.length+' of ${p.postsPerDay} chosen · '+ph+' with photo';go.disabled=!(on.length===${p.postsPerDay}&&ph>=${need});});</script>`;
}

const COPY_JS = `<script>document.addEventListener('click',async e=>{const b=e.target.closest('button.copy');if(!b)return;try{await navigator.clipboard.writeText(b.dataset.t);b.textContent='Copied ✓'}catch{b.textContent='Copy failed'}setTimeout(()=>b.textContent='Copy text',2000)});</script>`;

async function adminHome(env: Env, url: URL): Promise<Response> {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) {
    return page('Admin', '<h1>Setup needed</h1><p>Add the secret <b>GITHUB_TOKEN</b> in Cloudflare (Workers → curiositypulse → Settings → Variables and Secrets).</p>');
  }
  const parts: string[] = [`<h1>Curiosity Pulse admin</h1><p class="muted">Dhaka today: ${dhakaDate()} · <a href="/admin/logout">Log out</a></p>`];
  const sent = url.searchParams.get('sent');
  if (sent) parts.push(`<p class="ok">✅ Approval sent for ${h(sent)}. Scheduling takes about a minute; refresh this page to see it.</p>`);
  const issues = (await openIssues(env)).filter((i) => (planDate(i.body) ?? '') >= dhakaDate());
  for (const issue of issues.sort((a, b) => (planDate(a.body) ?? '').localeCompare(planDate(b.body) ?? ''))) {
    const p = await plan(env, planDate(issue.body)!);
    if (p) parts.push(chooseView(p, issue, url.searchParams.get('error') ?? ''));
  }
  if (!issues.length) parts.push('<div class="card">No posts are waiting for approval. The next list arrives by 18:00 Dhaka (21:00 at the latest).</div>');
  for (const d of [dhakaDate(), dhakaDate(1)]) {
    const p = await plan(env, d);
    if (p?.approvedAt) parts.push(approvedView(p));
  }
  return page('Admin', parts.join('') + COPY_JS);
}

async function approve(env: Env, form: FormData): Promise<Response> {
  const number = Number(form.get('issue'));
  const ids = form.getAll('id').map(String).filter((x) => /^[A-H]$/.test(x));
  const r = await gh(env, `/issues/${number}`);
  if (!r.ok) return redirect(`/admin?error=${encodeURIComponent('Could not read the list from GitHub.')}`);
  const issue = (await r.json()) as Issue;
  const date = planDate(issue.body);
  const p = date ? await plan(env, date) : null;
  if (!p || issue.state !== 'open') return redirect(`/admin?error=${encodeURIComponent('This list is no longer open.')}`);
  const problem = checkPick(p, ids);
  if (problem) return redirect(`/admin?error=${encodeURIComponent(problem)}`);
  const u = await gh(env, `/issues/${number}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: tickBody(issue.body ?? '', ids), state: 'closed' }) });
  if (!u.ok) return redirect(`/admin?error=${encodeURIComponent(`GitHub refused the approval (${u.status}).`)}`);
  return redirect(`/admin?sent=${date}`);
}

const redirect = (to: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { Location: to, ...headers } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/admin')) return env.ASSETS.fetch(req);
    if (!env.ADMIN_PASSWORD) return page('Admin', '<h1>Setup needed</h1><p>Add the secret <b>ADMIN_PASSWORD</b> in Cloudflare (Workers → curiositypulse → Settings → Variables and Secrets).</p>');
    if (req.method === 'POST' && req.headers.get('Origin') !== url.origin) return new Response('Forbidden', { status: 403 });

    if (url.pathname === '/admin/login' && req.method === 'POST') {
      const pw = String((await req.formData()).get('password') ?? '');
      if (!(await same(pw, env.ADMIN_PASSWORD))) {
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
