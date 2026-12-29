# Use Case Diagram — Cadence

```plantuml
@startuml CadenceUseCaseDiagram
left to right direction
skinparam packageStyle rectangle

actor "Learner" as Learner
actor "Strict CEFR Examiner\n(FAST / EVAL Models)" as AI
actor "YouTube & Transcript\nPipeline" as YT
actor "Supabase Auth / DB /\n5 Edge Functions" as DB

rectangle "Cadence — AI English Output Coach (v5.1 + SLA v1)" {
  usecase "Sign in / Sign up / Magic Link\n(or Offline Demo Mode)" as UC_Auth
  usecase "Complete URL-Synced 4-Stage\nPlacement Test (/placement?step=...)" as UC_Placement
  usecase "View Independent CEFR & Plus-Level\nDashboard (A2.1–B2.2)" as UC_Dash
  usecase "Run Daily Adaptive Session\n(+ Active Chunks 3–8d Reuse)" as UC_Daily
  usecase "Listening 6-Step Sandwich Flow\n(Hidden Subs + 3–8s Micro-Decoding)" as UC_Listen
  usecase "Speaking: 250ms VAD, Micro-4/3/2\n& 45s Corrective Retry" as UC_Speak
  usecase "2-Stage Shadowing Ladder\n(Sync 0.85x→1.0x, Blind 1.0x)" as UC_Shadow
  usecase "Thinking: Trilingual Burst &\nTaboo Bypass (CV + p75 Timers)" as UC_Think
  usecase "Writing: 3-Fix Diff, Blind Rewrite Gate\n& Pin Chunk (3–8d Reuse)" as UC_Write
  usecase "Drill Time-Gated Mistake Memory\n(HLR Recall 1d/3d/10d/30d/90d)" as UC_Weak
  usecase "Take Readiness-Gated Level-Up Re-test\n(>=20 sessions & avg >=75)" as UC_Retest
  usecase "Verify Clip Difficulty\n(WPM, SPM, Coverage, Slang)" as UC_VerifyClip
  usecase "Check 2-Year Anti-Redundancy\n(Seen Keys + Cosine < 0.85 + Whitelist)" as UC_AntiRed
}

Learner --> UC_Auth
Learner --> UC_Placement
Learner --> UC_Dash
Learner --> UC_Daily
Learner --> UC_Listen
Learner --> UC_Speak
Learner --> UC_Shadow
Learner --> UC_Think
Learner --> UC_Write
Learner --> UC_Weak
Learner --> UC_Retest

UC_Auth ..> DB : <<handle_new_user() A1 bootstrap>>
UC_Placement ..> AI : <<EVAL_MODEL + guardrails>>
UC_Placement ..> DB : <<commit_placement_results RPC>>
UC_Retest ..> AI : <<EVAL_MODEL + 3-pass boundary avg>>
UC_Retest ..> DB : <<apply_level_up_retest_result RPC>>
UC_Daily ..> UC_AntiRed : <<include>>
UC_Listen ..> UC_VerifyClip : <<include>>
UC_Listen ..> YT : <<youtube-pipeline / no captions.download>>
UC_Speak ..> AI : <<accent-neutral grade-attempt>>
UC_Speak ..> DB : <<stt-transcribe 250ms + recordings>>
UC_Shadow ..> DB : <<tts-synthesize SHA-256 cache>>
UC_Think ..> AI : <<grade-attempt + latency CV>>
UC_Write ..> AI : <<grade-attempt + 3-tone diff>>
UC_Weak ..> DB : <<mistake_patterns + active_chunks RLS>>
UC_AntiRed ..> DB : <<embed 384-d + check_prompt_redundancy>>
@enduml
```

## Actor Descriptions

- **Learner:** Uses Cadence on iPhone 12 (mobile-first PWA, floating slate bottom dock) or desktop web (floating glass pill top bar, Browser History API routes) to build active output across Listening, Speaking, Thinking, and Writing.
- **Strict CEFR Examiner:** Dual-tier LLM orchestrator inside `grade-attempt` (`FAST_MODEL` for daily drills, diffs, and clip checks; `EVAL_MODEL` for placement and readiness-gated level-up exams with 3-pass boundary averaging). Enforces rationale-first JSON, 6-band anchors (`A1`–`C2`), anti-sycophancy, deterministic score caps, and accent neutrality.
- **YouTube & Transcript Pipeline:** Curates real human YouTube clips (45–90s) via `youtube-pipeline`, computing `wpm`, `spm`, `lexical_coverage`, syntactic subordination, `speaker_count`, `slang_density_score`, `idiom_count`, and 3–8s `reduction_windows` using `youtube-transcript-api` (local/MVP) or pluggable third-party transcript APIs (Supadata `x-api-key` or generic Bearer) — never `captions.download`.
- **Supabase Auth / DB / 5 Edge Functions:** Enforces RLS on all 11 `public` tables, provisions new accounts via `handle_new_user()`, runs `SECURITY INVOKER` ACID/pgvector RPCs, and serves `grade-attempt`, `embed`, `stt-transcribe` (`>= 250ms` pauses), `tts-synthesize`, and `youtube-pipeline`.
