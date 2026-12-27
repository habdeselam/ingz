# API Contracts — Strict JSON Schemas (Zod-Matched)

Every external LLM, STT, TTS, and transcript payload MUST be parsed through the matching Zod schema in `src/domain/schemas.ts` before updating state or writing to Postgres.

## 1. Analytic Rubric (Shared Base)

Speaking and Thinking rubrics are **strictly accent-neutral** — accents are never penalized.

```json
{
  "overallScore": 74,
  "assignedCefr": "B2",
  "dimensions": {
    "intelligibility": 82,
    "fluencyAndPacing": 70,
    "naturalPhrasing": 68,
    "lexicalGrammarRange": 76
  },
  "accentNeutralNote": "Scored solely on intelligibility, pacing, phrasing, and range; accent is never penalized.",
  "strengths": ["Clear main argument", "Natural discourse marker usage"],
  "priorityFixes": ["Replace literal French preposition 'depend of' with 'depend on'"]
}
```

## 2. Placement Test Grading (`PlacementResultSchema`, `EVAL_MODEL`)

```json
{
  "overallSummary": "Strong reading/writing logic with moderate spontaneous pause drag.",
  "skills": {
    "listening": { "cefrLevel": "B2", "numericScore": 72, "confidence": 0.84, "rationale": "Caught implicit tone shifts at 158 WPM." },
    "speaking": { "cefrLevel": "B1", "numericScore": 61, "confidence": 0.81, "rationale": "Intelligible speech with frequent mid-clause pauses." },
    "thinking": { "cefrLevel": "B1", "numericScore": 58, "confidence": 0.79, "rationale": "3.1s average latency suggests L1 translation drag." },
    "writing": { "cefrLevel": "B2", "numericScore": 76, "confidence": 0.88, "rationale": "Coherent structure; minor French/Arabic article transfers." }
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

## 3. Speaking / Thinking Attempt Grading (`AttemptGradingResultSchema`, `FAST_MODEL` or `EVAL_MODEL` on retest)

```json
{
  "rubric": {
    "overallScore": 71,
    "assignedCefr": "B2",
    "dimensions": {
      "intelligibility": 85,
      "fluencyAndPacing": 66,
      "naturalPhrasing": 64,
      "lexicalGrammarRange": 69
    },
    "accentNeutralNote": "Accent is not penalized.",
    "strengths": ["Message is immediately clear"],
    "priorityFixes": ["Cut hesitation clusters before key verbs"]
  },
  "nativeRewrite": "I'd push the launch back a week so we can fix the checkout bug properly instead of shipping something half-baked.",
  "highlightedSpans": [
    { "phrase": "do a delay", "reason": "Collocation error — native speakers say 'push back' or 'delay'.", "l1Transfer": "french" }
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

```json
{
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
      "summary": "Warmer, relaxed phrasing with contractions."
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
  "detectedMistakes": []
}
```

## 5. YouTube Dual Difficulty Verification & Implicit Questions (`ListeningQuestionsSchema`)

```json
{
  "difficultyVerification": {
    "wpm": 162,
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
