# Progress Log — Cadence

Autonomous build log updated after every sprint before merging `--no-ff` to `main`.

## Phase 0 & Phase 1 — Standards, Specs & Git Init
- **Branch:** `main`
- **Status:** Completed
- **Artifacts:** `docs/ENGINEERING_STANDARDS.md`, `docs/01_CAHIER_DES_CHARGES.md`, `docs/02_PRODUCT_BACKLOG.md`, `docs/03_DATABASE_SCHEMA.sql`, `docs/04_USE_CASE_DIAGRAM.md`, `docs/05_CLASS_DIAGRAM.md`, `docs/06_ACTIVITY_DIAGRAM.md`, `docs/07_API_CONTRACTS.md`, `docs/DESIGN_SYSTEM.md`, `.gitignore`, `.gitattributes`, `BLOCKERS_TO_VERIFY.md`.
- **Checks:** Specification pack initialized; ready to branch for Sprint 1.

## Sprint 1 — Foundation, DB Schema, Auth & Dashboard
- **Branch:** `feat/sprint-1-db-auth-skeleton` → merged `--no-ff` into `main`
- **Commits:**
  - `chore(scaffold): setup Vite, React, TypeScript, Tailwind v4, Vitest, ESLint, and PWA`
  - `feat(db): add Postgres pgvector schema migration, RLS policies, and offline-first Supabase wrapper`
  - `feat(domain): implement domain models, CEFR helpers, and Zod contracts`
  - `feat(ui): build mobile-first App Shell, offline-ready Auth screen, and 4-skill CEFR Dashboard`
  - `test(sprint-1): add unit tests for domain models, CEFR helpers, and SQL RLS assertions`
- **Checks:** typecheck PASS, lint PASS, tests 10/10 PASS, build + PWA PASS (dist/assets 256.07 kB).
- **Status:** Completed

## Sprint 2 — Placement Engine & Atomic CEFR Updates
- **Branch:** `feat/sprint-2-placement-engine` → merged `--no-ff` into `main`
- **Commits:**
  - `feat(db): add atomic placement RPC, counter increment RPC, and storage RLS policies`
  - `feat(placement): implement AIGradingService.gradePlacement with Zod validation and atomic skill updates`
  - `feat(ui): build 4-stage performance-based Placement Test flow`
  - `test(sprint-2): add placement grading, Zod resilience, and atomic counter tests`
- **Checks:** typecheck PASS, lint PASS, tests 15/15 PASS, build + PWA PASS (dist/assets 339.35 kB).
- **Status:** Completed

## Sprint 3 — Speaking, Thinking in English, STT & Cached TTS Shadowing
- **Branch:** `feat/sprint-3-speaking-thinking` → merged `--no-ff` into `main`
- **Commits:**
  - `feat(audio): add filler-preserving STT adapter, cached TTS shadowing adapter, and storage helper`
  - `feat(grading): implement accent-neutral gradeAttempt and cached synthesizeRewrite`
  - `feat(ui): build AudioRecorder, ShadowPlayer, and Speaking/Thinking Studio`
  - `test(sprint-3): add unit and component tests for Speaking, Thinking, STT, and TTS shadowing`
- **Checks:** typecheck PASS, lint PASS, tests 20/20 PASS, build + PWA PASS (dist/assets 359.17 kB).
- **Status:** Completed

## Sprint 4 — Writing Studio, 3-Tone Diff View & Mistake Memory
- **Branch:** `feat/sprint-4-writing-mistake-memory` → merged `--no-ff` into `main`
- **Commits:**
  - `feat(writing): implement LCS diff engine and L1 transfer-aware writing studio`
  - `feat(adaptive): implement Mistake Memory upsert and active/improving/resolved mastery engine`
  - `feat(ui): build Writing Studio with 3-tone diff view and Drill My Weaknesses queue`
  - `test(sprint-4): add writing diff, tone toggle, and mistake memory mastery tests`
- **Checks:** typecheck PASS, lint PASS, tests 24/24 PASS, build + PWA PASS (dist/assets 373.53 kB).
- **Status:** Completed

## Sprint 5 — YouTube Listening Pipeline & Subtitle-Free Studio
- **Branch:** `feat/sprint-5-youtube-listening` → merged `--no-ff` into `main`
- **Commits:**
  - `feat(listening): add pluggable YouTube transcript providers and seeded multi-CEFR human clips`
  - `feat(listening): implement YouTubePipelineService with 45-90s slicer, dual WPM+slang verifier, and question cache`
  - `feat(ui): build subtitle-free YouTubeClipPlayer and Listening Studio with summary follow-up`
  - `test(sprint-5): add YouTube slicer, dual WPM+slang CEFR, cache, and Listening Studio tests`
- **Checks:** typecheck PASS, lint PASS, tests 29/29 PASS, build + PWA PASS (dist/assets 403.98 kB).
- **Status:** Completed

## Sprint 6 — Anti-Redundancy Engine, Level-Up Retests, Soak Test & Security Audit
- **Branch:** `feat/sprint-6-anti-redundancy-retests` → merged `--no-ff` into `main`
- **Commits:**
  - `feat(pgvector): add anti-redundancy SQL RPC migration and 384-d embedding adapter`
  - `feat(engine): implement 2-year procedural daily session builder and periodic level-up retest loop`
  - `test(sprint-6): add 30-day anti-redundancy soak test, security audit test, and README`
  - `style(format): apply Prettier formatting across codebase`
- **Checks:** typecheck PASS, lint PASS, tests 34/34 PASS (8 files; 30-day soak test: 120 items, 0 dupes, 0 pairs >= 0.85), format:check PASS, build + PWA PASS (dist/assets 417.98 kB).
- **Status:** Completed

## Review Loop Round 1 — Auth Onboarding Trigger & Fail-Closed Runtime Factory
- **Branch:** `feat/hardening-r1-auth-runtime-factory` → merged `--no-ff` into `main`
- **Commits:**
  - `feat(auth): add hardened handle_new_user onboarding trigger migration`
  - `feat(runtime): add CoachRepository contract, fail-closed SupabaseCoachRepository, and runtimeFactory`
  - `refactor(ui): wire AppContext, AuthScreen modes, and all studios to runtimeFactory`
  - `test(hardening-r1): add runtimeFactory, authScreen, onboarding trigger, and mockDb-boundary audit tests`
- **Checks:** typecheck PASS, lint PASS, tests 43/43 PASS (10 files), build + PWA PASS (dist/assets 439.90 kB), format:check PASS.
- **Status:** Completed (sending Round 2 packet to Gemini)

## Review Loop Round 2 — Shared Edge Function Security Layer & Hardened `grade-attempt`
- **Branch:** `feat/hardening-r2-edge-security` → merged `--no-ff` into `main`
- **Commits:**
  - `feat(edge): add shared CORS allow-list, JWT auth, byte-limited HTTP helpers, and Zod schemas`
  - `feat(edge): harden grade-attempt and stub functions with server-side tier routing and schema checks`
  - `refactor(llm): stop sending client-side tier/model overrides from EdgeFunctionLLMAdapter`
  - `test(hardening-r2): add Edge security tests and token/stack-trace static audit`
- **Checks:** typecheck PASS, lint PASS, tests 49/49 PASS (11 files), build + PWA PASS (dist/assets 439.94 kB), format:check PASS.
- **Status:** Completed (sending Round 3 packet to Gemini)

## Review Loop Round 3 — All 4 Remaining Edge Functions (`embed`, `stt-transcribe`, `tts-synthesize`, `youtube-pipeline`)
- **Branch:** `feat/hardening-r3-edge-functions` → merged `--no-ff` into `main`
- **Commits:**
  - `feat(edge): add _shared/admin service-write helper and strict schemas for embed, stt, tts, and youtube-pipeline`
  - `feat(edge): implement embed, stt-transcribe, tts-synthesize, and youtube-pipeline Edge Functions`
  - `refactor(adapters): align STT/TTS client adapters and SpeakingThinkingStudio with server contracts`
  - `test(hardening-r3): add edgeFunctions tests and service-role isolation security audit`
- **Checks:** typecheck PASS, lint PASS, tests 55/55 PASS (12 files), build + PWA PASS (dist/assets 439.99 kB), format:check PASS.
- **Status:** Completed (sending Round 4 packet to Gemini)

## Review Loop Round 4 — PlacementFlow Component Parity, 800ms Pause Contract & Pre-Deploy Hygiene
- **Branch:** `feat/hardening-r4-placement-parity` → merged `--no-ff` into `main`
- **Commits:**
  - `feat(audio): align pause threshold to shared 800ms contract across client and Edge Function`
  - `fix(youtube): align ThirdPartyTranscriptApiProvider payload to { video_id }`
  - `feat(placement): upgrade PlacementFlow with YouTubeClipPlayer, AudioRecorder, and explicit text fallback`
  - `docs(readme): document all 5 Edge Functions and server-only secrets deploy block`
  - `test(hardening-r4): add placementFlow parity tests, 800ms pause check, and dist/ + console.log security audit`
- **Checks:** typecheck PASS, lint PASS, tests 58/58 PASS (13 files), build + PWA PASS (dist/assets 443.32 kB), format:check PASS, post-build `dist/` security audit PASS.
- **Status:** Completed (sending Round 5 / 5 final sign-off packet to Gemini)

## Live Supabase Deployment & Free-Tier Compatibility
- **Branch:** `main`
- **Commits:**
  - `d628367 fix(supabase): install extensions in extensions schema and include apikey header on Edge calls`
  - `812cd55 docs(blockers): check off pushed Supabase migrations and deployed Edge Functions`
  - `afaaff2 feat(live): harden Gemini/Supadata Edge adapters, UUID/pgvector contracts, and seed YouTube channels`
- **Cloud Project:** `yngvxlssvdlhuwptbngz` — 5/5 migrations pushed, 0 Security Advisor lints, 5/5 Edge Functions `ACTIVE` (`grade-attempt`, `embed`, `youtube-pipeline` v15; `stt-transcribe`, `tts-synthesize`).
- **Checks:** format:check PASS, typecheck PASS, lint PASS, tests 63/63 PASS (13 files), build + PWA PASS, `dist/` security audit PASS.
- **Status:** Completed (`APPROVED / DONE`)

## UI Redesign v2 — shadcn/ui Primitives, Split Auth & Editorial Dashboard
- **Branch:** `feat/ui-redesign-v2` → merged `--no-ff` into `main`
- **Commits:**
  - `9e0cad0 feat(ui): redesign Cadence with shadcn/ui primitives, split AuthScreen, and refined Studio Shell`
  - `07c8f87 style(ui): round 2 instant dark-mode switch, mobile auth hierarchy, and single-CTA dashboard rhythm`
  - `c3981b0 style(ui): round 3 copy polish, hairline borders, focus-skill badge, and card clarity`
- **Review:** Gemini UI Review Rounds 1–3/6 (`8.2 / 10` → **`9.1 / 10 — UI_APPROVED`** across Desktop 1440×900 light/dark + iPhone 12 390×844).
- **Checks:** format:check PASS, typecheck PASS, lint PASS, tests 63/63 PASS (13 files), build + PWA PASS (`dist/assets/index-BH34B8jT.js` + `dist/sw.js`), `dist/` security audit PASS.
- **Status:** Completed (`UI_APPROVED`)

## Live Cache Grants & Placement Live Clip Auto-Ingest
- **Branch:** `main`
- **Commits:**
  - `c191685 fix(placement): auto-ingest live YouTube clip and matched questions when listening_clips is empty`
  - `efdae56 fix(supabase): grant service_role on cache tables and harden youtube-pipeline search & diagnostics`
- **Cloud Project:** `yngvxlssvdlhuwptbngz` — migration `20261227000006_service_role_cache_grants.sql` pushed (`service_role` grants scoped to 4 shared cache/catalog tables).
- **Status:** Completed

## UI Redesign v3–v5.1 — Top-50 Editorial Flagship & Soft Architectural Slate
- **Branch:** `main`
- **Commits:**
  - `4ba8925 docs(design): add 10-platform UX benchmark, captures, and Stitch DESIGN.md`
  - `5681ac8 feat(ui): implement Stitch-driven Cadence redesign across all screens`
  - `4d0bc02 feat(ui): rebuild Cadence v4 with Speak x Preply consumer flagship design`
  - `96088dd fix(ui): keep studio switcher and retry action visible on listening load errors`
  - `8d5304e docs(design): add Top-50 learning platforms benchmark, captures, and Stitch v5 DESIGN.md`
  - `b00a210 feat(ui): rebuild Cadence v5 editorial flagship landing page and studios`
  - `d2b4234 feat(ui): soften slate palette and redesign placement, profile, and weaknesses studios`
- **Design System:** Cadence v5.1 (`DESIGN.md`, Stitch v5 project `11773276717866352811`) — Gallery Chalk, Soft Mist-Slate, Architectural Slate, Signal Vermilion, `Fraunces` + `Plus Jakarta Sans` + `JetBrains Mono`.
- **Status:** Completed

## Strict IELTS/Cambridge CEFR Examiner
- **Branch:** `fix/strict-cefr-examiner`
- **Commit:** `364059b feat(grading): enforce strict CEFR examiner persona, rubric anchors, and server score caps`
- **Live Deploy:** `grade-attempt` v16 deployed on `yngvxlssvdlhuwptbngz`.
- **Status:** Completed

## Browser History API Routing
- **Branch:** `fix/strict-cefr-examiner`
- **Commit:** `0958f59 fix(routing): sync app routes, practice tabs, and placement steps with browser history`
- **Checks:** format:check PASS, typecheck PASS, lint PASS, tests 75/75 PASS (15 files), build + PWA PASS, `securityAudit` 6/6 PASS.
- **Status:** Completed

## SLA Fluency Upgrades v1 (Unmerged — Ready for Review & Live Deploy)
- **Branch:** `feat/sla-upgrades-v1` (branched from `fix/strict-cefr-examiner` `0958f59`; **not merged to `main`**)
- **Commits:**
  - `77fc04e docs(sla): add SLA research extract and Gemini-approved upgrade plan`
  - `3cf2a68 feat(db): add migration 000007 for active_chunks, time-gated retention, and clip metrics`
  - `826f6ed feat(speaking): add 250ms VAD fluency engine, micro-4/3/2 compression, corrective retry, and 2-stage shadowing`
  - `4b3a733 feat(writing): add focused 3-fix diff, blind micro-rewrite gate, and delayed chunk re-elicitation`
  - `98fa861 feat(listening): add sandwich flow, 3-8s micro-decoding, hardened caption lock, and SPM/coverage pipeline`
  - `d45dbc8 feat(grading): add rationale-first schema, 6-band anchors, plus-levels, time-gated memory, and 24-sample canary`
  - `78fcf87 feat(thinking): add trilingual Maghrebi interference bursts, taboo bypass, latency CV, and adaptive p75 timers`
  - `deabad8 fix(speaking): remount AudioRecorder cleanly across Micro-4/3/2 rounds`
  - `40ec186 style: format SLA upgrade files with Prettier`
- **Checks:** `format:check` PASS, `typecheck` PASS, `lint` PASS, `npm test` **87/87 PASS (18 files)**, `npm run build` + PWA PASS, `securityAudit.test.ts` **6/6 PASS**.
- **YouTube Live Fetch Hardening & Cloud Sync (2026-12-28):**
  - Root causes found in live logs on `yngvxlssvdlhuwptbngz`: `youtube-pipeline:llm_failed 404` (unnormalized `LLM_BASE_URL` / model mismatch -> HTTP 502) and concurrent `<StrictMode>` / unpaced candidate loops tripping Supadata `429` -> misreported HTTP `422`.
  - Hardened `_shared/models.ts` (`buildChatCompletionsUrl`, `resolveFallbackModelName`, `safeLlmErrorSummary`), `_shared/transcript.ts` (async `202` polling helper, `[Music]`-stripping & intro-skipping `slice45to90`, HTML entity decoding), `_shared/schemas.ts` (`exclude_video_ids`), `youtube-pipeline` (DB cache-first reuse, shuffled channel/query discovery, 1.1s Supadata pacing + `429` retry/accurate status + `202` polling + `206` handling + LLM 404 fallback/diagnostics), and `grade-attempt` (normalized URL + 404 fallback/diagnostics).
  - Hardened client `youtubeAdapter.ts` (in-flight ingest deduplication + `exclude_video_ids`), `ListeningStudio.tsx` & `PlacementFlow.tsx` (stable effect deps), `youtubePipelineService.ts` (`origin` param), and `YouTubeClipPlayer.tsx` (`referrerPolicy="strict-origin-when-cross-origin"` + live slice timer).
  - **Cloud Sync:** Applied migration `20261228151829` (`sla_upgrades` / `000007`), redeployed `grade-attempt` v17, `stt-transcribe` v15, and `youtube-pipeline` v17 (`ACTIVE`, `verify_jwt: true`); `get_advisors(security)` shows 0 DB/RLS advisories (only external `auth_leaked_password_protection` warning).
  - **Checks:** `format:check` PASS, `typecheck` PASS, `lint` PASS, `npm test` **91/91 PASS (18 files)**, `npm run build` + PWA PASS, post-build `securityAudit.test.ts` **6/6 PASS**.
- **Dedicated English-Learning YouTube Channels (2026-12-28):**
  - Replaced random/general-interest discovery with **12 Atom-feed-verified dedicated English-learning channels** (A1–C2, North American, British, Canadian, Australian, International) via migration `supabase/migrations/20261228000008_english_learning_channels.sql` (deactivated 6 legacy rows with `is_active = false`, zero deletions).
  - Replaced `shuffle()` + open fallback search with deterministic `rankDedicatedChannels()` (CEFR proximity → `last_fetched_at` round-robin → interest match → title) strictly scoped to dedicated `channelId` queries (`listening` relevance then `viewCount` lessons) and round-robin `last_fetched_at` updates in `youtube-pipeline` v18.
  - Added `src/data/dedicatedEnglishChannels.ts`, `YouTubeChannel` type, `getActiveYouTubeChannels()` repository method (mock + fail-closed Supabase), `channelIds` adapter support, and interactive dedicated channel selector pills in `ListeningStudio`.
  - **Cloud Sync:** Applied migration `000008` (`english_learning_channels`: 12 active dedicated, 6 inactive legacy), deployed `youtube-pipeline` **v18** (`ACTIVE`, `verify_jwt: true`); `get_advisors(security)` shows 0 DB/RLS advisories.
  - **Checks:** `format:check` PASS, `typecheck` PASS, `lint` PASS, `npm test` **95/95 PASS (18 files)**, `npm run build` + PWA PASS, post-build `securityAudit.test.ts` **6/6 PASS**.
- **Pending (awaiting go-ahead):** Smoke-test live YouTube clip fetch in browser (update `LLM_FAST_MODEL`/`LLM_BASE_URL` in Supabase Secrets if the new diagnostic error names a retired model) and merge `feat/sla-upgrades-v1` to `main` when approved.
- **Status:** Cloud-Synced & Verified — Ready for Live Smoke Test

## Listening Overhaul v2 (2023+ Only, >= 5 Min, Curated 11 Channels & Weekly `playlistItems.list` Sync)
- **Branch:** `feat/listening-catalog-v2` (branched from `feat/sla-upgrades-v1` `5986a92`)
- **Database & Catalog (`20261229000013_listening_v2_resources.sql`):**
  - Replaced legacy listening channels/playlists/clips with **11 curated channels**, **31 playlists** (`PL...` and `UU...`), and **333 RSS + oEmbed-verified videos** strictly `>= 2023-01-01` and `300–2100s` (5–35 min), 0 under 5 min, 0 pre-2023 (`A1: 35, A2: 42, B1: 59, B2: 63, C1: 67, C2: 67`).
  - Added `published_at`, `verified_embeddable_at`, DB CHECK constraints (`300..2100s`, `>= 2023-01-01`), `public.user_watched_videos` with strict RLS, and upgraded `get_unseen_listening_clips` RPC.
  - Note: Replaced VOA *Let's Learn English Level 1* (2016) with VOA *Learning English Podcast* (2025) and omitted BBC *English in a Minute* (~60s) in favor of BBC *Real Easy English* (`>= 5 min`, 2026) to satisfy both strict recency and minimum-duration filters.
- **Edge Function (`youtube-pipeline` v24, `ACTIVE`, `verify_jwt: true`):**
  - Removed `youtube/v3/search` (100 quota units/call); added weekly `playlistItems.list` + `videos.list` sync (1 unit/call) with `action: 'sync_playlists'` and auto-refresh of up to 2 stale playlists (`>= 7d`).
  - Switched LLM question generation to full-video transcript coverage (`buildFullVideoQuestionTranscript`), versioned cache key (`lq:v2:`), refused to serve cached `deterministic-fallback` permanently, and excluded per-user `user_watched_videos`.
- **Frontend & Tests:**
  - `YouTubeClipPlayer` defaults `>= 5m` videos to full-video mode (captions locked off) with `-15s`/`+15s` controls and slice toggle; `PlacementFlow` retains `defaultFullVideo={false}` for crisp 45–90s diagnostics.
  - `ListeningStudio` clears stale clip/questions on load, displays playlist/year/duration badges and explicit AI question provenance, and persists watched videos on submit.
- **Security Advisors:** 0 DB/RLS advisories (only external `auth_leaked_password_protection` warning).
- **Phase 2 Polish (Latency, Voice Summary STT & `ingz` Rebrand):**
  - Eliminated slow initial Listening video waits: added `getUnseenCatalogVideos()` (mock + Supabase) for instant progressive player rendering while transcript/questions generate; split `YouTubeClipPlayer` reset keys so upgrading preview → verified clip in full-video mode never reloads/resets playback; added next-clip background prefetch in `ListeningStudio`.
  - Optimized `youtube-pipeline` **v25** (`ACTIVE`, `verify_jwt: true`): parallelized initial DB reads, moved weekly playlist sync and timestamp updates to non-blocking `EdgeRuntime.waitUntil(...)`, made explicit `video_id` check `listening_clips` cache + catalog metadata before any external YouTube API call, reused unseen cached clips before calling Supadata, and trimmed LLM transcript budget to `4200` chars.
  - Added real STT **Voice** option for Short summary (1–2 sentences) in both `PlacementFlow` Stage 0 and `ListeningStudio` (replaced placeholder text with `uploadRecordingBlob` + `runtime.stt.transcribe`, loading/error states, and editable transcribed preview).
  - Renamed platform branding from `Cadence` to `ingz` across HTML title, PWA manifest, `favicon.svg`/`pwa-icon.svg` (obsidian + Signal Vermilion waveform emblem), `AppShell`, `LandingShowcase`, `App.tsx`, `routing.ts`, `AppContext`, and `browserHistory.test.tsx`.
  - **Checks:** `format:check` PASS, `typecheck` PASS, `lint` PASS, `npm test` **108/108 PASS (18 files)**, `npm run build` + PWA PASS, post-build `securityAudit.test.ts` **6/6 PASS**.
