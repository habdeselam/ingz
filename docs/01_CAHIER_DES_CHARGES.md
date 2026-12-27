# Cahier des Charges — Cadence (AI English Output Coach Platform)

## 1. Product Vision & Scope

**Cadence** is an output-first, adaptive English coaching web application designed for learners stuck in passive comprehension or mental translation (Arabic/Darja/French → English). It rejects grammar textbooks, flashcard decks, and XP/streak gamification in favor of real-time **output, targeted correction, and adaptive immersion** across four independent skills:

1. **Listening (Real Human YouTube Clips — 6-Step Sandwich Flow):** 45–90s slices with hardened caption lock (`cc_load_policy=0&controls=0&disablekb=1&fs=0` + keyboard-accessible custom JS controls). Flow: `10s Topic Prediction → Blind Play 1 → 30s Ungraded Spoken Gist Retell → Blind Play 2 → Implicit Check → 3–8s Connected-Speech Micro-Decoding`. Difficulty combines **WPM, SPM (syllables/min), lexical coverage, syntactic subordination, speaker count, slang density, and idiom count**.
2. **Speaking (250ms VAD Fluency Engine & 2-Stage Shadowing):** Browser recording (`audio/mp4` iOS Safari-safe MIME negotiation with `1000ms` timeslice and mock fallback), client-side Web Audio RMS VAD (`src/lib/audioVad.ts`), filler-preserving STT with **`>= 250ms` silent pause detection** (`PAUSE_EVENT_THRESHOLD_MS = 250`, classified as `mid_clause` vs `end_clause`), temporal telemetry (`speechRateSpm`, `articulationRateSpm`, `meanLengthOfRun`, `phonationTimeRatio`), **Micro-4/3/2 Compression Drill** (`90s → 60s → 45s`, zero mid-drill correction), **45s Unscripted Corrective Retry**, **accent-neutral** strict grading, and **2-Stage Shadowing Ladder** (Sync `0.85x → 1.0x` → Blind `1.0x` + human clip bridge).
3. **Thinking in English (Trilingual Maghrebi Interference Engine):** Timed anti-translation drills plus **Interleaved Trilingual Interference Bursts** (`darija_l1`, `msa_arabic`, `french_l2`, `co_interference`) and **Taboo-Word Cognate Bypass** (zero MCQ, zero L1→L2 translation). Tracks **Segalowitz Latency CV (`SD / Mean`)** and drives **adaptive p75 timers (`8s–22s`)** with post-burst 1-tap contrastive micro-repair.
4. **Writing (Focused 3-Fix Diff & Blind Micro-Rewrite Gate):** Split feedback into **Tab 1: Focused Repair Diff** (top 3 fixes, `<= 20`-word contrastive tags, direct `<del>/<ins>` vs indirect cues) and **Tab 2: Tone Upgrades** (`conversational`, `concise`, `professional` + **"Pin chunk (3–8d reuse)"** into `active_chunks`). Mandatory **"Lock It In" Blind Micro-Rewrite Gate** hides the diff before unlocking the strict CEFR score, paired with optional 60s outline and **60s spoken stance defense** handoff.

## 2. Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Independent CEFR grading (`A1`–`C2`) with derived **CEFR Plus-Levels** (`A2.1–B2.2`) per skill via strict IELTS/Cambridge rationale-first JSON rubric (6-band anchors, anti-sycophancy, server guardrails, 3-pass boundary averaging on `EVAL_MODEL` `75–85` / `40–50`). | Must |
| FR-02 | URL-synced 4-stage Placement Diagnostic (`/placement?step={stage}`) using real `YouTubeClipPlayer` + `AudioRecorder` (with explicit text fallback), atomically initializing `skill_levels` and resetting `sessions_since_retest = 0`. | Must |
| FR-03 | Readiness-gated Level-Up Re-test triggered when `sessions_since_retest >= retest_threshold` (default `20`, range `10–30`) **AND** `trailing_avg_score >= 75`. Promotion: `>= 80` & all sub-scores `>= 70`; demotion: `< 45` on **2 consecutive exams**. | Must |
| FR-04 | 2-Year Anti-Redundancy Engine combining CEFR, interests, active `mistake_patterns`, `active_chunks` (3–8 day delayed reuse), exact `item_key` exclusion, and `pgvector` cosine similarity (`< 0.85`). Whitelists `mirror_task`, `compression_432`, and `mistake_probe`. | Must |
| FR-05 | Time-gated Mistake Memory tracking recurring errors (incl. French/Arabic/Darja L1 transfers) with obligatory-context intervals (`1d → 3d → 10d → silent 30d/90d`) and HLR recall probability `p = 2^(-Δ/h)`. | Must |
| FR-06 | Real human YouTube clips only (45–90s), hardened caption lock (`cc_load_policy=0&controls=0&disablekb=1&fs=0`), accessible custom JS controls, 6-step Sandwich Flow, transcript hidden until submission. | Must |
| FR-07 | Pluggable `TranscriptProvider` using `youtube-transcript-api` (local/MVP via `scripts/fetch_youtube_transcript.py`) and third-party API interface (Supadata `x-api-key` or generic Bearer). **`captions.download` is strictly forbidden.** | Must |
| FR-08 | Multi-factor listening difficulty check: `wpm`, `spm`, `lexical_coverage`, syntactic subordination, `speaker_count`, `slang_density_score`, `idiom_count`, and extracted 3–8s `reduction_windows`. | Must |
| FR-09 | Accent-neutral Speaking rubric penalizing **mid-clause silent pauses (`>= 250ms`)** and short runs (`MLR`), never accents, raw fillers, or natural end-clause planning pauses. | Must |
| FR-10 | Offline-first mock adapters + fail-closed `CoachRepository` / `runtimeFactory` (`VITE_USE_MOCKS=false` refuses silent fallback to `mockDb`). | Must |
| FR-11 | 2-year low-cost architecture: `FAST_MODEL` (daily drills, diffs, clip checks) vs `EVAL_MODEL` (placement & level-up exams); SHA-256 caching for `listening_questions` and `tts_audio_cache`; `vector(384)` embeddings. | Must |
| FR-12 | Mobile-first PWA targeting iPhone 12 (`390×844px`, Safari `audio/mp4` + `1000ms` timeslice, VAD `AudioContext` teardown, bottom capsule dock) + Browser History API routing (`src/lib/routing.ts`) + Cadence v5.1 design system (`DESIGN.md`). | Must |

## 3. Non-Functional Requirements

- **Performance:** Sub-100ms local UI transitions, parallelized async fetches (`Promise.all`), HNSW `vector(384)` index for `< 20ms` similarity lookups.
- **Accessibility:** WCAG 2.1 AA contrast (>= 4.5:1) in Gallery Chalk light & Velvet Slate dark modes, `<del>`/`<ins>` semantic diffs, keyboard-accessible custom video controls, `prefers-reduced-motion` support.
- **Reliability:** Malformed LLM outputs trigger 1× server-side schema-repair retry (and client fallback grading in mock/offline recovery); `handle_new_user()` trigger guarantees onboarding rows on signup.
- **Cost Efficiency:** `vector(384)` compact embeddings, SHA-256 deduplicated listening questions & TTS audio, client-side $0 Web Audio VAD, tiered `FAST_MODEL` / `EVAL_MODEL`.

## 4. Security & Privacy Requirements

- Strict Row-Level Security on all 11 `public` tables (`(select auth.uid())`, `TO authenticated`, `ENABLE`/`FORCE` RLS on user tables, `USING` + `WITH CHECK` on `UPDATE`).
- Explicit least-privilege `service_role` write grants scoped strictly to shared cache/catalog tables (`000006`).
- Zero provider secrets or `SUPABASE_SERVICE_ROLE_KEY` in `src/`, `VITE_*`, or `_shared/auth.ts`.
- Private `recordings` Storage bucket scoped to `{auth.uid()}/...`; `tts-cache` bucket read-only to authenticated callers.
- All 5 Edge Functions enforce `ALLOWED_ORIGINS` CORS, `supabase.auth.getUser(token)`, byte-limited JSON, `.strict()` Zod schemas, and clean error messages (zero `.stack` or token logging).
- Automated gates: `rlsPolicy.test.ts`, `edgeSecurity.test.ts`, `edgeFunctions.test.ts`, `securityAudit.test.ts` (including built `dist/` scan), and `maghrebiCanary.test.ts` (24-sample strict CEFR regression canary).

## 5. Out of Scope (MVP)

- Live multi-user social leaderboards, classrooms, or chat feeds.
- Grammar textbook chapters, flashcard decks, or XP/streak gamification.
- Native App Store / Play Store binary wrappers (delivered as installable PWA first).
- Server-side video re-hosting or downloading copyrighted YouTube video binaries.
