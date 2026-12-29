# Cadence SLA Fluency Upgrade Plan (Gemini-Approved)

> **Status:** `APPROVED` in Gemini review (`https://gemini.google.com/app/659a1e99798c186c`) with two incorporated adjustments.
> **Branch:** `feat/sla-upgrades-v1` branched from `fix/strict-cefr-examiner` (`0958f59`), preserving strict CEFR examiner (`364059b`, live `grade-attempt` v16) and browser History API routing (`0958f59`).
> **Research Extract:** [`docs/SLA_DEEP_RESEARCH.md`](./SLA_DEEP_RESEARCH.md)

---

## Non-Negotiable Constraints (Strictly Conserved)

- Zero traditional grammar lessons (all notes remain episodic, contextual, and `<= 20` words).
- Zero flashcard decks (pinned collocations re-emerge in fresh prompts 3–8 days later via `active_chunks`).
- Zero XP/streak gamification (intrinsic progress via longitudinal Mirror Tasks and objective temporal telemetry).
- Listening uses real 45–90s human YouTube clips with subtitles hidden by default (`cc_load_policy=0` + hardened controls).
- Speaking is strictly accent-neutral; grading is strict, neutral, CEFR/IELTS-calibrated (no sycophantic praise).
- Preserve existing migrations `000001–000006`, `CoachRepository`, `runtimeFactory`, and `UI_APPROVED` `shadcn/ui` tokens (`src/components/ui/`, light/dark themes, iPhone 12 mobile ergonomics).

---

## Incorporated Gemini Review Adjustments

1. **Migration `000007` RLS & Idempotency:** Enforce strict `(select auth.uid()) = user_id` RLS policies (`TO authenticated`, `ENABLE/FORCE ROW LEVEL SECURITY`, explicit `GRANT`, `UPDATE` with `USING` + `WITH CHECK`), use `CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` guards matching `000001–000006`, and keep `commit_placement_results` and anti-redundancy RPCs 100% backward-compatible.
2. **iOS Safari VAD & Accessible YouTube Overlay:** Guard Web Audio `AudioContext` teardown and `mediaRecorder.start(1000)` behind a clean feature/fallback path for iPhone 12 Safari; ensure the custom playback overlay over `youtube-nocookie.com` never swallows accessibility/keyboard focus or breaks `cc_load_policy=0` tests.

---

## Approved Implementation Workstreams (Ordered by Impact & Dependency)

### Rank #1 — Speaking: 250ms Waveform VAD Fluency Engine, Pause/Filler Recalibration, Micro-4/3/2 & 2-Stage Shadowing
- Lower pause cutoff `800ms -> 250ms` + mid-clause vs. end-clause pause classification & expanded fluency metrics (`speechRateSpm`, `articulationRateSpm`, `meanLengthOfRun`, `phonationTimeRatio`, `midClausePauseRatePerMin`, `fillerRatePerMin`).
- Client-side Web Audio RMS VAD (`src/lib/audioVad.ts`) + iOS Safari `mediaRecorder.start(1000)` and clean `AudioContext` teardown (with deterministic offline mock fallback).
- Remove linear penalties on raw fillers and end-clause planning pauses; penalize mid-clause silent pauses and disrupted MLR.
- Weekly **Micro-4/3/2 Compression Drill** (`90s -> 60s -> 45s`, strictly zero mid-drill correction, Round 1 vs Round 3 pause/MLR delta), **45s Unscripted Corrective Retry** (top 2–3 upgrades, hidden full rewrite, keyword bullets + target chunks), and **2-Stage Shadowing Ladder** (Sync Read-Shadow `0.85x -> 1.0x` -> Blind Prosodic Shadow `1.0x` + 10–15s human YouTube clip shadow bridge).
- **Files:** `src/domain/audio.ts`, `src/domain/fluency.ts`, `src/lib/audioVad.ts`, `src/components/audio/AudioRecorder.tsx`, `src/components/audio/ShadowPlayer.tsx`, `src/components/practice/SpeakingThinkingStudio.tsx`, `src/services/adapters/sttAdapter.ts`, `src/domain/examinerGuardrails.ts`, `supabase/functions/stt-transcribe/index.ts`, `supabase/functions/_shared/rubrics.ts`.

### Rank #2 — Writing: Focused 3-Fix Diff, Blind Micro-Rewrite Gate & Delayed Chunk Re-Elicitation
- Split feedback into **Tab 1: Focused Repair Diff** (capped at top 3 fixes, `<= 20`-word contrastive tags, direct `<del>/<ins>` vs indirect cues) and **Tab 2: Tone Upgrades** (default prompt-matched tone + "Pin chunk (3–8d reuse)").
- Mandatory **"Lock It In" Blind Micro-Rewrite Gate** hiding diff before unlocking strict CEFR score, optional 60s keyword outline, and "Defend this stance aloud (60s)" Writing->Speaking handoff.
- `active_chunks` queue surfacing pinned collocations naturally in fresh daily prompts 3–8 days later (zero flashcards).
- **Files:** `src/components/writing/WritingStudio.tsx`, `src/components/writing/WritingDiffView.tsx`, `src/services/aiGradingService.ts`, `src/services/adaptiveEngineService.ts`, `src/repositories/{types,mockCoachRepository,supabaseCoachRepository}.ts`, `src/domain/{types,schemas}.ts`, `supabase/migrations/20261227000007_sla_upgrades.sql`.

### Rank #3 — Listening: Sandwich Flow, 3–8s Micro-Decoding, Hardened Caption Lock & SPM/Coverage Difficulty
- Harden `youtube-nocookie.com` embed with `controls=0&disablekb=1&fs=0` + non-focus-swallowing custom JS playback bar (keeping `cc_load_policy=0`).
- Upgrade flow: `10s Topic Prediction -> Blind Play 1 -> 30s Ungraded Spoken Gist Retell -> Blind Play 2 -> Implicit Check -> 3–8s Window on Speech Micro-Decoding`.
- Upgrade difficulty pipeline with **SPM (syllables/min) + lexical coverage + syntactic subordination + speaker count + multi-accent rotation** + extracted 3–8s reduction windows.
- **Files:** `src/components/listening/YouTubeClipPlayer.tsx`, `src/components/listening/ListeningStudio.tsx`, `src/services/youtubePipelineService.ts`, `src/domain/cefr.ts`, `supabase/functions/youtube-pipeline/index.ts`, `supabase/functions/_shared/schemas.ts`, `supabase/migrations/20261227000007_sla_upgrades.sql`.

### Rank #4 — Grading Integrity, Plus-Levels, Readiness-Gated Retests, Time-Gated Mistake Memory & 24-Sample Canary
- **Rationale-First JSON order** (`evidenceQuotes -> criterionRationales -> c1Markers -> rubric`) with backward-compatible Zod parsing.
- Expand static rubric anchors & few-shot examples to all **6 bands (`A1–C2`)**.
- Deterministic server guardrails: mid-clause pause recalibration, **Minimum Input Floor** (`< 15s` / `< 40` words on exams), **C1 Ceiling Cap** (cap at `B2` unless `>= 2` verbatim C1 markers), **3-Pass Boundary Averaging** on `EVAL_MODEL` boundary scores (`75–85` / `40–50`).
- Derived **CEFR Plus-Levels** (`A2.1–B2.2`), readiness-gated re-tests (`>= 20` sessions + trailing formative avg `>= 75`), **2 consecutive `< 45` exams** before demotion.
- Time-gated obligatory-context Mistake Memory (`>= 24h -> >= 3d -> >= 10d -> silent +30d/+90d`) with HLR recall `p = 2^(-Δ/h)`.
- Anti-redundancy whitelist for `mirror_task`, `compression_432`, and `mistake_probe`, plus **24-sample Maghrebi CI Canary** (`src/test/maghrebiCanary.test.ts`).
- **Files:** `supabase/functions/_shared/{rubrics,schemas}.ts`, `supabase/functions/grade-attempt/index.ts`, `src/domain/{cefr,examinerGuardrails,types,schemas}.ts`, `src/services/{aiGradingService,adaptiveEngineService}.ts`, `src/components/dashboard/{SkillDashboard,LevelUpBanner}.tsx`, `src/components/weaknesses/WeaknessDrillQueue.tsx`, `src/test/maghrebiCanary.test.ts`, `supabase/migrations/20261227000007_sla_upgrades.sql`.

### Rank #5 — Thinking in English: Trilingual Maghrebi Interference Engine, Latency CV & Adaptive p75 Timers
- **Interleaved Trilingual Interference Bursts (6–8 items, ~90s)** with non-verbal visual spatial/timeline cues, English clause stems, and **Taboo-Word Cognate Bypass** (zero MCQ, zero L1->L2 translation) tagging `darija_l1`, `msa_arabic`, `french_l2`, and `co_interference`.
- **Post-Burst 1-Tap Contrastive Micro-Repair** (never mid-burst), **Latency CV (`SD / Mean`)** direct-access tracking, and **Adaptive p75 Timers** (`8s–22s`, stepping down 10% at `>= 80%` accuracy).
- **Files:** `src/data/trilingualTraps.ts`, `src/domain/thinkingMetrics.ts`, `src/components/practice/TrilingualBurstPanel.tsx`, `src/components/practice/SpeakingThinkingStudio.tsx`, `src/test/thinkingTrilingual.test.tsx`.

---

## Deferred / Skipped Items

- Paid STT provider swap (AssemblyAI / Deepgram / self-hosted CrisperWhisper) — client-side 250ms Web Audio VAD eliminates the timestamp blind spot at `$0` cost while keeping `STT_API_URL`/`STT_MODEL` pluggable.
- Background cron worker for async YouTube pre-ingestion & monthly 5% `FAST` vs `EVAL` live shadow-audit cron — deferred to post-launch ops.
- Destructive Postgres `cefr_level_enum` rewrite to 10-band plus-levels — preserved `000001–000006` enums; plus-levels are derived in `src/domain/cefr.ts`.
- Hardcoding vendor model snapshot IDs — kept configurable via Supabase Secrets (`LLM_EVAL_MODEL`, `LLM_FAST_MODEL`).
- Anti-patterns explicitly excluded: MCQ impulse drills, L1->L2 translation cards, pre-listening vocab lists, "Accept All" diff buttons, XP/streaks.

---

## Verification & Deploy Checklist

- [x] `npm run format:check` (all matched files formatted)
- [x] `npm run typecheck` (0 errors)
- [x] `npm run lint` (0 errors/warnings)
- [x] `npm test` (**18/18 test files, 87/87 tests PASS**, including `maghrebiCanary.test.ts`, `speakingFluency.test.tsx`, `thinkingTrilingual.test.tsx`, `browserHistory.test.tsx`)
- [x] `npm run build` + `securityAudit.test.ts` (**6/6 PASS**, `dist/` secret scan)
- [ ] Push migration `20261227000007_sla_upgrades.sql` to Supabase (`yngvxlssvdlhuwptbngz`) *(awaiting go-ahead)*
- [ ] Redeploy `grade-attempt`, `stt-transcribe`, and `youtube-pipeline` Edge Functions *(awaiting go-ahead)*
- [ ] Run Supabase security advisors (`get_advisors`) *(post-deploy)*
- [x] Leave `feat/sla-upgrades-v1` unmerged to `main` for final user review
