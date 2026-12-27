# Cadence — AI English Output Coach Platform

Cadence is an output-first, adaptive English coaching web application (mobile-first PWA targeting iPhone 12 + fast desktop web) built around active production instead of grammar textbooks or flashcards.

## Core Skills & Differentiators

1. **Listening (Real Human YouTube Clips):** 45–90s slices with subtitles **hidden by default** (`cc_load_policy=0`), dual-verified via **WPM + slang/idiom density**, implicit-meaning comprehension questions, and a spoken or written summary follow-up. Uses `youtube-transcript-api` (local/MVP) and a pluggable third-party transcript API interface for production — **never** YouTube Data API v3 caption download.
2. **Speaking:** Browser recording (`audio/mp4` iOS Safari-safe MIME negotiation with mock fallback), filler-preserving STT with `>= 700ms` pause extraction, **accent-neutral** grading, natural native rewrite, and SHA-256 cached TTS shadowing (`0.85x` / `1.0x`).
3. **Thinking in English:** Short countdown drills tracking `response_latency_ms` (`<1.5s` instinctive, `1.5–3.5s` translation drag, `>3.5s` L1 bottleneck).
4. **Writing:** Raw draft editor, deterministic LCS inline word diff (`<del>`/`<ins>`), **3 tone toggles** (`conversational`, `concise`, `professional`), and automatic French/Arabic/Darja transfer detection.
5. **Independent CEFR & Periodic Re-tests:** Each skill holds its own `A1`–`C2` score, initialized by a 4-stage placement test (`EVAL_MODEL`) and re-tested every 10–15 completed sessions.
6. **2-Year Anti-Redundancy Engine & Mistake Memory:** Procedural daily sessions cross-check `user_seen_items` exact keys and `vector(384)` cosine similarity (`< 0.85` threshold), while recurring errors progress `active` → `improving` → `resolved`.

## Architecture & Cost Optimization

- **Frontend:** Vite 6, React 19, TypeScript, Tailwind CSS v4, Vitest, `vite-plugin-pwa`.
- **Database:** PostgreSQL via Supabase with `pgvector` (`vector(384)` HNSW cosine index), strict Row-Level Security (`(select auth.uid())`, `TO authenticated`, `USING` + `WITH CHECK`), and `SECURITY INVOKER` ACID RPCs.
- **Model Tiering:** `FAST_MODEL` handles daily drills, diffs, and prompt generation; `EVAL_MODEL` is reserved for placement and periodic level-up exams.
- **Caching:** Listening questions and TTS rewrites are cached by normalized SHA-256 hash.
- **Offline-First Mocks:** Runs, builds, and passes all tests locally with zero API keys.

## Local Setup & Commands

```bash
npm install
cp .env.example .env.local   # Keep VITE_USE_MOCKS=true for local offline mode
npm run dev                  # Start dev server
npm run verify               # Run typecheck + lint + Vitest suite + production build
npm run format:check         # Check Prettier formatting
```

### Optional Local Transcript Bridge

```bash
pip install youtube-transcript-api
python scripts/fetch_youtube_transcript.py <VIDEO_ID>
```

## Security Notes

- **Zero secrets in the browser:** `LLM_API_KEY`, `STT_API_KEY`, `TTS_API_KEY`, `YOUTUBE_API_KEY`, `TRANSCRIPT_API_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` belong exclusively in Supabase Edge Function secrets (`supabase secrets set`).
- **Automated gates:** `src/test/rlsPolicy.test.ts` and `src/test/securityAudit.test.ts` enforce RLS hygiene, forbidden pattern scanning, and XSS protections during `npm run verify`.
- **Documentation:** Full specs, PlantUML diagrams, SQL DDL, API contracts, and design tokens live in [`docs/`](./docs/). Manual cloud deployment steps are tracked in [`BLOCKERS_TO_VERIFY.md`](./BLOCKERS_TO_VERIFY.md).
