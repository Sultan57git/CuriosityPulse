// Image cards for tech posts (owner decision 2026-12-14: tech/AI only, and at least 2 image posts a day).
// Tech stories rarely have a free photo, so we design our own 1080×1350 card: topic, headline, one line
// from the source, the key number and the brand. Original content (Meta favours it); no third-party images.
// Rendered with headless Chrome (preinstalled on GitHub's Ubuntu runners; CHROME_PATH overrides).

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_NAME } from './config.ts';

export interface CardInfo {
  kind: string; // e.g. "AI", "GITHUB"
  headline: string;
  sub?: string;
  stat?: string;
  source: string;
  /** Up to two more items shown small under "Also trending". */
  also?: string[];
}

export const KIND: Record<string, string> = {
  ai: 'Trending in AI', github: 'Rising on GitHub', launches: 'New launch', hn: 'Tech talk', security: 'Security alert',
  packages: 'Developer tools', dev: 'New release', research: 'New research',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[.,;:!?]+$/, '') + '…' : s);
/** Emoji are left out: Linux runners have no colour emoji font. */
const plain = (s: string) => s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim();

export function cardHtml(c: CardInfo): string {
  const headline = cut(plain(c.headline).replace(/^Security alert:\s*/i, ''), 90);
  const size = headline.length > 60 ? 76 : headline.length > 32 ? 92 : 112;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:1080px;height:1350px;overflow:hidden}
body{font-family:"Segoe UI","DejaVu Sans","Liberation Sans",Arial,sans-serif;color:#fff;background:linear-gradient(160deg,#0b1220 0%,#111c38 60%,#1e3a8a 100%);position:relative}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(34,211,238,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(34,211,238,.06) 1px,transparent 1px);background-size:54px 54px}
.in{position:absolute;inset:90px 84px 84px;display:flex;flex-direction:column}
.mid{margin:auto 0;padding:40px 0}
.also{margin-top:56px;padding-top:34px;border-top:3px solid rgba(34,211,238,.35);font-size:34px;line-height:1.4;color:#e2e8f0}
.also b{display:block;font-size:28px;letter-spacing:3px;text-transform:uppercase;color:#22d3ee;margin-bottom:10px}
.brand{white-space:nowrap}
.kind{align-self:flex-start;font-size:34px;font-weight:800;letter-spacing:3px;text-transform:uppercase;color:#0b1220;background:#22d3ee;padding:12px 28px;border-radius:999px}
h1{margin:0;font-size:${size}px;line-height:1.08;font-weight:900;letter-spacing:-1px;word-break:break-word}
.sub{margin-top:40px;font-size:42px;line-height:1.35;color:#cbd5e1;font-weight:500}
.stat{margin-top:44px;font-size:60px;font-weight:900;color:#fbbf24}
.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;font-size:32px;color:#94a3b8}
.brand{font-size:40px;font-weight:900;color:#fff}.brand span{color:#22d3ee}.brand em{font-style:normal;color:#fbbf24}
.line{position:absolute;left:0;bottom:0;width:100%;height:14px;background:linear-gradient(90deg,#22d3ee,#fbbf24)}
</style></head><body><div class="grid"></div><div class="in">
<div class="kind">${esc(plain(c.kind))}</div>
<div class="mid"><h1>${esc(headline)}</h1>
${c.sub ? `<div class="sub">${esc(cut(plain(c.sub), 170))}</div>` : ''}
${c.stat ? `<div class="stat">${esc(cut(plain(c.stat), 40))}</div>` : ''}
${c.also?.length ? `<div class="also"><b>${c.kind === 'Security alert' ? 'More alerts' : 'Also trending'}</b>${c.also.slice(0, 2).map((a) => `• ${esc(cut(plain(a), 60))}`).join('<br>')}</div>` : ''}</div>
<div class="foot"><div>Source: ${esc(cut(plain(c.source).replace(/ Known Exploited Vulnerabilities.*$/, '').replace(/\s*\([^)]*\)/g, ''), 28))}</div><div class="brand">Tech<span>Update</span> <em>Daily</em></div></div>
</div><div class="line"></div></body></html>`;
}

function chrome(): string | null {
  const list = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  return list.find((p): p is string => !!p && existsSync(p)) ?? null;
}

/** Render one card to `file` (PNG). Returns false when no browser is available or rendering failed. */
export async function renderCard(c: CardInfo, file: string): Promise<boolean> {
  const bin = chrome();
  if (!bin) return false;
  const html = resolve(file.replace(/\.png$/, '.html'));
  await mkdir(resolve(file, '..'), { recursive: true });
  await writeFile(html, cardHtml(c), 'utf8');
  const r = spawnSync(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--window-size=1080,1350', `--screenshot=${resolve(file)}`, pathToFileURL(html).href], { stdio: 'ignore', timeout: 60_000 });
  return r.status === 0 && existsSync(file);
}

export const cardFile = (date: string, id: string) => join('out', 'cards', `${date}-${id}.png`);
export const CARD_CREDIT = `Image: ${SITE_NAME}`;
