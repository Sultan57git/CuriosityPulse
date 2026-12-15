// Tech post templates for TechUpdate Daily (owner decision 2026-12-14: tech and AI only, world-class and credible).
// Rules from two independent reviews (Meta distribution guidelines, Trust Project, NewsGuard, CISA/NCSC practice):
// - Lead with the fact and why it matters; no bait, no withheld key fact, no first-person headlines.
// - Every number is explained in plain words ("stars in its first week", "points on Hacker News").
// - Link the original source (vendor advisory, the article, the repository), never only an aggregator.
// - Notability gates: weak items are dropped rather than used as filler.
// - No link in the caption (Meta: captions without links do best; link limits for Pages): the source link
//   goes in the first comment, the caption names the source.
// - Security: who is affected and what to do first; calm wording; vendor advisory + CISA entry.
// - At most 3 hashtags. Words come from the source or fixed templates, never from AI.

import { HASHTAG } from './config.ts';
import type { CardInfo } from './cards.ts';
import { getJson, getText } from './lib/http.ts';
import type { Draft, Item } from './lib/types.ts';
import { about, firstSentences, metaDescription, POLITICAL } from './story.ts';

export interface TechPost {
  text: string;
  /** First comment: the source link(s). */
  comment: string;
  link: string;
  lead: Item;
  card: CardInfo;
}

export interface Fetchers {
  json: <T>(url: string) => Promise<T>;
  html: (url: string) => Promise<string>;
}
const live: Fetchers = { json: (u) => getJson(u), html: (u) => getText(u) };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-12-10 → "Dec 10". */
export const shortDate = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}` : iso;
};
const n = (x: number) => x.toLocaleString('en-US');
/** 488 → "450+"; fast-moving counts are rounded down so the post stays true. */
export const roundDown = (x: number) => (x >= 1000 ? `${n(Math.floor(x / 100) * 100)}+` : x >= 100 ? `${Math.floor(x / 50) * 50}+` : String(x));
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const FIRST_PERSON = /^(I|I'm|I’m|I've|I’ve|My|We|We're|We’re|Our|Me)\b/;
const SPAM_REPO = /(^|[\/_-])awesome|trading|crypto|quant|airdrop|wallet|token|nsfw|jailbreak|uncensored|onlyfans|casino|bet\b|stock/i;
const OPEN_LICENCE = /^(apache-2\.0|mit|bsd-\d-clause|bsd|mpl-2\.0|cc-by-4\.0|openrail|gpl-\d\.0|lgpl-\d\.\d|unlicense)$/i;

const TASK: Record<string, string> = {
  'text-generation': 'writes text and chats', 'image-text-to-text': 'understands images and text', 'text-to-image': 'creates images from text',
  'text-to-video': 'creates videos from text', 'image-to-video': 'turns images into video', 'text-to-speech': 'turns text into speech',
  'automatic-speech-recognition': 'turns speech into text', 'feature-extraction': 'powers search (embeddings)', 'sentence-similarity': 'powers search (embeddings)',
  'any-to-any': 'works with text, images and audio', 'image-to-image': 'edits images', 'text-to-audio': 'creates audio and music', 'translation': 'translates text',
};
const LICENCE: Record<string, string> = { 'apache-2.0': 'Apache 2.0', mit: 'MIT', 'mpl-2.0': 'MPL 2.0', 'cc-by-4.0': 'CC BY 4.0', 'gpl-3.0': 'GPL 3.0', 'lgpl-3.0': 'LGPL 3.0', unlicense: 'Unlicense' };
const licenceName = (l: string) => LICENCE[l.toLowerCase()] ?? l;
/** Quantised or converted copies of another model (GGUF, AWQ, MLX…) are not separate stories. */
const COPY = /-(gguf|awq|gptq|mlx|exl2|4bit|8bit|int4|int8|fp8|bnb)\b|gguf/i;
/** Mostly non-Latin text cannot be read by our English audience. */
const latin = (s: string) => (s.match(/[A-Za-z]/g)?.length ?? 0) >= s.replace(/\s/g, '').length * 0.6;
/** Remove tracking parameters from links. */
const cleanUrl = (u: string) => { try { const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (/^(utm_|ref$|from$|source$)/.test(k)) x.searchParams.delete(k); return x.toString(); } catch { return u; } };
/** Generic page descriptions ("Learn about the new features…") say nothing. */
const GENERIC_DESC = /^(learn (about|more)|find out|discover|read about|welcome to|official)/i;

/** Rotate small wording choices by date and type so four posts a day do not read like one template. */
function pick<T>(seed: string, options: T[]): T {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return options[h % options.length];
}

function assemble(d: Draft, seed: string, parts: { hook: string; body: string[]; also: string[]; source: string; tags: string[]; links: string[]; alsoLabel?: string }): { text: string; comment: string } {
  const alsoLabel = parts.alsoLabel ?? pick(seed, ['Also trending', 'Also on the radar', 'More today']);
  const tags = [HASHTAG, ...parts.tags].slice(0, 3).join(' ');
  const text = [
    parts.hook,
    parts.body.filter(Boolean).join('\n'),
    parts.also.length ? `${alsoLabel}:\n${parts.also.map((a) => `• ${a}`).join('\n')}` : '',
    `Source: ${parts.source} (link in the first comment)`,
    tags,
  ].filter(Boolean).join('\n\n');
  const comment = parts.links.filter(Boolean).map((l, i) => (i === 0 ? `Source: ${l}` : `More: ${l}`)).join('\n');
  return { text, comment };
}

/** The article's own description, when it is about the item (any https site; quoted, credited by name). */
async function articleSummary(url: string, title: string, f: Fetchers): Promise<string | null> {
  if (!/^https:\/\//.test(url)) return null;
  try {
    const d = metaDescription(await f.html(url));
    if (!d || d.length < 50 || GENERIC_DESC.test(d) || !about(title, d) || POLITICAL.test(d) || /@|https?:\/\//.test(d)) return null;
    return firstSentences(d, 260);
  } catch {
    return null;
  }
}

// ---------- one builder per post type ----------

async function aiPost(d: Draft, f: Fetchers, skip = 0): Promise<TechPost | null> {
  const models = (d.items ?? []).filter((i) => /^https:\/\/huggingface\.co\/[^/]+\/[^/]+$/.test(i.url) && !/\/(papers|spaces|datasets)\//.test(i.url) && !COPY.test(i.title));
  const lead = models[skip];
  if (!lead) return null;
  const [org, name] = lead.title.split('/');
  type M = { cardData?: { license?: string }; downloads?: number; likes?: number; pipeline_tag?: string; createdAt?: string };
  let m: M = {};
  try {
    m = await f.json<M>(`https://huggingface.co/api/models/${lead.title}?expand%5B%5D=cardData&expand%5B%5D=downloads&expand%5B%5D=likes&expand%5B%5D=createdAt&expand%5B%5D=pipeline_tag`);
  } catch { /* keep the list facts */ }
  const lic = m.cardData?.license ?? '';
  const open = OPEN_LICENCE.test(lic);
  const fresh = m.createdAt ? Date.parse(d.date) - Date.parse(m.createdAt) < 45 * 86_400_000 : false;
  const task = m.pipeline_tag ? TASK[m.pipeline_tag] ?? m.pipeline_tag.replace(/-/g, ' ') : '';
  const hook = `🤖 ${name}, ${fresh ? 'a new' : 'an'}${open ? ' open' : ''} AI model from ${org}, is one of the most popular on Hugging Face right now.`;
  const facts = [
    task ? `What it does: it ${task}.` : '',
    [m.likes ? `${n(m.likes)} likes` : '', m.downloads ? `${n(m.downloads)} downloads in the last month` : '', m.createdAt ? `released ${shortDate(m.createdAt)}` : ''].filter(Boolean).join(' · '),
    open ? `Why it matters: anyone can download it, and its ${licenceName(lic)} licence allows commercial use.` : lic ? `Licence: ${licenceName(lic)}. Check its terms before using it in a product.` : '',
  ];
  const also = models.filter((x) => x !== lead).slice(0, 2).map((x) => `${x.title.split('/')[1]} from ${x.title.split('/')[0]}${x.detail ? ` (${x.detail.split(' · ')[0]})` : ''}`);
  const { text, comment } = assemble(d, d.date + 'ai' + skip, { hook, body: facts, also, source: 'Hugging Face', tags: ['#AI', '#OpenSource'], links: [lead.url] });
  return { text, comment, link: lead.url, lead, card: { kind: 'Trending in AI', headline: name, sub: `From ${org}${task ? ` · ${task}` : ''}`, stat: m.likes ? `${n(m.likes)} likes on Hugging Face` : lead.detail?.split(' · ')[0], source: 'Hugging Face', also: also.map((a) => a.replace(/ \(.*\)$/, '')) } };
}

async function githubPost(d: Draft, _f: Fetchers, skip = 0): Promise<TechPost | null> {
  const good = (d.items ?? []).filter((i) => i.facts?.description && latin(i.facts.description) && !SPAM_REPO.test(`${i.title} ${i.facts.description}`));
  const lead = good[skip];
  if (!lead) return null;
  const [owner, name] = lead.title.split('/');
  const f = lead.facts!;
  const hook = `⭐ ${name} by ${owner} got ${n(Number(f.stars))} stars on GitHub in its first week.`;
  const body = [
    `What it is: ${f.description.trim().replace(/\.?$/, '.')}`,
    f.topics ? `Topics: ${f.topics.split(',').slice(0, 4).map((t) => t.replace(/-/g, ' ')).join(', ')}.` : '',
    [f.language ? `Written in ${f.language}` : '', f.license ? `Licence: ${licenceName(f.license)}` : 'No licence stated yet', f.created ? `created ${shortDate(f.created)}` : ''].filter(Boolean).join(' · '),
    'Stars are how developers bookmark projects on GitHub. Check the repository before you rely on it.',
  ];
  const also = good.filter((x) => x !== lead).slice(0, 2).map((x) => `${x.title.split('/')[1]}: ${x.facts!.description.slice(0, 70).trim()}${x.facts!.description.length > 70 ? '…' : ''} (${n(Number(x.facts!.stars))} stars)`);
  const { text, comment } = assemble(d, d.date + 'gh' + skip, { hook, body, also, source: 'GitHub', tags: ['#GitHub', '#OpenSource'], links: [lead.url] });
  return { text, comment, link: lead.url, lead, card: { kind: 'Rising on GitHub', headline: name, sub: f.description, stat: `${n(Number(f.stars))} stars in week one`, source: 'GitHub', also: good.filter((x) => x !== lead).slice(0, 2).map((x) => x.title.split('/')[1]) } };
}

async function hnPost(d: Draft, f: Fetchers, minPoints: number, kind: 'hn' | 'launches'): Promise<TechPost | null> {
  const pool = (d.items ?? []).filter((i) => i.facts && Number(i.facts.points) >= minPoints && !FIRST_PERSON.test(i.title) && !POLITICAL.test(i.title));
  for (const lead of pool.slice(0, 4)) {
    const origin = cleanUrl(lead.facts!.origin);
    const summary = origin ? await articleSummary(origin, lead.title, f) : null;
    if (!summary) continue; // nothing credible to explain it: try the next one
    const pts = Number(lead.facts!.points);
    const site = host(origin);
    const hook = kind === 'hn'
      ? `🔥 ${pick(d.date + lead.title, ['Developers are talking about this:', 'Top story among developers today:', 'What tech people are reading:'])} ${lead.title}`
      : `🚀 New project: ${lead.title}`;
    const body = [
      `From ${site}: "${summary}"`,
      `${roundDown(pts)} points and ${roundDown(Number(lead.facts!.comments))} comments on Hacker News${kind === 'launches' ? ' (Show HN, where people share what they built)' : ''}.`,
    ];
    const also = pool.filter((x) => x !== lead && Number(x.facts!.points) >= minPoints).slice(0, 2).map((x) => `${x.title} (${roundDown(Number(x.facts!.points))} points)`);
    const discuss = lead.url;
    const { text, comment } = assemble(d, d.date + kind, { hook, body, also, source: site, tags: kind === 'hn' ? ['#Tech', '#Programming'] : ['#Tech', '#IndieDev'], links: [origin, discuss] });
    return { text, comment, link: origin, lead, card: { kind: kind === 'hn' ? 'Tech talk' : 'New launch', headline: lead.title, sub: summary, stat: `${roundDown(pts)} points on Hacker News`, source: site, also: also.map((a) => a.replace(/ \(\d.*\)$/, '')) } };
  }
  return null;
}

async function securityPost(d: Draft): Promise<TechPost | null> {
  const recent = (d.items ?? []).filter((i) => i.facts?.added && Date.parse(d.date) - Date.parse(i.facts.added) <= 10 * 86_400_000);
  const lead = recent[0];
  if (!lead) return null;
  const f = lead.facts!;
  const hook = `🔐 If you use ${f.product}, update it now: attackers are already exploiting a security flaw, says the US cyber agency CISA.`;
  const body = [
    lead.summary ? firstSentences(lead.summary.replace(/\s*What to do:.*$/, ''), 300) : '',
    "What to do: install the vendor's fix or follow its advice in the advisory. If no fix exists yet, stop using the affected product until one does.",
    `${f.cve} · on CISA's list of actively exploited flaws since ${shortDate(f.added)}${f.ransomware === 'yes' ? ' · known to be used in ransomware attacks' : ''}.`,
  ];
  const also = recent.filter((x) => x !== lead).slice(0, 2).map((x) => `${x.facts!.product} (${x.facts!.cve})`);
  const vendorDoc = host(lead.url) === 'cisa.gov' ? 'CISA' : `the ${f.product.split(' ')[0]} security advisory and CISA`;
  const { text, comment } = assemble(d, d.date + 'sec', { hook, body, also, source: vendorDoc, tags: ['#CyberSecurity', '#Security'], links: [lead.url, f.cisa], alsoLabel: "Also on CISA's list this week" });
  return { text, comment, link: lead.url, lead, card: { kind: 'Security alert', headline: `Update ${f.product} now`, sub: lead.summary?.replace(/\s*What to do:.*$/, ''), stat: 'Actively exploited (CISA)', source: 'CISA', also: also } };
}

async function packagesPost(d: Draft): Promise<TechPost | null> {
  const big = (d.items ?? []).filter((i) => (i.value ?? 0) >= 0.5);
  const lead = big[0];
  if (!lead) return null;
  const eco = (i: Item) => (/pypi\.org/.test(i.url) ? 'Python' : 'JavaScript (npm)');
  const pct = Math.round((lead.value ?? 0) * 100);
  const hook = `📦 Downloads of ${lead.title}, a ${eco(lead)} package, jumped ${pct}% this week compared with the week before.`;
  const also = big.filter((x) => x !== lead).slice(0, 2).map((x) => `${x.title} (${eco(x)}): +${Math.round((x.value ?? 0) * 100)}%`);
  const { text, comment } = assemble(d, d.date + 'pkg', { hook, body: [lead.summary ?? ''], also, source: /pypi/.test(lead.url) ? 'PyPI Stats' : 'npm', tags: ['#Programming', '#DevTools'], links: [lead.url] });
  return { text, comment, link: lead.url, lead, card: { kind: 'Developer tools', headline: lead.title, sub: `${eco(lead)} package`, stat: `+${pct}% downloads this week`, source: /pypi/.test(lead.url) ? 'PyPI Stats' : 'npm' } };
}

async function releasePost(d: Draft, f: Fetchers): Promise<TechPost | null> {
  const rel = (d.items ?? []).filter((i) => / released$/.test(i.title));
  const lead = rel[0];
  if (!lead) return null;
  const what = lead.title.replace(/ released$/, '');
  const date = lead.detail?.split(' · ')[0] ?? '';
  const notes = await articleSummary(lead.url, what, f);
  const hook = `🆕 ${what} is out${date ? ` (${shortDate(date)})` : ''}.`;
  const vendor = host(lead.url);
  const body = [notes ? `From the release notes: "${notes}"` : '', 'Check the release notes before you update, especially for security fixes and breaking changes.'];
  const also = rel.filter((x) => x !== lead).slice(0, 2).map((x) => `${x.title.replace(/ released$/, '')}${x.detail ? ` (${shortDate(x.detail.split(' · ')[0])})` : ''}`);
  const { text, comment } = assemble(d, d.date + 'rel', { hook, body, also, source: vendor || 'the vendor', tags: ['#Software', '#DevOps'], links: [lead.url] });
  return { text, comment, link: lead.url, lead, card: { kind: 'New release', headline: what, sub: notes ?? undefined, stat: date ? `Released ${shortDate(date)}` : undefined, source: vendor || 'vendor', also } };
}

async function youtubePost(d: Draft): Promise<TechPost | null> {
  const vids = (d.items ?? []).filter((i) => i.facts?.channel && Number(i.facts.views) >= 100_000 && !POLITICAL.test(i.title));
  const lead = vids[0];
  if (!lead) return null;
  const f = lead.facts!;
  const hook = `🎬 ${pick(d.date + 'yt', ['Trending on YouTube in the US right now:', 'One of the most popular tech videos on YouTube today:', 'Tech video people are watching today:'])} "${lead.title}" from ${f.channel}.`;
  const body = [
    `${roundDown(Number(f.views))} views since it was posted on ${shortDate(f.published)}${Number(f.likes) ? `, and ${roundDown(Number(f.likes))} likes` : ''}.`,
    "It is in YouTube's most popular Science & Technology videos in the US today.",
  ];
  const also = vids.filter((x) => x !== lead).slice(0, 2).map((x) => `"${x.title}" from ${x.facts!.channel}`);
  const { text, comment } = assemble(d, d.date + 'yt', { hook, body, also, source: 'YouTube', tags: ['#YouTube', '#Tech'], links: [lead.url] });
  return { text, comment, link: lead.url, lead, card: { kind: 'Trending on YouTube', headline: lead.title, sub: `From ${f.channel}`, stat: `${roundDown(Number(f.views))} views`, source: 'YouTube', also: vids.filter((x) => x !== lead).slice(0, 2).map((x) => x.title) } };
}

/** Build the post for a tech draft, or null when nothing in it passes the notability and credibility gates. */
export async function techPost(d: Draft, f: Fetchers = live, skip = 0): Promise<TechPost | null> {
  switch (d.type) {
    case 'ai': return aiPost(d, f, skip);
    case 'github': return githubPost(d, f, skip);
    case 'hn': return hnPost(d, f, 150, 'hn');
    case 'launches': return hnPost(d, f, 100, 'launches');
    case 'security': return securityPost(d);
    case 'packages': return packagesPost(d);
    case 'dev': return releasePost(d, f);
    case 'youtube': return youtubePost(d);
    default: return null;
  }
}
