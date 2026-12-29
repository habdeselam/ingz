# Cadence — AI English Output Coach Platform

Cadence is an output-first, adaptive English coaching web application (mobile-first PWA targeting iPhone 12 + fast desktop web) built around active production instead of grammar textbooks, flashcard decks, or XP/streak gamification.

> **Current branch state:** `feat/sla-upgrades-v1` (verified, **18/18 test files, 87/87 tests passing**, unmerged to `main` pending final review and live Supabase migration `000007` + 3 Edge Function redeploys).

## Core Skills & Differentiators

1. **Listening (Real Human YouTube Clips — 6-Step Sandwich Flow):** 45–90s slices with hardened caption lock (`cc_load_policy=0&controls=0&disablekb=1&fs=0` + keyboard-accessible custom JS controls). Flow: `10s Topic Prediction → Blind Play 1 → 30s Ungraded Spoken Gist Retell → Blind Play 2 → Implicit Check → 3–8s Connected-Speech Micro-Decoding`. Difficulty combines **WPM, SPM (syllables/min), lexical coverage, syntactic subordination, speaker count, slang density, and idiom count**. Uses `youtube-transcript-api` (local/MVP) and pluggable third-party transcript APIs (production) — **never** YouTube Data API v3 `captions.download`.
2. **Speaking (250ms VAD Fluency Engine & 2-Stage Shadowing):** Browser recording (`audio/mp4` iOS Safari-safe MIME negotiation with `1000ms` timeslice and mock fallback), client-side Web Audio RMS VAD (`src/lib/audioVad.ts`), filler-preserving STT with **`>= 250ms` silent pause detection** (`PAUSE_EVENT_THRESHOLD_MS = 250`, classified as `mid_clause` vs `end_clause`), temporal fluency metrics (`speechRateSpm`, `articulationRateSpm`, `meanLengthOfRun`, `phonationTimeRatio`), **Micro-4/3/2 Compression Drill** (`90s → 60s → 45s`, zero mid-drill correction), **45s Unscripted Corrective Retry**, **accent-neutral** strict grading, and **2-Stage Shadowing Ladder** (Sync `0.85x → 1.0x` → Blind `1.0x` + human YouTube clip bridge).
3. **Thinking in English (Trilingual Maghrebi Interference Engine):** Timed anti-translation drills plus **Interleaved Trilingual Interference Bursts** (`darija_l1`, `msa_arabic`, `french_l2`, `co_interference`) and **Taboo-Word Cognate Bypass** (zero MCQ, zero L1→L2 translation). Tracks **Segalowitz Latency CV (`SD / Mean`)** and drives **adaptive p75 timers (`8s–22s`)** with post-burst 1-tap contrastive micro-repair.
4. **Writing (Focused 3-Fix Diff & Blind Micro-Rewrite Gate):** Deterministic LCS inline diff (`<del>`/`<ins>`) split into **Tab 1: Focused Repair Diff** (top 3 fixes, `<= 20`-word contrastive tags, direct vs indirect cues) and **Tab 2: Tone Upgrades** (`conversational`, `concise`, `professional` + **"Pin chunk (3–8d reuse)"** into `active_chunks`). Mandatory **"Lock It In" Blind Micro-Rewrite Gate** hides the diff before unlocking the strict CEFR score, paired with optional 60s outline and **60s spoken stance defense** handoff.
5. **Strict IELTS/Cambridge CEFR Grading & Readiness-Gated Retests:** Independent `A1`–`C2` scores with derived **CEFR Plus-Levels** (`A2.1–B2.2`), rationale-first JSON, 6-band anchors, anti-sycophancy scrubbing, server score caps (`< 15 words → A2`, C1 `>= 2` markers, exam `< 15s / < 40 words` floor), and **3-pass boundary averaging** (`75–85` / `40–50`). URL-synced 4-stage Placement (`/placement?step={stage}`); re-tests require `sessions_since_retest >= retest_threshold` (default `20`, range `10–30`) **AND** `trailing_avg_score >= 75`; demotion requires `< 45` on **2 consecutive exams**.
6. **2-Year Anti-Redundancy Engine & Time-Gated Mistake Memory:** Procedural sessions cross-check `user_seen_items` exact keys + `vector(384)` cosine similarity (`< 0.85`), whitelist `mirror_task`, `compression_432`, and `mistake_probe`, and inject due `active_chunks` (3–8 days). Mistake Memory schedules obligatory-context probes (`1d → 3d → 10d → silent 30d/90d`) using HLR recall `p = 2^(-Δ/h)`.

## Architecture & Edge Functions

- **Frontend (Cadence v5.1 — [`DESIGN.md`](./DESIGN.md)):** Vite 6, React 19, TypeScript, Tailwind CSS v4, Radix `shadcn/ui` primitives (`src/components/ui/`), Vitest, `vite-plugin-pwa`, Gallery Chalk / Soft Mist-Slate / Architectural Slate / Signal Vermilion theme, Browser History API routing (`src/lib/routing.ts`), and fail-closed `CoachRepository` + `runtimeFactory`.
- **Database (7 migrations, 11 `public` tables):** PostgreSQL via Supabase with `pgvector` (`vector(384)` HNSW cosine index), `active_chunks` delayed reuse queue, `ENABLE`/`FORCE ROW LEVEL SECURITY` (`(select auth.uid())`, `TO authenticated`, `USING` + `WITH CHECK`), least-privilege `service_role` cache grants (`000006`), `handle_new_user()` onboarding trigger (`SECURITY DEFINER`, `set search_path = ''`, revoked `EXECUTE`), and 5 `SECURITY INVOKER` ACID/pgvector RPCs.
- **5 Hardened Supabase Edge Functions** (all enforcing `ALLOWED_ORIGINS` CORS, `handleOptions`, `405`, `supabase.auth.getUser(token)`, byte-limited JSON, and `.strict()` Zod schemas via `supabase/functions/_shared/`):
  - `grade-attempt` — server-side `FAST_MODEL`/`EVAL_MODEL` routing, strict examiner prompt + 6-band anchors (`_shared/rubrics.ts`), 1× schema repair retry, deterministic caps, 3-pass boundary averaging.
  - `embed` — 384-d L2-normalized vector generation (Gemini OpenAI-compat safe).
  - `stt-transcribe` — ownership-scoped private `recordings` download, filler-preserving Whisper STT, **`>= 250ms`** `mid_clause`/`end_clause` pause extraction.
  - `tts-synthesize` — SHA-256 cache-first synthesis stored in `tts-cache` via `_shared/admin.ts` (client falls back to `window.speechSynthesis` on HTTP `503`).
  - `youtube-pipeline` — metadata-only YouTube search + pluggable transcript provider (Supadata `x-api-key` or generic Bearer) + 45–90s slicer + SPM/coverage/reduction windows + `FAST_MODEL` dual difficulty & implicit-question cache upsert.

## Local Setup & Commands

```bash
npm install
cp .env.example .env.local   # Keep VITE_USE_MOCKS=true for local offline mode
npm run dev                  # Start dev server
npm run verify               # Run typecheck + lint + Vitest suite (18 files / 87 tests) + build
npm run format:check         # Check Prettier formatting
```

### Server-Only Edge Function Secrets & Deploy

Set secrets exclusively on the server (never prefix with `VITE_`):

```bash
supabase secrets set \
  LLM_API_KEY=<key> \
  LLM_BASE_URL=<openai_compat_base_url> \
  LLM_FAST_MODEL=gpt-4o-mini \
  LLM_EVAL_MODEL=gpt-4o \
  EMBEDDING_API_URL=https://api.openai.com/v1/embeddings \
  EMBEDDING_API_KEY=<key> \
  EMBEDDING_MODEL=text-embedding-3-small \
  STT_API_URL=https://api.openai.com/v1/audio/transcriptions \
  STT_API_KEY=<key> \
  STT_MODEL=whisper-1 \
  TTS_API_URL=https://api.openai.com/v1/audio/speech \
  TTS_API_KEY=<key> \
  TTS_MODEL=tts-1 \
  YOUTUBE_API_KEY=<key> \
  TRANSCRIPT_API_URL=<provider_url> \
  TRANSCRIPT_API_KEY=<key> \
  ALLOWED_ORIGINS=https://your-production-domain.example

supabase db push
supabase functions deploy grade-attempt embed stt-transcribe tts-synthesize youtube-pipeline
```

### Optional Local Transcript Bridge

```bash
pip install youtube-transcript-api
python scripts/fetch_youtube_transcript.py <VIDEO_ID>
```

## Security & Quality Gates

- **Zero secrets in the browser:** Provider keys and `SUPABASE_SERVICE_ROLE_KEY` live exclusively in Supabase Edge Function secrets.
- **Automated suites (`18/18` files, `87/87` tests):** Includes `rlsPolicy.test.ts`, `edgeSecurity.test.ts`, `edgeFunctions.test.ts`, `securityAudit.test.ts` (source + built `dist/` secret scan + `mockDb` UI boundary check), `strictExaminer.test.ts`, and `maghrebiCanary.test.ts` (24-sample Maghrebi regression canary).
- **Documentation:** Specs, PlantUML diagrams, SQL DDL, API contracts, and standards live in [`docs/`](./docs/). Visual design tokens live in [`DESIGN.md`](./DESIGN.md). Manual cloud/device gates live in [`BLOCKERS_TO_VERIFY.md`](./BLOCKERS_TO_VERIFY.md).
