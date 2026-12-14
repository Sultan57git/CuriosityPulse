# TechUpdate Daily (formerly CuriosityPulse): what the tech world and everyone else are talking about

A free daily view of what the world is reading, searching, researching, building and following, built only from open and official data.

Name: **TechUpdate Daily** (renamed from Curiosity Pulse on 2026-12-14; no exact US trademark found in a web search, owner to confirm on USPTO). Brand files: `brand/techupdate-*`. Facebook Page: https://www.facebook.com/techupdate365 . The repository and Worker URL keep the old name.

- DNS showed no records for curiositypulse.com on 2026-11-14. That does not prove the domain is free: check availability, price and trademarks (USPTO, EUIPO, WIPO) before buying.
- These .com names are already taken: openpulse, interestatlas, curiositymap, interestpulse, trendatlas.
- Free in DNS: pulseofinterest.com, rightnowatlas.com.

The Curiosity Pulse Facebook Page, fed by a free public website with a daily "Ready to post" page, about what people are interested in, built only from open or official data feeds. All content is in English and the audience is worldwide.

**Owner decision (2026-12-14): global and English only.** No Bangladesh page and no Bangla (or any non-English) lists or posts. Country lists show only English Wikipedia articles, and trending searches are shown by their English Wikipedia title. Countries covered: India, Pakistan, United States, United Kingdom, Canada, Australia, Nigeria, Kenya, South Africa, Philippines, Ireland, New Zealand and Singapore (`src/config.ts`).

Per country:

- what people read (Wikipedia, by country);
- what they search (Google Trends, by country);
- popular science, education and sport videos (YouTube, by region; shown separately, see section 2).

Worldwide:

- what is being researched (arXiv, OpenAlex, Crossref, Zenodo);
- what is being built (GitHub, npm, PyPI, crates.io, Packagist, RubyGems, jsDelivr, Hugging Face, Hacker News);
- chess tournaments (Lichess) and what people observe in nature (iNaturalist, per country);
- what open social networks are discussing (Bluesky, Mastodon; later Reddit and TikTok through approved APIs only).

Sport is included. No music and no movies: songs, albums, musicians, films, TV series and actors are filtered out.

Interest only: we show what people are interested in. We never show scores or fixtures, which are usually licensed data.

No AI is needed to collect, filter, classify or post the data.

This file was checked on 2026-11-14 and fact-checked a second time against official terms pages by an independent reviewer. Sources were re-tested on 2026-11-15 (see section 2).

Status of each source's terms:

- 🟢 Official terms read and OK, including any conditions.
- 🟡 Terms not yet readable or not yet read. Enabled at launch by owner decision (2026-12-14): the owner accepts these sources as allowed, so reading their terms is not a gate. The conditions in each row still apply.
- 🟠 Allowed only while CuriosityPulse earns no money (no ads, sponsorship or Facebook payouts). Behind the NONCOMMERCIAL_SOURCES_ENABLED flag, which must be switched off before any income starts (section 13).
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
| Nature (what people are observing) | iNaturalist API `api.inaturalist.org/v1/observations/species_counts?place_id=…&d1=…` (tested 2026-12-14: 200) | 🟡 Terms and API-practices pages refused automated reading (403); read them in a browser | Species names, counts and links only; never observer names or photos; slow polling, cached daily. Phase 3 |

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
| Researching | OpenAlex API `api.openalex.org/works` (tested 2026-12-14: 200) | 🟢 "Every record is released under a CC0 public-domain license"; you may "build products on it and redistribute it, commercially or not". Attribution welcome, not required | Free API key (about $1 of usage a day free); stay within the daily budget. Titles, counts and links |
| Researching | Crossref REST API `api.crossref.org/works` (tested 2026-12-14: 200) | 🟢 "almost none of the metadata is subject to copyright, and you may use it for any purpose". No sign-up | Send `mailto=` (polite pool); cache; back off on 429. Never show abstracts (some are publisher-copyrighted) |
| Researching | Zenodo REST API `zenodo.org/api/records` (tested 2026-12-14: 200) | 🟢 "Zenodo metadata may be freely reused under the CC0 waiver" | Metadata only; record files keep their own licence, never republished. About 60 requests per minute as a guest |
| Building (AI) | Hugging Face Hub API `huggingface.co/api/{models,datasets,spaces,papers}?sort=trending…` (tested 2026-12-14: 200) | 🟡 Terms of service say nothing about API listing data; each repository has its own licence | Names, likes and links only; filter out NSFW and non-English spam names; use an HF token (anonymous limit: 500 API calls per 5 minutes). Ask Hugging Face to confirm. Phase 2 |
| Building | crates.io `crates.io/api/v1/crates?sort=recent-downloads` (tested 2026-12-14: 200) | 🟡 Data-access policy page could not be read automatically; read it in a browser | User-Agent with contact; at most 1 request per second; daily only. Phase 2 |
| Building | Packagist `packagist.org/explore/popular.json` (tested 2026-12-14: 200) | 🟡 API docs set rules but no data licence | User-Agent with `mailto=`; at most 10 concurrent requests; responses are cached 12 hours by Packagist. Phase 2 |
| Building | RubyGems.org API (tested 2026-12-14: 200) | 🟡 No data licence; the Acceptable Use Policy bans "excessive automated bulk activity" | Under 10 requests per second; small daily calls only (weekly data dumps for anything bulk). Phase 2 |
| Building | jsDelivr data API `data.jsdelivr.com/v1/stats/packages` (tested 2026-12-14: 200) | 🟡 "free to use and imposes no rate limits"; data licence not stated | Link to our site in the User-Agent; contact jsDelivr before 100+ requests per minute. Phase 2 |
| Sport (chess) | Lichess API `lichess.org/api/tournament` (tested 2026-12-14: 200) | 🟡 API and terms pages refused automated reading (403); read them in a browser | Tournament names and player counts only; never results or individual players. Phase 3 |
| Building | GitHub REST API (search new repositories by stars) | 🟢 See note below the table | See note below the table |
| Building | npm downloads API `api.npmjs.org/downloads/...` | 🟢 npm open-source terms: you "may replicate data ... using the Public APIs", but the registry must not be used "as a general purpose database". Never 5 million requests in one month. No crawling of the website | api.npmjs.org only; monthly request budget logged on /admin/pipeline |
| Building | pypistats API `pypistats.org/api/packages/...` | 🟢 Restricted. Its page says not to download "historical data for every python package" (use PyPI's BigQuery dataset for that). IP rate limits apply; cache results; it keeps 180 days. No data licence is stated | A fixed, small package list once a day. Discover rising packages through PyPI's BigQuery public dataset (check its cost). Kept out of paid exports |
| Building | Hacker News API (Firebase) `hacker-news.firebaseio.com/v0/topstories.json` (tested 2026-12-14: 200); search fallback `hn.algolia.com/api/v1/search?tags=front_page` (tested 2026-12-14: 200; terms page unreadable) | 🟡 The repo is MIT-licensed (code, not data). "There is currently no rate limit" | Titles and links only; polite polling; kept out of paid exports |
| Building | Lobsters `/hottest.json` | 🟡 No API terms found on its about page | Titles and links only; low frequency |
| Open social | Mastodon `GET /api/v1/trends/tags` and `/api/v1/trends/links` (public; links tested 2026-12-14: 200) | 🟡 The endpoint is verified (mastodon.social answered on 2026-11-15). Trends are per server, and each server has its own terms | List which servers are polled; label "Mastodon (server X)"; tag names, link titles and counts only. Never `/trends/statuses` (user posts). 300 calls per 5 minutes |
| Open social | Lemmy `lemmy.world/api/v3/post/list?sort=Hot` (tested 2026-12-14: 200) | 🟡 Instance terms say nothing on data reuse | Community-level titles and links only; never usernames, post bodies or images; label "Lemmy (server X)" |
| Open social | Bluesky `public.api.bsky.app/xrpc/app.bsky.unspecced.getTrendingTopics` (tested 2026-12-14: 200; the endpoint is "unspecced", so it may change) | 🟡 The developer-guidelines page is still unreadable (empty after redirect, re-checked 2026-12-14) | Enabled by owner decision. On 2026-12-14 the top topic was political: match each topic to a Wikipedia page and apply sections 3–4 plus a politics filter; unmatched topics stay hidden. Topic names and links only. Do not use "Bluesky" in our product name |
| Open social | Reddit official Data API (OAuth app) | 🟡 Without OAuth: 403. Third-party summaries: the free tier (100 requests per minute per OAuth client) is for approved non-commercial use; commercial use needs an agreement | Phase 3, only after Reddit approves our app. Subreddit-level topic counts and links only, never usernames or post text. Follow Reddit's deletion rules. Never scrape |
| Open social | TikTok, only through an official access route granted to us | 🟡 The Research API is for non-profit academic researchers (US, EEA, UK, Switzerland), approved per project; a general website is not eligible today | The column shows "not available" until official access exists. Never scrape TikTok or the Creative Center |
| Apps (productivity, education) | Apple marketing-tools RSS `rss.marketingtools.apple.com/...` | 🟡 No terms page found; Apple's Performance Partners tools page says feeds can be added "to your website" | Productivity and education only; retry with backoff; link to the App Store |
| World news interest | GDELT DOC API | 🟡 429 on our tests | Optional, phase 3; slow polling |
| Space | NASA Astronomy Picture of the Day `api.nasa.gov/planetary/apod`, NASA news RSS as fallback (tested 2026-12-14: API 503 twice, RSS 200) | 🟢 NASA media "generally are not subject to copyright"; credit NASA; no NASA logos; no implied endorsement; third-party images carry their own copyright | Link only; show the image credit when the API gives one. Optional NASA_API_KEY |
| Space | NASA/JPL close-approach API `ssd-api.jpl.nasa.gov/cad.api` (tested 2026-12-14: 200) | 🟡 No terms on the API page; JPL asks for no implied endorsement | Next 7 days within 0.05 au, shown in Moon distances. Credit "NASA/JPL" |
| Space | NASA Exoplanet Archive TAP `pscomppars` (tested 2026-12-14: 200) | 🟢 Acknowledgement requested ("NASA Exoplanet Archive, operated by Caltech…") | Newest planets by publication date; credit the archive |
| Space | Launch Library 2 `ll.thespacedevs.com/2.3.0/launches/upcoming` (tested 2026-12-14: 200) | 🟡 "The whole database is open to everyone, for free"; 15 requests an hour without a key; commercial use not stated | One call a day; future launches only; credit The Space Devs |
| Space | NOAA SWPC Kp forecast `services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json` (tested 2026-12-14: 200) | 🟡 SWPC terms page returns 404; NWS pages are public domain | Shown only when a G1+ storm (Kp 5+) is forecast |
| Researching | OpenAlex most-cited articles of the last 30 days | 🟢 CC0 | Free key (OPENALEX_API_KEY) recommended: shared CI IPs share the keyless budget |
| Researching | Hugging Face Daily Papers `huggingface.co/api/daily_papers` (tested 2026-12-14: 200) | 🟡 Terms silent on listings | Titles and upvotes; links go to arXiv abstracts |
| Health | openFDA drugs@FDA, new molecular entities (`TYPE 1`, original approvals) (tested 2026-12-14: 200) | 🟢 Public domain / CC0; credit "Data provided by the U.S. Food and Drug Administration"; 1,000 calls a day without a key | Approvals of the last 60 days; facts only, never medical advice |
| Building (security) | CISA Known Exploited Vulnerabilities JSON (tested 2026-12-14: 200) | 🟢 CC0; no CISA logo or seal; no implied endorsement | Newest additions, linked to NVD |
| Reading (worldwide) | Wikimedia `metrics/pageviews/top/en.wikipedia/all-access/{yyyy}/{mm}/{dd}` (tested 2026-12-14: 200) | 🟢 CC0, same access policy as the per-country data | English Wikipedia only, labelled "worldwide". Same filters and namespace cleanup as the country lists |
| Reading (most-edited) | Wikimedia `metrics/edited-pages/top-by-edits/{project}/…` | 🟢 CC0 | Upstream timed out on 2026-12-14 (504); retry with backoff. Shows what people are writing about |
| Reading (images) | Wikimedia `metrics/mediarequests/top/all-referers/image/{yyyy}/{mm}/{dd}` (tested 2026-12-14: 200) | 🟢 CC0 | Drop site icons and interface files; each image needs its own Commons licence and author credit when shown |
| Reading (featured) | Wikimedia feed `api.wikimedia.org/feed/v1/wikipedia/{lang}/featured/{yyyy}/{mm}/{dd}` (tested 2026-12-14: 200) | 🟢 Content is CC BY-SA 4.0 | Credit title, source and licence; 200 requests per minute with a proper User-Agent |
| Reading (dictionary) | Wikimedia `metrics/pageviews/top/en.wiktionary/…` (tested 2026-12-14: 200) | 🟢 CC0 | The top list carries adult terms: apply an adult-word blocklist (`src/lib/filter/adult.ts`, with tests) before anything is shown |
| Books | Project Gutenberg most-downloaded via Gutendex `gutendex.com/books/?sort=popular` (tested 2026-12-14: 200) | 🟢 Books are public domain in the US; metadata only | Only books marked not under copyright; link to gutenberg.org |
| Earth | USGS earthquakes `earthquake.usgs.gov/.../4.5_week.geojson` (tested 2026-12-14: 200) | 🟢 US Government public domain; credit USGS | Strongest of the past 7 days; facts and links only |
| Earth | NASA EONET `eonet.gsfc.nasa.gov/api/v3/events` (tested 2026-12-14: 200) | 🟢 NASA public data; no logos; no implied endorsement | Open wildfires, volcanoes and storms; prescribed burns left out |
| Earth | NASA Earth Observatory image-of-the-day RSS (tested 2026-12-14: 200) | 🟢 NASA media; credit NASA | Titles and links only |
| Earth (nature) | iNaturalist species counts, worldwide, research grade, last 7 days (tested 2026-12-14: 200) | 🟠 Treated as non-commercial (see the per-country row) | Species names, counts and links only |
| Health | WHO Disease Outbreak News API `who.int/api/news/diseaseoutbreaknews` (tested 2026-12-14: 200) | 🟠 WHO content is CC BY-NC-SA 3.0 IGO | Titles, dates and links only; never advice |
| Health | openFDA Class I recalls, drugs and food `api.fda.gov/{drug,food}/enforcement.json` (tested 2026-12-14: 200) | 🟢 Public domain / CC0; FDA says results are unvalidated | Last 45 days; product, reason and firm; "Information only, not medical advice" on every post |
| Health | medRxiv API `api.biorxiv.org/details/medrxiv/…` (tested 2026-12-14: 200) | 🟢 Metadata open | Always labelled "preprint, not yet peer-reviewed" |
| History | Wikipedia "On this day" feed `api.wikimedia.org/feed/v1/wikipedia/en/onthisday/all/{mm}/{dd}` (tested 2026-12-14: 200) | 🟢 CC BY-SA 4.0 | Violent events (killings, shootings, wars, disasters) are left out |
| Learn | Wikimedia featured feed: featured article and picture of the day (tested 2026-12-14: 200) | 🟢 CC BY-SA 4.0 / Commons licences | Title and link; picture shown as a link, not copied |
| Learn | The Met Open Access API `collectionapi.metmuseum.org` v1.1 search + v1 objects (tested 2026-12-14: 200; old v1 search retired 2026-10-01) | 🟢 Open Access images and data are CC0 | One public-domain highlight per day |
| Learn | The Conversation science + tech Atom feed (tested 2026-12-14: 200) | 🟢 Articles CC BY-ND (academics, edited) | Titles and links only |
| Learn | U.S. National Science Foundation news RSS (tested 2026-12-14: 200) | 🟢 US Government public domain | Titles and links; podcasts left out |
| Developers | Lobsters `lobste.rs/hottest.json` (tested 2026-12-14: 200) | 🟡 No API terms; public JSON | Titles, points and links; adult and CSAM-related items hidden |
| Developers | Stack Overflow top questions this week (Stack Exchange API, tested 2026-12-14: 200) | 🟠 Content CC BY-SA; reported limits on commercial use (see the excluded table) | Answered questions only, linked with credit |
| Developers | Hugging Face trending datasets and Spaces `huggingface.co/api/{datasets,spaces}` (tested 2026-12-14: 200) | 🟡 Terms silent on listings | Site only, not in posts (trending lists can be spammy) |
| Climate | NOAA GML weekly CO₂ at Mauna Loa (CSV, tested 2026-12-14: 200) | 🟢 "Freely available"; cite NOAA GML | Latest week and change in a year |
| Climate | NOAA NCEI Climate at a Glance, global land and ocean (JSON, tested 2026-12-14: 200) | 🟢 US Government public domain | Latest month, rank among the same month since 1850 |
| Climate | National Weather Service `api.weather.gov/alerts/active` (tested 2026-12-14: 200) | 🟢 Public domain; User-Agent required | Severe and extreme warnings counted by type |
| Climate | OpenFEMA disaster declarations (tested 2026-12-14: 200) | 🟢 Public; no implied FEMA endorsement | Last 45 days, one line per declaration |
| Safety | CPSC Recalls API `saferproducts.gov/RestWebServices/Recall` (tested 2026-12-14: 200) | 🟢 US Government public domain | Last 30 days; company, product and hazard |
| Economy | BLS Public Data API v1 (CPI, unemployment, payrolls; one POST a day, tested 2026-12-14: 200) | 🟢 Public domain; keyless limit 25 requests a day | Numbers only; "not financial advice" on every post |
| Economy | Treasury Fiscal Data, Debt to the Penny (tested 2026-12-14: 200) | 🟢 Public domain | Latest total public debt |
| Space | US Naval Observatory moon phases API (tested 2026-12-14: 200) | 🟢 US Government public domain | Next four phases |
| Space | Launch Library 2 astronauts in space (tested 2026-12-14: 200) | 🟡 Same as the launches row | Count and agencies only |
| Developers | endoflife.date API v1 (tested 2026-12-14: 200) | 🟢 MIT licence | New versions of about 30 widely used products in the last 7 days |
| Learn | Wiktionary word of the day (REST HTML, tested 2026-12-14: 200) | 🟢 CC BY-SA 4.0 | Word, short meaning, link |
| Not working | USDA FSIS recall API (403); NSIDC sea-ice CSV (404); US Census API (needs a key) | — | Re-check later |
| Climate | US Drought Monitor statistics API (CSV, tested 2026-12-14: 200) | 🟢 Public; credit NDMC, USDA, NOAA | Share of the lower 48 states in drought (D1+) and last week's value |
| Climate | Smithsonian / USGS weekly volcanic activity RSS (tested 2026-12-14: 200) | 🟢 Smithsonian GVP; credit given | New eruptions first; links to each report |
| Climate | NOAA National Hurricane Center `CurrentStorms.json` (tested 2026-12-14: 200, no storms) | 🟢 Public domain | Shown only while storms are active |
| Health | openFDA drug shortages (tested 2026-12-14: 200) | 🟢 Public domain / CC0; FDA says results are unvalidated | Newest current shortages, one line per medicine |
| Travel | U.S. State Department travel advisories RSS (tested 2026-12-14: 200) | 🟢 US Government public domain | Newest updates first, with the level |
| Travel | CDC Travelers' Health notices RSS (tested 2026-12-14: 200) | 🟢 US Government public domain | Level 1–4 notices, newest first |
| Ways to help | Zooniverse projects API (needs `Accept: application/vnd.api+json; version=1`, tested 2026-12-14: 200) | 🟡 No API terms found; public listing | Newest approved live projects |
| Ways to help | GitHub search: open, unassigned "good first issue" at well-known organisations (tested 2026-12-14: 200) | 🟢 GitHub API terms | One search a day with GITHUB_TOKEN |
| Civic | Federal Register API, significant rules (tested 2026-12-14: 200) | 🟢 Public domain | Official title, agency and link; corrections left out; no opinion |
| Learn | Lichess daily puzzle (tested 2026-12-14: 200) | 🟢 Puzzles CC0 | Rating and themes, link to solve |
| Learn | OpenStax textbooks (CMS API, tested 2026-12-14: 200) | 🟢 Books CC BY 4.0 (Rice University) | Three live textbooks a day, rotating |
| Learn | xkcd `info.0.json` (tested 2026-12-14: 200) | 🟠 CC BY-NC 2.5 | Title and link only |
| Not working or skipped | Remotive jobs (terms forbid passing jobs to other sites); AirNow, Smithsonian, EIA (need keys); GBIF news (bot challenge); Wikinews (closed) | — | Re-check later |
| Europe | EU Safety Gate alerts (POST `safety-gate-alerts/public/api/notification/carousel/`, tested 2026-12-14: 200) | 🟢 European Commission reuse policy (Decision 2011/833/EU), credit given | Product, brand, model and risk; link to the alert |
| Europe | RASFF Window food and feed alerts (POST search API, tested 2026-12-14: 200) | 🟢 European Commission reuse policy | Only "alert notification" with a "serious" risk |
| Europe | ECDC news RSS (tested 2026-12-14: 200) | 🟢 ECDC copyright allows reuse with credit | Titles and links only |
| Europe | EMA medicines JSON report (daily, about 7 MB, tested 2026-12-14: 200) | 🟢 EMA legal notice allows reuse with credit | New human medicines, not generics or biosimilars, last 90 days |
| Europe | Eurostat API: HICP `prc_hicp_minr` (annual rate) and unemployment `une_rt_m` EA21 (tested 2026-12-14: 200; old `prc_hicp_manr` ends in 2025) | 🟢 Eurostat copyright: free reuse with credit | Latest month, flash estimates marked |
| Europe | ECB Data Portal, EUR/USD reference rate (tested 2026-12-14: 200) | 🟢 ECB statistics usage policy, credit given | Information only, not financial advice |
| Space | ESA latest news RSS (tested 2026-12-14: 200) | 🟡 ESA text reusable with credit; images have their own terms | Titles and links only |
| Not working or skipped (EU) | Copernicus EMS RSS (404), EEA news RSS (404); EUR-Lex and Copernicus climate feeds work but are mostly legal codes and events, so not used | — | Re-check later |
| Not working | NIH news RSS and Art Institute of Chicago API (bot challenge, 403); EurekAlert RSS (404); Europe PMC (empty answer); NYT Books API (needs a key, terms not checked) | — | Re-check later |
| Reading (books) | Open Library `openlibrary.org/trending/daily.json` (tested 2026-12-14: 200) | 🟠 "Please Do Not … Use Open Library as a backend for high-traffic commercial services" | One call a day, cached; User-Agent with contact (1–3 requests per second). Off as soon as income starts |
| Researching | Semantic Scholar API (no key: 429 on 2026-12-14) | 🟠 Licence requires the credit "Semantic Scholar", bars redistribution, and much data is CC BY-NC | Free API key (1 request per second); titles and links only; credit "Semantic Scholar". Off as soon as income starts |
| Researching | bioRxiv and medRxiv `api.biorxiv.org/details/{server}/{from}/{to}` (tested 2026-12-14: 200) | 🟡 No API terms; each preprint carries its own licence field | Titles and links only; show each item's licence |
| Researching | Europe PMC REST API (tested 2026-12-14: 200) | 🟡 Terms page refused automated reading | Titles and links only; never abstracts or full text |
| Building | ecosyste.ms `packages.ecosyste.ms/api/v1/…` (tested 2026-12-14: 200) | 🟠 Free terms: "your own personal use" only; data CC BY-SA 4.0 | Credit "ecosyste.ms" with the CC BY-SA licence; send `mailto=` (polite pool); daily only. Off as soon as income starts |
| Building | deps.dev API `api.deps.dev/v3/…` (tested 2026-12-14: 200) | 🟡 Licence not confirmed (Google terms linked) | Package names, dependent counts and links |
| Building | Homebrew analytics `formulae.brew.sh/api/analytics/install/30d.json` (tested 2026-12-14: 200) | 🟡 No licence stated | Label counts as "installs, including upgrades", not users |
| Building | Arch Linux pkgstats `pkgstats.archlinux.de/api/packages` (tested 2026-12-14: 200) | 🟡 No licence stated | Label as "estimated share of reporting Arch users" |
| Building | Flathub `flathub.org/api/v2/collection/{popular,trending}` (tested 2026-12-14: 200) | 🟡 Terms page unavailable on 2026-12-14 | App names and links; no music, video or game apps (section 3) |
| Building | WordPress.org plugins API `api.wordpress.org/plugins/info/1.2/?action=query_plugins&request[browse]=popular` (tested 2026-12-14: 200) | 🟡 API terms page refused automated reading | Plugin names, install bands and links |
| Building | Kaggle datasets list `kaggle.com/api/v1/datasets/list?sortBy=hottest` (tested 2026-12-14: 200 without a key) | 🟡 Terms page could not be read automatically | Dataset titles and links only; no creator names. Use a Kaggle API key if anonymous access stops |
| Building | OSS Insight trending repositories | 🔴 Not working: API shut down 2026-12-04 (HTTP 410). Kept on the list; their downloadable data may be used for history | Re-check every 3 months |
| Researching | DBLP search API | 🔴 Not working: answers with a bot-check page (2026-12-14) | Re-check monthly; never get around the bot check |
| Building | Codeberg repository search | 🔴 Not working: refuses search under load (HTTP 429, 2026-12-14) | Re-check monthly at low frequency |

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
| OpenAlex, Crossref, Zenodo (metadata) | Forever (history charts) |
| GitHub, npm, crates.io, Packagist, RubyGems, jsDelivr, Hugging Face | Daily snapshot of names, counts and links |
| iNaturalist, Lichess | Daily snapshot of names, counts and links |
| bioRxiv, medRxiv, Europe PMC, deps.dev, Homebrew, Arch pkgstats, Flathub, WordPress, Kaggle, Lemmy | Daily snapshot of names, counts and links |
| Open Library, Semantic Scholar, ecosyste.ms (🟠) | Daily snapshot; deleted when NONCOMMERCIAL_SOURCES_ENABLED is switched off |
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

## 7. Stack and versions (checked on npm on 2026-12-14; exact versions pinned in package.json)

- Node 24 runs the TypeScript files directly (built-in type stripping), so there is no build step for the scripts.
- Runtime dependencies: `zod` 4.6.7 (validates every source response) and `fast-xml-parser` 5.12.1 (arXiv and Google Trends feeds). Nothing else.
- Dev: TypeScript 5.9.3 (typecheck only) and `@types/node`.
- The site is plain static HTML and CSS generated by `src/build.ts`. There is no framework and no client JavaScript except the Copy buttons.
- Tests use Node's built-in runner, with no network (`npm test`).

## 8. Hosting and limits (all free)

- **GitHub Actions** (free for public repositories) runs the daily collector and the Facebook posting job.
- **Cloudflare Pages** (free plan) serves the site. It rebuilds automatically on every data commit. The free plan allows 500 builds a month; we use about 35.
- **Data store:** JSON files in `data/` in this repository, so git is the history. There is no database.
  - `data/latest.json`: the current lists.
  - `data/snapshots/`: one file per day.
  - `data/drafts.json`: today's ready-to-post texts.
  - `data/social_posts.json`: what was posted.
  - `data/takedowns.json`: hidden items.
- **Cost:** $0. There are no AI costs and no paid services.
- If we ever earn money (ads, sponsorship, Facebook payouts), first switch off NONCOMMERCIAL_SOURCES_ENABLED (section 13).

## 9. Architecture

```
GitHub Actions, daily 04:20 UTC (.github/workflows/daily.yml)
  npm run collect   fetch (User-Agent, per-host serial queue, timeouts, backoff)
                    ─▶ validate (zod) ─▶ classify (Wikidata, categories) ─▶ hide music/film,
                    sensitive people, adult/gambling, takedowns ─▶ data/latest.json + snapshot
                    (a failed source keeps its last good data marked "stale since")
  npm run drafts    fixed templates ─▶ data/drafts.json (ready-to-post texts)
  git commit data/  ─▶ Cloudflare Pages runs `npm run build` ─▶ dist/ is live

GitHub Actions, 12:00 UTC = 18:00 Dhaka, backup 19:30 (.github/workflows/plan.yml)
  npm run plan      8 candidates for tomorrow, licensed photos, Dhaka times ─▶ data/plans/DATE.json
                    ─▶ GitHub issue "Posts for DATE (Dhaka)" that links to /admin (Thursday: + reel)
  reminders         23:00 and 02:30 Dhaka if /api/approvals has nothing yet; closes the issue once approved

Cloudflare Worker (src/worker.ts), the admin presses Approve on /admin
  check 4 posts, 2+ photos ─▶ save in a Durable Object (Approvals) ─▶ schedule on Facebook
  (Graph API, scheduled_publish_time) when the Meta token is set, otherwise Copy text / Download photo
```

How we work (owner decision, 2026-12-14):

1. The **TechUpdate Daily** Facebook Page is the main product. The website exists to feed it.
2. The Cloudflare site is private in practice (not indexed, not linked from posts) for at least two years; it keeps the lists and the **Ready to post** page for the admin.
3. Every post is approved by the admin the evening before on `/admin` (section 11). Approved posts are scheduled on Facebook automatically once the Meta token is set; until then the page gives the exact texts, photos and times to schedule by hand.
4. Posts use only data from credible, open or official sources, and only items that have already passed every filter on the site.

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

## 11. Social posting (Facebook): admin-approved, 4 a day

Owner decisions (2026-12-14):

- **No public website for at least two years.** The Cloudflare site only holds the data and drafts; it asks search engines not to index it (robots.txt, meta and header `noindex`) and has no sitemap. Posts link to the original source, never to our site.
- **First month: 4 posts a day**, at least 2 with a photo, the rest text only, plus **1 reel a week**. The number per day is the repository variable `POSTS_PER_DAY` (default 4).
- **Times (Dhaka, UTC+6):** 1) 04:00–05:00, 2) 14:00–15:00, 3) 19:00–20:00, 4) 21:00–22:00. Never the exact same time: each slot moves 1–10 minutes earlier or later than the day before and stays in its window (`src/schedule.ts`, tested over 200 days).
- **Every post is approved by the admin the day before.** Nothing is posted without approval.

Daily flow:

1. 10:20 Dhaka: `daily.yml` collects every source and builds one draft per topic.
2. 18:00 Dhaka (backup run 19:30, so it is ready well before the 21:00 deadline): `plan.yml` picks up to **8 candidates** for the next day. They are ranked by how widely the topic interests people (`TOPIC_WEIGHT` in `src/plan.ts`). A topic posted yesterday ranks lower. At least 4 of the 8 have a photo when one is available. The plan opens a GitHub issue "Posts for YYYY-MM-DD (Dhaka): pick 4", assigned to the owner, as a notification: it lists the candidates and links to the admin page.
3. The admin approves on **our own Cloudflare site at `/admin`** (owner decision 2026-12-14). The page is password-protected and shows every candidate with its photo and full text. The admin chooses 4 (at least 2 with 📷) and presses **Approve**. The Worker (`src/worker.ts`) checks the pick and saves it in Cloudflare itself (a Durable Object, free plan); no GitHub token is needed. After approval the page shows the 4 posts with their times, a **Copy text** button and a **Download photo** link.
4. A wrong pick (not 4, or fewer than 2 photos) is refused on the page with the reason. A valid pick is scheduled in Facebook straight from the Worker with `scheduled_publish_time`, so Facebook publishes at the exact minute, once `META_PAGE_TOKEN`, `META_PAGE_ID` and `META_GRAPH_VERSION` are set. Until then the admin schedules the 4 posts by hand in Meta Business Suite with Copy text and Download photo. The approved topics are public at `/api/approvals?date=YYYY-MM-DD` so tomorrow's plan avoids repeats.
5. Reminders are posted on the issue at 23:00 and 02:30 Dhaka if the date is not approved yet; the issue is closed automatically once it is. A slot less than 15 minutes away is marked "missed", never posted late automatically.

Photos (`src/lib/photos.ts`):

- Allowed: public domain, CC0, CC BY, CC BY-SA, checked file by file on Wikimedia Commons. Also NASA APOD images without a third-party copyright, NASA Earth Observatory images and The Met Open Access (CC0).
- Never: non-free or "fair use" files, NC or ND licences, files with extra restrictions (personality rights, trademarks), news photos.
- Commons photos must be at least 1080 px wide and are sent at up to 2048 px. Every photo post ends with a credit line naming the author, the licence and what the photo shows.

Weekly reel (`src/reel.ts`): Thursday's plan (for Friday) also makes a 9:16, 1080×1920 reel of about 25 seconds from that plan's licensed photos, with captions burned in and the photo credits in the caption text. It is uploaded to the workflow run (Artifacts → reel) and linked in the issue. The admin watches it and posts it by hand.

Content:

- Topics, all in English, US first: 📖 Reading (most-read Wikipedia pages), 🔎 Searching (Google Trends), ⚽ Sport, 🔬 Science (Hugging Face Papers, OpenAlex, arXiv), 🚀 Tech & AI (Hugging Face, GitHub, CISA security alerts, Hacker News, npm, PyPI), 🛰️ Space (NASA picture of the day, asteroids, launches, new planets, aurora alerts), 🩺 Health (FDA approvals and serious recalls, WHO outbreak news, medRxiv; always "not medical advice"), 🌍 Earth & nature (USGS, NASA EONET, Earth Observatory, iNaturalist), 📜 On this day (Wikipedia, no violent events), 🎓 Learn (featured article, picture of the day, The Met, The Conversation, NSF), 📚 Books (Open Library, Project Gutenberg) 💻 Developers (new software versions, Lobsters, Stack Overflow), 🌡️ Climate & weather (NOAA CO₂ and temperature, FEMA, National Weather Service), 🛡️ Safety recalls (CPSC, FDA) and 📊 US economy in numbers (BLS, Treasury; always "not financial advice"), ✈️ Travel safety (State Department, CDC), 🤝 Ways to help (Zooniverse, good first issues on GitHub) 🏛️ New US federal rules (Federal Register) and 🇪🇺 Europe today (EMA, ECDC, Safety Gate, RASFF, Eurostat, ECB). Country topics use the United States first, then the UK, Canada and Australia. Items posted in the last 7 days are left out.
- **Credible tech post rules** (2026-12-14, from two independent reviews: Meta's distribution guidelines and originality rules, Trust Project, NewsGuard, IFCN, CISA/NCSC practice; `src/techstory.ts`):
  - Lead with the fact and why it matters; every number explained ("stars in its first week", "points and comments on Hacker News", "downloads in the last month"); dates as "Dec 10".
  - Link the original source (vendor advisory, the article, the repository); Hacker News only as a second link. Links go in the **first comment**, not the caption (Meta: link-free captions do best; Pages may be limited in link posts).
  - Security: "If you use X, update it now", CISA's description, what to do, CVE and date; vendor advisory + CISA entry; calm wording; only alerts from the last 10 days.
  - Gates: no first-person or political headlines, no story without a source description, Hacker News ≥150 points (Show HN ≥100), no "awesome" lists, trading/crypto or non-English repos, no quantised model copies, package jumps only ≥50%, generic page descriptions ignored. Weak items are dropped, never used as filler.
  - Wording rotates a little per day; at most 3 hashtags; no engagement bait; no AI-written text.
- **Tech and AI only** (owner decision 2026-12-14, TechUpdate Daily): only AI, launches, GitHub, Hacker News/Lobsters, security alerts, developer tools and new software versions are offered (`TOPIC_WEIGHT` in `src/plan.ts`; everything else is still collected for the private site). Tech stories rarely have a free photo, so every candidate without one gets **our own image card** (`src/cards.ts`, 1080×1350: topic, headline, one line from the source, the key number, "also trending", brand), rendered with headless Chrome and served from the `cards` branch (last 3 days only, force-pushed by `plan.yml`, so the repository stays small). Cards are designed images, not photos, and carry no third-party pictures.
- Earlier the same day (superseded): **Trending tech page first** (owner decision 2026-12-14, after two independent research reviews): tech is split into its own posts: 🤖 AI (Hugging Face models, papers, apps), ⭐ GitHub rising, 🚀 new launches (Product Hunt 🟠, Show HN), 🔥 what the tech world discusses (Hacker News, Lobsters), 🔐 security alerts (CISA), 📦 fastest-growing developer tools. Then what everyone is talking about: 📰 In the news (Wikipedia), 👀 Wikipedia most-read, 🔎 Google Trends, 📺 new on TV and streaming (TVmaze, CC BY-SA, no posters), ⚽ sport; space, health, earth, climate and history only now and then. Learn, books, community, civic, safety, economy, travel and EU are still collected but never offered (`TOPIC_WEIGHT` 0 in `src/plan.ts`). Not used because their terms forbid commercial use: TMDB, Spotify, Reddit, Box Office Mojo; Steam, Apple charts and Twitch are risky.
- **Story style** (owner decision 2026-12-14, `src/story.ts`): each post tells one story in plain words instead of a list: a hook line, 2–3 sentences in the source's own words (the Wikipedia summary, or the official page's description from NASA, USGS, NOAA, FDA, CDC, CPSC, WHO, EU and similar), the data that shows why it is trending, two more items, the link and the credits. Trend posts only name people and things whose summary was found and checked; politicians, adult and gambling topics are skipped, and history leaves out politics. No puzzles.
- Each post is built from a fixed template in code; no AI writes posts. Every post carries its source credits. Health, safety, economy and Europe posts say "not medical (or financial) advice".
- Never: YouTube data, news images or snippets from the Google Trends feed, sensitive people (section 4), opinion on politics (the federal-rules post shows official titles only), private individuals, or anything hidden by the filters.

Safety:

- If Meta refuses a post, the admin page shows the error for that post; nothing is retried in a loop.
- Only someone with `ADMIN_PASSWORD` can approve: signed, HttpOnly, SameSite=Strict cookie; cross-site posts are refused; a wrong password waits 1.5 s.
- Instagram, TikTok and YouTube: not planned for now.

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
- One-off: applying to Reddit and TikTok, switching off 🟠 sources before any income, checking the signal rule by hand for 2 weeks (Phase 2 gate), legal and privacy review before ads.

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
- 🟠 sources (Open Library, iNaturalist, WHO, Stack Overflow, xkcd, Semantic Scholar, ecosyste.ms) run only while NONCOMMERCIAL_SOURCES_ENABLED is on. It must be switched off, and their stored data deleted, before ads, sponsorship or Facebook payouts start. A test checks that ads cannot be enabled while the flag is on.
- Reddit and TikTok code stays off behind a feature flag until written approval is stored in `/legal/CHECKS.md`. A test checks that the flag defaults to off.
- Fetchers send the User-Agent, follow robots.txt, back off on 429, never bypass blocks, and keep per-source rate rules (Wikimedia serial, arXiv 3 s, npm monthly budget).
- Secrets only in GitHub Actions secrets (never in git). `.env.example` lists names only: YOUTUBE_API_KEY, GITHUB_TOKEN, OPENALEX_API_KEY, HF_TOKEN, SEMANTIC_SCHOLAR_API_KEY, KAGGLE_USERNAME, KAGGLE_KEY, NONCOMMERCIAL_SOURCES_ENABLED, SITE_URL, META_PAGE_ID, META_PAGE_TOKEN, INSTAGRAM_USER_ID, SOCIAL_POSTING_ENABLED.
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
| 2 | Google Trends (Searching), GitHub, npm, pypistats (fixed list), Hacker News, Lobsters, Mastodon; OpenAlex, Crossref, Zenodo, bioRxiv, medRxiv, Europe PMC, Semantic Scholar; Hugging Face, crates.io, Packagist, RubyGems, jsDelivr, deps.dev, ecosyste.ms, Homebrew, Arch pkgstats, Flathub, WordPress, Kaggle; per-language, most-edited, featured, image and Wiktionary lists from Wikimedia; Open Library; Lemmy; Bluesky; rising-together signal; Instagram cards | Signals checked by hand for 2 weeks |
| 3 | YouTube as a separate box (purge job, branding, Terms link); Apple apps; GDELT; iNaturalist; Lichess; apply for Reddit's Data API and add it on approval | Purge job proven; Reddit approval stored in writing |
| 3b | TikTok data once an official access route is granted (check TikTok's developer site every 3 months); re-check OSS Insight, DBLP and Codeberg | Written approval or public official API |
| 4 | Optional: record any 🟡 terms in `/legal/CHECKS.md`. Before any income: switch off NONCOMMERCIAL_SOURCES_ENABLED and delete 🟠 data; consent platform; then ads, sponsorship and paid exports | 🟠 sources off before the first income |

## 17. Still to verify before building

- Domain availability, price and trademarks (USPTO, EUIPO, WIPO).
- A real contact mailbox for takedowns and the Wikimedia User-Agent.
- Meta: that posting to our own Page and Instagram account works with the permissions we hold (`pages_manage_posts`, Instagram content publishing), whether App Review is needed, and the current posting limits.
- YouTube: whether a YouTube list may be shared on social media under the Developer Policies (until confirmed, it is not).
- 🟡 sources' terms: not a gate. The owner decided on 2026-12-14 to enable them all; reading them later is optional.
- Wikimedia rate limits are new in 2026: 10 requests per minute without a proper User-Agent, 200 per minute with one, at most 3 at a time. Confirm before building.
- PyPI BigQuery cost.
- Legal and privacy review before ads.

## 18. Getting started

Run it on your computer:

- `npm install`
- `npm run daily`: collect every source, build the drafts and build the site (about 5 minutes).
- `npm run preview`: open http://localhost:8788.
- `npm test`: tests, with no network.

Go live (one time):

1. **Cloudflare Pages:** in the Cloudflare dashboard, go to Workers & Pages, then Create, then Pages, then Connect to Git, and choose this repository.
   - Build command: `npm run build`.
   - Output directory: `dist`.
   - Environment variable: `NODE_VERSION` = `24`.
   - Environment variable: `SITE_URL` = the Pages address, for example `https://curiositypulse.sultanpharu23.workers.dev`.
2. **GitHub repository variables** (Settings, then Secrets and variables, then Actions):
   - Variables: `SITE_URL` (same as above) and `CONTACT_URL` (the Facebook Page URL).
   - Optional secret: `HF_TOKEN`.
3. **Run the first collection:** go to Actions, then Daily collect, then Run workflow. Cloudflare rebuilds the site when the data is committed.
4. **Admin page on Cloudflare** (`/admin` on the site): in Cloudflare, go to Workers & Pages → curiositypulse → Settings → Variables and Secrets, and add one **secret**:
   - `ADMIN_PASSWORD`: a long password only the admin knows. That is all; approvals are stored in Cloudflare.
   Then open `https://…workers.dev/admin` every evening: choose 4 → Approve → schedule the posts it lists in Meta Business Suite.
5. **Automatic scheduling** (optional, when ready, so Approve also schedules on Facebook): create a Meta app, then get a long-lived Page access token with `pages_manage_posts`. Then add, in the same Cloudflare Variables and Secrets page:
   - Variables: `META_PAGE_ID` and `META_GRAPH_VERSION` (the current Graph API version, for example `v24.0`).
   - Secret: `META_PAGE_TOKEN`.
   - If Facebook refuses a post, the admin page shows the error for that post; schedule that one by hand.

Licence: Proprietary, all rights reserved.

Contact: to do (only once a real mailbox exists).
