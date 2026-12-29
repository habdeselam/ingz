import { scoreToCefr } from './cefr';
import type {
  CefrLevel,
  DetectedMistake,
  GradingIssue,
  GradingIssueTag,
  L1Transfer,
  RubricResult,
} from './types';

const CEFR_RANK: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function capCefr(level: CefrLevel, maxLevel: CefrLevel): CefrLevel {
  return CEFR_RANK.indexOf(level) > CEFR_RANK.indexOf(maxLevel) ? maxLevel : level;
}

const BANNED_PRAISE_REGEX =
  /\b(excellent|great job|fantastic|amazing|outstanding|brilliant|impressive|well done|good effort|superb|flawless|perfect English)\b/gi;

export function scrubSycophanticPraise(text: string, cefr: CefrLevel): string {
  if (cefr === 'C1' || cefr === 'C2') return text;
  const cleaned = text
    .replace(BANNED_PRAISE_REGEX, 'clear')
    .replace(/\bvery clear\b/gi, 'understandable')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : 'Understandable output with specific areas to sharpen.';
}

interface WeaknessRule {
  regex: RegExp;
  tag: GradingIssueTag;
  l1Transfer: L1Transfer;
  rewrite: string;
  explanation: string;
  patternCode: string;
  label: string;
  category: string;
}

const WEAKNESS_RULES: readonly WeaknessRule[] = [
  {
    regex: /\bdepends?\s+of\b/gi,
    tag: 'l1_transfer',
    l1Transfer: 'french',
    rewrite: 'depends on',
    explanation:
      'Direct transfer from French "dépendre de"; English always pairs "depend" with "on".',
    patternCode: 'prep_depend_of',
    label: "Preposition 'depend of' instead of 'depend on'",
    category: 'preposition_transfer',
  },
  {
    regex:
      /\bsince\s+(\d+|one|two|three|four|five|several|many)\s+(years?|months?|weeks?|days?)\b/gi,
    tag: 'l1_transfer',
    l1Transfer: 'french',
    rewrite: 'for $1 $2',
    explanation:
      'Transfers from French "depuis"; use "for" with durations and "since" with starting points.',
    patternCode: 'tense_since_duration',
    label: "Using 'since' with a duration instead of 'for'",
    category: 'duration_transfer',
  },
  {
    regex: /\bi\s+am\s+agree\b/gi,
    tag: 'l1_transfer',
    l1Transfer: 'french',
    rewrite: 'I agree',
    explanation:
      'Transfers from "je suis d’accord"; "agree" is already a full verb, not an adjective.',
    patternCode: 'verb_am_agree',
    label: "Using 'I am agree' instead of 'I agree'",
    category: 'copula_transfer',
  },
  {
    regex: /\binformations\b/gi,
    tag: 'l1_transfer',
    l1Transfer: 'french',
    rewrite: 'information',
    explanation: '"Information" is uncountable in English — omit the plural "-s".',
    patternCode: 'uncount_informations',
    label: "Pluralizing uncountable 'informations'",
    category: 'uncountable_noun',
  },
  {
    regex: /\bdo\s+a\s+delay\b/gi,
    tag: 'l1_transfer',
    l1Transfer: 'arabic',
    rewrite: 'delay / push it back',
    explanation: 'Direct verb-noun calque from Arabic/Darja; use "delay" or "push back" directly.',
    patternCode: 'colloc_do_delay',
    label: "Using 'do a delay' instead of 'delay'",
    category: 'collocation_transfer',
  },
  {
    regex: /\bmake\s+a\s+photo\b/gi,
    tag: 'l1_transfer',
    l1Transfer: 'french',
    rewrite: 'take a photo',
    explanation: 'Literal translation of "prendre/faire une photo"; English says "take a photo".',
    patternCode: 'colloc_make_photo',
    label: "Using 'make a photo' instead of 'take a photo'",
    category: 'collocation_transfer',
  },
  {
    regex: /\bopen\s+the\s+light\b/gi,
    tag: 'l1_transfer',
    l1Transfer: 'arabic',
    rewrite: 'turn on the light',
    explanation: 'Direct translation from Arabic/Darja; English uses "turn on" for lights.',
    patternCode: 'verb_open_light',
    label: "Using 'open the light' instead of 'turn on the light'",
    category: 'verb_transfer',
  },
  {
    regex: /\bexplain\s+me\b/gi,
    tag: 'l1_transfer',
    l1Transfer: 'darja',
    rewrite: 'explain to me',
    explanation: 'Transfers from Arabic/Darja indirect pronoun phrasing; include "to".',
    patternCode: 'prep_explain_me',
    label: "Missing 'to' in 'explain me'",
    category: 'preposition_omission',
  },
  {
    regex: /\bvery\s+good\b/gi,
    tag: 'lexical_range',
    l1Transfer: 'none',
    rewrite: 'genuinely valuable / effective',
    explanation:
      '"Very good" is vague and overused; pick a precise adjective that fits the context.',
    patternCode: 'lex_very_good',
    label: "Generic modifier 'very good'",
    category: 'lexical_range',
  },
  {
    regex: /\bvery\s+important\b/gi,
    tag: 'lexical_range',
    l1Transfer: 'none',
    rewrite: 'essential / critical',
    explanation: 'Pairing "very" with basic adjectives keeps lexical range capped below B2.',
    patternCode: 'lex_very_important',
    label: "Generic modifier 'very important'",
    category: 'lexical_range',
  },
  {
    regex: /\bspeak\s+good\s+english\b/gi,
    tag: 'naturalness',
    l1Transfer: 'none',
    rewrite: 'speak English fluently and naturally',
    explanation:
      'Native speakers normally use an adverb ("fluently", "clearly") rather than repeating "good".',
    patternCode: 'nat_speak_good_english',
    label: "Unnatural phrasing 'speak good English'",
    category: 'naturalness',
  },
  {
    regex: /\bgood\s+english\b/gi,
    tag: 'lexical_range',
    l1Transfer: 'none',
    rewrite: 'natural, fluent English',
    explanation:
      '"Good English" is flat and imprecise; specify fluency, clarity, or confidence instead.',
    patternCode: 'lex_good_english',
    label: "Flat collocation 'good English'",
    category: 'lexical_range',
  },
  {
    regex: /\bvery\s+(bad|nice|big|small|hard|easy|interesting)\b/gi,
    tag: 'lexical_range',
    l1Transfer: 'none',
    rewrite: 'a sharper single adjective (e.g., severe, compelling, demanding)',
    explanation: 'Repeated "very + basic adjective" patterns signal A2–B1 lexical range.',
    patternCode: 'lex_very_basic_adj',
    label: "Overusing 'very' with basic adjectives",
    category: 'lexical_range',
  },
  {
    regex: /\b(many|a\s+lot\s+of|some|good|bad|big|nice)\s+things?\b/gi,
    tag: 'lexical_range',
    l1Transfer: 'none',
    rewrite: 'specific nouns (skills, challenges, habits, points)',
    explanation:
      '"Thing" is a placeholder noun that flattens clarity and lowers lexical precision.',
    patternCode: 'lex_generic_thing',
    label: "Vague noun 'thing'",
    category: 'lexical_range',
  },
  {
    regex: /\bmake\s+(a\s+)?(feedback|mistake\s+in\s+english|progresses)\b/gi,
    tag: 'naturalness',
    l1Transfer: 'french',
    rewrite: 'give feedback / make progress',
    explanation: 'Avoid defaulting to "make" for every collocation; match native verb pairings.',
    patternCode: 'colloc_generic_make',
    label: "Unnatural 'make' collocation",
    category: 'naturalness',
  },
];

export interface TextWeaknessAnalysis {
  wordCount: number;
  uniqueRatio: number;
  hasComplexStructure: boolean;
  basicMatchCount: number;
  l1TransferCount: number;
  isBasicRepetitive: boolean;
  issues: GradingIssue[];
  styleMistakes: DetectedMistake[];
  upgradedRewrite: string;
}

export function buildVoicePreservingUpgrade(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return "I'd state my main point clearly, then support it with one concrete example.";
  }

  let upgraded = trimmed
    .replace(/\b(um|uh|er|like,?\s*you know)\b,?\s*/gi, '')
    .replace(/\s*\.\.\.\s*/g, ' — ')
    .replace(/\s+/g, ' ')
    .trim();

  upgraded = upgraded
    .replace(
      /\bI think English is very good and very important for my job and I want to speak good English\.?/i,
      'I find English genuinely valuable and essential for my career, so I want to speak it naturally and fluently.',
    )
    .replace(/\bdepends?\s+of\b/gi, 'depends on')
    .replace(
      /\bsince\s+(\d+|one|two|three|four|five|several|many)\s+(years?|months?|weeks?|days?)\b/gi,
      'for $1 $2',
    )
    .replace(/\bi\s+am\s+agree\b/gi, 'I agree')
    .replace(/\binformations\b/gi, 'information')
    .replace(/\bdo\s+a\s+delay\b/gi, 'delay')
    .replace(/\bmake\s+a\s+photo\b/gi, 'take a photo')
    .replace(/\bopen\s+the\s+light\b/gi, 'turn on the light')
    .replace(/\bexplain\s+me\b/gi, 'explain to me')
    .replace(/\bvery\s+good\s+and\s+very\s+important\b/gi, 'genuinely valuable and essential')
    .replace(/\bvery\s+good\b/gi, 'really effective')
    .replace(/\bvery\s+important\b/gi, 'essential')
    .replace(/\bspeak\s+good\s+english\b/gi, 'speak English fluently and naturally')
    .replace(/\bgood\s+english\b/gi, 'clear, natural English')
    .replace(/\bvery\s+bad\b/gi, 'counterproductive')
    .replace(/\bvery\s+nice\b/gi, 'welcoming')
    .replace(/\bvery\s+big\b/gi, 'significant')
    .replace(/\bvery\s+hard\b/gi, 'challenging')
    .replace(/\bvery\s+interesting\b/gi, 'compelling')
    .replace(/\ba\s+lot\s+of\s+things\b/gi, 'several key points')
    .replace(/\bfor\s+my\s+job\b/gi, 'for my career')
    .replace(/\s+/g, ' ')
    .trim();

  if (upgraded.toLowerCase() === trimmed.toLowerCase()) {
    const bare = upgraded.replace(/\.+$/, '');
    upgraded = /^i\s+think\b/i.test(bare)
      ? `${bare.replace(/^i\s+think\b/i, 'From my perspective,')}.`
      : `In short, ${bare.charAt(0).toLowerCase()}${bare.slice(1)}.`;
  }

  return upgraded.endsWith('.') || upgraded.endsWith('!') || upgraded.endsWith('?')
    ? upgraded
    : `${upgraded}.`;
}

export function analyzeTextWeaknesses(text: string): TextWeaknessAnalysis {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const wordCount = words.length;
  const uniqueRatio = wordCount > 0 ? new Set(words).size / wordCount : 0;

  const hasComplexStructure =
    /\b(although|though|whereas|however|nevertheless|despite|unless|whether|while|which|whose|moreover|consequently|instead|rather than|trade-off)\b/i.test(
      text,
    );

  const issues: GradingIssue[] = [];
  const styleMistakes: DetectedMistake[] = [];
  const seenQuotes = new Set<string>();
  let basicMatchCount = 0;
  let l1TransferCount = 0;

  for (const rule of WEAKNESS_RULES) {
    const matches = text.match(rule.regex);
    if (!matches) continue;
    const quote = matches[0];
    const key = quote.toLowerCase();
    if (seenQuotes.has(key)) continue;
    if (key === 'good english' && seenQuotes.has('speak good english')) continue;
    seenQuotes.add(key);

    if (rule.l1Transfer !== 'none') l1TransferCount += 1;
    else basicMatchCount += 1;

    const rewrite =
      rule.patternCode === 'tense_since_duration' ? quote.replace(/^since/i, 'for') : rule.rewrite;

    issues.push({
      quote,
      tag: rule.tag,
      rewrite,
      explanation: rule.explanation,
      l1Transfer: rule.l1Transfer,
    });
    if (rule.l1Transfer !== 'none') {
      styleMistakes.push({
        patternCode: rule.patternCode,
        skill: 'speaking',
        category: rule.category,
        label: rule.label,
        l1Transfer: rule.l1Transfer,
        badExample: quote,
        goodExample: rewrite,
        explanation: rule.explanation,
      });
    }
  }

  const contentCounts = new Map<string, number>();
  const stopWords = new Set([
    'the',
    'and',
    'for',
    'that',
    'with',
    'this',
    'have',
    'from',
    'they',
    'will',
    'what',
    'when',
    'your',
    'about',
    'there',
    'would',
    'could',
    'should',
    'into',
    'just',
    'want',
    'think',
    'english',
    'work',
    'more',
    'some',
  ]);
  for (const w of words) {
    if (w.length < 4 || stopWords.has(w)) continue;
    contentCounts.set(w, (contentCounts.get(w) ?? 0) + 1);
  }
  const repeatedWord = Array.from(contentCounts.entries()).find(([, count]) => count >= 2);
  if (repeatedWord && issues.length < 4) {
    issues.push({
      quote: repeatedWord[0],
      tag: 'lexical_range',
      rewrite: `swap the second "${repeatedWord[0]}" for a more precise synonym`,
      explanation: `Repeating "${repeatedWord[0]}" multiple times in one short turn narrows lexical range.`,
      l1Transfer: 'none',
    });
    basicMatchCount += 1;
  }

  const sentences = text
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const avgSentenceLen = sentences.length > 0 ? wordCount / sentences.length : wordCount;
  const choppySvo =
    (sentences.length >= 2 && avgSentenceLen <= 6.5 && !hasComplexStructure) ||
    (wordCount >= 10 && !hasComplexStructure && /\band\b.*\band\b/i.test(text));

  if (choppySvo && issues.length < 5) {
    issues.push({
      quote: sentences[0] ?? text.trim().slice(0, 60),
      tag: 'style',
      rewrite: 'Link the clauses using "so", "because", "although", or a relative clause',
      explanation:
        'Relying on simple chained clauses sounds flat and keeps grammatical range capped below B2.',
      l1Transfer: 'none',
    });
  }

  const lowVariety = wordCount >= 10 && uniqueRatio < 0.78;
  const isBasicRepetitive =
    basicMatchCount > 0 ||
    l1TransferCount > 0 ||
    (choppySvo && !hasComplexStructure) ||
    (lowVariety && !hasComplexStructure);

  return {
    wordCount,
    uniqueRatio,
    hasComplexStructure,
    basicMatchCount,
    l1TransferCount,
    isBasicRepetitive,
    issues,
    styleMistakes,
    upgradedRewrite: buildVoicePreservingUpgrade(text),
  };
}

export function enforceStrictAttemptRubric(params: {
  skill: 'speaking' | 'thinking' | 'listening';
  transcript: string;
  fillerCount: number;
  pauseCount: number;
  responseLatencyMs: number | null;
  rubric: RubricResult;
  nativeRewrite: string;
  naturalRewrite?: string;
  issues?: GradingIssue[];
  skipShortLengthCap?: boolean;
}): {
  rubric: RubricResult;
  nativeRewrite: string;
  naturalRewrite: string;
  issues: GradingIssue[];
} {
  const analysis = analyzeTextWeaknesses(params.transcript);
  const dims = { ...params.rubric.dimensions };
  let overall = params.rubric.overallScore;
  let cefr = params.rubric.assignedCefr;

  if (
    !params.skipShortLengthCap &&
    (params.skill === 'speaking' || params.skill === 'thinking') &&
    analysis.wordCount < 15
  ) {
    overall = Math.min(overall, 47);
    dims.lexicalGrammarRange = Math.min(dims.lexicalGrammarRange, 47);
    dims.naturalPhrasing = Math.min(dims.naturalPhrasing, 47);
    cefr = capCefr(cefr, 'A2');
  }

  const highFillerRatio =
    analysis.wordCount > 0 &&
    params.fillerCount >= 2 &&
    params.fillerCount / analysis.wordCount >= 0.1;
  if (params.fillerCount >= 6 || params.pauseCount >= 5) {
    dims.fluencyAndPacing = Math.min(dims.fluencyAndPacing, 44);
  } else if (params.fillerCount >= 4 || highFillerRatio || params.pauseCount >= 3) {
    dims.fluencyAndPacing = Math.min(dims.fluencyAndPacing, 56);
  }
  if (params.responseLatencyMs !== null && params.responseLatencyMs > 3500) {
    dims.fluencyAndPacing = Math.min(dims.fluencyAndPacing, 58);
  }

  if (analysis.isBasicRepetitive) {
    dims.lexicalGrammarRange = Math.min(dims.lexicalGrammarRange, 56);
    dims.naturalPhrasing = Math.min(dims.naturalPhrasing, 56);
    overall = Math.min(overall, 60);
    cefr = capCefr(cefr, 'B1');
  }

  const avgDims = Math.round(
    (dims.intelligibility +
      dims.fluencyAndPacing +
      dims.naturalPhrasing +
      dims.lexicalGrammarRange) /
      4,
  );
  overall = Math.max(0, Math.min(overall, avgDims));
  cefr = capCefr(cefr, scoreToCefr(overall));

  const cleanStrengths = params.rubric.strengths.map((s) => scrubSycophanticPraise(s, cefr));
  const cleanFixes = params.rubric.priorityFixes.map((s) => scrubSycophanticPraise(s, cefr));
  const cleanNote = scrubSycophanticPraise(params.rubric.accentNeutralNote, cefr);

  const isBelowC1 = cefr !== 'C1' && cefr !== 'C2';
  const mergedIssues = [...(params.issues ?? [])];
  if (isBelowC1) {
    for (const detected of analysis.issues) {
      if (!mergedIssues.some((i) => i.quote.toLowerCase() === detected.quote.toLowerCase())) {
        mergedIssues.push(detected);
      }
    }
    if (mergedIssues.length === 0) {
      if (params.fillerCount >= 4 || params.pauseCount >= 3) {
        mergedIssues.push({
          quote: `${params.fillerCount} filler(s), ${params.pauseCount} pause(s)`,
          tag: 'filler_hesitation',
          rewrite: 'Replace hesitation fillers with a brief silent breath.',
          explanation: 'Repeated pauses and fillers interrupt natural cadence and cap fluency.',
          l1Transfer: 'none',
        });
      } else {
        mergedIssues.push({
          quote: params.transcript.trim().split(/\s+/).slice(0, 6).join(' ') || 'opening clause',
          tag: 'style',
          rewrite: analysis.upgradedRewrite,
          explanation:
            'Phrasing is clear enough to follow, though sharper wording would sound more natural.',
          l1Transfer: 'none',
        });
      }
    }
  }

  const candidateRewrite = (params.naturalRewrite ?? params.nativeRewrite).trim();
  const sameAsTranscript =
    candidateRewrite.toLowerCase().replace(/[^a-z0-9]/g, '') ===
    params.transcript.toLowerCase().replace(/[^a-z0-9]/g, '');
  const finalRewrite =
    !candidateRewrite || (isBelowC1 && sameAsTranscript)
      ? analysis.upgradedRewrite
      : candidateRewrite;

  if (
    !params.skipShortLengthCap &&
    analysis.wordCount < 15 &&
    (params.skill === 'speaking' || params.skill === 'thinking') &&
    !cleanFixes.some((f) => /15 words|expand/i.test(f))
  ) {
    cleanFixes.unshift(
      'Response is under 15 words (capped at A2). Add a concrete reason or example to unlock B1+.',
    );
  }

  return {
    rubric: {
      ...params.rubric,
      overallScore: overall,
      assignedCefr: cefr,
      dimensions: dims,
      accentNeutralNote: cleanNote,
      strengths: cleanStrengths,
      priorityFixes: cleanFixes,
    },
    nativeRewrite: finalRewrite,
    naturalRewrite: finalRewrite,
    issues: mergedIssues,
  };
}
