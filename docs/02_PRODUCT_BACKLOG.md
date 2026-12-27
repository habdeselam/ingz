# Product Backlog — Cadence (6 Sprints)

## Sprint Overview

| Sprint | Branch | Core Focus | Status |
|--------|--------|------------|--------|
| Sprint 1 | `feat/sprint-1-db-auth-skeleton` | Scaffold, Postgres + pgvector DDL, RLS, Auth, Dashboard | Pending |
| Sprint 2 | `feat/sprint-2-placement-engine` | 4-skill diagnostic placement, `EVAL_MODEL`, Zod retry, atomic CEFR update | Pending |
| Sprint 3 | `feat/sprint-3-speaking-thinking` | Recorder, latency tracker, filler-preserving STT, accent-neutral grading, cached TTS | Pending |
| Sprint 4 | `feat/sprint-4-writing-mistake-memory` | LCS diff view, 3 tone toggles, L1 transfer flags, Mistake Memory queue | Pending |
| Sprint 5 | `feat/sprint-5-youtube-listening` | Pluggable transcript adapters, 45–90s slicer, WPM+slang verifier, hidden-sub player | Pending |
| Sprint 6 | `feat/sprint-6-anti-redundancy-retests` | pgvector RPC (`< 0.85`), 2-year procedural builder, level-up retests, soak & security audit | Pending |

## Detailed Deliverables vs. Manual Gates

### Sprint 1 — Foundation, DB Schema, Auth & Dashboard
- **Autonomous deliverables:** Vite/React/TS/Tailwind v4/Vitest/ESLint/PWA setup; `supabase/migrations/20261227000001_initial_schema.sql`; `.env.example`; offline-first Supabase wrapper & `mockDb`; domain types, CEFR helpers, Zod schemas; Paper/Obsidian design system; AppShell, AuthScreen (offline demo sign-in), SkillDashboard (4 CEFR cards); domain & SQL RLS tests.
- **Manual gate:** Create cloud Supabase project and copy URL + publishable key into `.env.local`.
- **Exit criteria:** `npm run verify` passes 100%, RLS test confirms strict policies on all tables, merged `--no-ff` to `main`.

### Sprint 2 — Placement Engine
- **Autonomous deliverables:** Placement & counter increment SQL RPC migration (`SECURITY INVOKER`) + storage RLS; Edge Function stub (`grade-attempt`); `LLMAdapter` (mock + Edge Function + fault injection); `AIGradingService.gradePlacement()` using `EVAL_MODEL` with Zod validation, repair retries, and safe fallback; 4-stage `PlacementFlow` UI; unit tests.
- **Manual gate:** Configure `LLM_API_KEY`, `LLM_FAST_MODEL`, and `LLM_EVAL_MODEL` in Supabase Edge Function secrets.
- **Exit criteria:** Malformed LLM JSON recovers safely; atomic update sets all 4 skills & resets `sessions_since_retest = 0`; `npm run verify` green.

### Sprint 3 — Speaking & Thinking in English
- **Autonomous deliverables:** `STTAdapter` (preserves fillers + `>= 700ms` pause events); `TTSAdapter` (SHA-256 cache + Web Speech API fallback + mock); Supabase Storage upload helper; accent-neutral `gradeAttempt()` + latency bands + `synthesizeRewrite()`; `AudioRecorder`, `ShadowPlayer`, `SpeakingThinkingStudio`; Edge Function stubs (`stt-transcribe`, `tts-synthesize`); unit/component tests.
- **Manual gate:** Configure `STT_API_KEY` and `TTS_API_KEY`; execute real iPhone 12 Safari microphone & `audio/mp4` recording QA.
- **Exit criteria:** Accent metadata never reduces score; second TTS synthesis hits cache; countdown & latency capture tested; `npm run verify` green.

### Sprint 4 — Writing Studio & Mistake Memory
- **Autonomous deliverables:** Deterministic token LCS diff engine; `gradeWriting()` returning 3 tones (`conversational`, `concise`, `professional`), diffs, explanations, and L1 transfer flags (`french`/`arabic`/`darja`); `AdaptiveEngineService.recordMistakes()`, `recordCleanAttempt()`, `getWeaknessQueue()`; `WritingDiffView`, `WritingStudio`, `WeaknessDrillQueue`; unit/component tests.
- **Manual gate:** None (uses `LLM_API_KEY` from Sprint 2 for live mode).
- **Exit criteria:** Mastery transitions (`active` → `improving` → `resolved` and regression to `active`) verified; 3 tones switch diffs accurately; `npm run verify` green.

### Sprint 5 — YouTube Listening Pipeline
- **Autonomous deliverables:** 12+ seeded real-world human transcripts across A2–C2; `scripts/fetch_youtube_transcript.py` (`youtube-transcript-api` local MVP bridge); `TranscriptProvider` adapters (no `captions.download`); `YouTubePipelineService` (45–90s sentence-aligned slicer, WPM estimator, dual WPM+slang verifier, Zod-validated implicit Qs cached by SHA-256 hash); `YouTubeClipPlayer` (strict `youtube-nocookie.com`, `cc_load_policy=0`, offline preview fallback); `ListeningStudio` (spoken or written summary follow-up, transcript locked until submission); Edge Function stub; tests.
- **Manual gate:** Seed curated real YouTube channel IDs into `youtube_channels`; configure `YOUTUBE_API_KEY` and production `TRANSCRIPT_API_KEY` in Edge Functions; verify embed permissions for live clips.
- **Exit criteria:** Slicer clamps strictly to 45–90s; dual WPM+slang bumps CEFR when either metric demands it; question cache prevents duplicate LLM calls; `npm run verify` green.

### Sprint 6 — Anti-Redundancy Engine, Retests & Final Audit
- **Autonomous deliverables:** pgvector SQL RPC migration (`check_prompt_redundancy` 0.85 threshold, `get_unseen_listening_clips`, `apply_level_up_retest_result`); 384-d `EmbeddingAdapter` (Edge + deterministic local n-gram cosine vector); `buildDailySession()`, `getDueRetests()`, `runLevelUpRetest()`; `LevelUpBanner` & `DailySessionRunner`; 30-day synthetic soak test (120 items, 0 exact dupes, 0 cosine `>= 0.85` pairs); automated security/secret audit test; `README.md`.
- **Manual gate:** Push migrations to cloud Supabase, deploy Edge Functions, run end-to-end live-key smoke test.
- **Exit criteria:** 30-day soak test passes with 0 duplicates and 0 near-duplicates; security audit passes; `npm run verify` & `npm run format:check` 100% green; merged `--no-ff` to `main`.
