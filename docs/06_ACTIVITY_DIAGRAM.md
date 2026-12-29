# Activity Diagram — Daily Session, SLA Drills & Readiness-Gated Re-test Loop

```plantuml
@startuml CadenceActivityDiagram
start

:Learner opens Cadence PWA\n(History API routing via src/lib/routing.ts);
if (Authenticated in live mode?) then (yes)
  :handle_new_user() trigger ensures\nprofile + 4 A1 skill_levels rows;
endif

if (Placement completed?) then (no)
  :URL-synced 4-Stage Placement Diagnostic\n(/placement?step=speaking|thinking|writing|results);
  :Listening (YouTubeClipPlayer, cc_load_policy=0)\nSpeaking (AudioRecorder, 250ms VAD)\nThinking (timed latency capture)\nWriting (draft sample);
  :grade-attempt [EVAL_MODEL + strict guardrails];
  :commit_placement_results RPC\nReset sessions_since_retest = 0;
endif

:Fetch skill_levels, mistake_patterns & due active_chunks;
if (sessions_since_retest >= retest_threshold (default 20)\nAND trailing_avg_score >= 75?) then (yes)
  :Surface LevelUpBanner for ready skill;
  :Run Level-Up Re-test [EVAL_MODEL\n+ 3-pass boundary averaging on 75-85 / 40-50];
  if (score >= 80 AND all sub-scores >= 70?) then (yes)
    :Promote CEFR +1 tier (cap C2), reset low count;
  elseif (score < 45 on 2 CONSECUTIVE exams?) then (yes)
    :Demote CEFR -1 tier (floor A1);
  else (hold)
    :Keep current CEFR tier\n(record consecutive_low_retests if < 45);
  endif
  :apply_level_up_retest_result RPC\nReset sessions_since_retest = 0;
endif

:AdaptiveEngineService.buildDailySession();
partition "2-Year Anti-Redundancy & Chunk Injection" {
  :Whitelist mirror_task, compression_432, mistake_probe;
  :Inject due active_chunks (3-8 days post-pinning);
  repeat
    :Generate procedural candidate\n(CEFR + interests + active mistakes);
    :Embed candidate -> 384-d vector (embed Edge Fn);
    :check_prompt_redundancy RPC\n(exact item_key + cosine < 0.85);
  repeat while (Duplicate or similarity >= 0.85?) is (yes)
  :Persist accepted items to user_seen_items;
}

fork
  :Listening Studio\n(10s Prediction -> Blind Play 1 -> 30s Gist Retell\n-> Blind Play 2 -> Implicit Check -> 3-8s Micro-Decoding\n+ SPM/coverage verification);
fork again
  :Speaking Studio\n(250ms VAD waveform + Micro-4/3/2 90->60->45s\n+ 2-Stage Shadowing + 45s Corrective Retry);
fork again
  :Thinking Studio\n(Interleaved Trilingual Burst / Taboo Bypass\n+ Latency CV + adaptive p75 timers 8-22s\n+ post-burst contrastive micro-repair);
fork again
  :Writing Studio\n(Tab 1: Top-3 Focused Repair Diff\nTab 2: 3-Tone Upgrades + Pin Chunk 3-8d\n-> Blind Micro-Rewrite Gate -> 60s Spoken Defense);
end fork

:Strict Examiner grades outputs\n(rationale-first JSON, 6-band anchors, server caps);
:Update mistake_patterns\n(time-gated probes 1d/3d/10d/30d/90d + HLR recall p=2^(-Δ/h));
:complete_daily_attempt_and_increment_counter RPC\n(updates numeric_score + trailing_avg_score);
:Render Dashboard CEFR Plus-Levels (A2.1–B2.2) & Weaknesses Queue;

stop
@enduml
```
