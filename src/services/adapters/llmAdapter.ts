import { getClientEnv } from '../../config/env';
import type { ModelTier } from '../../config/models';
import { scoreToCefr } from '../../domain/cefr';
import { analyzeTextWeaknesses, capCefr } from '../../domain/examinerGuardrails';
import type { CefrLevel, DetectedMistake, L1Transfer, SessionType } from '../../domain/types';
import { getSupabaseClient } from '../../lib/supabase';

export type LLMTask =
  | 'placement'
  | 'attempt'
  | 'writing'
  | 'listening_verify'
  | 'listening_questions'
  | 'speaking_prompt';

export interface LLMJsonRequest {
  tier: ModelTier;
  task: LLMTask;
  sessionType?: SessionType;
  systemPrompt: string;
  userPrompt: string;
  repairAttempt?: number;
}

export interface LLMJsonResponse {
  rawJson: string;
  modelUsed: string;
}

export interface LLMAdapter {
  completeJson(request: LLMJsonRequest): Promise<LLMJsonResponse>;
}

/**
 * Production adapter calling the Supabase Edge Function `grade-attempt`.
 * Zero provider API keys ever exist in the client bundle.
 */
export class EdgeFunctionLLMAdapter implements LLMAdapter {
  public async completeJson(request: LLMJsonRequest): Promise<LLMJsonResponse> {
    const env = getClientEnv();
    const supabase = getSupabaseClient();
    if (!supabase || !env.edgeFunctionBaseUrl) {
      throw new Error('Live Edge Function endpoint is not configured.');
    }
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      throw new Error('Authenticated session required for Edge Function calls.');
    }

    const res = await fetch(`${env.edgeFunctionBaseUrl}/grade-attempt`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env.supabasePublishableKey,
        'Content-Type': 'application/json',
      },
      // Do NOT send client-selected model/tier — Edge Function derives tier server-side.
      body: JSON.stringify({
        task: request.task,
        sessionType: request.sessionType,
        systemPrompt: request.systemPrompt,
        userPrompt: request.userPrompt,
        repairAttempt: request.repairAttempt,
      }),
    });

    if (!res.ok) {
      throw new Error(`Edge grading endpoint failed with HTTP ${res.status}`);
    }

    const payload = (await res.json()) as { content: string; modelUsed: string };
    return {
      rawJson: payload.content,
      modelUsed: payload.modelUsed,
    };
  }
}

export function detectL1TransfersInText(text: string): {
  mistakes: DetectedMistake[];
  explanations: Array<{ original: string; revised: string; why: string; l1Transfer: L1Transfer }>;
  rewritten: string;
} {
  const rules: Array<{
    regex: RegExp;
    code: string;
    category: string;
    label: string;
    l1: L1Transfer;
    bad: string;
    good: string;
    why: string;
  }> = [
    {
      regex: /\bdepends? of\b/gi,
      code: 'prep_depend_of',
      category: 'preposition_transfer',
      label: "Preposition 'depend of' instead of 'depend on'",
      l1: 'french',
      bad: 'depends of',
      good: 'depends on',
      why: "Direct transfer from French 'dépendre de'. English always uses 'depend on'.",
    },
    {
      regex: /\bsince (\d+|one|two|three|four|five|several|many) (years?|months?|weeks?|days?)\b/gi,
      code: 'tense_since_duration',
      category: 'duration_transfer',
      label: "Using 'since' with a duration instead of 'for'",
      l1: 'french',
      bad: 'since three years',
      good: 'for three years',
      why: "Transfers from French 'depuis'. Use 'for' with durations and 'since' with starting points.",
    },
    {
      regex: /\bmake a photo\b/gi,
      code: 'colloc_make_photo',
      category: 'collocation_transfer',
      label: "Using 'make a photo' instead of 'take a photo'",
      l1: 'french',
      bad: 'make a photo',
      good: 'take a photo',
      why: "Literal translation of French 'prendre/faire une photo'. English collocates 'take a photo'.",
    },
    {
      regex: /\bdo a delay\b/gi,
      code: 'colloc_do_delay',
      category: 'collocation_transfer',
      label: "Using 'do a delay' instead of 'push back / delay'",
      l1: 'arabic',
      bad: 'do a delay',
      good: 'delay',
      why: "Direct verb-noun calque from Arabic/Darja. Use 'delay' or 'push back' directly.",
    },
    {
      regex: /\bopen the light\b/gi,
      code: 'verb_open_light',
      category: 'verb_transfer',
      label: "Using 'open the light' instead of 'turn on the light'",
      l1: 'arabic',
      bad: 'open the light',
      good: 'turn on the light',
      why: "Direct translation from Arabic/Darja 'fatah / che3el'. English uses 'turn on' for electronics.",
    },
    {
      regex: /\bi am agree\b/gi,
      code: 'verb_am_agree',
      category: 'copula_transfer',
      label: "Using 'I am agree' instead of 'I agree'",
      l1: 'french',
      bad: 'I am agree',
      good: 'I agree',
      why: "Transfers from 'je suis d'accord'. 'Agree' is already a verb in English, not an adjective.",
    },
    {
      regex: /\binformations\b/gi,
      code: 'uncount_informations',
      category: 'uncountable_noun',
      label: "Pluralizing uncountable 'informations'",
      l1: 'french',
      bad: 'informations',
      good: 'information',
      why: "'Information' is uncountable in English — never add a plural -s.",
    },
    {
      regex: /\bexplain me\b/gi,
      code: 'prep_explain_me',
      category: 'preposition_omission',
      label: "Missing 'to' in 'explain me'",
      l1: 'darja',
      bad: 'explain me',
      good: 'explain to me',
      why: "Transfers from Arabic/Darja indirect pronoun phrasing. English requires 'explain it to me'.",
    },
  ];

  const mistakes: DetectedMistake[] = [];
  const explanations: Array<{
    original: string;
    revised: string;
    why: string;
    l1Transfer: L1Transfer;
  }> = [];
  let rewritten = text;

  for (const rule of rules) {
    const match = text.match(rule.regex);
    if (match) {
      const original = match[0];
      const replacement =
        rule.code === 'tense_since_duration' ? original.replace(/^since/i, 'for') : rule.good;

      mistakes.push({
        patternCode: rule.code,
        skill: 'writing',
        category: rule.category,
        label: rule.label,
        l1Transfer: rule.l1,
        badExample: original,
        goodExample: replacement,
        explanation: rule.why,
      });

      explanations.push({
        original,
        revised: replacement,
        why: rule.why,
        l1Transfer: rule.l1,
      });

      rewritten = rewritten.replace(rule.regex, replacement);
    }
  }

  return { mistakes, explanations, rewritten };
}

function estimateStrictTextScore(text: string, penaltyCount = 0): number {
  const analysis = analyzeTextWeaknesses(text);
  let score = 38;
  score += Math.min(26, analysis.wordCount * 0.72);
  score += analysis.uniqueRatio * 12;
  if (analysis.hasComplexStructure) score += 10;
  score -= penaltyCount * 6;
  score -= analysis.basicMatchCount * 4;
  if (analysis.isBasicRepetitive) {
    score = Math.min(score, 58);
  }
  return Math.max(25, Math.min(88, Math.round(score)));
}

/**
 * Deterministic offline mock adapter calibrated as a strict IELTS / Cambridge CEFR examiner,
 * supporting scripted responses to verify Zod retry, guardrails, and fallback behavior.
 */
export class MockLLMAdapter implements LLMAdapter {
  public callHistory: LLMJsonRequest[] = [];
  private scriptedResponses: string[];

  constructor(scriptedResponses: string[] = []) {
    this.scriptedResponses = [...scriptedResponses];
  }

  public async completeJson(request: LLMJsonRequest): Promise<LLMJsonResponse> {
    this.callHistory.push(request);
    const modelUsed = request.tier === 'EVAL_MODEL' ? 'mock-eval-model' : 'mock-fast-model';

    if (this.scriptedResponses.length > 0) {
      return { rawJson: this.scriptedResponses.shift()!, modelUsed };
    }

    if (request.task === 'placement') {
      const payload = JSON.parse(request.userPrompt) as {
        listeningScore: number;
        speakingTranscript: string;
        speakingTelemetry?: { fillerCount?: number; pauseCount?: number };
        thinkingAnswers: Array<{ text: string; latencyMs: number }>;
        writingDraft: string;
      };

      const listeningScore = Math.max(20, Math.min(90, Math.round(payload.listeningScore)));
      const speakingHits = detectL1TransfersInText(payload.speakingTranscript);
      const speakingAnalysis = analyzeTextWeaknesses(payload.speakingTranscript);
      let speakingScore = estimateStrictTextScore(
        payload.speakingTranscript,
        speakingHits.mistakes.length,
      );
      if (speakingAnalysis.wordCount < 15) {
        speakingScore = Math.min(speakingScore, 44);
      }
      if (
        (payload.speakingTelemetry?.fillerCount ?? 0) >= 4 ||
        (payload.speakingTelemetry?.pauseCount ?? 0) >= 3
      ) {
        speakingScore = Math.min(speakingScore, 54);
      }

      const avgLatency =
        payload.thinkingAnswers.length > 0
          ? payload.thinkingAnswers.reduce((sum, item) => sum + item.latencyMs, 0) /
            payload.thinkingAnswers.length
          : 2500;
      const combinedThinking = payload.thinkingAnswers.map((a) => a.text).join(' ');
      const latencyPenalty = avgLatency > 3500 ? 14 : avgLatency > 2000 ? 6 : 0;
      const thinkingScore = Math.max(
        22,
        Math.min(88, estimateStrictTextScore(combinedThinking, 0) - latencyPenalty),
      );
      const writingHits = detectL1TransfersInText(payload.writingDraft);
      const writingScore = estimateStrictTextScore(
        payload.writingDraft,
        writingHits.mistakes.length,
      );

      return {
        modelUsed,
        rawJson: JSON.stringify({
          overallSummary:
            'Independent CEFR baseline graded strictly across comprehension, lexical precision, pacing, and written register.',
          skills: {
            listening: {
              cefrLevel: scoreToCefr(listeningScore),
              numericScore: listeningScore,
              confidence: 0.84,
              rationale: `Evaluated implicit inference and summary clarity (${listeningScore}/100).`,
            },
            speaking: {
              cefrLevel: scoreToCefr(speakingScore),
              numericScore: speakingScore,
              confidence: 0.81,
              rationale:
                speakingAnalysis.wordCount < 15
                  ? 'Response under 15 words capped at A2. Accent is never penalized.'
                  : 'Strict accent-neutral evaluation across lexical range, pacing, and phrasing.',
            },
            thinking: {
              cefrLevel: scoreToCefr(thinkingScore),
              numericScore: thinkingScore,
              confidence: 0.78,
              rationale: `Average response latency ${(avgLatency / 1000).toFixed(1)}s under countdown pressure.`,
            },
            writing: {
              cefrLevel: scoreToCefr(writingScore),
              numericScore: writingScore,
              confidence: 0.86,
              rationale:
                writingHits.mistakes.length > 0
                  ? `Detected ${writingHits.mistakes.length} L1 transfer pattern(s) to target in daily drills.`
                  : 'Scored on lexical range, clause variety, and natural register.',
            },
          },
          detectedMistakes: [
            ...speakingHits.mistakes.map((m) => ({ ...m, skill: 'speaking' as const })),
            ...writingHits.mistakes,
          ],
        }),
      };
    }

    if (request.task === 'attempt') {
      const payload = JSON.parse(request.userPrompt) as {
        skill: 'speaking' | 'thinking' | 'listening';
        transcript: string;
        fillerCount: number;
        pauseCount: number;
        responseLatencyMs: number | null;
      };
      const transfer = detectL1TransfersInText(payload.transcript);
      const analysis = analyzeTextWeaknesses(payload.transcript);

      let baseScore = estimateStrictTextScore(
        payload.transcript,
        transfer.mistakes.length + Math.min(3, Math.floor(payload.fillerCount / 2)),
      );
      if (
        (payload.skill === 'speaking' || payload.skill === 'thinking') &&
        analysis.wordCount < 15
      ) {
        baseScore = Math.min(baseScore, 44);
      }

      const intelligibility = Math.min(90, baseScore + 14);
      let fluency = Math.max(
        28,
        baseScore - Math.min(24, payload.fillerCount * 3 + payload.pauseCount * 4),
      );
      if (payload.fillerCount >= 4 || payload.pauseCount >= 3) {
        fluency = Math.min(fluency, 54);
      }
      const phrasing = Math.max(
        28,
        baseScore - transfer.mistakes.length * 5 - (analysis.isBasicRepetitive ? 6 : 0),
      );
      const range = Math.max(
        26,
        analysis.hasComplexStructure && !analysis.isBasicRepetitive
          ? baseScore + 4
          : Math.min(54, baseScore - 4),
      );
      const overall = Math.round((intelligibility + fluency + phrasing + range) / 4);
      const assignedCefr = analysis.isBasicRepetitive
        ? capCefr(scoreToCefr(overall), 'B1')
        : (payload.skill === 'speaking' || payload.skill === 'thinking') && analysis.wordCount < 15
          ? capCefr(scoreToCefr(overall), 'A2')
          : scoreToCefr(overall);

      const latencyMs = payload.responseLatencyMs;
      const latencyAssessment =
        latencyMs === null
          ? undefined
          : latencyMs < 1500
            ? {
                band: 'instinctive' as const,
                label: `Instinctive start (${(latencyMs / 1000).toFixed(1)}s)`,
                coachingTip: 'You answered directly in English with minimal mental translation.',
              }
            : latencyMs <= 3500
              ? {
                  band: 'translation_drag' as const,
                  label: `Slight translation drag (${(latencyMs / 1000).toFixed(1)}s)`,
                  coachingTip: 'Open with a short anchor phrase within 1.5s to bypass L1 drafting.',
                }
              : {
                  band: 'l1_bottleneck' as const,
                  label: `Translation bottleneck (${(latencyMs / 1000).toFixed(1)}s)`,
                  coachingTip:
                    'Shorten your opening sentence and commit to the first English verb.',
                };

      const naturalRewrite = analysis.upgradedRewrite;
      const issues =
        analysis.issues.length > 0
          ? analysis.issues
          : assignedCefr !== 'C1' && assignedCefr !== 'C2'
            ? [
                {
                  quote: payload.transcript.trim().split(/\s+/).slice(0, 6).join(' ') || 'opening',
                  tag: 'style' as const,
                  rewrite: naturalRewrite,
                  explanation:
                    'Clear enough to understand, but tighter phrasing is needed to sound natural above B1.',
                  l1Transfer: 'none' as const,
                },
              ]
            : [];

      return {
        modelUsed,
        rawJson: JSON.stringify({
          rubric: {
            overallScore: overall,
            assignedCefr,
            dimensions: {
              intelligibility,
              fluencyAndPacing: fluency,
              naturalPhrasing: phrasing,
              lexicalGrammarRange: range,
            },
            accentNeutralNote:
              'Scored solely on word choice, phrasing, coherence, pacing, and structural range. Accent is never penalized.',
            strengths: ['Core message is understandable without ambiguity.'],
            priorityFixes:
              transfer.mistakes.length > 0
                ? [transfer.mistakes[0].label]
                : issues.length > 0
                  ? [issues[0].explanation]
                  : payload.fillerCount > 2
                    ? ['Replace hesitation fillers with a brief silent breath before key verbs']
                    : ['Maintain crisp clause linking and natural collocation variety'],
          },
          nativeRewrite: naturalRewrite,
          naturalRewrite,
          issues,
          highlightedSpans: issues.map((item) => ({
            phrase: item.quote,
            reason: item.explanation,
            l1Transfer: item.l1Transfer ?? 'none',
          })),
          latencyAssessment,
          detectedMistakes: transfer.mistakes.map((m) => ({
            ...m,
            skill: payload.skill,
          })),
        }),
      };
    }

    if (request.task === 'writing') {
      const payload = JSON.parse(request.userPrompt) as {
        draft: string;
        targetCefr: CefrLevel;
      };
      const transfer = detectL1TransfersInText(payload.draft);
      const analysis = analyzeTextWeaknesses(payload.draft);
      const clean = transfer.rewritten.trim() || 'This update depends on the team timeline.';
      const score = estimateStrictTextScore(payload.draft, transfer.mistakes.length);
      const intelligibility = Math.min(92, score + 10);
      const fluency = Math.max(30, score);
      const phrasing = Math.max(28, score - transfer.mistakes.length * 5);
      const range = analysis.isBasicRepetitive ? Math.min(54, score) : Math.min(90, score + 3);
      const overall = Math.round((intelligibility + fluency + phrasing + range) / 4);
      const assignedCefr = analysis.isBasicRepetitive
        ? capCefr(scoreToCefr(overall), 'B1')
        : scoreToCefr(overall);
      const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
      const conciseRewrite = sentences
        .slice(0, Math.max(1, Math.min(2, sentences.length)))
        .join(' ');

      return {
        modelUsed,
        rawJson: JSON.stringify({
          rubric: {
            overallScore: overall,
            assignedCefr,
            dimensions: {
              intelligibility,
              fluencyAndPacing: fluency,
              naturalPhrasing: phrasing,
              lexicalGrammarRange: range,
            },
            accentNeutralNote:
              'Evaluated strictly on written clarity, lexical precision, natural collocations, and register fit.',
            strengths: ['Direct intent is legible on first read.'],
            priorityFixes:
              transfer.mistakes.length > 0
                ? transfer.mistakes.map((m) => m.label).slice(0, 2)
                : ['Replace generic phrasing with tighter register-matched collocations'],
          },
          tones: {
            conversational: {
              rewrite: `Honestly, ${clean.charAt(0).toLowerCase()}${clean.slice(1)}`,
              summary: 'Natural everyday tone with softer lead-in.',
              suggestedChunk: clean.includes('depends on')
                ? 'depends on the final timeline'
                : 'sort it out smoothly',
            },
            concise: {
              rewrite: conciseRewrite.replace(
                /\b(really|very|actually|basically|in my opinion)\s+/gi,
                '',
              ),
              summary: 'Cuts filler words for rapid scanning.',
              suggestedChunk: clean.includes('depends on')
                ? 'contingent on final QA'
                : 'trim the scope',
            },
            professional: {
              rewrite: `From my perspective, ${clean.charAt(0).toLowerCase()}${clean
                .slice(1)
                .replace(/\bcan't\b/gi, 'cannot')
                .replace(/\bdon't\b/gi, 'do not')
                .replace(/\.?$/, '.')}`,
              summary: 'Composed workplace register without sounding robotic.',
              suggestedChunk: clean.includes('depends on')
                ? 'hinges on our final QA pass'
                : 'protect long-term reliability',
            },
          },
          explanations:
            transfer.explanations.length > 0
              ? transfer.explanations
              : analysis.issues.length > 0
                ? analysis.issues.map((item) => ({
                    original: item.quote,
                    revised: item.rewrite,
                    why: item.explanation,
                    l1Transfer: item.l1Transfer ?? 'none',
                  }))
                : [
                    {
                      original: clean.split(/\s+/).slice(0, 4).join(' '),
                      revised: `From my perspective, ${clean.split(/\s+/).slice(0, 4).join(' ').toLowerCase()}`,
                      why: 'Optional discourse framing elevates register for professional readers.',
                      l1Transfer: 'none',
                    },
                  ],
          issues: analysis.issues,
          detectedMistakes: transfer.mistakes,
        }),
      };
    }

    if (request.task === 'listening_questions') {
      const payload = JSON.parse(request.userPrompt) as {
        title: string;
        wpm: number;
        slangDensityScore: number;
        idiomCount: number;
        idiomsFound: string[];
        verifiedCefr: CefrLevel;
        transcriptText: string;
      };
      return {
        modelUsed,
        rawJson: JSON.stringify({
          difficultyVerification: {
            wpm: Math.max(40, Math.min(300, Math.round(payload.wpm))),
            slangDensityScore: Math.max(0, Math.min(1, payload.slangDensityScore)),
            idiomCount: Math.max(0, Math.round(payload.idiomCount)),
            idiomsFound: payload.idiomsFound,
            verifiedCefr: payload.verifiedCefr,
            rationale: `Combined ${Math.round(payload.wpm)} WPM with slang density ${Math.round(payload.slangDensityScore * 100)}% (${payload.idiomCount} idiom(s)) -> ${payload.verifiedCefr}.`,
          },
          questions: [
            {
              id: 'q1',
              type: 'implicit_inference',
              prompt: `What underlying tension does the speaker highlight in "${payload.title}"?`,
              options: [
                'Short-term convenience often hides a long-term trade-off.',
                'The topic has no practical impact on daily decisions.',
                'Everyone in the field already agrees on one fixed rule.',
                'Metrics should be ignored completely when evaluating progress.',
              ],
              correctIndex: 0,
              explanation:
                'Rather than stating it as a headline, the speaker implies easy wins introduce downstream costs.',
            },
            {
              id: 'q2',
              type: 'speaker_attitude',
              prompt: 'Which best describes the speaker’s attitude toward quick fixes?',
              options: [
                'Unreservedly enthusiastic',
                'Pragmatically skeptical and nuanced',
                'Completely indifferent',
                'Hostile toward any experimentation',
              ],
              correctIndex: 1,
              explanation:
                'The phrasing balances acknowledgment of upside with caution about unexamined side effects.',
            },
            {
              id: 'q3',
              type: 'implied_consequence',
              prompt:
                'If a listener followed the speaker’s implicit advice, what would they do first?',
              options: [
                'Rush the decision without asking why',
                'Pause to examine second-order effects before committing',
                'Outsource the problem to someone else',
                'Stop taking action until perfection is guaranteed',
              ],
              correctIndex: 1,
              explanation: 'The clip rewards deliberate judgment over reflexive shortcuts.',
            },
          ],
          summaryPrompt:
            'In 2–3 sentences, summarize the speaker’s main point and the implied warning behind it.',
        }),
      };
    }

    if (request.task === 'speaking_prompt') {
      const payload = JSON.parse(request.userPrompt) as {
        categoryLabel: string;
        focusTopic?: string;
        cefrLevel: CefrLevel;
        recentPrompts?: string[];
      };
      const cleanFocus = (payload.focusTopic ?? '').trim();
      const cefr = payload.cefrLevel;
      const isFoundation = cefr === 'A1' || cefr === 'A2';
      const isMastery = cefr === 'C1' || cefr === 'C2';

      if (cleanFocus.length > 0) {
        const prompt = isFoundation
          ? `Tell me about ${cleanFocus} in simple steps—what stood out to you and how did you feel about it?`
          : isMastery
            ? `Take a sharp stance on ${cleanFocus}: what detail did most people miss, and how does it shift the bigger picture in ${payload.categoryLabel}?`
            : `Break down ${cleanFocus} like you're explaining it to a friend over coffee—what was the key turning point and your honest take?`;

        return {
          modelUsed,
          rawJson: JSON.stringify({
            prompt,
            angleLabel: 'Custom spotlight',
            talkingPoints: isFoundation
              ? ['What stood out first', 'Moment you liked or hated', 'Your honest feeling']
              : isMastery
                ? [
                    'Detail others overlooked',
                    'Hidden incentive or trade-off',
                    'Long-term shift ahead',
                  ]
                : ['Quick context upfront', 'Key turning point', 'Your honest take'],
          }),
        };
      }

      const recent = new Set((payload.recentPrompts ?? []).map((p) => p.toLowerCase()));
      const angleTemplates = [
        `Pitch one bold hot take in ${payload.categoryLabel} that most of your friends disagree with—and back it up with a real example.`,
        `Pick a recent headline or moment in ${payload.categoryLabel} that surprised you. What did people get wrong on day one?`,
        `You get 60 seconds to advise an 18-year-old jumping into ${payload.categoryLabel}. What trap do you warn them to skip first?`,
        `Compare how ${payload.categoryLabel} looked five years ago versus right now—did it actually get better or just louder?`,
      ];
      const freshPrompt =
        angleTemplates.find((candidate) => !recent.has(candidate.toLowerCase())) ??
        angleTemplates[this.callHistory.length % angleTemplates.length];

      return {
        modelUsed,
        rawJson: JSON.stringify({
          prompt: freshPrompt,
          angleLabel: 'Fresh angle',
          talkingPoints: [
            'Your blunt take upfront',
            'One real-world example',
            'What critics get wrong',
          ],
        }),
      };
    }

    return { modelUsed, rawJson: '{}' };
  }
}
