# yt-data-extractor — Turn a YouTube Topic into Real Demand Signals

A research tool that reads YouTube three ways: **what people actually search**
(autocomplete demand), **who ranks for a term** (the anonymous SERP with full
stats), and **everything about one video** (metadata + top comments + full
transcript). One topic in, structured JSON out — the raw material for deciding
what to make and how to title it.

> Built as the research engine behind my own content pipeline — before scripting
> a video I mine the real search demand, reverse-engineer the ranking incumbents,
> and pull transcripts of what already works. It's a deliberately small, sharp
> tool: three endpoints, no database, quota-aware by design. The category is
> validated — teams pay a monthly SaaS to do exactly this job.

**Live:** [yt-data-extractor-5hls.vercel.app](https://yt-data-extractor-5hls.vercel.app)

## Proof it works

<!-- PROOF: YouTube Studio analytics — videos researched with this tool pulling search traffic -->

This isn't a toy. The research it produces drives a live YouTube channel: videos
titled and scoped off these demand signals rank and pull traffic from YouTube
search. *(Studio analytics below.)*

## Screenshots

**Search** — a keyword → the ranked videos a fresh viewer sees, enriched with views, velocity/day, likes, comments, and duration.

<img src="docs/screenshots/2-search.png" width="100%">

**Suggest** — a seed phrase → YouTube's own autocomplete, i.e. real search demand; every row click-throughs into Search.

<img src="docs/screenshots/3-suggest.png" width="100%">

**Extract** — one URL → full metadata, tags, top comments, and transcript, tabbed with one-click raw-JSON copy.

<img src="docs/screenshots/1-extract.png" width="100%">

## What it is

A single-page Next.js app over three focused API routes. Each mode answers a
different research question:

- **Suggest** — *what do people type?* Hits YouTube's undocumented autocomplete
  endpoint (no API key, no quota) and returns the real queries, frequency-ordered.
- **Search** — *who wins the term?* Runs the keyword search a fresh Indian viewer
  would see, then enriches every hit with view/like/comment counts and duration.
- **Extract** — *why does one video work?* Pulls full metadata, the top-50
  relevance-ranked comments, and the complete transcript for a single video.

The frontend renders results into tabs (**Overview · Transcript · Comments · raw
JSON**) with one-click copy — so the output drops straight into whatever's next.

## Architecture

```
                                    ┌──────────────────────────────┐
                                    │        Next.js frontend       │
   topic / keyword / video URL ────▶│   3 modes · 4 result tabs     │
                                    │   overview·transcript·        │
                                    │   comments·raw JSON + copy    │
                                    └───────────────┬──────────────┘
                                                    │  POST
                     ┌──────────────────────────────┼──────────────────────────────┐
                     ▼                               ▼                              ▼
            /api/suggest                     /api/search                    /api/extract
        autocomplete demand              keyword → ranked SERP          one video, deep read
        (no key · 0 quota)              (2 calls: 100 + 1 units)     (metadata+comments+txt)
                     │                               │                              │
                     ▼                               ▼                    ┌──────────┴──────────┐
        suggestqueries.google           YouTube Data API v3              ▼          ▼          ▼
        (undocumented, ds=yt)        search.list → videos.list      videos    comment    transcript
                                     (batched, order-preserving)      .list    Threads   (youtube-
                                                                                .list     transcript)
                                                                        └── Promise.all (parallel) ──┘
```

## Quota is a first-class concern

The YouTube Data API gives 10,000 units/day and `search.list` costs **100 units
a call** — so naïve tools burn the budget in ~100 searches. This one is built to
stretch it:

- **Search does two calls, not N.** One `search.list` for the IDs (100 units),
  then a **single batched** `videos.list` for stats + duration across all hits
  (1 unit) — and the results are re-sorted back into search-rank order.
- **Suggest costs zero.** The autocomplete demand signal comes from an
  undocumented Google endpoint that needs no key and draws no quota at all.
- **Extract fans out in parallel.** Metadata, comments, and transcript are three
  independent fetches run under a single `Promise.all`, so a full deep-read is
  one round-trip of latency, not three.

## Details that matter

- **Transcripts survive gated captions** — an optional `YOUTUBE_COOKIES` header
  is threaded through the transcript fetch, so login-walled captions still pull;
  missing transcripts degrade to `available: false` instead of erroring.
- **Region-honest search** — searches are pinned to `regionCode=IN` so the SERP
  matches what a new Indian viewer actually sees, not a personalised feed.
- **Robust ID parsing** — `extract` accepts full watch URLs, `youtu.be` links,
  `/shorts/` URLs, or a bare 11-char ID.
- **ISO-8601 duration parsing** — `PT1H2M3S` → seconds, shared across routes.

## Stack

<img src="https://img.shields.io/badge/Next.js%2016-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js"> <img src="https://img.shields.io/badge/React%2019-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React"> <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"> <img src="https://img.shields.io/badge/Tailwind%20CSS%204-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS"> <img src="https://img.shields.io/badge/YouTube%20Data%20API%20v3-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="YouTube Data API"> <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel">

## Run

```bash
# needs a YouTube Data API v3 key
echo "YOUTUBE_API_KEY=your_key_here" > .env.local
# optional — lets transcripts pull login-gated captions
# echo "YOUTUBE_COOKIES=..." >> .env.local

npm install
npm run dev        # http://localhost:3001
```

## Layout

| Path | Role |
|---|---|
| `app/page.tsx` | single-page UI — 3 modes, 4 result tabs, copy-to-clipboard |
| `app/api/suggest/route.ts` | YouTube autocomplete demand miner (no key, 0 quota) |
| `app/api/search/route.ts` | keyword → ranked SERP, 2-call quota-aware enrichment |
| `app/api/extract/route.ts` | one video → metadata + comments + transcript, in parallel |

> A small tool that does one job well: it turns YouTube's own data into the
> demand signal you need *before* you spend hours making the thing.
