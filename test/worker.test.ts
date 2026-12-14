import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker, { checkPick, sessionValue, tickBody } from '../src/worker.ts';

const plan = {
  date: '2099-01-02', postsPerDay: 4, minPhotoPosts: 2, times: ['04:07', '14:33', '19:12', '21:48'],
  candidates: 'ABCDEFGH'.split('').map((id, i) => ({ id, type: 't', title: `Post ${id}`, text: `Text ${id}`, link: 'l', photo: i < 3 ? { url: `https://img/${id}.jpg`, credit: 'c' } : undefined })),
};
const body = `<!-- plan:2099-01-02 -->\n${plan.candidates.map((c) => `- [ ] **${c.id}** ${c.title}`).join('\n')}`;
const env = { ASSETS: { fetch: async () => new Response('static') }, ADMIN_PASSWORD: 'correct horse battery staple', GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' };
const site = 'https://cp.example';

test('worker: static pages pass through; admin needs a login', async () => {
  assert.equal(await (await worker.fetch(new Request(`${site}/`), env)).text(), 'static');
  assert.match(await (await worker.fetch(new Request(`${site}/admin`), env)).text(), /type="password"/);
  const bad = await worker.fetch(new Request(`${site}/admin/login`, { method: 'POST', headers: { Origin: site }, body: new URLSearchParams({ password: 'nope' }) }), env);
  assert.match(await bad.text(), /Wrong password/);
  const csrf = await worker.fetch(new Request(`${site}/admin/login`, { method: 'POST', headers: { Origin: 'https://evil.example' }, body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) }), env);
  assert.equal(csrf.status, 403);
  const ok = await worker.fetch(new Request(`${site}/admin/login`, { method: 'POST', headers: { Origin: site }, body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) }), env);
  assert.equal(ok.status, 303);
  assert.match(ok.headers.get('Set-Cookie') ?? '', /^cp_admin=\d+\.[0-9a-f]{64}; Path=\/admin;.*HttpOnly; Secure; SameSite=Strict/);
});

test('worker: approval ticks exactly the chosen posts and closes the issue', async () => {
  assert.equal(checkPick(plan, ['D', 'E', 'F', 'G']), 'Please choose at least 2 posts with a photo.');
  assert.equal(checkPick(plan, ['A', 'B', 'C']), 'Please choose exactly 4 posts (you chose 3).');
  assert.equal(checkPick(plan, ['A', 'B', 'D', 'E']), null);
  assert.match(tickBody(body.replace('- [ ] **H**', '- [x] **H**'), ['A', 'C']), /- \[x\] \*\*A\*\*[\s\S]*- \[ \] \*\*B\*\*[\s\S]*- \[x\] \*\*C\*\*[\s\S]*- \[ \] \*\*H\*\*/);

  const calls: { url: string; method: string; body?: string }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body as string | undefined });
    if (url.includes('/contents/data/plans/')) return new Response(JSON.stringify(plan));
    if (url.endsWith('/issues/7') && (init?.method ?? 'GET') === 'GET') return new Response(JSON.stringify({ number: 7, title: 't', body, state: 'open', html_url: '' }));
    return new Response('{}');
  }) as typeof fetch;
  try {
    const cookie = `cp_admin=${await sessionValue(env.ADMIN_PASSWORD, Date.now() + 60_000)}`;
    const form = new URLSearchParams([['issue', '7'], ['id', 'A'], ['id', 'B'], ['id', 'D'], ['id', 'E']]);
    const res = await worker.fetch(new Request(`${site}/admin/approve`, { method: 'POST', headers: { Origin: site, Cookie: cookie }, body: form }), env);
    assert.equal(res.headers.get('Location'), '/admin?sent=2099-01-02');
    const patch = calls.find((c) => c.method === 'PATCH');
    assert.ok(patch);
    const sent = JSON.parse(patch.body!);
    assert.equal(sent.state, 'closed');
    assert.deepEqual([...sent.body.matchAll(/- \[x\] \*\*([A-H])\*\*/g)].map((m: RegExpMatchArray) => m[1]), ['A', 'B', 'D', 'E']);
  } finally {
    globalThis.fetch = realFetch;
  }
});
