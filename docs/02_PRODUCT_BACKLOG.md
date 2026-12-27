# Product Backlog — Cadence (MVP + Hardening, Redesign & SLA Upgrades)

## MVP Sprint Overview (All Merged `--no-ff` to `main`)

| Sprint | Branch | Core Focus | Status |
|---|---|---|---|
| Sprint 1 | `feat/sprint-1-db-auth-skeleton` | Scaffold, Postgres + pgvector DDL, RLS, Auth, Dashboard | Completed |
| Sprint 2 | `feat/sprint-2-placement-engine` | 4-skill diagnostic placement, `EVAL_MODEL`, Zod retry, atomic CEFR update | Completed |
| Sprint 3 | `feat/sprint-3-speaking-thinking` | Recorder, latency tracker, filler-preserving STT, accent-neutral grading, cached TTS | Completed |
| Sprint 4 | `feat/sprint-4-writing-mistake-memory` | LCS diff view, 3 tone toggles, L1 transfer flags, Mistake Memory queue | Completed |
| Sprint 5 | `feat/sprint-5-youtube-listening` | Pluggable transcript adapters, 45–90s slicer, WPM+slang verifier, hidden-sub player | Completed |
| Sprint 6 | `feat/sprint-6-anti-redundancy-retests` | pgvector RPC (`< 0.85`), 2-year procedural builder, level-up retests, soak & security audit | Completed |

## Post-MVP Engineering Track

| Workstream | Branch / Commit | Core Focus | Status |
|---|---|---|---|
| Review Loop Rounds 1–4 | `feat/hardening-r1..r4-*` (merged to `main`) | `handle_new_user()` trigger, fail-closed `CoachRepository`/`runtimeFactory`, 5 hardened Edge Functions, `PlacementFlow` parity | Completed |
| Live Supabase & Cache Grants | `main` (`d628367`, `afaaff2`, `c191685`, `efdae56`) | Migrations `000001`–`000006` pushed, 6 real YouTube channels seeded, 5 Edge Functions deployed (`ACTIVE`) | Completed |
| UI Redesign v2–v5.1 | `feat/ui-redesign-v2` + `4ba8925`..`d2b4234` | `shadcn/ui` primitives (`9.1/10 UI_APPROVED`), Top-50 editorial benchmark, Stitch v5 Gallery Chalk / Soft Slate / Vermilion redesign | Completed |
| Strict CEFR Examiner | `fix/strict-cefr-examiner` (`364059b`) | IELTS/Cambridge anti-sycophancy prompt, static anchor rubrics, deterministic score caps, live `grade-attempt` v16 | Completed |
| Browser History Routing | `fix/strict-cefr-examiner` (`0958f59`) | Clean URLs, `pushState`/`popstate` sync across routes, practice tabs, speaking/thinking modes, and placement steps | Completed |
| SLA Fluency Upgrades v1 | `feat/sla-upgrades-v1` (`77fc04e`..`40ec186`) | Migration `000007`, 250ms VAD & Micro-4/3/2, Writing 3-fix diff & Blind Rewrite, Listening Sandwich & micro-decoding, Rationale-first 6-band grading & 24-sample canary, Trilingual Interference Bursts | Verified — Unmerged (awaiting go-ahead & live Supabase push) |

## Sprint Deliverables & Evolution Notes

### Sprint 1 — Foundation, DB Schema, Auth & Dashboard (`Completed`)
- Vite/React/TS/Tailwind v4/Vitest/ESLint/PWA setup; `20261227000001_initial_schema.sql`; `.env.example`; domain models, CEFR helpers, Zod schemas; initial AppShell, AuthScreen, SkillDashboard; domain & SQL RLS tests (`10/10 PASS`).

### Sprint 2 — Placement Engine (`Completed`)
- `20261227000002_storage_and_placement_rpc.sql` (`commit_placement_results`, `complete_daily_attempt_and_increment_counter`, Storage RLS); `AIGradingService.gradePlacement()` on `EVAL_MODEL`; 4-stage `PlacementFlow` (`15/15 PASS`).

### Sprint 3 — Speaking & Thinking in English (`Completed`)
- `STTAdapter` (initially `>= 700ms` → aligned to `800ms` in Round 4 → upgraded to **`>= 250ms`** SLA consensus in `feat/sla-upgrades-v1`); `TTSAdapter` (SHA-256 cache + `window.speechSynthesis` fallback); `AudioRecorder`, `ShadowPlayer`, `SpeakingThinkingStudio` (`20/20 PASS`).

### Sprint 4 — Writing Studio & Mistake Memory (`Completed`)
- Token LCS diff engine, 3-tone toggles (`conversational`, `concise`, `professional`), French/Arabic/Darja transfer detection, `MistakePattern` mastery transitions (`active` → `improving` → `resolved`), `WeaknessDrillQueue` (`24/24 PASS`).

### Sprint 5 — YouTube Listening Pipeline (`Completed`)
- 12+ seeded human transcripts, `scripts/fetch_youtube_transcript.py`, pluggable `TranscriptProvider` (no `captions.download`), 45–90s slicer, dual WPM+slang CEFR verifier, `YouTubeClipPlayer` (`youtube-nocookie.com`, `cc_load_policy=0`), `ListeningStudio` (`29/29 PASS`).

### Sprint 6 — Anti-Redundancy Engine, Retests & Final Audit (`Completed`)
- `20261227000003_anti_redundancy_pgvector_rpc.sql` (`check_prompt_redundancy` 0.85, `get_unseen_listening_clips`, `apply_level_up_retest_result`); 384-d `EmbeddingAdapter`; 30-day synthetic soak test (120 items, 0 dupes, 0 pairs `>= 0.85`); automated security audit; `README.md` (`34/34 PASS`).

## Remaining Manual External Gates

Tracked in [`../BLOCKERS_TO_VERIFY.md`](../BLOCKERS_TO_VERIFY.md):
- Push migration `20261227000007_sla_upgrades.sql` (`sla_upgrades`) & redeploy `grade-attempt`, `stt-transcribe`, `youtube-pipeline` from `feat/sla-upgrades-v1` (once approved).
- Verify live `LLM_BASE_URL` / `LLM_FAST_MODEL` and Supadata `TRANSCRIPT_API_KEY` quota (`youtube-pipeline` HTTP 502 / `429`).
- Optional paid `TTS_API_KEY` / `TTS_API_URL` (browser `window.speechSynthesis` fallback is active).
- Physical iPhone 12 Safari QA (`audio/mp4`, `mediaRecorder.start(1000)`, Web Audio `AudioContext` teardown, safe areas, custom YouTube controls, `speechSynthesis` gesture playback).
