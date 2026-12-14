import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker, { Approvals, checkPick, dhakaInstant, sessionValue } from '../src/worker.ts';

const tomorrow = new Date(Date.now() + 6 * 3_600_000 + 86_400_000).toISOString().slice(0, 10);
const plan = {
  date: tomorrow, postsPerDay: 4, minPhotoPosts: 2, times: ['04:07', '14:33', '19:12', '21:48'],
  candidates: 'ABCDEFGH'.split('').map((id, i) => ({ id, draftId: `d:${id}`, type: 't', title: `Post ${id}`, text: `Text ${id}`, link: 'l', topics: [`Q${i}`], photo: i < 3 ? { url: `https://img/${id}.jpg`, credit: 'c' } : undefined })),
};

function makeEnv(extra: Record<string, string> = {}) {
  const mem = new Map<string, unknown>();
  const durable = new Approvals({ storage: { get: async <T,>(k: string) => mem.get(k) as T, put: async (k: string, v: unknown) => void mem.set(k, v) } });
  return {
    mem,
    env: {
      ASSETS: { fetch: async (r: Request | string) => (String(typeof r === 'string' ? r : r.url).endsWith(`/plans/${tomorrow}.json`) ? new Response(JSON.stringify(plan)) : new Response('static', { status: String(typeof r === 'string' ? r : r.url).includes('/plans/') ? 404 : 200 })) },
      APPROVALS: { idFromName: () => 'id', get: () => ({ fetch: (r: Request | string, init?: RequestInit) => durable.fetch(new Request(r, init)) }) },
      ADMIN_PASSWORD: 'correct horse battery staple',
      ...extra,
    },
  };
}
const site = 'https://cp.example';
const post = (path: string, form: URLSearchParams, headers: Record<string, string> = {}) => new Request(`${site}${path}`, { method: 'POST', headers: { Origin: site, ...headers }, body: form });

test('worker: static pages pass through; admin needs the password; cross-site posts refused', async () => {
  const { env } = makeEnv();
  assert.equal(await (await worker.fetch(new Request(`${site}/`), env)).text(), 'static');
  assert.match(await (await worker.fetch(new Request(`${site}/admin`), env)).text(), /type="password"/);
  assert.match(await (await worker.fetch(post('/admin/login', new URLSearchParams({ password: 'nope' })), env)).text(), /Wrong password/);
  assert.equal((await worker.fetch(post('/admin/login', new URLSearchParams({ password: env.ADMIN_PASSWORD }), { Origin: 'https://evil.example' }), env)).status, 403);
  const ok = await worker.fetch(post('/admin/login', new URLSearchParams({ password: env.ADMIN_PASSWORD })), env);
  assert.equal(ok.status, 303);
  assert.match(ok.headers.get('Set-Cookie') ?? '', /^cp_admin=\d+\.[0-9a-f]{64}; Path=\/admin;.*HttpOnly; Secure; SameSite=Strict/);
  const { env: noPw } = makeEnv();
  delete (noPw as { ADMIN_PASSWORD?: string }).ADMIN_PASSWORD;
  assert.match(await (await worker.fetch(new Request(`${site}/admin`), noPw)).text(), /ADMIN_PASSWORD/);
});

test('worker: approve 4 (2+ photos) is stored in Cloudflare and shown; public API returns it', async () => {
  assert.equal(checkPick(plan, ['D', 'E', 'F', 'G']), 'Please choose at least 2 posts with a photo.');
  assert.equal(checkPick(plan, ['A', 'B', 'C']), 'Please choose exactly 4 posts (you chose 3).');
  assert.equal(dhakaInstant('2026-12-15', '04:07').toISOString(), '2026-12-14T22:07:00.000Z');

  const { env } = makeEnv();
  const cookie = `cp_admin=${await sessionValue(env.ADMIN_PASSWORD, Date.now() + 60_000)}`;
  const home = await (await worker.fetch(new Request(`${site}/admin`, { headers: { Cookie: cookie } }), env)).text();
  assert.match(home, new RegExp(`Choose 4 posts for ${tomorrow}`));

  const bad = await worker.fetch(post('/admin/approve', new URLSearchParams([['date', tomorrow], ['id', 'D'], ['id', 'E'], ['id', 'F'], ['id', 'G']]), { Cookie: cookie }), env);
  assert.match(bad.headers.get('Location') ?? '', /error=Please%20choose%20at%20least%202/);

  const res = await worker.fetch(post('/admin/approve', new URLSearchParams([['date', tomorrow], ['id', 'A'], ['id', 'B'], ['id', 'D'], ['id', 'E']]), { Cookie: cookie }), env);
  assert.equal(res.headers.get('Location'), '/admin');
  const api = await (await worker.fetch(new Request(`${site}/api/approvals?date=${tomorrow}`), env)).json() as { posts: { id: string; time: string; status: string; topics: string[] }[] };
  assert.deepEqual(api.posts.map((p) => `${p.id}@${p.time}:${p.status}`), ['A@04:07:manual', 'B@14:33:manual', 'D@19:12:manual', 'E@21:48:manual']);
  assert.deepEqual(api.posts[2].topics, ['Q3']);
  const after = await (await worker.fetch(new Request(`${site}/admin`, { headers: { Cookie: cookie } }), env)).text();
  assert.match(after, /approved ✓/);
  assert.match(after, /Copy text/);
});

test('worker: a same-origin form post with Origin: null (Sec-Fetch-Site) is accepted', async () => {
  const { env } = makeEnv();
  const ok = await worker.fetch(post('/admin/login', new URLSearchParams({ password: env.ADMIN_PASSWORD }), { Origin: 'null', 'Sec-Fetch-Site': 'same-origin' }), env);
  assert.equal(ok.status, 303);
  const bad = await worker.fetch(post('/admin/login', new URLSearchParams({ password: env.ADMIN_PASSWORD }), { Origin: 'null', 'Sec-Fetch-Site': 'cross-site' }), env);
  assert.equal(bad.status, 403);
});
