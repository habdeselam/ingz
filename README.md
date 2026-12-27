# Cadence — AI English Output Coach Platform

Cadence is an output-first, adaptive English coaching web application (mobile-first PWA targeting iPhone 12 + fast desktop web) built around active production instead of grammar textbooks or flashcards.

## Core Skills & Differentiators

1. **Listening (Real Human YouTube Clips):** 45–90s slices with subtitles **hidden by default** (`cc_load_policy=0`), dual-verified via **WPM + slang/idiom density**, implicit-meaning comprehension questions, and a spoken or written summary follow-up. Uses `youtube-transcript-api` (local/MVP) and a pluggable third-party transcript API interface for production — **never** YouTube Data API v3 caption download.
2. **Speaking:** Browser recording (`audio/mp4` iOS Safari-safe MIME negotiation with mock fallback), filler-preserving STT with `>= 800ms` pause extraction (shared contract `PAUSE_EVENT_THRESHOLD_MS` in `src/domain/audio.ts`), **accent-neutral** grading, natural native rewrite, and SHA-256 cached TTS shadowing (`0.85x` / `1.0x`).
3. **Thinking in English:** Short countdown drills tracking `response_latency_ms` (`<1.5s` instinctive, `1.5–3.5s` translation drag, `>3.5s` L1 bottleneck).
4. **Writing:** Raw draft editor, deterministic LCS inline word diff (`<del>`/`<ins>`), **3 tone toggles** (`conversational`, `concise`, `professional`), and automatic French/Arabic/Darja transfer detection.
5. **Independent CEFR & Periodic Re-tests:** Each skill holds its own `A1`–`C2` score, initialized by a 4-stage placement test (`EVAL_MODEL`, using real `YouTubeClipPlayer` + `AudioRecorder` with explicit text fallback) and re-tested every 10–15 completed sessions.
6. **2-Year Anti-Redundancy Engine & Mistake Memory:** Procedural daily sessions cross-check `user_seen_items` exact keys and `vector(384)` cosine similarity (`< 0.85` threshold), while recurring errors progress `active` → `improving` → `resolved`.

## Architecture & Edge Functions

- **Frontend:** Vite 6, React 19, TypeScript, Tailwind CSS v4, Vitest, `vite-plugin-pwa`, fail-closed `CoachRepository` + `runtimeFactory`.
- **Database:** PostgreSQL via Supabase with `pgvector` (`vector(384)` HNSW cosine index), strict Row-Level Security (`(select auth.uid())`, `TO authenticated`, `USING` + `WITH CHECK`), `handle_new_user()` onboarding trigger (`SECURITY DEFINER`, `SET search_path = ''`, revoked `EXECUTE`), and `SECURITY INVOKER` ACID RPCs.
- **5 Hardened Supabase Edge Functions** (all enforcing `ALLOWED_ORIGINS` CORS allow-list, `handleOptions`, `405`, `supabase.auth.getUser(token)`, byte-limited JSON parsing, and `.strict()` Zod schemas via `supabase/functions/_shared/`):
  - `grade-attempt` — server-side `FAST_MODEL` / `EVAL_MODEL` routing, 1× schema-repair retry, strict JSON validation.
  - `embed` — 384-dimension vector generation with dimension verification.
  - `stt-transcribe` — ownership-scoped private `recordings` download, `verbose_json` filler-preserving Whisper STT, `>= 800ms` pause events.
  - `tts-synthesize` — SHA-256 cache-first synthesis stored in `tts-cache` via isolated `_shared/admin.ts`.
  - `youtube-pipeline` — metadata-only YouTube search + pluggable third-party transcript API + 45–90s slicer + `FAST_MODEL` dual difficulty & implicit-question verifier.

## Local Setup & Commands

```bash
npm install
cp .env.example .env.local   # Keep VITE_USE_MOCKS=true for local offline mode
npm run dev                  # Start dev server
npm run verify               # Run typecheck + lint + Vitest suite + production build
npm run format:check         # Check Prettier formatting
```

### Server-Only Edge Function Secrets & Deploy

Set secrets exclusively on the server (never prefix with `VITE_`):

```bash
supabase secrets set \
  LLM_API_KEY=<key> \
  LLM_FAST_MODEL=gpt-4o-mini \
  LLM_EVAL_MODEL=gpt-4o \
  EMBEDDING_API_URL=https://api.openai.com/v1/embeddings \
  EMBEDDING_API_KEY=<key> \
  STT_API_URL=https://api.openai.com/v1/audio/transcriptions \
  STT_API_KEY=<key> \
  TTS_API_URL=https://api.openai.com/v1/audio/speech \
  TTS_API_KEY=<key> \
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

## Security Notes

- **Zero secrets in the browser:** All provider keys and `SUPABASE_SERVICE_ROLE_KEY` live exclusively in Supabase Edge Function secrets.
- **Automated gates:** `src/test/rlsPolicy.test.ts`, `src/test/edgeSecurity.test.ts`, `src/test/edgeFunctions.test.ts`, and `src/test/securityAudit.test.ts` run on every `npm run verify`.
- **Documentation:** Full specs, PlantUML diagrams, SQL DDL, API contracts, and design tokens live in [`docs/`](./docs/). Manual cloud deployment steps are tracked in [`BLOCKERS_TO_VERIFY.md`](./BLOCKERS_TO_VERIFY.md).
