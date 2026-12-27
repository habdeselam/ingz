# Activity Diagram — Daily Session & Periodic Level-Up Re-test Loop

```plantuml
@startuml CadenceActivityDiagram
start

:Learner opens Cadence PWA;
if (Placement completed?) then (no)
  :Start 4-Skill Placement Diagnostic;
  :Listening (45-90s clip, hidden subs)\nSpeaking (timed output)\nThinking (latency countdown)\nWriting (draft sample);
  :AIGradingService.gradePlacement()\n[EVAL_MODEL + Zod validation + retry];
  :ACID commit to skill_levels\nReset sessions_since_retest = 0;
else (yes)
endif

:Fetch skill_levels & active mistake_patterns;
if (Any skill sessions_since_retest >= retest_threshold (10-15)?) then (yes)
  :Surface LevelUpBanner for due skill;
  :Run Level-Up Re-test [EVAL_MODEL];
  if (score >= 80 AND all sub-scores >= 70?) then (yes)
    :Promote CEFR +1 tier (cap C2);
  elseif (score < 45?) then (yes)
    :Demote CEFR -1 tier (floor A1);
  else (hold)
    :Keep current CEFR tier;
  endif
  :Reset sessions_since_retest = 0 atomically;
endif

:AdaptiveEngineService.buildDailySession();
partition "2-Year Anti-Redundancy Loop" {
  repeat
    :Generate procedural candidate\n(CEFR + interests + active mistakes + angle/constraint);
    :Embed candidate -> 384-d vector;
    :Check user_seen_items exact item_key\nAND cosine similarity < 0.85;
  repeat while (Duplicate or similarity >= 0.85?) is (yes)
  :Persist accepted items to user_seen_items;
}

fork
  :Listening Studio\n(Real YouTube 45-90s, cc_load_policy=0,\nWPM + slang verified, implicit Qs + summary);
fork again
  :Speaking / Thinking Studio\n(Recorder, fillers & >=700ms pauses,\nresponse_latency_ms, accent-neutral grade,\ncached TTS rewrite shadowing);
fork again
  :Writing Studio\n(Raw draft, LCS diff, 3 tone toggles,\nFrench/Arabic/Darja transfer flags);
end fork

:AIGradingService grades outputs [FAST_MODEL];
:Update mistake_patterns\n(recurrence -> active; clean streak >=2 -> improving; >=4 -> resolved);
:Increment sessions_since_retest atomically;
:Update Dashboard CEFR & mastery view;

stop
@enduml
```
