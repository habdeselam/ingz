# API Contracts — Strict JSON Schemas & Edge Function Contracts

Every external LLM, STT, TTS, embedding, and transcript payload MUST pass strict Zod validation in `src/domain/schemas.ts` and `supabase/functions/_shared/schemas.ts` before mutating state or persisting to Postgres.

## 1. Analytic Rubric & Strict IELTS/Cambridge Examiner Rules

Speaking and Thinking rubrics are **strictly accent-neutral** — accents are never penalized. Server-side guardrails in `supabase/functions/_shared/rubrics.ts` enforce:
- **Rationale-first JSON order:** `evidenceQuotes` → `criterionRationales` → `c1Markers` → `rubric` (optional on legacy payloads, emitted on `attempt` / `daily_drill`).
- **Anti-sycophancy:** Flattering filler ("excellent", "great job", "impressive", "well done", etc.) is scrubbed for `A1`–`B2`.
- **6-band anchors (`A1`–`C2`):** Score bands `0–29` (`A1`), `30–47` (`A2`), `48–63` (`B1`), `64–77` (`B2`), `78–89` (`C1`), `90–100` (`C2`).
- **Hard score caps:**
  - Speaking/Thinking `< 15` words → capped at `A2` (`<= 47`).
  - High-stakes `level_up_test` `< 15s` or `< 40` words → flagged with `unscorableReason`, capped at `B1` (`<= 55`).
  - Basic/repetitive vocabulary or L1 calques → capped at `B1` (`<= 60`).
  - `C1`/`C2` requires `>= 2` verbatim C1 markers in `c1Markers` (or transcript signals) — otherwise capped at `B2` (`<= 77`).
  - Mid-clause silent pauses (`>= 250ms`) cap `fluencyAndPacing` (`>= 2` → `<= 56`, `>= 4` → `<= 44`); raw fillers and end-clause planning pauses are **not** linearly penalized.
  - **3-pass boundary averaging** runs on `EVAL_MODEL` `attempt`/`daily_drill` scores inside `75–85` or `40–50`.
- **Mandatory `issues` & rewrite:** Non-empty for all `A1`–`B2` outputs even when grammar has 0 errors. Issue tags: `style | lexical_range | naturalness | l1_transfer | filler_hesitation | grammar`.

```json
{
  "overallScore": 54,
  "assignedCefr": "B1",
  "dimensions": {
    "intelligibility": 78,
    "fluencyAndPacing": 56,
    "naturalPhrasing": 44,
    "lexicalGrammarRange": 38
  },
  "accentNeutralNote": "Scored solely on word choice, coherence, pacing, and structural range; accent is never penalized.",
  "strengths": ["Message is easy to follow from start to finish."],
  "priorityFixes": ["Fix 'depends of' -> 'depends on'.", "Replace repeated 'very good' with precise adjectives."]
}
```

## 2. Placement Test Grading (`PlacementResultSchema`, `EVAL_MODEL`)

```json
{
  "overallSummary": "Clear written logic with moderate mid-clause pause drag on spontaneous speech.",
  "skills": {
    "listening": { "cefrLevel": "B2", "numericScore": 72, "confidence": 0.84, "rationale": "Caught implicit tone shifts at 158 WPM." },
    "speaking": { "cefrLevel": "B1", "numericScore": 58, "confidence": 0.81, "rationale": "Intelligible speech with mid-clause pauses >= 250ms." },
    "thinking": { "cefrLevel": "B1", "numericScore": 56, "confidence": 0.79, "rationale": "3.1s average latency suggests L1 translation drag." },
    "writing": { "cefrLevel": "B2", "numericScore": 74, "confidence": 0.88, "rationale": "Coherent structure; minor French/Arabic article transfers." }
  },
  "detectedMistakes": [
    {
      "patternCode": "prep_depend_of",
      "skill": "writing",
      "category": "preposition_transfer",
      "label": "Using 'depend of' instead of 'depend on'",
      "l1Transfer": "french",
      "badExample": "It depends of the timeline.",
      "goodExample": "It depends on the timeline.",
      "explanation": "Direct transfer from French 'dépendre de'. English requires 'depend on'."
    }
  ]
}
```

## 3. Speaking / Thinking Attempt Grading (`AttemptGradingResultSchema`)

Uses `FAST_MODEL` on daily drills and `EVAL_MODEL` on `placement` / `level_up_test`. `nativeRewrite` and `naturalRewrite` are alias-normalized server-side before Zod validation. Client-side `fluencyMetrics` is computed via `computeFluencyMetrics()`.

```json
{
  "evidenceQuotes": ["depends of how we cut scope"],
  "criterionRationales": {
    "lexical": "Relies on generic adjectives; limited collocations.",
    "fluency": "2 mid-clause pauses >= 250ms interrupt clause flow.",
    "naturalness": "French preposition transfer detected.",
    "grammar": "Mostly compound clauses without subordination."
  },
  "c1Markers": [],
  "unscorableReason": null,
  "fluencyMetrics": {
    "speechRateSpm": 168,
    "articulationRateSpm": 204,
    "meanLengthOfRun": 8.2,
    "phonationTimeRatio": 0.82,
    "midClausePauseCount": 2,
    "endClausePauseCount": 1,
    "midClausePauseRatePerMin": 4.0,
    "fillerRatePerMin": 2.0
  },
  "rubric": {
    "overallScore": 58,
    "assignedCefr": "B1",
    "dimensions": {
      "intelligibility": 82,
      "fluencyAndPacing": 56,
      "naturalPhrasing": 48,
      "lexicalGrammarRange": 46
    },
    "accentNeutralNote": "Accent is not penalized.",
    "strengths": ["Clear main argument"],
    "priorityFixes": ["Replace 'depends of' with 'depends on'"]
  },
  "nativeRewrite": "I'd push the launch back a week so we can fix the checkout bug properly instead of shipping something half-baked.",
  "naturalRewrite": "I'd push the launch back a week so we can fix the checkout bug properly instead of shipping something half-baked.",
  "issues": [
    {
      "quote": "depends of",
      "tag": "l1_transfer",
      "rewrite": "depends on",
      "explanation": "Direct transfer from French 'dépendre de'; pair 'depend' with 'on'.",
      "l1Transfer": "french"
    }
  ],
  "highlightedSpans": [
    { "phrase": "do a delay", "reason": "Collocation error — native speakers say 'push back' or 'delay'.", "l1Transfer": "arabic" }
  ],
  "latencyAssessment": {
    "band": "translation_drag",
    "label": "Slight translation drag (2.4s)",
    "coachingTip": "Start with a short anchor phrase within 1.5s to bypass L1 translation."
  },
  "detectedMistakes": []
}
```

## 4. Writing Diff & 3-Tone Grading (`WritingGradingResultSchema`, `FAST_MODEL`)

Client enriches `tones.*.suggestedChunk` (for 3–8 day `active_chunks` pinning) and `focusedRepairs` (capped at top 3 fixes with `feedbackMode: "direct" | "indirect"`).

```json
{
  "evidenceQuotes": ["since three years"],
  "criterionRationales": { "lexical": "Adequate everyday vocabulary." },
  "c1Markers": [],
  "unscorableReason": null,
  "rubric": {
    "overallScore": 69,
    "assignedCefr": "B2",
    "dimensions": {
      "intelligibility": 84,
      "fluencyAndPacing": 68,
      "naturalPhrasing": 60,
      "lexicalGrammarRange": 64
    },
    "accentNeutralNote": "Written clarity and natural register only.",
    "strengths": ["Direct point in opening sentence"],
    "priorityFixes": ["Swap literal L1 phrasing for natural collocations"]
  },
  "tones": {
    "conversational": {
      "rewrite": "Hey, I've been working here for three years, and whether we ship depends on the team.",
      "summary": "Warmer, relaxed phrasing with contractions.",
      "suggestedChunk": "depends on the team"
    },
    "concise": {
      "rewrite": "After three years here, shipping depends on the team.",
      "summary": "Removes filler for faster scanning."
    },
    "professional": {
      "rewrite": "Having worked here for three years, I believe the release timeline depends on the team.",
      "summary": "Polished executive tone without stiffness."
    }
  },
  "explanations": [
    {
      "original": "since three years",
      "revised": "for three years",
      "why": "Use 'for' with a duration of time; 'since' marks a starting point.",
      "l1Transfer": "french"
    }
  ],
  "focusedRepairs": [
    {
      "original": "since three years",
      "revised": "for three years",
      "why": "Use 'for' with durations; 'since' marks a starting point.",
      "l1Transfer": "french",
      "feedbackMode": "direct"
    }
  ],
  "issues": [],
  "detectedMistakes": []
}
```

## 5. YouTube Difficulty Verification & Implicit Questions (`ListeningQuestionsResponseSchema`)

`spm`, `lexicalCoverage`, `speakerCount`, and `reductionWindows` (3–8s micro-decoding windows) are computed deterministically and stored on `listening_clips`.

```json
{
  "difficultyVerification": {
    "wpm": 162,
    "spm": 228,
    "lexicalCoverage": 0.94,
    "speakerCount": 1,
    "slangDensityScore": 0.42,
    "idiomCount": 4,
    "idiomsFound": ["cut corners", "call it a day", "on the fence", "bite the bullet"],
    "verifiedCefr": "C1",
    "rationale": "Moderate-fast 162 WPM combined with dense idiomatic phrasing bumps difficulty to C1."
  },
  "questions": [
    {
      "id": "q1",
      "type": "implicit_inference",
      "prompt": "Why does the speaker pause before calling the redesign a success?",
      "options": [
        "Users still struggled with onboarding despite higher clicks.",
        "The team ran out of budget before launching.",
        "No metrics were tracked at all.",
        "The CEO disliked the logo colors."
      ],
      "correctIndex": 0,
      "explanation": "The speaker implies raw click lift masked deeper friction in onboarding."
    }
  ],
  "summaryPrompt": "In 2–3 sentences, explain the hidden trade-off the speaker points out."
}
```

## 6. Daily Session Plan (`DailySessionPlanSchema`)

```json
{
  "sessionId": "uuid",
  "userId": "uuid",
  "generatedAt": "2026-12-27T09:00:00.000Z",
  "dueRetestSkills": ["speaking"],
  "targetedMistakeCodes": ["prep_depend_of", "missing_article_a"],
  "items": [
    {
      "skill": "listening",
      "itemKind": "clip",
      "itemKey": "clip:youtube_id:18-76",
      "title": "Why simplicity fails in real products",
      "promptText": "Listen with subtitles off, then answer the implicit questions and summarize.",
      "targetCefr": "B2",
      "topicTags": ["design", "product"],
      "targetedMistakes": [],
      "clipId": "uuid"
    }
  ]
}
```

## 7. Supabase Edge Function HTTP Contracts (`verify_jwt: true`)

All 5 endpoints accept `POST` only (plus `OPTIONS` CORS preflight), enforce `ALLOWED_ORIGINS` allow-list, require valid `Authorization: Bearer <JWT>` verified via `supabase.auth.getUser(token)`, enforce byte-limited JSON parsing (`_shared/http.ts`), and validate request bodies with `.strict()` Zod schemas (`_shared/schemas.ts`).

| Function | Max Body | Request Shape | Key Response Fields | Notes |
|---|---|---|---|---|
| `grade-attempt` | `64 KB` | `{ task, sessionType?, systemPrompt, userPrompt, repairAttempt? }` | `{ content, modelUsed, tier }` | Server-side `FAST_MODEL`/`EVAL_MODEL` routing (rejects client `model`), strict examiner prompt + 6-band anchors, 1× schema repair retry, deterministic guardrails, 3-pass boundary averaging (`75–85` / `40–50`). |
| `embed` | `32 KB` | `{ text }` | `{ embedding: number[384] }` | Falls back to `LLM_API_KEY` if `EMBEDDING_API_KEY` unset; omits `dimensions` for Gemini OpenAI-compat URLs and L2-normalizes to 384-d. |
| `stt-transcribe` | `64 KB` | `{ audio_path, language?: "en" }` | `{ transcriptText, words, filler_count, pause_events }` | Enforces `audio_path` prefix `${user.id}/` (no `..`), downloads from private `recordings` bucket (10 MB max), extracts fillers and **`>= 250ms`** pauses classified as `mid_clause` or `end_clause` (`source: "asr"`). |
| `tts-synthesize` | `16 KB` | `{ text, voice?: "alloy" }` | `{ cacheHash, storagePath, audioUrl, cache_hit, durationMs }` | SHA-256 cache-first lookup in `tts_audio_cache` + `tts-cache` bucket via `_shared/admin.ts`; 3600s signed URL; returns HTTP `503` when `TTS_API_KEY` is unset (client falls back to `window.speechSynthesis`). |
| `youtube-pipeline` | `32 KB` | `{ channel_ids?, interest?, target_cefr?, video_id?, max_candidates? }` | `{ clip, questionSet, videoId, title, startSec, endSec, durationSec, wpm, transcriptText, segments, difficultyVerification, questions, summaryPrompt, modelUsed }` | Metadata-only YouTube search (never `captions.download`) + pluggable transcript provider (Supadata `x-api-key` or generic Bearer) + 45–90s slicer + `spm`/`lexicalCoverage`/`reductionWindows` + `FAST_MODEL` dual difficulty & Q upsert via `_shared/admin.ts`. |
