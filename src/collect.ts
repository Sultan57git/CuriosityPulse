// Daily collector: fetch every source, filter, keep last good data on failure,
// write data/latest.json, a dated snapshot and a run log.

import { ARXIV_CATEGORIES, COUNTRIES, LANGUAGES, NONCOMMERCIAL_SOURCES_ENABLED } from './config.ts';
import { onFailure } from './lib/heal.ts';
import { isoDate, paths, readJson, writeJson } from './lib/store.ts';
import type { SourceResult } from './lib/types.ts';
import { googleTrends } from './sources/google-trends.ts';
import { wikipediaCountry, wikipediaLanguage } from './sources/wikipedia.ts';
import { arxiv, githubRising, hackerNews, huggingFace, showHN } from './sources/worldwide.ts';
import { apod, closeApproaches, exoplanets, launches, moonPhases, peopleInSpace, spaceWeather } from './sources/space.ts';
import { fdaApprovals, hfPapers, openAlex } from './sources/science.ts';
import { cisaKev, npmRising, pypiRising } from './sources/tech.ts';
import { chessPuzzle, conversation, featuredArticle, freeTextbook, metArtwork, nsfNews, onThisDay, pictureOfTheDay, wordOfTheDay, xkcd } from './sources/learn.ts';
import { co2, drought, femaDisasters, globalTemperature, hurricanes, volcanoes, weatherWarnings } from './sources/climate.ts';
import { cdcTravelNotices, travelAdvisories } from './sources/travel.ts';
import { goodFirstIssues, zooniverse } from './sources/community.ts';
import { federalRules } from './sources/civic.ts';
import { ecbRate, ecdc, emaMedicines, esaNews, eurostat, rasff, safetyGate } from './sources/eu.ts';
import { bls, nationalDebt } from './sources/economy.ts';
import { cpscRecalls } from './sources/safety.ts';
import { earthImage, earthquakes, naturalEvents, species } from './sources/earth.ts';
import { drugShortages, medrxiv, recalls, whoOutbreaks } from './sources/health.ts';
import { gutenberg, openLibrary } from './sources/books.ts';
import { hfDatasets, hfSpaces, lobsters, softwareReleases, stackOverflow } from './sources/dev.ts';
import { inTheNews, productHunt, tvTonight, youtubeTech } from './sources/trending.ts';

// Worldwide sources added on 2026-12-14: key, label and the function that fetches them.
const EXTRA: [string, string, (now: Date) => Promise<SourceResult>][] = [
  ['news:itn', 'In the news (Wikipedia)', inTheNews],
  ['tv:tvmaze', 'New on TV and streaming in the US', tvTonight],
  ['tech:showhn', 'Show HN: new projects people built', showHN],
  ['space:apod', 'NASA Astronomy Picture of the Day', apod],
  ['space:asteroids', 'Asteroids passing Earth this week', closeApproaches],
  ['space:exoplanets', 'Newest planets beyond our solar system', exoplanets],
  ['space:launches', 'Upcoming rocket launches', launches],
  ['space:weather', 'Aurora and space weather alert', spaceWeather],
  ['science:openalex', 'Most-cited new research this month', openAlex],
  ['science:hf-papers', 'Most-upvoted AI papers today', hfPapers],
  ['science:fda', 'New medicines approved in the US', fdaApprovals],
  ['tech:security', 'Software flaws under active attack', cisaKev],
  ['tech:npm', 'Fastest-growing JavaScript packages this week', npmRising],
  ['tech:pypi', 'Fastest-growing Python packages this week', pypiRising],
  // Added later on 2026-12-14: books, earth, health, history, learning and developer topics.
  ['books:gutenberg', 'Most-downloaded free books (public domain)', gutenberg],
  ['earth:quakes', 'Strongest earthquakes this week', earthquakes],
  ['earth:events', 'Wildfires, volcanoes and storms tracked now', naturalEvents],
  ['earth:image', 'Earth from space: image of the day', earthImage],
  ['health:recalls', 'Serious US recalls: medicines and food', recalls],
  ['health:medrxiv', 'New health research preprints', medrxiv],
  ['history:onthisday', 'On this day in history', onThisDay],
  ['learn:featured', "Today's featured article", featuredArticle],
  ['learn:picture', 'Picture of the day', pictureOfTheDay],
  ['learn:art', 'Artwork of the day (public domain)', metArtwork],
  ['learn:conversation', 'Science and tech explained by researchers', conversation],
  ['learn:nsf', 'U.S. National Science Foundation news', nsfNews],
  ['dev:lobsters', 'Hottest on Lobsters', lobsters],
  ['dev:hf-datasets', 'Trending open datasets on Hugging Face', hfDatasets],
  ['dev:hf-spaces', 'Trending AI demo apps (Spaces)', hfSpaces],
  ['dev:releases', 'New versions of popular software this week', softwareReleases],
  ['learn:word', 'Word of the day', wordOfTheDay],
  ['space:moon', 'Moon phases ahead', moonPhases],
  ['space:people', 'People in space right now', peopleInSpace],
  ['climate:co2', 'Carbon dioxide in the air (Mauna Loa)', co2],
  ['climate:temperature', 'Global temperature, latest month', globalTemperature],
  ['climate:warnings', 'US weather warnings right now', weatherWarnings],
  ['climate:fema', 'New US disaster declarations', femaDisasters],
  ['safety:cpsc', 'US product recalls', cpscRecalls],
  ['economy:bls', 'US prices, jobs and unemployment', bls],
  ['economy:debt', 'US national debt', nationalDebt],
  ['climate:drought', 'Drought in the US', drought],
  ['climate:volcanoes', 'Volcanoes active this week', volcanoes],
  ['climate:hurricanes', 'Active hurricanes and tropical storms', hurricanes],
  ['health:shortages', 'Medicines newly in short supply (US)', drugShortages],
  ['learn:puzzle', 'Chess puzzle of the day', chessPuzzle],
  ['learn:textbook', 'Free textbooks (Rice University, CC BY)', freeTextbook],
  ['travel:advisories', 'Latest US travel advisories', travelAdvisories],
  ['travel:health', 'Travel health notices', cdcTravelNotices],
  ['community:zooniverse', 'New citizen-science projects anyone can join', zooniverse],
  ['community:first-issues', 'Beginner-friendly open-source tasks', goodFirstIssues],
  ['civic:rules', 'New significant US federal rules', federalRules],
  ['eu:safety-gate', 'EU alerts on dangerous products', safetyGate],
  ['eu:rasff', 'Serious EU food safety alerts', rasff],
  ['eu:ecdc', 'European disease prevention news (ECDC)', ecdc],
  ['eu:ema', 'New medicines authorised in the EU', emaMedicines],
  ['eu:eurostat', 'Euro-area prices and unemployment', eurostat],
  ['eu:ecb', 'Euro reference rate (US dollar)', ecbRate],
  ['space:esa', 'European Space Agency news', esaNews],
  // 🟠 Non-commercial only (owner decision): off when NONCOMMERCIAL_SOURCES_ENABLED=false.
  ...(NONCOMMERCIAL_SOURCES_ENABLED
    ? ([
        ['books:openlibrary', 'Trending books on Open Library today', openLibrary],
        ['earth:species', 'Most-observed wildlife this week', species],
        ['health:who', 'WHO disease outbreak news', whoOutbreaks],
        ['dev:stackoverflow', 'Top programming questions this week', stackOverflow],
        ['learn:xkcd', 'Newest xkcd comic (science humour)', xkcd],
        ['tech:producthunt', 'New tech products on Product Hunt (terms: non-commercial)', productHunt],
        ...(process.env.YOUTUBE_API_KEY ? [['tech:youtube', 'Trending tech videos on YouTube (US)', youtubeTech]] : []),
      ] as [string, string, (now: Date) => Promise<SourceResult>][])
    : []),
];

interface Job {
  key: string;
  skeleton: Omit<SourceResult, 'status' | 'items'>;
  run: () => Promise<SourceResult>;
}

export interface Latest {
  generatedAt: string;
  sources: Record<string, SourceResult>;
}

export interface RunLog {
  at: string;
  durationMs: number;
  sources: { key: string; status: string; items: number; hidden: number; error?: string }[];
}

function skeleton(key: string, source: string, label: string, scope: SourceResult['scope'], credit: string, creditUrl: string, sourceUrl: string, geo?: string) {
  return { key, source, label, scope, geo, credit, creditUrl, sourceUrl };
}

async function main() {
  const started = Date.now();
  const now = new Date();
  const prev = await readJson<Latest>(paths.latest, { generatedAt: '', sources: {} });
  const takedowns = await readJson<{ items: { title?: string; qid?: string }[] }>(paths.takedowns, { items: [] });
  const hidden = new Set(takedowns.items.flatMap((t) => [t.title?.replace(/ /g, '_'), t.qid].filter((x): x is string => !!x)));

  const wm = 'Data: Wikimedia (CC0)';
  const jobs: Job[] = [
    ...COUNTRIES.map((c) => ({
      key: `wikipedia-country:${c.iso2}`,
      skeleton: skeleton(`wikipedia-country:${c.iso2}`, 'Wikipedia', `Most-read on Wikipedia in ${c.name}`, 'country', wm, 'https://wikimedia.org/api/rest_v1/', 'https://pageviews.wmcloud.org/topviews/', c.iso2),
      run: () => wikipediaCountry(c, hidden, now),
    })),
    ...LANGUAGES.map((l) => ({
      key: `wikipedia-language:${l.code}`,
      skeleton: skeleton(`wikipedia-language:${l.code}`, 'Wikipedia', `Most-read on ${l.name} Wikipedia`, 'language', wm, 'https://wikimedia.org/api/rest_v1/', 'https://pageviews.wmcloud.org/topviews/', l.code),
      run: () => wikipediaLanguage(l, hidden, now),
    })),
    ...COUNTRIES.map((c) => ({
      key: `google-trends:${c.iso2}`,
      skeleton: skeleton(`google-trends:${c.iso2}`, 'Google Trends', `Trending searches in ${c.name}`, 'country', 'Data source: Google Trends', 'https://trends.google.com/', `https://trends.google.com/trending?geo=${c.iso2}`, c.iso2),
      run: () => googleTrends(c, hidden, now),
    })),
    ...ARXIV_CATEGORIES.map((cat) => ({
      key: `arxiv:${cat.id}`,
      skeleton: skeleton(`arxiv:${cat.id}`, 'arXiv', `New on arXiv: ${cat.name}`, 'worldwide', 'arXiv metadata (CC0)', 'https://arxiv.org/', `https://arxiv.org/list/${cat.id}/new`),
      run: () => arxiv(cat, now),
    })),
    {
      key: 'github:rising',
      skeleton: skeleton('github:rising', 'GitHub', 'Rising on GitHub (new this week)', 'worldwide', 'Data: GitHub', 'https://github.com/', 'https://github.com/'),
      run: () => githubRising(now),
    },
    {
      key: 'hackernews:top',
      skeleton: skeleton('hackernews:top', 'Hacker News', 'Top on Hacker News', 'worldwide', 'Data: Hacker News', 'https://news.ycombinator.com/', 'https://news.ycombinator.com/'),
      run: () => hackerNews(now),
    },
    {
      key: 'huggingface:models',
      skeleton: skeleton('huggingface:models', 'Hugging Face', 'Trending AI models on Hugging Face', 'worldwide', 'Data: Hugging Face', 'https://huggingface.co/', 'https://huggingface.co/models?sort=trending'),
      run: () => huggingFace(now),
    },
    ...EXTRA.map(([key, label, fn]) => ({
      key,
      skeleton: skeleton(key, key.split(':')[0], label, 'worldwide', '', '', ''),
      run: () => fn(now),
    })),
  ];

  const only = process.argv[2]; // optional filter, e.g. "arxiv" or "wikipedia-country:GB"
  // Keep previous data only for sources that still exist (removed sources disappear).
  const keys = new Set(jobs.map((j) => j.key));
  const sources: Record<string, SourceResult> = Object.fromEntries(Object.entries(prev.sources).filter(([k]) => keys.has(k)));
  const log: RunLog = { at: now.toISOString(), durationMs: 0, sources: [] };

  for (const job of jobs) {
    if (only && !job.key.startsWith(only)) continue;
    let result: SourceResult;
    try {
      result = await job.run();
    } catch (e) {
      result = onFailure(prev.sources[job.key], job.skeleton, e instanceof Error ? e.message : String(e), now);
    }
    sources[job.key] = result;
    log.sources.push({ key: job.key, status: result.status, items: result.items.length, hidden: result.hiddenCount ?? 0, error: result.error });
    console.log(`${result.status.padEnd(11)} ${job.key}  items=${result.items.length} hidden=${result.hiddenCount ?? 0}${result.error ? '  ' + result.error : ''}`);
  }

  log.durationMs = Date.now() - started;
  const latest: Latest = { generatedAt: now.toISOString(), sources };
  await writeJson(paths.latest, latest);
  await writeJson(paths.snapshot(isoDate(now)), latest);
  const runs = await readJson<RunLog[]>(paths.runs, []);
  await writeJson(paths.runs, [log, ...runs].slice(0, 60));
  console.log(`done in ${Math.round(log.durationMs / 1000)} s`);
}

if (import.meta.main) await main();
