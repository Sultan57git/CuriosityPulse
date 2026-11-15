# CuriosityPulse: what the world is reading, searching, researching, building and following

A free daily view of what the world is reading, searching, researching, building and following, built only from open and official data.

Working name: CuriosityPulse.

- DNS showed no records for curiositypulse.com on 2026-11-14. That does not prove the domain is free: check availability, price and trademarks (USPTO, EUIPO, WIPO) before buying.
- These .com names are already taken: openpulse, interestatlas, curiositymap, interestpulse, trendatlas.
- Free in DNS: pulseofinterest.com, rightnowatlas.com.

A free public website, a daily newsletter and automatic social posts about what people are interested in, built only from open or official data feeds. All content is in English and the audience is worldwide.

Per country:

- what people read (Wikipedia, by country);
- what they search (Google Trends, by country);
- popular science, education and sport videos (YouTube, by region; shown separately, see section 2).

Worldwide:

- what is being researched (arXiv);
- what is being built (GitHub, npm, PyPI, Hacker News);
- what open social networks are discussing (Bluesky, Mastodon; later Reddit and TikTok through approved APIs only).

Sport is included. No music and no movies: songs, albums, musicians, films, TV series and actors are filtered out.

Interest only: we show what people are interested in. We never show scores or fixtures, which are usually licensed data.

No AI is needed to collect, filter, classify or post the data.

This file was checked on 2026-11-14 and fact-checked a second time against official terms pages by an independent reviewer. Sources were re-tested on 2026-11-15 (see section 2).

Status of each source's terms:

- 🟢 Official terms read and OK, including any conditions.
- 🟡 Terms not yet readable or not yet read. In scope by owner decision; read them in the first month, then record the result.
- 🔴 Excluded: restricted by its own terms, blocked, or out of scope.

## Contents

1. What it is and what it is not
2. Sources
3. Filtering: no music, no movies; sport stays
4. People and privacy
5. Data retention
6. "Rising together" signal
7. Stack and versions
8. Hosting and limits
9. Architecture
10. Public pages
11. Social posting (Facebook, then Instagram)
12. Automation: what runs by itself and what needs a person
13. Rules (each needs a test)
14. Money (never from readers)
15. Success measures
16. Roadmap
17. Still to verify before building
18. Getting started

## 1. What it is and what it is not

It is:

- Country pages:
  - Reading: Wikipedia's most-read articles in the country.
  - Searching: Google's trending searches in the country.
  - Video (separate list): popular videos in science and technology, education and sport.
- A worldwide page:
  - Researching: rising arXiv topics.
  - Building: fast-rising GitHub projects, npm and PyPI packages, Hacker News.
  - Open social: Bluesky and Mastodon trends.
- A sport view: sport pages and searches rising, per country.
- "Rising together" signals: a topic rising on several sources at once. Built only from sources whose terms allow combining (section 6). YouTube data is never part of it.
- Topic history charts, within each source's retention rules.
- A daily newsletter.
- Automatic posts on our own Facebook Page, and later Instagram (section 11).
- Every item shows its source link and the time it was fetched.

It is not:

- A news site (news belongs to NextFish, a separate site).
- Music, film, TV or celebrity gossip.
- Live sports scores or fixtures.
- Scraping of any platform. Reddit and TikTok are added only through official, approved APIs. X, Instagram, Facebook and LinkedIn are not used as data sources (we only post to our own accounts through their official APIs).
- Our own opinions, rankings of people, or political content.

## 2. Sources (tested 2026-11-14; re-tested 2026-11-15)

### Per country

| Column | Source and endpoint | Status | Rules we follow |
|---|---|---|---|
| Reading | Wikimedia Analytics API `metrics/pageviews/top-per-country/{ISO2}/all-access/{yyyy}/{mm}/{dd}` (tested GB, US, IN, NG; fields: article, project, views_ceil, rank) | 🟢 See note below the table | See note below the table |
| Searching | Google Trends trending RSS `trends.google.com/trending/rss?geo={ISO2}` (tested GB, US, BD) | 🟢 See note below the table | See note below the table |
| Video (science and technology, education, sport) | YouTube Data API `videos.list` with `chart=mostPopular`, `regionCode`, `videoCategoryId` (1 quota unit per call) | 🟢 Terms read; restricted | See note below the table |

Wikimedia note:

- Terms (access policy): the data is CC0. A User-Agent header is required, and clients without one "may be blocked without notice". "Wait for each request to finish before sending another."
- Country data: values are bucketed (rounded up). Only countries with more than 100 page views are returned. Some countries are on Wikimedia's protection list.
- Countries without data: on 2026-11-15, Bangladesh (BD) and Pakistan (PK) returned "no data for those date(s), or the country … is not loaded yet", while GB, US, IN and NG returned data. Such countries are handled automatically (rule below); they are never filled from another source.
- Rules:
  - Send a User-Agent in Wikimedia's format: `CuriosityPulse/1.0 (https://…/contact)`.
  - Fetch one request at a time.
  - Use ISO codes (GB, not "UK").
  - Show "about N" (rounded), never exact counts.
  - Show "no data published" where a country returns nothing. The Reading column then stays empty for that day; the page still shows the other columns.
  - Remove Main_Page, Special:* and other non-article namespaces by title.
  - The methodology page says Wikimedia's privacy policy and terms apply.

Google Trends note:

- Terms: Google's help page says "You can use any information from Google Trends, subject to the Google Terms of Service", attributed with "Data source: Google Trends" plus a link. robots.txt disallows only `/explore?`, so the RSS feed is allowed. Commercial use is not mentioned either way.
- Risk: the trending RSS feed is not a documented API. Google can change or remove it without notice. The site must keep working without it: if the feed fails or changes shape, the Searching column shows "temporarily unavailable" and every other column carries on (see section 12, self-healing).
- Rules:
  - Credit "Data source: Google Trends" with a link to Google Trends.
  - Never cite it together with Google Ads data.
  - Show Google's traffic bands as given ("200+").
  - Do not republish the news images or snippets inside the feed items; link only.

YouTube note. The Developer Policies (developers.google.com/youtube/terms/developer-policies) say:

- (III.E.4.h) no "new or derived data or metrics" from API data, and anything shown next to YouTube data from elsewhere must be clearly marked as "not from YouTube";
- (III.E.2.b) no aggregating API data to gain insights into YouTube's usage;
- (III.A.1) a link to the YouTube Terms of Service is required;
- (III.F.2.a) YouTube attribution follows the Branding Guidelines;
- (III.E.4.c-e) stored data must be deleted or refreshed after 30 days and kept consistent with current data; statistics taken as non-authorized data are kept no longer than 30 days.

YouTube rules:

- A separate, YouTube-branded list per country, with a link to the YouTube Terms of Service and the label "YouTube data, not combined with other sources".
- Never used in the rising-together signal, topic history charts, scores, exports, the newsletter's combined sections or social posts (section 11). Whether a YouTube list may be posted on social media at all is still to be checked against the Developer Policies (section 17); until then it is not posted.
- A purge job refreshes or deletes YouTube data after 30 days at most.
- Read the category IDs at startup with `videoCategories.list?regionCode=XX` (expected: Science & Technology 28, Education 27, Sports 17), and handle categories missing in a region.
- The privacy policy must cover YouTube API use.

### Worldwide (no country dimension: always labelled "Worldwide")

| Column | Source | Status | Rules we follow |
|---|---|---|---|
| Researching | arXiv API `export.arxiv.org/api/query` | 🟢 See note below the table | See note below the table |
| Building | GitHub REST API (search new repositories by stars) | 🟢 See note below the table | See note below the table |
| Building | npm downloads API `api.npmjs.org/downloads/...` | 🟢 npm open-source terms: you "may replicate data ... using the Public APIs", but the registry must not be used "as a general purpose database". Never 5 million requests in one month. No crawling of the website | api.npmjs.org only; monthly request budget logged on /admin/pipeline |
| Building | pypistats API `pypistats.org/api/packages/...` | 🟢 Restricted. Its page says not to download "historical data for every python package" (use PyPI's BigQuery dataset for that). IP rate limits apply; cache results; it keeps 180 days. No data licence is stated | A fixed, small package list once a day. Discover rising packages through PyPI's BigQuery public dataset (check its cost). Kept out of paid exports |
| Building | Hacker News API (Firebase) | 🟡 The repo is MIT-licensed (code, not data). "There is currently no rate limit" | Titles and links only; polite polling; kept out of paid exports |
| Building | Lobsters `/hottest.json` | 🟡 No API terms found on its about page | Titles and links only; low frequency |
| Open social | Mastodon `GET /api/v1/trends/tags` (public, since 3.0.0) | 🟡 The endpoint is verified (mastodon.social answered on 2026-11-15). Trends are per server, and each server has its own terms | List which servers are polled; label "Mastodon (server X)"; tag names and counts only |
| Open social | Bluesky trending topics API | 🟡 The developer-guidelines page could not be read (empty after redirect) | Keep out of launch until the guidelines are read. Do not use "Bluesky" in our product name |
| Open social | Reddit official Data API (OAuth app) | 🟡 Without OAuth: 403. Third-party summaries: the free tier (100 requests per minute per OAuth client) is for approved non-commercial use; commercial use needs an agreement | Phase 3, only after Reddit approves our app. Subreddit-level topic counts and links only, never usernames or post text. Follow Reddit's deletion rules. Never scrape |
| Open social | TikTok, only through an official access route granted to us | 🟡 The Research API is for non-profit academic researchers (US, EEA, UK, Switzerland), approved per project; a general website is not eligible today | The column shows "not available" until official access exists. Never scrape TikTok or the Creative Center |
| Apps (productivity, education) | Apple marketing-tools RSS `rss.marketingtools.apple.com/...` | 🟡 No terms page found; Apple's Performance Partners tools page says feeds can be added "to your website" | Productivity and education only; retry with backoff; link to the App Store |
| World news interest | GDELT DOC API | 🟡 429 on our tests | Optional, phase 3; slow polling |

arXiv note:

- Terms: metadata is CC0. "Make no more than one request every three seconds, and limit requests to a single connection at a time", across all our machines. We must not "represent your project as endorsed ... by arXiv" or "store and serve arXiv e-prints".
- Rules:
  - Metadata only.
  - Link to the abstract pages.
  - The methodology page says "not endorsed by arXiv".

GitHub note:

- Terms (Terms of Service section H): no sharing tokens to exceed rate limits; no selling or misusing personal information. The Acceptable Use Policies (sections 7–8) prohibit misuse of personal information and require respecting removal requests.
- Rules:
  - Repository names and links only.
  - No owner emails or profiles.
  - One token.
  - A removal-request route.

### Filtering

| Use | Source | Status | Rules we follow |
|---|---|---|---|
| Classify pages (section 3) and detect sensitive people (section 4) | Wikidata `wbgetentities` (preferred) and the SPARQL query service | 🟢 See note below the table | See note below the table |

Wikidata note:

- Terms:
  - Licensing page (wikidata.org/wiki/Wikidata:Licensing): main and Property namespace data is CC0.
  - Query service limits:
    - a 60 s timeout;
    - 60 s of processing per 60 s per user agent and IP;
    - 30 error queries per minute;
    - 5 parallel queries;
    - HTTP 429 with Retry-After, and persistent offenders can be banned.
- Rules:
  - Batch `wbgetentities` calls.
  - Honour Retry-After.
  - Cache every classification.

### Excluded 🔴

| Source | Why |
|---|---|
| Product Hunt | Its API docs say "The Product Hunt API must not be used for commercial purposes". Excluded unless written permission is obtained; if it is ever re-admitted, link back to Product Hunt |
| Dev.to (Forem) | Its terms limit use to "personal, non-commercial transitory viewing only" and forbid "any public display (commercial or non-commercial)". Excluded unless Forem gives written permission |
| Stack Exchange | Reported 2024 restrictions on commercial use |
| X, Instagram, Facebook, LinkedIn as data sources | No usable open access; never scraped (posting to our own accounts is covered in section 11) |
| Music, podcasts, film, TV, games and streaming charts (Apple music, Steam, Twitch) | Out of scope by owner decision |

Fetching rules for every source:

- A User-Agent with a contact URL.
- Respect robots.txt.
- Timeouts on every request.
- Backoff on 429 and 5xx.
- Never get around a block, login or paywall.

## 3. Filtering: no music, no movies; sport stays

- Wikipedia pages:
  - Look up each page's Wikidata item and read "instance of" (P31) and "occupation" (P106).
  - Exclude these types: song, album, single, musical group, musician, singer, film, television series, television program, actor and voice actor.
  - Keep the IDs in one list in code (`src/lib/filter/excluded-types.ts`), with a test for each.
  - Example from the 2026-11-15 test: India's most-read page was "Ramayana: Part 1", a film. It must be removed by this filter.
- Sport stays: athletes, clubs, competitions and events.
- Google Trends items: match them to a Wikipedia page and apply the same rules. Unmatched items stay "not classified" and hidden. No AI classifier is used; hidden items are counted on /admin/pipeline so the match rate is visible.
- A page whose Wikidata lookup fails is hidden until a later run classifies it (never shown unclassified).

## 4. People and privacy

- People appear only because their pageviews or searches rise, and only if they have a Wikipedia page. We add no commentary.
- Sensitive people are hidden automatically, with no daily human review. A person (Wikidata "instance of" human, Q5) is hidden when any of these is true:
  - a date of death (P570) within the last 90 days;
  - a death, killing, crime, trial, conviction, arrest, accident, disaster, terrorism or missing-person category on the Wikipedia page, or a matching Wikidata property (for example "convicted of" P1399);
  - the person is under 18 (date of birth P569), or has no date of birth and no occupation recorded;
  - the Wikidata lookup fails or is incomplete.
- When in doubt, hide. The category and property lists live in code (`src/lib/filter/sensitive.ts`) with a test for each, and hidden counts appear on /admin/pipeline.
- Takedowns: a contact form hides the named item automatically within minutes of a request (it is never shown again unless a person restores it). A person reviews each request afterwards.
- The lawful basis (legitimate interest) is explained on /privacy.
- The privacy page covers:
  - YouTube API use (required by YouTube);
  - server logs;
  - the newsletter (double opt-in, with timestamp and IP stored as consent proof);
  - the Resend data processing agreement;
  - posting to our Facebook Page and Instagram account through Meta's APIs (we post only; we collect no data about people who see or react to posts);
  - a certified consent management platform before showing ads to EEA and UK visitors.

## 5. Data retention

| Source | Keep |
|---|---|
| Wikimedia, arXiv, Wikidata (CC0) | Forever (history charts) |
| Google Trends | Daily snapshot as received, with date and credit |
| GitHub, npm | Daily snapshot of names, counts and links |
| pypistats | Daily counts for the fixed package list (its own data covers 180 days) |
| Hacker News, Lobsters, Mastodon, Bluesky, Reddit (once approved) | Daily snapshot of titles, counts and links. Reddit deletions are honoured |
| YouTube | At most 30 days, refreshed or deleted (purge job with a test). Never in history charts |
| Social posts we published | Post ID, text, link and time, kept forever (so a takedown can also delete the post) |

## 6. "Rising together" signal

- Inputs: only Wikimedia, Google Trends, arXiv, GitHub, npm and Hacker News (plus Reddit once approved and its terms allow it). YouTube is never an input.
- A topic is rising on a source when its rank or count rises against its own 7-day baseline.
- A signal fires when the topic rises on two or more different source types in the same window.
- Country and worldwide sources are labelled as such in every signal.
- The rule is published on the methodology page. No AI, no hidden weighting.

## 7. Stack and versions (checked on npm on 2026-11-13; pin exact versions)

- Next.js 16.4.6 (App Router; `cacheComponents: true`). Read `node_modules/next/dist/docs/` first:
  - middleware is `proxy.ts`;
  - `next lint` is removed, so use `eslint .`;
  - use `revalidateTag(tag, 'max')` or `updateTag`;
  - on Vercel, plain `"use cache"` is in-memory and usually gone by the next request; use `"use cache: remote"` for shared data, and keep each cached item under the Runtime Cache's 2 MB limit.
- React and react-dom 19.3.1.
- Tailwind CSS 4.3.5.
- MongoDB Node driver 7.9.0 on Atlas.
- Resend 6.38.0.
- Zod 4.6.7.
- TypeScript: use what create-next-app installs. TypeScript 7 (7.0.2) works through Next's experimental tsc CLI path; adopt it only after a green build.
- Node 24.x: set it explicitly, because Vercel's default for new projects is 26.x.
- Charts: one maintained chart library or plain SVG, pinned.
- Social cards: generated with Next's `ImageResponse` (`next/og`), no external design service.

## 8. Hosting and limits (official docs, checked 2026-11-13)

- Vercel Pro: the site will carry ads or sponsorship, and Hobby is non-commercial only. Pro is $20 per developer seat per month, with a $20 usage credit, plus usage.
- Cron:
  - Per-minute precision on Pro.
  - Cron Jobs are "legacy", moving to Schedules (beta). Make every job idempotent.
  - Functions run 300 s by default, up to 800 s.
  - Work in resumable chunks with a ~230 s budget and a lock.
  - Use per-source serial queues to meet Wikimedia's "one request at a time" and arXiv's 3-second rule.
  - Watchdog: hourly, re-runs missed jobs and emails editors once per problem.
- MongoDB Atlas: Flex (from $8, capped at $30 per month, 5 GB), then dedicated for point-in-time restore. Its own project, database and database user; nothing shared with any other site.
- Resend: free plan is 3,000 emails per month (100 per day); Pro is $20 for 50,000. The newsletter job sends at most the plan's daily limit, and the watchdog emails editors when subscribers reach 80% of it, so the plan can be raised before any issue is skipped.
- Running cost: no AI cost. PyPI's BigQuery queries may cost money: check before enabling.

## 9. Architecture

```
Vercel Cron ─▶ /api/cron/collect?source=…&geo=… (CRON_SECRET, per-source serial queue)
                 fetch (UA, robots, timeout, backoff) ─▶ validate (zod) ─▶ snapshot
                 ─▶ normalise ─▶ classify (Wikidata, cached) ─▶ sensitive-people check ─▶ items
/api/cron/signals     daily, combinable sources only (no YouTube)
/api/cron/purge       daily, YouTube 30-day rule
/api/cron/newsletter  daily digest (capped at the email plan's daily limit)
/api/cron/social      every 2-4 hours: picks the next post, renders card, posts via Meta API
/api/cron/watchdog    hourly: missed jobs, stale sources, social token health, email-plan headroom
```

MongoDB collections: snapshots, items, topics, signals, youtube_items (separate), job_runs, subscribers, alerts, social_posts, takedowns.

## 10. Public pages

- `/`: world view, with signals and the worldwide columns.
- `/{iso2}`: Reading and Searching for one country, plus a separate YouTube box (branded, with a Terms link). Countries without Wikimedia data show "no data published" in the Reading column.
- `/worldwide`: Researching, Building and Open social.
- `/topic/{slug}`: history from combinable sources only.
- `/sport/{iso2}`: sport interest only.
- `/methodology`: sources, filters, the sensitive-people rule, the signal rule, retention, "not endorsed by arXiv", and Wikimedia's terms note.
- `/sources`: each source with its status, terms state, last fetch time and errors.
- `/newsletter`, `/privacy`, `/about`, `/contact` (takedowns).
- `/admin/pipeline`: runs, per-source numbers, request budgets (npm), failures, excluded and hidden counts, purge results, social posts and failures.
- `/api/status`: aggregate only, behind STATUS_TOKEN, with a no-leak test.

Credits shown where the data appears (pages, newsletter and social posts):

- "Data: Wikimedia (CC0)".
- "Data source: Google Trends", linked.
- "arXiv metadata (CC0)", with abstract links.
- GitHub, npm, pypistats and Hacker News named.
- YouTube attribution under its Branding Guidelines, plus a link to the YouTube Terms of Service (website only).

## 11. Social posting (Facebook, then Instagram)

All posts are in English, for a worldwide audience, and are made automatically to our own accounts through official APIs only.

- Facebook (Phase 1): posts to our own Facebook Page through Meta's Graph API with a long-lived Page access token.
- Instagram (Phase 2): image posts to our own Instagram professional account through Meta's Instagram content publishing API. Images are cards generated by `/api/og/...` (for example "Most-read in the UK today: top 5").
- TikTok and YouTube: not planned (both need video; TikTok's posting API also requires an audit).

Frequency and content:

- Start at 4–6 posts a day, at least 2 hours apart, rotating post types: a country's most-read list, rising searches, "Rising on GitHub", "New on arXiv", "Rising together". Increase only if reach and clicks grow (section 15).
- Each post is built from a fixed template in code; no AI writes posts.
- Every post links to the matching page on our site and carries the source credits from section 10.
- Never: YouTube data, news images or snippets from the Google Trends feed, sensitive people (section 4), politics, private individuals, or anything hidden on the site.
- The same topic is not posted twice within 7 days.

Safety and automation:

- A post is only made from items already published on the site, so every filter has already run.
- A takedown on the site also deletes any post that showed the item (post IDs are stored in social_posts).
- If Meta rejects a post or the token stops working, the job stops posting, records the error and the watchdog emails editors once. It never retries in a loop.
- Posting can be switched off with one setting (SOCIAL_POSTING_ENABLED), which defaults to off in development.

## 12. Automation: what runs by itself and what needs a person

Runs by itself (target 95–98% of all work):

- Collecting every source, validating, snapshotting and normalising.
- Classification (music and film filter, sport) and the sensitive-people rule, through Wikidata.
- Signals, history charts, the YouTube purge, the newsletter and social posts.
- Self-healing: when a source fails, its column keeps the last good data marked "stale since [time]" (or "temporarily unavailable" after 48 hours), the job retries with backoff on the next run, and the watchdog emails editors once per problem, not once per run.
- Countries without data: shown as "no data published" automatically.
- Takedowns: the item is hidden automatically as soon as a request arrives.

Needs a person (about 1 hour a week once running):

- Reviewing takedown requests after the automatic hide.
- Fixing code when a source changes its format (the watchdog says which one).
- One-off: reading the 🟡 sources' terms, applying to Reddit and TikTok, checking the signal rule by hand for 2 weeks (Phase 2 gate), legal and privacy review before ads.

## 13. Rules (each needs a test)

- No music or film items on public pages (test with known song, film and actor IDs).
- Sport items pass (test with athlete, club and competition IDs).
- Sensitive people are hidden (test with a recently deceased person, a convicted person, a minor and a failed lookup).
- Every item shows its source link and fetch date.
- YouTube data is refreshed or deleted after 30 days. YouTube never enters signals, charts, exports or social posts.
- Language is not country, and worldwide sources are never shown as country data.
- Wikimedia counts are shown as approximate ("about N").
- A country with no Wikimedia data shows "no data published" and is never filled from another source.
- Undated or future-dated items are skipped.
- No private individuals, and no individual posts or handles from any social source. The sensitive-people rule from section 4 applies.
- Social posts use only published items, carry source credits, never repeat a topic within 7 days, and a takedown deletes the matching posts.
- A failed source keeps its last good data marked stale; the watchdog sends one email per problem.
- The newsletter never sends more than the email plan's daily limit.
- Reddit and TikTok code stays off behind a feature flag until written approval is stored in `/legal/CHECKS.md`. A test checks that the flag defaults to off.
- Fetchers send the User-Agent, follow robots.txt, back off on 429, never bypass blocks, and keep per-source rate rules (Wikimedia serial, arXiv 3 s, npm monthly budget).
- Secrets only in Vercel environment variables. `.env.example` lists names only: MONGODB_URI, RESEND_API_KEY, EMAIL_FROM, CRON_SECRET, STATUS_TOKEN, AUTH_SECRET, YOUTUBE_API_KEY, GITHUB_TOKEN, SITE_URL, META_PAGE_ID, META_PAGE_TOKEN, INSTAGRAM_USER_ID, SOCIAL_POSTING_ENABLED.
- Security headers, admin auth with rate-limited login, npm audit in CI, Dependabot.
- Status endpoint no-leak test.
- Neutral: no political ranking, no commentary on people. Sponsorship is labelled and never changes what is shown.

## 14. Money (never from readers)

- Labelled display ads and sponsorship, with a certified consent platform for EEA and UK visitors.
- Newsletter sponsorship.
- Later: paid alerts and CSV exports, limited to CC0 sources (Wikimedia, arXiv, Wikidata) unless another source's terms are read and allow it.
- Social posts carry no paid placements unless labelled as sponsored under Meta's rules.

## 15. Success measures

Reviewed at week 6–8 after launch, and then monthly:

- Daily visitors (realistic early target: 50–200 a day by month 3; 1,000 a day is not expected that early).
- Newsletter signups and open rate.
- Facebook reach, clicks to the site and follower growth per post type.
- Source freshness: share of columns updated on time.
- Pipeline health: missed runs, stale sources, hidden-item counts.

If visitors, signups and clicks are not growing by week 8, change the post and page style before building the next phase.

## 16. Roadmap

| Phase | Work | Exit gate |
|---|---|---|
| 0 | Repo, its own database and user, fetchers for Wikimedia, Wikidata and arXiv (all 🟢), filter, sensitive-people and privacy tests, /sources and /admin/pipeline | 7 days of runs with no missed day |
| 1 | Country pages (Reading), worldwide Researching, topic pages, sitemap, newsletter, Facebook posting (4–6 a day) | First organic visits; subscribers and Facebook clicks growing (section 15) |
| 2 | Google Trends (Searching), GitHub, npm, pypistats (fixed list), Hacker News, Lobsters, Mastodon; rising-together signal; Instagram cards | Signals checked by hand for 2 weeks |
| 3 | YouTube as a separate box (purge job, branding, Terms link); Apple apps; GDELT; apply for Reddit's Data API and add it on approval | Purge job proven; Reddit approval stored in writing |
| 3b | TikTok data once an official access route is granted (check TikTok's developer site every 3 months); Bluesky once its guidelines are read | Written approval or public official API |
| 4 | Read every 🟡 source's terms into `/legal/CHECKS.md`; consent platform; then ads, sponsorship and paid exports | All sources 🟢 or removed |

## 17. Still to verify before building

- Domain availability, price and trademarks (USPTO, EUIPO, WIPO).
- A real contact mailbox for takedowns and the Wikimedia User-Agent.
- Meta: that posting to our own Page and Instagram account works with the permissions we hold (`pages_manage_posts`, Instagram content publishing), whether App Review is needed, and the current posting limits.
- YouTube: whether a YouTube list may be shared on social media under the Developer Policies (until confirmed, it is not).
- Bluesky developer guidelines; terms for Hacker News, Lobsters, Mastodon servers, Apple RSS and GDELT.
- PyPI BigQuery cost.
- Legal and privacy review before ads.

## 18. Getting started

- Clone the repository and run `npm install`.
- Copy `.env.example` to `.env.local`.
- Run `npm run dev`.
- Run `npm test` (Node's built-in runner, in-memory fakes, no network).
- Deploy on Vercel Pro, with the environment variables and cron jobs set. Keep SOCIAL_POSTING_ENABLED off until the Meta checks in section 17 pass.

Licence: Proprietary, all rights reserved.

Contact: to do (only once a real mailbox exists).
