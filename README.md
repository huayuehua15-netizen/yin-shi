<div align="center">

<img src="docs/banner.svg" alt="Cadence — AI sales coaching intelligence" width="100%" />

# Cadence

**Every sales call becomes coaching.**

Speaker-diarized transcripts, sentiment timelines, and evidence-backed coaching cards — served by one Node.js process, backed by SQLite, with no API key required to try it.

<p>
  <a href="https://github.com/huayuehua15-netizen/yin-shi/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/huayuehua15-netizen/yin-shi/actions/workflows/ci.yml/badge.svg" /></a>
  <img alt="Coverage" src="https://img.shields.io/badge/coverage-92%25-22C55E?style=flat-square" />
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Node 20 / 22 / 24" src="https://img.shields.io/badge/Node-20%20%7C%2022%20%7C%2024-339933?style=flat-square&logo=nodedotjs&logoColor=white" />
  <img alt="License MIT" src="https://img.shields.io/badge/License-MIT-0EA5E9?style=flat-square" />
</p>

<p>
  <a href="https://37llsppp9vb45n8fb97.traesite.cn"><strong>Live demo</strong></a>
  &nbsp;·&nbsp;
  <a href="docs/CASE_STUDY.md">Case study</a>
  &nbsp;·&nbsp;
  <a href="#quick-start">Quick start</a>
  &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a>
  &nbsp;·&nbsp;
  <a href="#api">API</a>
</p>

</div>

![Cadence workspace — call detail, audio playback, sentiment graph, and talk ratio](docs/screenshots/workspace.png)

> **Reviewing this repo?** Start with [`docs/CASE_STUDY.md`](docs/CASE_STUDY.md). It walks through the
> architecture, the concurrency defect in the persistence layer and how it was fixed, the bundle
> split, and the test strategy — roughly a 90-second read, no setup required.

### Start here

| If you are…             | The shortest path                                                                                                             |
| :---------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| **Sales / RevOps**      | [Open the hosted demo](https://37llsppp9vb45n8fb97.traesite.cn) — three seeded calls, no signup, no API key.                  |
| **Engineer / reviewer** | Read the [case study](docs/CASE_STUDY.md), then the [architecture](#architecture) and the [test strategy](#testing--quality). |
| **Self-hosting**        | `docker compose up -d --build`, or `npm install && npm run dev` for the zero-config path.                                     |

> The hosted demo is a single-instance preview, not a production service. If it is cold or its data
> volume is unavailable, `npm run dev` gives you the same three seeded calls in under a minute.

### Why this one is different

- **Evidence, not a summary.** Every coaching point carries a verbatim quote and a timestamp; clicking it seeks the audio. A manager can verify the claim instead of trusting a black box.
- **Works with no API key.** The deterministic local engine covers transcription cleanup, diarization, sentiment, and 3+3 coaching. Gemini or any OpenAI-compatible endpoint is optional, not a prerequisite.
- **Your calls stay yours.** One Node process, SQLite plus an uploads folder, no per-seat SaaS and no mandatory cloud. `CADENCE_STORE=json` even boots on a read-only serverless host.

### Who it is for — and who it is not

**A good fit:** a small sales team that wants call review without sending recordings to a vendor; a sales engineer who wants to self-host; an engineer who wants a complete, testable React + Express + LLM reference project.

**Not yet:** a multi-tenant SaaS, a meeting recorder/bot, or a CRM sync product. Those are deliberate non-goals in the [roadmap](#roadmap), not hidden limitations.

---

## 中文简介

Cadence 是一个开源的 **AI 销售通话分析平台**：上传录音、浏览器实时录制，或粘贴一段通话文本，即可得到

- **双说话人分离的逐字稿**，支持按说话人筛选、关键词搜索、书签与经理批注；
- **互动度与情绪时间线**，叠加关键转折点、话术比例、提问次数与最长独白；
- **AI 教练卡片**，按 MEDDPICC / SPIN / Challenger / 通用 B2B 框架给出 3 条亮点、3 个错失机会（附原文引用与时间戳跳转）以及下一步行动建议。

前后端全 TypeScript：Express 提供 API 并托管生产构建，React + Vite 构建界面。**默认零密钥即可完整运行**，也可以接入 Google Gemini 或任意 OpenAI 兼容接口（如本地 Ollama）。数据默认写入本机 SQLite，音频落在同一数据目录；设置 `CADENCE_STORE=json` 可退回纯文件的 JSON 存储。

在线体验：<https://37llsppp9vb45n8fb97.traesite.cn>

---

## Why it is worth a look

|                                                 |                                                                                                                                                                                                                   |
| :---------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A real product, not a CRUD demo**             | Audio ingestion, diarization, sentiment scoring, coaching generation, exports, bilingual UI, keyboard-first workspace — the full loop works offline.                                                              |
| **Provider abstraction with graceful fallback** | Gemini, any OpenAI-compatible LLM/Whisper endpoint, or a deterministic local engine. A 503 from a hosted model degrades to local analysis instead of failing the request.                                         |
| **Persistence that survives reality**           | SQLite by default with record-level writes, WAL, foreign-key cascades and indexes; a JSON adapter (atomic temp-file + rename, serialized queue, corruption quarantine) remains behind the same `Store` interface. |
| **Engineered, not vibes**                       | Strict TypeScript, ESLint 10 + Prettier, 106 unit tests at ~92% line coverage, a Node 20/22/24 CI matrix, a 15-check API smoke suite, 16 browser checks in Chrome, and Docker self-hosting.                       |

## Product tour

**Diarized transcript + coaching card.** Every coaching point carries a verbatim quote and a timestamp
that seeks the audio player; bookmarks and manager notes persist through the API.

![Diarized transcript and AI coaching card](docs/screenshots/transcript.png)

**Team overview.** Talk-ratio, engagement, prospect sentiment, recurring topics, and a per-call ledger.

![Team call intelligence overview](docs/screenshots/overview.png)

**Ingestion.** Upload, record from the microphone, or paste a transcript — each path feeds the same
analysis pipeline.

![Ingest sales call modal](docs/screenshots/ingest.png)

## Features

| Area                             | What it does                                                                                                                                                                                                        |
| :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Multi-source ingestion**       | `.mp3` / `.wav` / `.m4a` / `.webm` / `.ogg` / `.aac` / `.flac` up to 25 MB, browser microphone capture with live speech-to-text, or pasted call notes.                                                              |
| **Speaker-diarized transcript**  | Speaker A/B segmentation with filters, keyword search, bookmarks, and persistent manager coaching notes.                                                                                                            |
| **Sentiment & engagement graph** | Engagement, prospect sentiment, and rep energy across the timeline, clickable inflection milestones, and a synchronized audio playhead.                                                                             |
| **Conversation hygiene**         | Talk-ratio split, rep questions asked, longest monologue, per-call aggregates.                                                                                                                                      |
| **AI coaching card**             | Framework-aware evaluation: 3 things done well, 3 missed opportunities with verbatim evidence and timestamp jumps, a trackable next step, and follow-up chat grounded in the transcript.                            |
| **Team overview & exports**      | Multi-call library with averages and recurring topics, plus Markdown / SRT / TXT exports.                                                                                                                           |
| **Bilingual UI**                 | Instant English / 简体中文 switch persisted in `localStorage`.                                                                                                                                                      |
| **Zero-key by default**          | A deterministic local analyzer keeps every workflow usable without a key or subscription.                                                                                                                           |
| **Keyboard-first workspace**     | `?` shortcut panel, `Space` playback, `←` / `→` seek, `J` / `K` library navigation, input-aware guards.                                                                                                             |
| **Resilient shell**              | React error boundary, explicit empty-library state, delete confirmation, scroll-locked dialogs, JSON 404s for API routes, CSP and security headers, immutable asset caching, PWA manifest, and Open Graph metadata. |
| **Deployment hardening**         | Optional HTTP Basic gate, cross-site write blocking, per-IP throttling on token-spending endpoints, provider timeouts, redacted 500s, and a writable-data-directory fallback for read-only platforms.               |

### Keyboard shortcuts

|    Key    | Action                              |
| :-------: | :---------------------------------- |
|  `Space`  | Play or pause playback              |
| `←` / `→` | Seek backward / forward 5 seconds   |
| `J` / `K` | Next / previous call in the library |
|    `U`    | Open the new call dialog            |
|    `?`    | Toggle the shortcuts panel          |
|   `Esc`   | Close dialogs and menus             |

Shortcuts are suppressed while typing in a text field, and a floating `?` button opens the same panel.

## Architecture

```mermaid
flowchart LR
  A["Audio upload / microphone / pasted notes"] --> B["POST /api/analyze-call"]
  B --> C{"Provider mode"}
  C -->|"no key (default)"| D["Deterministic local engine"]
  C -->|"GEMINI_API_KEY"| E["Gemini transcription + coaching"]
  C -->|"LLM_BASE_URL / WHISPER_BASE_URL"| F["OpenAI-compatible LLM / Whisper"]
  D --> G["Transcript · sentiment timeline · coaching card"]
  E --> G
  F --> G
  G --> H["Store: SQLite (default) / JSON adapter"]
  G --> I["React SPA served from dist/"]
```

The Express process serves both the API and the production Vite bundle, so one Node.js service hosts
the whole product. Requests flow through a request-id middleware and a latency log; a 503 from the
hosted provider falls back to the local engine rather than failing the call. When the app is public,
an optional Basic gate, a cross-site write guard, and per-IP throttling sit in front of the three
endpoints that spend provider tokens.

### Design decisions

| Decision                              | Why                                                                                                                                                                                                                                                                                                                   |
| :------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **SQLite by default, JSON by choice** | Calls, transcript turns and sentiment samples are normalised into indexed tables, so a PATCH updates one record instead of rewriting the library. `better-sqlite3` keeps deployment to a single file with no server. `CADENCE_STORE=json` stays as a plain-file fallback; both adapters pass the same contract suite. |
| **Zero-key local engine**             | Reviewers and self-hosters can run the full flow with no credentials. It also acts as the fallback path when a hosted provider is unavailable.                                                                                                                                                                        |
| **Single process**                    | Removes the need for a queue, a session store, or cross-service auth. The trade-off is documented: horizontal scaling is out of scope.                                                                                                                                                                                |
| **Worker-free UI**                    | Sentiment graphs are plain SVG with Catmull-Rom smoothing; there is no charting dependency, so the bundle stays small and the graph remains keyboard- and screen-reader-friendly.                                                                                                                                     |

## Tech stack

| Layer   | Choice                                                                         |
| :------ | :----------------------------------------------------------------------------- |
| UI      | React 19, TypeScript (strict), Tailwind CSS 4, lucide-react, motion            |
| Server  | Express 4, Multer, tsx, Node.js 20+, SQLite via `better-sqlite3`               |
| Build   | Vite 8 with explicit vendor chunking                                           |
| AI      | Google Gemini (`@google/genai`) or any OpenAI-compatible chat/Whisper endpoint |
| Quality | ESLint 10 flat config, Prettier, `node:test` via tsx, GitHub Actions           |

## Quick start

```bash
git clone https://github.com/huayuehua15-netizen/yin-shi.git
cd yin-shi
npm install
npm run dev
```

Open <http://localhost:3000>. The workspace boots with three seeded calls and works immediately in
Zero-Key Local mode.

Production build:

```bash
npm run build
npm start        # cross-env NODE_ENV=production tsx server.ts, works on Windows/macOS/Linux
```

Everyday scripts:

| Command                 | Purpose                                                  |
| :---------------------- | :------------------------------------------------------- |
| `npm run dev`           | Express + Vite middleware with HMR                       |
| `npm run build`         | Production bundle into `dist/`                           |
| `npm test`              | Unit tests (`node:test`)                                 |
| `npm run test:coverage` | Tests with the built-in coverage report                  |
| `npm run lint`          | ESLint + `tsc --noEmit`                                  |
| `npm run smoke`         | Boots the server and runs 15 API contract checks         |
| `npm run e2e`           | Drives the built UI in Chrome through 16 browser checks  |
| `npm run verify`        | Format check, lint, tests, build — the same gate CI runs |

## AI provider modes

| Mode                           | Configuration                                                                                | Capabilities                                                                                                                                |
| :----------------------------- | :------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| **Zero-key local** (default)   | none                                                                                         | Paste-text analysis, browser speech-to-text recording, deterministic diarization, sentiment scoring, 3+3 coaching cards, follow-up coaching |
| **Google Gemini**              | `GEMINI_API_KEY`                                                                             | Audio transcription and LLM coaching                                                                                                        |
| **OpenAI-compatible / Ollama** | `LLM_BASE_URL`, `LLM_MODEL`, `OPENAI_API_KEY`, optional `WHISPER_BASE_URL` / `WHISPER_MODEL` | Self-hosted LLM analysis and Whisper transcription                                                                                          |

Force a provider with `CADENCE_PROVIDER=local` (useful for demos and for keeping recordings on-device).

## Configuration

Copy `.env.example` to `.env` (never commit `.env`):

| Variable                       | Default     | Description                                                                         |
| :----------------------------- | :---------- | :---------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`               | —           | Enables Gemini transcription and coaching                                           |
| `LLM_BASE_URL`                 | —           | OpenAI-compatible base URL, e.g. `http://localhost:11434/v1`                        |
| `LLM_MODEL`                    | —           | Model name for the compatible endpoint                                              |
| `OPENAI_API_KEY`               | —           | Key for the compatible endpoint (use `ollama` for local Ollama)                     |
| `WHISPER_BASE_URL`             | —           | OpenAI-compatible Whisper endpoint for audio transcription                          |
| `WHISPER_MODEL`                | `whisper-1` | Whisper model name                                                                  |
| `CADENCE_PROVIDER`             | `auto`      | `auto`, `local`, `gemini`, or `openai-compatible`                                   |
| `PORT`                         | `3000`      | HTTP port for the Express + Vite server                                             |
| `CADENCE_DATA_DIR`             | `./data`    | Directory for `cadence.sqlite`, imported `calls.json`, and uploaded audio           |
| `CADENCE_STORE`                | `sqlite`    | `sqlite` or `json`; the JSON adapter is the zero-native-dependency fallback         |
| `CADENCE_AUTH_USER`            | —           | HTTP Basic user; set together with the password to gate the whole app               |
| `CADENCE_AUTH_PASSWORD`        | —           | HTTP Basic password; without both values the API is open and the server warns       |
| `CADENCE_TRUST_PROXY`          | —           | Set to `1` behind a reverse proxy so rate limits and logs see the real client IP    |
| `CADENCE_RATE_LIMIT_MAX`       | `30`        | Requests per window for the three token-spending endpoints; `0` disables throttling |
| `CADENCE_RATE_LIMIT_WINDOW_MS` | `60000`     | Rate-limit window length                                                            |
| `CADENCE_PROVIDER_TIMEOUT_MS`  | `120000`    | Hard timeout for outbound LLM / transcription calls                                 |

## API

| Method   | Endpoint               | Description                                                                   |
| :------- | :--------------------- | :---------------------------------------------------------------------------- |
| `GET`    | `/api/health`          | Uptime, version, provider, auth state, and whether storage survives a restart |
| `GET`    | `/api/capabilities`    | Active provider mode and transcription support                                |
| `GET`    | `/api/calls`           | List persisted call records                                                   |
| `PATCH`  | `/api/calls/:id`       | Update speaker labels, bookmarks, notes, or next-step status                  |
| `DELETE` | `/api/calls/:id`       | Delete a call and its uploaded audio                                          |
| `GET`    | `/api/audio/:filename` | Stream uploaded audio with HTTP `Range` support                               |
| `POST`   | `/api/transcribe`      | Transcribe uploaded or recorded audio                                         |
| `POST`   | `/api/analyze-call`    | Run diarization, sentiment timeline, and coaching pipeline                    |
| `POST`   | `/api/coach-chat`      | Follow-up coaching grounded in the call transcript                            |

Every response carries `X-Request-Id`; unknown API routes return JSON 404s instead of the SPA shell.
State-changing requests from another origin are rejected with `403` (`Sec-Fetch-Site` / `Origin`
check), and 5xx bodies are generic — the underlying stack goes to the server log with the request id.

## Deployment

### Docker

```bash
cp .env.example .env
# Optional: set GEMINI_API_KEY or LLM_BASE_URL in .env
docker compose up -d --build
```

The image builds from the stock `node:22-alpine` base with no BuildKit frontend to fetch, and pulls
npm packages through `NPM_REGISTRY` (defaults to the npmmirror mirror; override with
`--build-arg NPM_REGISTRY=https://registry.npmjs.org`), so it also builds on networks where Docker
Hub is unreachable.

The service listens on <http://localhost:3000> and exposes `/api/health`. Records and audio persist in
the mounted `./data` volume.

If that port already belongs to another local project, run elsewhere: `PORT=3100 npm run dev`. On
Windows two processes can bind `0.0.0.0:3000` and `127.0.0.1:3000` separately, so the server also probes
its own loopback on startup and warns when `localhost` is answered by a different service.

### Any Node.js 20 host

```bash
npm ci
npm run build
PORT=3000 CADENCE_DATA_DIR=/var/lib/cadence npm start
```

Keep `CADENCE_DATA_DIR` on a writable volume: it holds `cadence.sqlite` and uploaded audio. If the
filesystem is ephemeral, call history resets on restart or redeploy. On first boot the SQLite adapter
imports an existing `calls.json` once, so an older installation upgrades without losing records.

### Public deployment

The app is single-tenant, so a public URL means anyone can read every transcript. Before exposing a
port, set both credentials:

```bash
CADENCE_AUTH_USER=demo CADENCE_AUTH_PASSWORD='a-long-random-password' \
CADENCE_DATA_DIR=/var/lib/cadence PORT=3000 npm start
```

- **Authentication** — HTTP Basic over the whole app (the health probe stays public for platform
  checks). Without both variables the server logs an explicit warning at boot.
- **Cross-site writes** — `multipart/form-data` is a "simple request", so a browser can post it
  cross-origin without a preflight. Mutating API calls are rejected unless they are same-origin.
- **Throttling** — `/api/analyze-call`, `/api/transcribe`, and `/api/coach-chat` are limited to
  30 requests per minute per IP. Behind a CDN or reverse proxy also set `CADENCE_TRUST_PROXY=1`,
  otherwise every request shares the proxy's address.
- **Timeouts** — outbound provider calls abort after 120 s (`CADENCE_PROVIDER_TIMEOUT_MS`), so a hung
  upstream cannot pin a request open forever.
- **Error redaction** — 500 responses never include file paths or provider bodies; those are logged
  server-side with the `X-Request-Id`.
- **CSP** — production responses carry a restrictive `Content-Security-Policy`; the three UI fonts are
  self-hosted under `public/fonts/`, with no request to Google Fonts at runtime.

**Serverless / read-only filesystems.** Platforms that mount the working directory read-only (for
example `/opt/bytefaas` on a FaaS runtime) cannot create `<cwd>/data`; every call read used to fail with
a bare 500. The server now probes the directory and, when it is not writable, falls back to
`$TMPDIR/cadence-data`, logs a warning, and reports `"storage": { "ephemeral": true }` on
`/api/health`. That keeps a demo alive, but records disappear on redeploy — mount a real volume and
point `CADENCE_DATA_DIR` at it for anything you want to keep.

**A public demo on unknown serverless runtimes.** Set `CADENCE_STORE=json` and leave
`CADENCE_DATA_DIR` unset (or point it at a temp path). The JSON adapter is loaded lazily, so the
native SQLite module is never required; the app still seeds three calls and analyzes pasted text with
the local engine. Verify `"storage": { "driver": "json", "ephemeral": true }` after deploying. Do not
enable Basic Auth for a demo visitors are meant to click; the data is disposable by design.

## Testing & quality

```bash
npm test              # 106 unit tests: analytics, local analyzer, dual store contract, provider normalization, fallback strategy, auth/CSRF, validation, rate limiting, error mapping, API client, focus trap, shortcuts, i18n
npm run test:coverage # ~92.5% line / ~82.4% branch coverage
npm run smoke         # boots the real server, 15 end-to-end API checks
npm run e2e           # boots the production build, drives the UI in Chrome, 16 browser checks
npm run lint          # ESLint (flat config) + tsc --noEmit in strict mode
npm run format:check  # Prettier
```

What the suite actually protects:

- **Persistence**: CRUD round-trips, record-level updates without temp-file leaks, concurrent
  `addCallRecord` calls, concurrent field updates, corruption quarantine, and "an empty store stays empty".
- **Store contract**: eighteen tests written against the `Store` interface and run twice — once for
  SQLite, once for the JSON fallback — seeding, explicit empty state, add/update/delete, unknown ids,
  concurrent adds, audio cleanup (including orphan removal), and traversal guards. A future Postgres
  adapter is trusted only after the same suite passes.
- **Auth & request safety**: Basic-auth comparison in constant time, anonymous challenges, the
  cross-site write guard, per-IP rate-limit windows, and rejection of malformed coach-chat payloads.
- **Error contract**: 4xx messages stay actionable, 5xx bodies are generic, and timeouts, upload
  limits and malformed JSON map to 504 / 413 / 400 instead of a blanket 500.
- **Local engine**: diarization, sentiment classification, coaching card shape, and follow-up replies.
- **Provider normalization**: a shared post-processing layer that repairs whatever an LLM returns —
  clamping scores, sorting the timeline, forcing exactly three coaching points, dropping blank turns,
  and rejecting nothing (an empty payload still yields a valid card).
- **Fallback strategy**: a provider answering 503 / UNAVAILABLE degrades to the local engine, while
  permission, validation and auth errors still surface instead of being silently swallowed.
- **API client**: envelope unwrapping, JSON vs. multipart bodies, offline detection, and error mapping.
- **Dialog keyboard behaviour**: Tab and Shift+Tab wrap inside the modal, focus lands on the first
  control, and focus returns to the trigger on close.
- **Pure analytics**: talk ratio, engagement summaries, conversation metrics, exports, and shortcuts.
- **End-to-end contract** (`npm run smoke`): the real server against a temporary data directory —
  static hosting, asset serving, health, CRUD persistence, the zero-key analysis pipeline, JSON 404s,
  and path-traversal rejection.
- **Browser flows** (`npm run e2e`): the production bundle driven by a real Chrome — ingest a call
  through the paste flow, filter the library, bookmark a turn and re-filter, flip the next-step
  state, confirm a guarded delete, open the overview tracker, trap focus inside dialogs, hold the
  layout at six widths from 1440 down to 390px, prove `Space` activates a focused button instead of
  playback, and show the first-run state after the library is emptied.

CI runs format, lint/typecheck, tests, and a production build on **Node 20, 22, and 24**; a separate
coverage job publishes the report as a build artifact, a second job boots the built server and runs
the smoke suite, a third job drives that build in headless Chrome for the browser flows, and a guard
fails the build if the emitted CSS loses its Tailwind utilities.

## Project structure

```text
├── server.ts                   # Entry point: boot, data-dir/auth report, listen, graceful shutdown
├── server/
│   ├── app.ts                  # Express composition: headers, auth, logging, routing, Vite/static host
│   ├── auth.ts                 # Optional Basic gate + cross-site write guard
│   ├── config.ts               # Env probes, provider capabilities, mime + enum resolution
│   ├── errors.ts               # Provider failure → HTTP status mapping, with a redaction rule
│   ├── http.ts                 # sendError: generic 5xx to the client, stack to the log
│   ├── rateLimit.ts            # Fixed-window limiter for the token-spending endpoints
│   ├── validation.ts           # Untrusted ingest / coach-chat payload checks and caps
│   ├── selfcheck.ts            # Loopback owner probe (silent Windows port conflicts)
│   ├── analysis/
│   │   ├── types.ts            # AnalysisMeta / AnalysisResult contracts
│   │   ├── http.ts             # Provider timeout wrapper + client-safe provider errors
│   │   ├── normalize.ts        # Shared post-processing (clamping, sorting, backfilling)
│   │   ├── normalize.test.ts
│   │   ├── fallback.ts         # 503/UNAVAILABLE → local engine, in one tested seam
│   │   ├── fallback.test.ts
│   │   ├── gemini.ts           # Gemini client, transcription, structured-schema analysis
│   │   └── openai.ts           # OpenAI-compatible transcription, analysis, coach chat
│   ├── routes/
│   │   ├── calls.ts            # Call library CRUD + Range-enabled audio streaming
│   │   ├── transcribe.ts       # POST /api/transcribe
│   │   ├── analyzeCall.ts      # POST /api/analyze-call (ingestion pipeline)
│   │   ├── coachChat.ts        # POST /api/coach-chat
│   │   └── upload.ts           # Shared multipart upload type
│   ├── localAnalyzer.ts        # Zero-key deterministic diarization & coaching engine
│   ├── localAnalyzer.test.ts
│   ├── storage/
│   │   ├── types.ts            # Store interface: the persistence seam
│   │   ├── paths.ts            # Data-directory resolution + read-only filesystem fallback
│   │   ├── jsonFileStore.ts    # Zero-native-dependency fallback + atomic writes + queue
│   │   ├── sqliteStore.ts      # SQLite tables, WAL, indexes, one-time calls.json import
│   │   └── storeContract.test.ts # Interface-level tests, run against both adapters
│   ├── store.ts                # Instance registry + function facade over Store
│   └── store.test.ts
├── src/
│   ├── api/client.ts           # Typed API client + ApiError contract
│   ├── components/             # Graph, transcript, coaching card, overview, ingestion, empty state, confirm dialog
│   ├── data/sampleCalls.ts     # Seeded, realistic B2B calls
│   ├── fonts.css               # Self-hosted @font-face rules (latin subsets)
│   ├── hooks/useDialogFocus.ts # Focus trap, initial focus, scroll lock, focus restore
│   ├── i18n/translations.ts    # English & Simplified Chinese dictionary
│   ├── types/call.ts           # Shared domain types
│   └── utils/                  # Pure analytics, exports, keyboard + tab traversal
├── docs/
│   ├── CASE_STUDY.md           # Architecture decisions and the concurrency fix
│   ├── screenshots/            # README captures, regenerated by scripts/capture-docs.mjs
│   ├── banner.svg              # Repository banner
│   └── social-preview.png      # GitHub social preview (1280×640)
├── scripts/
│   ├── capture-docs.mjs        # Reproducible screenshot pipeline (Puppeteer + local Chrome)
│   ├── smoke.mjs               # Boots the server and runs 15 end-to-end API checks
│   └── e2e.mjs                 # Drives the built UI in Chrome: 16 browser flows
├── public/                     # Favicon, self-hosted fonts, PWA manifest, robots.txt, Open Graph cover
├── .github/workflows/ci.yml    # Node matrix, coverage artifact, CSS sanity guard, browser E2E
├── Dockerfile                  # Multi-stage self-hosting image
└── docker-compose.yml          # One-command local / server deployment
```

## Roadmap

- [ ] Streaming transcription so long calls render progressively
- [ ] Object storage adapter behind the same store interface (S3-compatible)
- [ ] Retention policy and a bulk archive/export for GDPR-style deletion requests
- [ ] Snapshot tests for the coaching card and sentiment graph
- [ ] Export to CRM-shaped JSON (Salesforce / HubSpot field mapping)

## Contributing

Contributions are welcome — please read [CONTRIBUTING.md](./CONTRIBUTING.md) and
[CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) first. Commit messages use concise Chinese bracket tags
(`[新增]`, `[修复]`, `[更新]`, `[重构]`, `[文档]`, `[测试]`); enable the template locally with:

```bash
git config commit.template .gitmessage
```

Security reports go through GitHub's private advisory flow — see [SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE)
