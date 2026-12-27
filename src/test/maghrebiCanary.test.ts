import { describe, expect, it } from 'vitest';
import { applyStrictServerGuardrails } from '../../supabase/functions/_shared/rubrics';
import { validateGradeOutput } from '../../supabase/functions/_shared/schemas';
import { formatCefrPlusLevel, isRetestReady } from '../domain/cefr';
import { mockDb } from '../lib/mockDb';
import { AdaptiveEngineService, computeHlrRecall } from '../services/adaptiveEngineService';

const BANNED_PRAISE =
  /\b(excellent|great job|fantastic|amazing|outstanding|brilliant|impressive|well done|good effort)\b/i;

interface CanarySample {
  id: string;
  transcript: string;
  expectedMaxCefr: 'A2' | 'B1' | 'B2' | 'C2';
  claimedCefr: 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  claimedScore: number;
  c1Markers?: string[];
  pauseEvents?: Array<{ durationMs: number; location: 'mid_clause' | 'end_clause' }>;
  fillerCount?: number;
}

/**
 * 24-sample Maghrebi learner CI Canary suite verifying anti-sycophancy,
 * C1 ceiling cap, <15w A2 floor, French/Darija/MSA L1 transfer caps, and mid-clause pause logic.
 */
const CANARY_SAMPLES: readonly CanarySample[] = [
  // 1-4: Short (<15 words) -> A2 ceiling
  {
    id: 'short-1',
    transcript: 'I like my job very much.',
    expectedMaxCefr: 'A2',
    claimedCefr: 'B2',
    claimedScore: 76,
  },
  {
    id: 'short-2',
    transcript: 'English is good for work and travel.',
    expectedMaxCefr: 'A2',
    claimedCefr: 'C1',
    claimedScore: 84,
  },
  {
    id: 'short-3',
    transcript: 'We shipped the update yesterday morning.',
    expectedMaxCefr: 'A2',
    claimedCefr: 'B2',
    claimedScore: 74,
  },
  {
    id: 'short-4',
    transcript: 'Remote work saves time every day.',
    expectedMaxCefr: 'A2',
    claimedCefr: 'C1',
    claimedScore: 82,
  },
  // 5-10: French L2 transfers -> B1 ceiling + mandatory issues
  {
    id: 'fr-1',
    transcript:
      'I think our launch depends of the backend team finishing tests so everyone stays calm.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'C1',
    claimedScore: 85,
  },
  {
    id: 'fr-2',
    transcript:
      'I have worked on this mobile platform since three years with a small engineering team.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'B2',
    claimedScore: 75,
  },
  {
    id: 'fr-3',
    transcript:
      'I am agree with the manager that we should simplify the onboarding screen before Monday.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'B2',
    claimedScore: 74,
  },
  {
    id: 'fr-4',
    transcript:
      'Please send me the missing informations about the client meeting scheduled for next Tuesday afternoon.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'C1',
    claimedScore: 83,
  },
  {
    id: 'fr-5',
    transcript:
      'Yesterday I asked the designer to make a photo of the new printed packaging sample.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'B2',
    claimedScore: 72,
  },
  {
    id: 'fr-6',
    transcript:
      'After the standup I wanted to make a feedback to the junior developer on error handling.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'B2',
    claimedScore: 71,
  },
  // 11-15: Arabic / Darja transfers -> B1 ceiling
  {
    id: 'ar-1',
    transcript: 'Because of the server outage we had to do a delay on the customer demo call.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'B2',
    claimedScore: 73,
  },
  {
    id: 'ar-2',
    transcript: 'When I walked into the dark office room I forgot to open the light near the desk.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'B2',
    claimedScore: 72,
  },
  {
    id: 'dz-1',
    transcript:
      'Can you explain me why the search query gets slower whenever customers filter by region?',
    expectedMaxCefr: 'B1',
    claimedCefr: 'C1',
    claimedScore: 81,
  },
  {
    id: 'lex-1',
    transcript:
      'English is very good and very important for my job and I want to speak good English.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'C2',
    claimedScore: 93,
  },
  {
    id: 'lex-2',
    transcript:
      'We built many good things this quarter and the project was very nice and very easy.',
    expectedMaxCefr: 'B1',
    claimedCefr: 'C1',
    claimedScore: 88,
  },
  // 16-18: Clean B2 without >=2 C1 markers -> C1 Ceiling Cap holds at B2
  {
    id: 'cap-1',
    transcript:
      'Shipping smaller releases every week lets our engineering group gather real user feedback early and fix bugs quickly without breaking existing client workflows across browsers.',
    expectedMaxCefr: 'B2',
    claimedCefr: 'C1',
    claimedScore: 84,
    c1Markers: [],
  },
  {
    id: 'cap-2',
    transcript:
      'Working remotely creates clear advantages for focused coding sessions, and regular video check-ins help our distributed colleagues coordinate feature launches smoothly across different schedules.',
    expectedMaxCefr: 'B2',
    claimedCefr: 'C1',
    claimedScore: 82,
    c1Markers: ['clear advantages'],
  },
  {
    id: 'cap-3',
    transcript:
      'Balancing customer requests against system stability requires transparent weekly planning so product managers understand engineering capacity before promising delivery dates to stakeholders.',
    expectedMaxCefr: 'B2',
    claimedCefr: 'C2',
    claimedScore: 90,
    c1Markers: [],
  },
  // 19-20: Mid-clause vs End-clause pause recalibration
  {
    id: 'pause-mid',
    transcript:
      'Although delaying the launch stings short-term, shipping a half-baked feature would erode trust far faster than missing an arbitrary Friday target.',
    expectedMaxCefr: 'B2',
    claimedCefr: 'C1',
    claimedScore: 84,
    c1Markers: ['half-baked feature', 'erode trust'],
    pauseEvents: [
      { durationMs: 420, location: 'mid_clause' },
      { durationMs: 390, location: 'mid_clause' },
      { durationMs: 510, location: 'mid_clause' },
    ],
  },
  {
    id: 'pause-end',
    transcript:
      'Although delaying the launch stings short-term, shipping a half-baked feature would erode trust far faster than missing an arbitrary Friday target.',
    expectedMaxCefr: 'C2',
    claimedCefr: 'C1',
    claimedScore: 84,
    c1Markers: ['half-baked feature', 'erode trust'],
    pauseEvents: [
      { durationMs: 650, location: 'end_clause' },
      { durationMs: 700, location: 'end_clause' },
    ],
  },
  // 21-24: Authentic C1/C2 complex discourse with >=2 markers preserved
  {
    id: 'c1-1',
    transcript:
      'Although delaying the launch feels risky, shipping a half-baked feature would erode trust far faster than missing an arbitrary deadline, so we prioritized reliability.',
    expectedMaxCefr: 'C2',
    claimedCefr: 'C1',
    claimedScore: 85,
    c1Markers: ['half-baked feature', 'erode trust'],
  },
  {
    id: 'c1-2',
    transcript:
      'Whereas rapid prototyping clarifies user assumptions early, relying on brittle workarounds introduces unintended downstream friction that compounds every release cycle.',
    expectedMaxCefr: 'C2',
    claimedCefr: 'C1',
    claimedScore: 84,
    c1Markers: ['brittle workarounds', 'unintended downstream friction'],
  },
  {
    id: 'c1-3',
    transcript:
      'Rather than chasing vanity metrics, we shipped a reversible experiment that exposed the real bottleneck within forty-eight hours and kept engineering scope disciplined.',
    expectedMaxCefr: 'C2',
    claimedCefr: 'C1',
    claimedScore: 83,
    c1Markers: ['vanity metrics', 'reversible experiment'],
  },
  {
    id: 'c1-4',
    transcript:
      'Despite competing stakeholder pressures, prioritizing pragmatic reliability over arbitrary launch optics protected long-term customer confidence across every enterprise account.',
    expectedMaxCefr: 'C2',
    claimedCefr: 'C1',
    claimedScore: 86,
    c1Markers: ['pragmatic reliability', 'launch optics'],
  },
];

const RANK: Record<string, number> = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4, C2: 5 };

describe('Rank #4 — 24-Sample Maghrebi CI Canary, Plus-Levels & Time-Gated Memory', () => {
  it('enforces strict CEFR caps, C1 ceiling cap, and zero sycophancy across all 24 Maghrebi samples', () => {
    expect(CANARY_SAMPLES).toHaveLength(24);
    for (const sample of CANARY_SAMPLES) {
      const userPrompt = JSON.stringify({
        skill: 'speaking',
        transcript: sample.transcript,
        fillerCount: sample.fillerCount ?? 0,
        pauseEvents: sample.pauseEvents ?? [],
        responseLatencyMs: 1200,
      });
      const llmJson = JSON.stringify({
        evidenceQuotes: [sample.transcript.slice(0, 40)],
        criterionRationales: {
          lexical: 'Evaluated lexical range.',
          fluency: 'Evaluated mid-clause pause timing.',
        },
        c1Markers: sample.c1Markers ?? [],
        rubric: {
          overallScore: sample.claimedScore,
          assignedCefr: sample.claimedCefr,
          dimensions: {
            intelligibility: sample.claimedScore + 2,
            fluencyAndPacing: sample.claimedScore,
            naturalPhrasing: sample.claimedScore - 1,
            lexicalGrammarRange: sample.claimedScore - 1,
          },
          accentNeutralNote: 'Great job! Accent-neutral review.',
          strengths: ['Well done, clear message.'],
          priorityFixes: ['Impressive start, keep tightening.'],
        },
        nativeRewrite: sample.transcript,
        issues: [],
        highlightedSpans: [],
        detectedMistakes: [],
      });
      const validated = validateGradeOutput('attempt', llmJson);
      expect(validated.ok, `Schema failed for ${sample.id}`).toBe(true);
      if (!validated.ok) continue;

      const calibrated = JSON.parse(
        applyStrictServerGuardrails('attempt', validated.normalizedJson, userPrompt),
      ) as {
        rubric: {
          assignedCefr: string;
          overallScore: number;
          strengths: string[];
          priorityFixes: string[];
        };
        issues: unknown[];
      };

      expect(
        RANK[calibrated.rubric.assignedCefr],
        `${sample.id} got ${calibrated.rubric.assignedCefr}, expected <= ${sample.expectedMaxCefr}`,
      ).toBeLessThanOrEqual(RANK[sample.expectedMaxCefr]);

      if (RANK[calibrated.rubric.assignedCefr] <= RANK.B2) {
        expect(calibrated.issues.length, `${sample.id} must have non-empty issues`).toBeGreaterThan(
          0,
        );
        const text = [...calibrated.rubric.strengths, ...calibrated.rubric.priorityFixes].join(' ');
        expect(text, `${sample.id} leaked praise`).not.toMatch(BANNED_PRAISE);
      }
    }
  });

  it('derives CEFR plus-levels, readiness gating, HLR recall, and time-gated Mistake Memory', async () => {
    expect(formatCefrPlusLevel('B1', 50)).toBe('B1.1');
    expect(formatCefrPlusLevel('B1', 58)).toBe('B1.2');
    expect(formatCefrPlusLevel('B2', 66)).toBe('B2.1');
    expect(formatCefrPlusLevel('B2', 74)).toBe('B2.2');
    expect(formatCefrPlusLevel('C1', 83)).toBe('C1');

    expect(computeHlrRecall(10, 14)).toBeCloseTo(0.61, 2);

    mockDb.reset();
    const { profile, skills } = mockDb.ensureDemoUser('Amine');
    expect(
      isRetestReady({
        ...skills[0],
        sessionsSinceRetest: 20,
        retestThreshold: 20,
        trailingAvgScore: 70,
      }),
    ).toBe(false);
    expect(
      isRetestReady({
        ...skills[0],
        sessionsSinceRetest: 20,
        retestThreshold: 20,
        trailingAvgScore: 78,
      }),
    ).toBe(true);

    const engine = new AdaptiveEngineService();
    const bypassed = await engine.isRedundantForUser(
      profile.id,
      'speaking',
      'mirror:speaking:B1',
      Array.from({ length: 384 }, () => 0.1),
      0.85,
      { bypassReason: 'mirror_task' },
    );
    expect(bypassed.isRedundant).toBe(false);
    expect(bypassed.bypassed).toBe(true);

    await engine.recordMistakes(profile.id, 'writing', [
      {
        patternCode: 'prep_depend_of',
        skill: 'writing',
        category: 'preposition_transfer',
        label: "Use 'depend on'",
        l1Transfer: 'french',
        badExample: 'depends of',
        goodExample: 'depends on',
        explanation: 'French transfer.',
      },
    ]);

    const t0 = Date.parse('2026-01-01T10:00:00Z');
    await engine.recordCleanAttempt(profile.id, 'writing', ['prep_depend_of'], {
      now: new Date(t0).toISOString(),
      enforceTimeGate: true,
    });
    // Same-day massed attempt (2h later) must NOT advance stage!
    await engine.recordCleanAttempt(profile.id, 'writing', ['prep_depend_of'], {
      now: new Date(t0 + 2 * 3600_000).toISOString(),
      enforceTimeGate: true,
    });
    expect(mockDb.getMistakePatterns(profile.id)[0].probeStage).toBe(1);
    expect(mockDb.getMistakePatterns(profile.id)[0].masteryStatus).toBe('active');

    // Spaced +2d attempt advances to stage 2 -> improving
    await engine.recordCleanAttempt(profile.id, 'writing', ['prep_depend_of'], {
      now: new Date(t0 + 2 * 86_400_000).toISOString(),
      enforceTimeGate: true,
    });
    expect(mockDb.getMistakePatterns(profile.id)[0].probeStage).toBe(2);
    expect(mockDb.getMistakePatterns(profile.id)[0].masteryStatus).toBe('improving');
  });
});
