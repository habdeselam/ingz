# Cahier des Charges — Cadence (AI English Output Coach Platform)

## 1. Product Vision & Scope

**Cadence** is an output-first, adaptive English coaching web application designed for learners stuck in passive comprehension or mental translation (Arabic/Darja/French → English). It rejects grammar textbooks, vocabulary flashcards, and streak gimmicks in favor of real-time **output, targeted correction, and adaptive immersion** across four independent skills:

1. **Listening:** Real human YouTube video clips sliced strictly to **45–90 seconds**, subtitles **hidden by default**, difficulty verified via **both WPM and LLM-assessed slang/idiom density**, followed by implicit-meaning comprehension questions and a spoken or written summary follow-up.
2. **Speaking:** Free speech recording preserving filler words (`um`, `uh`, `like`, `you know`) and inter-word pauses (`>= 700ms`), accent-neutral grading, natural native rewrite, and playable TTS shadowing (`0.85x` / `1.0x`) cached by SHA-256 content hash.
3. **Thinking in English:** Timed anti-translation impulse drills with short countdown timers and `response_latency_ms` tracking so learners cannot translate mentally from L1 (Arabic/Darja/French).
4. **Writing:** Raw draft editor, deterministic inline word diff (`<del>`/`<ins>`) explaining what changed and why, **three tone toggles** (`conversational`, `concise`, `professional`), and explicit detection of direct French, Arabic, and Darja translation transfers.

## 2. Functional Requirements

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-01 | Independent CEFR grading (`A1`–`C2`) per skill (`listening`, `speaking`, `thinking`, `writing`) via strict JSON analytic rubric validated with Zod. | Must |
| FR-02 | Performance-based Placement Diagnostic covering all 4 skills, atomically initializing `skill_levels` and resetting `sessions_since_retest = 0`. | Must |
| FR-03 | Periodic Level-Up Re-test triggered per skill when `sessions_since_retest >= retest_threshold` (10–15 sessions, default 12), with promotion (`>= 80`, all sub-scores `>= 70`), hold (`50–79`), and demotion (`< 45`) rules. | Must |
| FR-04 | 2-Year Anti-Redundancy Engine combining per-skill CEFR, user interests, active `mistake_patterns`, exact `item_key` exclusion (`user_seen_items`), and `pgvector` cosine similarity check (`< 0.85` threshold). | Must |
| FR-05 | Mistake Memory tracking recurring error patterns (including French/Arabic/Darja L1 transfers) with mastery transitions: `active` → `improving` (clean streak >= 2) → `resolved` (clean streak >= 4), and regression back to `active` on recurrence. | Must |
| FR-06 | Real human YouTube clips only (no TTS-only primary listening), sliced strictly to 45–90s, subtitles hidden by default (`cc_load_policy=0`), transcript revealed only after submitting answers. | Must |
| FR-07 | Pluggable `TranscriptProvider` using `youtube-transcript-api` (local/MVP) and third-party API interface (production). **YouTube Data API v3 `captions.download` is strictly forbidden.** | Must |
| FR-08 | Dual listening clip difficulty check: `wpm` + LLM `slang_density_score` (0–1) / `idiom_count` combined into `verified_cefr` before serving. | Must |
| FR-09 | Accent-neutral Speaking rubric: never penalize accents; score `intelligibility`, `fluency_and_pacing`, `natural_phrasing`, and `lexical_grammar_range`. | Must |
| FR-10 | Offline-first mock adapters for LLM, STT, TTS, YouTube Data API, transcript fetching, embeddings, and Supabase DB/Storage so the app builds, runs, and passes all tests with zero live API keys. | Must |
| FR-11 | 2-year low-cost architecture: `FAST_MODEL` (daily drills, diffs, prompt gen) vs `EVAL_MODEL` (placement & level-up exams); SHA-256 caching for generated listening questions and TTS rewrites. | Must |
| FR-12 | Mobile-first PWA experience targeting iPhone 12 (390×844px, Safari `audio/mp4` MIME negotiation, safe areas, >= 44px touch targets) plus fast desktop web. | Must |

## 3. Non-Functional Requirements

- **Performance:** Sub-100ms local UI transitions, parallelized async fetches (`Promise.all`), HNSW pgvector index for `< 20ms` cosine similarity lookups.
- **Accessibility:** WCAG 2.1 AA contrast (>= 4.5:1 text) in Paper Light and Obsidian Dark modes, keyboard-navigable controls, `prefers-reduced-motion` support, non-color indicators on diffs.
- **Reliability:** Malformed LLM outputs trigger up to 2 repair retries followed by deterministic fallback grading without crashing user sessions.
- **Cost Efficiency:** `vector(384)` compact embeddings, normalized hash deduplication for listening questions and TTS audio, split model tiers.

## 4. Security & Privacy Requirements

- Strict Row-Level Security (RLS) on every `public` table using `(select auth.uid())` and `TO authenticated`.
- `UPDATE` policies include both `USING` and `WITH CHECK` clauses.
- Zero provider secrets (`LLM_API_KEY`, `STT_API_KEY`, `TTS_API_KEY`, `YOUTUBE_API_KEY`, `TRANSCRIPT_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) in client source or `VITE_*` env vars.
- User recordings stored privately under `recordings/{userId}/{attemptId}.{ext}` with scoped Storage RLS.
- Strict YouTube video ID regex validation before constructing `youtube-nocookie.com` embed URLs.
- All external/LLM payloads validated with strict Zod schemas.

## 5. Out of Scope (MVP)

- Live multi-user social leaderboards, classrooms, or chat feeds.
- Grammar textbook chapters or spaced-repetition flashcard decks.
- Native App Store / Play Store binary wrappers (delivered as installable PWA first).
- Server-side video re-hosting or downloading copyrighted YouTube video binaries.
