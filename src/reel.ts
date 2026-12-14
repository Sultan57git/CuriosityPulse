// Weekly reel (owner decision 2026-12-14: one reel a week). Built on Thursday evening for Friday,
// from the plan's licensed photos: 9:16, 1080×1920, about 4 seconds a photo, captions burned in,
// photo credits written into the reel's caption text. The admin reviews and posts it by hand.
// Needs ffmpeg. Usage: node src/reel.ts <YYYY-MM-DD> <issue-body.md> [--any-day]

import { execFileSync } from 'node:child_process';
import { appendFile, copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { USER_AGENT } from './config.ts';
import { paths, readJson } from './lib/store.ts';
import type { Plan } from './plan.ts';

const W = 1080;
const H = 1920;
const SECONDS = 4;
export const REEL_WEEKDAY = 5; // Friday (ISO weekday), Dhaka date of the plan

/** Plain text that ffmpeg's font can draw: no emoji, wrapped to `width` characters. */
export function wrap(text: string, width = 26, maxLines = 4): string {
  const clean = text.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
  const lines: string[] = [];
  let line = '';
  for (const word of clean.split(' ')) {
    if ((line + ' ' + word).trim().length > width && line) {
      lines.push(line);
      line = word;
    } else line = (line + ' ' + word).trim();
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    cut[maxLines - 1] = cut[maxLines - 1].replace(/[\s,;:.]+$/, '') + '…';
    return cut.join('\n');
  }
  return lines.join('\n');
}

function ff(args: string[], cwd: string) {
  execFileSync(process.env.FFMPEG ?? 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd, stdio: 'inherit' });
}

async function main() {
  const [date, bodyPath, flag] = process.argv.slice(2);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
  if (weekday !== REEL_WEEKDAY && flag !== '--any-day') {
    console.log(`no reel for ${date} (reels are made for weekday ${REEL_WEEKDAY})`);
    return;
  }
  const plan = await readJson<Plan | null>(paths.plan(date), null);
  const slides = (plan?.candidates ?? []).filter((c) => c.photo).slice(0, 6);
  if (slides.length < 3) {
    console.log('not enough licensed photos for a reel this week');
    return;
  }
  const dir = resolve('out', `reel-${date}`);
  await mkdir(dir, { recursive: true });
  await copyFile(process.env.REEL_FONT ?? '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', join(dir, 'font.ttf'));

  const parts: string[] = [];
  for (const [i, c] of slides.entries()) {
    const res = await fetch(c.photo!.url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`photo ${c.photo!.url}: HTTP ${res.status}`);
    await writeFile(join(dir, `p${i}.img`), Buffer.from(await res.arrayBuffer()));
    await writeFile(join(dir, `topic${i}.txt`), wrap(c.title.replace(/\s*\(.*\)$/, ''), 34, 2));
    await writeFile(join(dir, `text${i}.txt`), wrap(c.photoOf ?? c.title, 24, 3));
    await writeFile(join(dir, `credit${i}.txt`), wrap(c.photo!.credit, 60, 2));
    const filter = [
      `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=40,eq=brightness=-0.25[bg]`,
      `[0:v]scale=${W}:1250:force_original_aspect_ratio=decrease[fg]`,
      `[bg][fg]overlay=(W-w)/2:250+(1250-h)/2,` +
        `drawtext=fontfile=font.ttf:textfile=topic${i}.txt:fontsize=40:fontcolor=white:x=(w-text_w)/2:y=110:box=1:boxcolor=0xd9480f:boxborderw=18:line_spacing=8,` +
        `drawtext=fontfile=font.ttf:textfile=text${i}.txt:fontsize=58:fontcolor=white:x=(w-text_w)/2:y=1510:box=1:boxcolor=black@0.55:boxborderw=22:line_spacing=12,` +
        `drawtext=fontfile=font.ttf:textfile=credit${i}.txt:fontsize=24:fontcolor=white@0.85:x=(w-text_w)/2:y=h-90,format=yuv420p[v]`,
    ].join(';');
    ff(['-loop', '1', '-t', String(SECONDS), '-i', `p${i}.img`, '-filter_complex', filter, '-map', '[v]', '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', `s${i}.mp4`], dir);
    parts.push(`s${i}.mp4`);
  }
  // Closing card.
  await writeFile(join(dir, 'end.txt'), 'Curiosity Pulse\nFollow for daily facts\nfrom trusted data');
  ff(['-f', 'lavfi', '-t', '3', '-i', `color=c=0xd9480f:s=${W}x${H}:r=30`, '-vf',
    'drawtext=fontfile=font.ttf:textfile=end.txt:fontsize=72:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2:line_spacing=24,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', 'end.mp4'], dir);
  parts.push('end.mp4');
  await writeFile(join(dir, 'list.txt'), parts.map((p) => `file '${p}'`).join('\n'));
  const file = resolve('out', `reel-${date}.mp4`);
  ff(['-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', '-movflags', '+faststart', file], dir);

  const reelCaption = [
    `This week on Curiosity Pulse: ${slides.map((c) => c.photoOf ?? c.type).join(' · ')}`,
    '',
    ...slides.map((c) => `📷 ${c.photo!.credit}`),
    '',
    '#CuriosityPulse #Reels #Science #Learning',
  ].join('\n');
  await writeFile(resolve('out', `reel-${date}.txt`), reelCaption);
  if (bodyPath) {
    await appendFile(bodyPath, [
      '',
      '### 🎬 Weekly reel',
      `A ${slides.length * SECONDS + 3}-second reel was made from these photos. Download it from this workflow run (**Artifacts → reel**): ${process.env.REEL_RUN_URL ?? 'see the Actions tab'}`,
      'Watch it first, then post it by hand as a Reel with this caption:',
      '',
      '```text', reelCaption, '```', '',
    ].join('\n'));
  }
  console.log(`reel: ${file}`);
}

if (import.meta.main) await main();
