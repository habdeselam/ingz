# Use Case Diagram — Cadence

```plantuml
@startuml CadenceUseCaseDiagram
left to right direction
skinparam packageStyle rectangle

actor "Learner" as Learner
actor "AI Grading Engine\n(FAST / EVAL Models)" as AI
actor "YouTube & Transcript\nPipeline" as YT
actor "Supabase Auth / DB\n(Postgres + pgvector)" as DB

rectangle "Cadence — AI English Output Coach" {
  usecase "Sign in / Offline Demo Mode" as UC_Auth
  usecase "Complete 4-Skill Placement Test" as UC_Placement
  usecase "View Independent CEFR Dashboard" as UC_Dash
  usecase "Run Daily Adaptive Session" as UC_Daily
  usecase "Watch 45-90s Clip (Subtitles Hidden)\n& Answer Implicit Questions" as UC_Listen
  usecase "Record Spoken Summary or\nFree Speech Output" as UC_Speak
  usecase "Shadow Natural Native Rewrite\n(Cached TTS 0.85x / 1.0x)" as UC_Shadow
  usecase "Complete Timed Anti-Translation\nThinking Drill" as UC_Think
  usecase "Edit Draft & Toggle 3 Tones\nwith Inline Diff & L1 Flags" as UC_Write
  usecase "Drill Recurring Mistakes\n(Active / Improving / Resolved)" as UC_Weak
  usecase "Take Periodic Level-Up Re-test\n(Every 10-15 Sessions)" as UC_Retest
  usecase "Verify Clip Difficulty\n(WPM + Slang/Idiom Density)" as UC_VerifyClip
  usecase "Check 2-Year Anti-Redundancy\n(Seen Keys + Cosine < 0.85)" as UC_AntiRed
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

UC_Placement ..> AI : <<uses EVAL_MODEL>>
UC_Retest ..> AI : <<uses EVAL_MODEL>>
UC_Daily ..> UC_AntiRed : <<include>>
UC_Listen ..> UC_VerifyClip : <<include>>
UC_Listen ..> YT : <<transcript API / no captions.download>>
UC_Speak ..> AI : <<accent-neutral FAST_MODEL>>
UC_Think ..> AI : <<FAST_MODEL + latency check>>
UC_Write ..> AI : <<FAST_MODEL + 3-tone diff>>
UC_Weak ..> DB : <<mistake_patterns RLS>>
UC_AntiRed ..> DB : <<user_seen_items pgvector>>
UC_Auth ..> DB : <<Auth + Profiles>>
UC_Placement ..> DB : <<ACID skill_levels RPC>>
UC_Retest ..> DB : <<reset counter RPC>>
@enduml
```

## Actor Descriptions

- **Learner:** Uses Cadence on iPhone 12 (mobile-first PWA) or desktop web to build active output across Listening, Speaking, Thinking, and Writing.
- **AI Grading Engine:** Dual-tier LLM orchestrator (`FAST_MODEL` for daily drills, diffs, and procedural prompts; `EVAL_MODEL` for placement and periodic level-up exams) enforcing strict Zod-validated JSON schemas and accent-neutral speaking rubrics.
- **YouTube & Transcript Pipeline:** Curates real human YouTube clips sliced strictly to 45–90s using `youtube-transcript-api` (local/MVP) or a pluggable third-party transcript API (production) — never YouTube Data API v3 `captions.download`.
- **Supabase Auth / DB:** Enforces tenant isolation via strict Row-Level Security (`(select auth.uid())`), stores `skill_levels`, `mistake_patterns`, `user_seen_items` (`vector(384)` HNSW index), cached questions, and cached TTS audio hashes.
