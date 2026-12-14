// Static site for Cloudflare Pages: renders data/*.json into dist/.

import { cp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Latest, RunLog } from './collect.ts';
import { COUNTRIES, DIST_DIR, LANGUAGES, SITE_NAME, SITE_URL } from './config.ts';
import { escapeHtml as h, niceDate } from './lib/format.ts';
import { paths, readJson, writeText } from './lib/store.ts';
import type { Draft, SourceResult } from './lib/types.ts';

const fmtTime = (iso?: string) => (iso ? `${iso.slice(0, 16).replace('T', ' ')} UTC` : 'never');

function layout(title: string, body: string, path: string, description = 'What the world is reading, searching, researching and building today, from open and official data.'): string {
  const nav = [
    ['/', 'Today'],
    ['/worldwide/', 'Worldwide'],
    ['/posts/', 'Ready to post'],
    ['/sources/', 'Sources'],
    ['/methodology/', 'Methodology'],
  ]
    .map(([href, label]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${label}</a>`)
    .join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${h(title === SITE_NAME ? title : `${title} · ${SITE_NAME}`)}</title>
<meta name="description" content="${h(description)}">
<meta property="og:title" content="${h(title)}">
<meta property="og:description" content="${h(description)}">
<meta property="og:url" content="${SITE_URL}${path}">
<meta property="og:site_name" content="${SITE_NAME}">
<link rel="canonical" href="${SITE_URL}${path}">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<header class="top"><div class="wrap"><a class="brand" href="/"><span class="dot"></span>${SITE_NAME}</a><nav>${nav}</nav></div></header>
<main class="wrap">${body}</main>
<footer class="wrap foot">
<p>${SITE_NAME} shows what people are interested in, from open and official data. Every item links to its source. No music, film or celebrity gossip. No scores or fixtures.</p>
<p><a href="https://www.facebook.com/curiositypulse24" rel="noopener"><b>Follow on Facebook</b></a> · <a href="/about/">About &amp; takedowns</a> · <a href="/privacy/">Privacy</a> · <a href="/status/">Pipeline status</a> · <a href="/methodology/">Methodology</a></p>
</footer>
</body>
</html>
`;
}

function statusNote(s: SourceResult): string {
  if (s.status === 'stale') return `<p class="note warn">Stale since ${h(fmtTime(s.staleSince))}: showing the last good data.</p>`;
  if (s.status === 'unavailable') return `<p class="note warn">Temporarily unavailable.</p>`;
  if (s.status === 'no-data') return `<p class="note">No data published for this day.</p>`;
  return '';
}

function column(s: SourceResult | undefined, id?: string, limit = 10): string {
  if (!s) return '';
  const items = s.items
    .slice(0, limit)
    .map(
      (it) =>
        `<li><a href="${h(it.url)}" rel="noopener">${h(it.title)}</a>${it.detail ? `<span class="detail">${h(it.detail)}</span>` : ''}</li>`,
    )
    .join('');
  const day = s.dataDate ? ` · data for ${niceDate(s.dataDate)}` : '';
  return `<section class="card"${id ? ` id="${h(id)}"` : ''}>
<h3>${h(s.label)}</h3>
${statusNote(s)}
${items ? `<ol>${items}</ol>` : ''}
<p class="meta">Fetched ${h(fmtTime(s.fetchedAt))}${h(day)} · <a href="${h(s.creditUrl)}" rel="noopener">${h(s.credit)}</a> · <a href="${h(s.sourceUrl)}" rel="noopener">source</a></p>
</section>`;
}

function home(latest: Latest, drafts: Draft[]): string {
  const s = latest.sources;
  const countries = COUNTRIES.map((c) => {
    const w = s[`wikipedia-country:${c.iso2}`];
    const g = s[`google-trends:${c.iso2}`];
    const top = (w?.items.length ? w.items : g?.items ?? []).slice(0, 3);
    return `<a class="country" href="/c/${c.iso2.toLowerCase()}/">
<strong>${h(c.name)}</strong>
${top.length ? `<ol>${top.map((i) => `<li>${h(i.title)}</li>`).join('')}</ol>` : '<p class="note">No data published today</p>'}
</a>`;
  }).join('');
  return layout(
    SITE_NAME,
    `<section class="hero">
<h1>What the world is curious about today</h1>
<p>Most-read pages, trending searches, new research and rising projects, from open and official data. Updated ${h(fmtTime(latest.generatedAt))}.</p>
<p><a class="btn" href="/posts/">${drafts.length} posts ready to share →</a></p>
</section>
<h2>By country</h2>
<div class="grid countries">${countries}</div>
<h2>Worldwide</h2>
<div class="grid">${column(s['github:rising'], undefined, 5)}${column(s['huggingface:models'], undefined, 5)}${column(s['hackernews:top'], undefined, 5)}</div>
<p><a href="/worldwide/">All worldwide lists →</a></p>`,
    '/',
  );
}

function countryPage(latest: Latest, iso2: string, name: string): string {
  const s = latest.sources;
  return layout(
    `${name} today`,
    `<h1>${h(name)}</h1>
<p class="lede">What people in ${h(name)} are reading and searching. Country data only; worldwide lists are on the <a href="/worldwide/">worldwide page</a>.</p>
<div class="grid two">${column(s[`wikipedia-country:${iso2}`]) || '<section class="card"><p class="note">No data published.</p></section>'}${column(s[`google-trends:${iso2}`])}</div>`,
    `/c/${iso2.toLowerCase()}/`,
    `Most-read Wikipedia pages and trending searches in ${name} today.`,
  );
}

function worldwide(latest: Latest): string {
  const s = latest.sources;
  const langs = LANGUAGES.map((l) => column(s[`wikipedia-language:${l.code}`], `lang-${l.code}`)).join('');
  const arxiv = Object.values(s).filter((x) => x.source === 'arXiv' || x.key.startsWith('science:')).map((x) => column(x)).join('');
  const space = Object.values(s).filter((x) => x.key.startsWith('space:')).map((x) => column(x)).join('');
  const techExtra = Object.values(s).filter((x) => x.key.startsWith('tech:')).map((x) => column(x)).join('');
  const group = (prefix: string) => Object.values(s).filter((x) => x.key.startsWith(prefix)).map((x) => column(x)).join('');
  return layout(
    'Worldwide',
    `<h1>Worldwide</h1>
<p class="lede">These lists have no country dimension.</p>
<h2 id="reading">Reading worldwide</h2><div class="grid two">${langs}</div>
<h2 id="research">Science and research</h2><div class="grid two">${arxiv}</div>
<h2 id="building">Building</h2><div class="grid">${column(s['github:rising'])}${column(s['huggingface:models'])}${column(s['hackernews:top'])}${techExtra}</div>
<h2 id="space">Space</h2><div class="grid two">${space}</div>
<h2 id="health">Health</h2><p class="note">Information only, not medical advice. Preprints are not yet peer-reviewed.</p><div class="grid two">${group('health:')}</div>
<h2 id="earth">Earth and nature</h2><div class="grid two">${group('earth:')}</div>
<h2 id="history">On this day</h2><div class="grid two">${group('history:')}</div>
<h2 id="learn">Learn something</h2><div class="grid two">${group('learn:')}</div>
<h2 id="books">Books</h2><div class="grid two">${group('books:')}</div>
<h2 id="dev">For developers</h2><div class="grid two">${group('dev:')}</div>
<h2 id="climate">Climate and weather</h2><div class="grid two">${group('climate:')}</div>
<h2 id="safety">Safety recalls (US)</h2><div class="grid two">${group('safety:')}${column(s['health:recalls'])}</div>
<h2 id="economy">The US economy in numbers</h2><p class="note">Official statistics, not financial advice.</p><div class="grid two">${group('economy:')}</div>
<h2 id="travel">Travel safety</h2><div class="grid two">${group('travel:')}</div>
<h2 id="community">Ways to help</h2><div class="grid two">${group('community:')}</div>
<h2 id="civic">New US federal rules</h2><div class="grid two">${group('civic:')}</div>
<h2 id="eu">Europe</h2><p class="note">Official EU data. Information only, not medical or financial advice.</p><div class="grid two">${group('eu:')}</div>`,
    '/worldwide/',
  );
}

function postsPage(drafts: Draft[], date: string): string {
  const cards = drafts
    .map(
      (d, i) => `<article class="card post">
<div class="post-head"><h3>${h(d.title)}</h3><button class="btn copy" data-target="p${i}">Copy</button></div>
<pre id="p${i}">${h(d.text)}</pre>
</article>`,
    )
    .join('');
  return layout(
    'Ready to post',
    `<h1>Ready to post</h1>
<p class="lede">Drafts for ${date ? h(niceDate(date)) : 'today'}, built only from items already published on this site, so every filter has run. Press <b>Copy</b>, then paste into the Facebook Page. Each draft keeps its source credit; please do not remove it.</p>
${cards || '<p class="note">No drafts yet.</p>'}
<script>
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button.copy');
  if (!b) return;
  const text = document.getElementById(b.dataset.target).textContent;
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied ✓'; }
  catch { const r = document.createRange(); r.selectNodeContents(document.getElementById(b.dataset.target)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Press Ctrl+C'; }
  setTimeout(() => (b.textContent = 'Copy'), 2000);
});
</script>`,
    '/posts/',
  );
}

function sourcesPage(latest: Latest): string {
  const rows = Object.values(latest.sources)
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(
      (s) =>
        `<tr><td>${h(s.label)}</td><td><span class="pill ${s.status}">${s.status}</span></td><td>${h(fmtTime(s.fetchedAt))}</td><td>${s.items.length}</td><td>${s.hiddenCount ?? 0}</td><td><a href="${h(s.creditUrl)}" rel="noopener">${h(s.credit)}</a></td><td>${h(s.error ?? '')}</td></tr>`,
    )
    .join('');
  return layout(
    'Sources',
    `<h1>Sources</h1>
<p class="lede">Every source, its state, last fetch and errors. Hidden = items removed by the music/film filter, the sensitive-people rule, failed lookups or takedowns.</p>
<div class="tablewrap"><table><thead><tr><th>List</th><th>Status</th><th>Last fetch</th><th>Shown</th><th>Hidden</th><th>Credit</th><th>Error</th></tr></thead><tbody>${rows}</tbody></table></div>`,
    '/sources/',
  );
}

function statusPage(runs: RunLog[]): string {
  const rows = runs
    .slice(0, 30)
    .map((r) => {
      const failed = r.sources.filter((s) => s.status !== 'ok' && s.status !== 'no-data');
      const hidden = r.sources.reduce((n, s) => n + s.hidden, 0);
      return `<tr><td>${h(fmtTime(r.at))}</td><td>${Math.round(r.durationMs / 1000)} s</td><td>${r.sources.length}</td><td>${failed.length ? h(failed.map((f) => f.key).join(', ')) : '—'}</td><td>${hidden}</td></tr>`;
    })
    .join('');
  return layout(
    'Pipeline status',
    `<h1>Pipeline status</h1><p class="lede">The last runs of the daily collector. Aggregate numbers only.</p>
<div class="tablewrap"><table><thead><tr><th>Run</th><th>Duration</th><th>Lists</th><th>Failed</th><th>Hidden items</th></tr></thead><tbody>${rows}</tbody></table></div>`,
    '/status/',
  );
}

const methodology = layout(
  'Methodology',
  `<h1>Methodology</h1>
<div class="prose">
<h2>Sources</h2>
<ul>
<li><b>Reading:</b> Wikimedia's most-read pages per country and per language (CC0). Wikimedia's terms of use and privacy policy apply. Counts are bucketed by Wikimedia and shown as "about N". Countries for which Wikimedia publishes nothing show "no data published"; they are never filled from another source.</li>
<li><b>Searching:</b> Google Trends trending searches per country. Data source: Google Trends. Traffic bands are shown as given.</li>
<li><b>Researching:</b> arXiv metadata (CC0), linked to abstract pages. Not endorsed by arXiv.</li>
<li><b>Building:</b> GitHub repositories created in the last 7 days, by stars; trending models on Hugging Face; top stories on Hacker News. Names, counts and links only.</li>
</ul>
<h2>Filters</h2>
<p>Every Wikipedia page, and every search matched to a Wikipedia page, is looked up on Wikidata. Songs, albums, bands, musicians, singers, films, TV series and actors are removed. Sport stays. Searches that cannot be matched stay hidden.</p>
<h2>People</h2>
<p>A person is hidden when any of these is true: died in the last 90 days; convicted of a crime; under 18; no birth date and no occupation recorded; a death, crime, trial, arrest, accident, disaster, terrorism or missing-person category; or the lookup failed. Pages about killings, deaths, crimes and disasters are hidden too. When in doubt, we hide.</p>
<h2>Posts</h2>
<p>Facebook posts are built from fixed templates using only items already shown on this site, with the source credit. No AI writes posts.</p>
</div>`,
  '/methodology/',
);

const about = layout(
  'About',
  `<h1>About</h1>
<div class="prose">
<p>${SITE_NAME} is a free daily view of what the world is reading, searching, researching and building, built only from open and official data. It also posts daily lists on the ${SITE_NAME} Facebook Page.</p>
<h2>Takedowns</h2>
<p>If an item should not appear, send the page link and the item name through a message to our <a href="https://www.facebook.com/curiositypulse24">Facebook Page</a>. Named items are hidden on the next update and removed from posts.</p>
</div>`,
  '/about/',
);

const privacy = layout(
  'Privacy',
  `<h1>Privacy</h1>
<div class="prose">
<p>This site sets no cookies, runs no trackers and has no accounts. Cloudflare, our host, keeps standard server logs. We post to our own Facebook Page through Meta's API and collect no data about people who see or react to posts.</p>
<p>The people who appear on this site appear only because their Wikipedia pageviews or searches rose; see the <a href="/methodology/">methodology</a> for the rules that hide sensitive people. The lawful basis is legitimate interest.</p>
</div>`,
  '/privacy/',
);

const css = `:root{--bg:#fafaf7;--fg:#1d1d1b;--muted:#6b6b66;--card:#fff;--line:#e6e4dd;--accent:#d9480f;--accent-2:#fff1e8;--warn:#a15c00}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--fg:#ecebe6;--muted:#a3a29b;--card:#1d1d1b;--line:#33322e;--accent:#ff8a4c;--accent-2:#2b1d14;--warn:#f0b35a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:inherit}a:hover{color:var(--accent)}.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
.top{border-bottom:1px solid var(--line);background:var(--card);position:sticky;top:0;z-index:2}.top .wrap{display:flex;gap:24px;align-items:center;justify-content:space-between;min-height:58px;flex-wrap:wrap}
.brand{font-weight:700;text-decoration:none;display:flex;align-items:center;gap:8px}.dot{width:10px;height:10px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px var(--accent-2)}
nav{display:flex;gap:16px;flex-wrap:wrap}nav a{text-decoration:none;color:var(--muted);font-size:15px}nav a[aria-current]{color:var(--fg);font-weight:600}
h1{font-size:2rem;line-height:1.2;margin:32px 0 8px}h2{margin:36px 0 12px;font-size:1.25rem}h3{margin:0 0 10px;font-size:1.02rem}
.hero{padding:16px 0 4px}.hero h1{font-size:2.3rem}.hero p,.lede{color:var(--muted);max-width:720px}
.btn{display:inline-block;background:var(--accent);color:#fff;border:0;border-radius:8px;padding:8px 14px;font:inherit;font-weight:600;text-decoration:none;cursor:pointer}.btn:hover{color:#fff;filter:brightness(1.08)}
.grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}.grid.two{grid-template-columns:repeat(auto-fill,minmax(420px,1fr))}
@media (max-width:520px){.grid.two{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px}
.card ol{margin:0;padding-left:22px}.card li{margin:4px 0}.card li a{text-decoration:none;font-weight:500}.detail{display:block;color:var(--muted);font-size:13.5px}
.meta{color:var(--muted);font-size:12.5px;margin:12px 0 0}.note{color:var(--muted);font-size:14px}.note.warn{color:var(--warn)}
.country{display:block;text-decoration:none;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px}.country:hover{border-color:var(--accent)}.country ol{margin:6px 0 0;padding-left:20px;color:var(--muted);font-size:14px}
.post pre{white-space:pre-wrap;font:14.5px/1.5 system-ui,sans-serif;margin:0;background:var(--bg);border-radius:8px;padding:12px}.post{margin-bottom:16px}.post-head{display:flex;justify-content:space-between;gap:12px;align-items:start}
.tablewrap{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px;background:var(--card)}th,td{border-bottom:1px solid var(--line);padding:8px;text-align:left;vertical-align:top}
.pill{border-radius:99px;padding:1px 8px;font-size:12px;background:var(--accent-2)}.pill.ok{background:#e3f4e1;color:#205c1d}.pill.stale,.pill.unavailable{background:#fdf0d9;color:#7a4b00}
.prose{max-width:720px}.foot{color:var(--muted);font-size:13.5px;border-top:1px solid var(--line);margin-top:48px;padding-top:16px;padding-bottom:32px}`;

const headers = `/*
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex, nofollow
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; style-src 'self'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000
`;

async function main() {
  const latest = await readJson<Latest>(paths.latest, { generatedAt: '', sources: {} });
  const { drafts, date } = await readJson<{ drafts: Draft[]; date: string }>(paths.drafts, { drafts: [], date: '' });
  const runs = await readJson<RunLog[]>(paths.runs, []);

  await rm(DIST_DIR, { recursive: true, force: true });
  const w = (p: string, html: string) => writeText(join(DIST_DIR, p), html);
  await w('index.html', home(latest, drafts));
  for (const c of COUNTRIES) await w(`c/${c.iso2.toLowerCase()}/index.html`, countryPage(latest, c.iso2, c.name));
  await w('worldwide/index.html', worldwide(latest));
  await w('posts/index.html', postsPage(drafts, date));
  await w('sources/index.html', sourcesPage(latest));
  await w('status/index.html', statusPage(runs));
  await w('methodology/index.html', methodology);
  await w('about/index.html', about);
  await w('privacy/index.html', privacy);
  await w('styles.css', css);
  await w('_headers', headers);
  // Post plans for the admin page (/admin reads them through the Worker's ASSETS binding).
  await cp(join('data', 'plans'), join(DIST_DIR, 'plans'), { recursive: true }).catch(() => undefined);
  // Owner decision 2026-12-14: no public website for at least two years. The site only holds the
  // data and the admin's drafts, so search engines are asked not to index it and no sitemap is made.
  await w('robots.txt', 'User-agent: *\nDisallow: /\n');
  // Public JSON for anyone who wants the data (CC0 lists and credited lists as shown).
  await cp(paths.latest, join(DIST_DIR, 'data', 'latest.json')).catch(() => undefined);
  console.log(`site built in ${DIST_DIR}/`);
}

if (import.meta.main) await main();
