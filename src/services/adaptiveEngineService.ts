import {
  evaluatePromotionDecision,
  isRetestReady,
  type PromotionDecision,
} from '../domain/cefr';
import { DailySessionPlanSchema } from '../domain/schemas';
import type {
  CefrLevel,
  DailySessionItem,
  DailySessionPlan,
  DetectedMistake,
  MistakePattern,
  SkillLevel,
  SkillType,
} from '../domain/types';
import { newUuid, stableId } from '../lib/hash';
import { defaultMockCoachRepository } from '../repositories/mockCoachRepository';
import type { CoachRepository } from '../repositories/types';
import {
  DeterministicLocalEmbeddingAdapter,
  type EmbeddingAdapter,
} from './adapters/embeddingAdapter';
import { MockLLMAdapter } from './adapters/llmAdapter';
import { MockYouTubeTranscriptProvider } from './adapters/youtubeAdapter';
import { AIGradingService } from './aiGradingService';
import { YouTubePipelineService } from './youtubePipelineService';

const ALL_SKILLS: readonly SkillType[] = ['listening', 'speaking', 'thinking', 'writing'];

export const IMPROVING_STREAK_THRESHOLD = 2;
export const RESOLVED_STREAK_THRESHOLD = 4;
export const SIMILARITY_THRESHOLD = 0.85;
export const SPACING_INTERVALS_DAYS = [1, 3, 10, 30, 90] as const;

export type AntiRedundancyBypassReason = 'mirror_task' | 'compression_432' | 'mistake_probe';

/**
 * Duolingo Half-Life Regression (Settles & Meeder, 2016) recall estimate: p = 2^(-delta/h).
 */
export function computeHlrRecall(elapsedDays: number, halfLifeDays: number): number {
  const safeDelta = Math.max(0, elapsedDays);
  const safeHalfLife = Math.max(0.25, halfLifeDays);
  return Math.round(Math.pow(2, -safeDelta / safeHalfLife) * 1000) / 1000;
}

const PROCEDURAL_DOMAINS = [
  'shipping deadlines',
  'remote mentorship',
  'pricing experiments',
  'sleep routines',
  'stadium acoustics',
  'documentary editing',
  'battery recycling',
  'museum curation',
  'street architecture',
  'micro-logistics',
  'open-source governance',
  'culinary fermentation',
  'alpine weather alerts',
  'public library design',
  'youth coaching ethics',
  'railway scheduling',
  'biotech clinical trials',
  'acoustic guitar luthiery',
  'coastal erosion defense',
  'hospital triage software',
  'film score orchestration',
  'independent bookstores',
  'renewable grid storage',
  'urban cycling corridors',
  'artisan ceramic kilns',
  'satellite debris tracking',
  'maritime container routing',
  'vertical greenhouse farms',
  'regional news verification',
  'community theater budgets',
  'emergency radio protocols',
  'minimalist packaging',
  'mountain rescue logistics',
  'archival film restoration',
  'pediatric vaccine outreach',
  'coffee roasting profiles',
  'solar desalination plants',
  'historical map digitization',
  'chess endgame psychology',
  'adaptive sports prosthetics',
];

const PROCEDURAL_ANGLES = [
  'hidden bottleneck',
  'ethical compromise',
  'budget reversal',
  'stakeholder skepticism',
  'unexpected windfall',
  'cultural misunderstanding',
  'regulatory constraint',
  'legacy debt audit',
  'silent minority objection',
  'post-mortem retrospective',
  'supply shortage crisis',
  'conflicting field telemetry',
  'second-order consequence',
  'generational expectation gap',
  'over-automation risk',
  'onboarding friction spike',
];

const PROCEDURAL_REGISTERS = [
  'blunt boardroom memo',
  'calm corridor voice note',
  'skeptical journalist interview',
  'diplomatic partner negotiation',
  'reassuring incident briefing',
  'sharp podcast rebuttal',
  'concise mentor critique',
  'candid peer debrief',
  'pragmatic grant defense',
  'warm newcomer walkthrough',
];

const PROCEDURAL_CONSTRAINTS = [
  'with zero jargon',
  'citing one counter-example',
  'acknowledging uncertainty first',
  'proposing a reversible experiment',
  'under a 48-hour freeze',
  'without blaming individuals',
  'comparing short-term vs decade horizons',
  'highlighting what gets cut today',
  'framing cost as opportunity loss',
  'ending with a verifiable milestone',
];

export interface RetestSubmission {
  transcriptOrText: string;
  fillerCount?: number;
  responseLatencyMs?: number | null;
}

export interface LevelUpRetestOutcome {
  skill: SkillType;
  decision: PromotionDecision;
  updatedSkill: SkillLevel;
  modelUsed: string;
  overallScore: number;
}

/**
 * Adaptive Engine Service:
 * - Mistake Memory upsert & mastery transitions (active -> improving -> resolved)
 * - 2-Year Anti-Redundancy procedural Daily Session Builder (item_key + cosine < 0.85)
 * - Periodic Level-Up Re-test trigger & atomic promotion/hold/demotion rules
 *
 * Uses CoachRepository strictly — zero direct mockDb imports.
 */
export class AdaptiveEngineService {
  private readonly repository: CoachRepository;
  private readonly embeddings: EmbeddingAdapter;
  private readonly youtube: YouTubePipelineService;
  private readonly grading: AIGradingService;
  private seedCounter = 0;

  constructor(options?: {
    repository?: CoachRepository;
    embeddings?: EmbeddingAdapter;
    youtube?: YouTubePipelineService;
    grading?: AIGradingService;
  }) {
    this.repository = options?.repository ?? defaultMockCoachRepository;
    this.embeddings = options?.embeddings ?? new DeterministicLocalEmbeddingAdapter();
    const sharedLlm = new MockLLMAdapter();
    this.youtube =
      options?.youtube ??
      new YouTubePipelineService(new MockYouTubeTranscriptProvider(), sharedLlm, this.repository);
    this.grading = options?.grading ?? new AIGradingService(sharedLlm, undefined, this.repository);
  }

  public async recordMistakes(
    userId: string,
    skill: SkillType,
    mistakes: DetectedMistake[],
  ): Promise<MistakePattern[]> {
    const now = new Date().toISOString();
    const existingList = await this.repository.getMistakePatterns(userId);
    const updated: MistakePattern[] = [];

    for (const item of mistakes) {
      const found = existingList.find((row) => row.patternCode === item.patternCode);
      if (found) {
        const next: MistakePattern = {
          ...found,
          skill: item.skill || skill,
          occurrences: found.occurrences + 1,
          cleanStreak: 0,
          masteryStatus: 'active',
          badExample: item.badExample,
          goodExample: item.goodExample,
          explanation: item.explanation,
          lastSeenAt: now,
          resolvedAt: null,
          updatedAt: now,
        };
        updated.push(await this.repository.upsertMistakePattern(next));
      } else {
        const created: MistakePattern = {
          id: stableId('mp'),
          userId,
          skill: item.skill || skill,
          patternCode: item.patternCode,
          category: item.category,
          label: item.label,
          l1Transfer: item.l1Transfer,
          badExample: item.badExample,
          goodExample: item.goodExample,
          explanation: item.explanation,
          occurrences: 1,
          cleanStreak: 0,
          masteryStatus: 'active',
          lastSeenAt: now,
          resolvedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        updated.push(await this.repository.upsertMistakePattern(created));
      }
    }

    return updated;
  }

  public async recordCleanAttempt(
    userId: string,
    _skill: SkillType,
    drilledPatternCodes: string[],
    options?: { now?: string; obligatoryContext?: boolean; enforceTimeGate?: boolean },
  ): Promise<MistakePattern[]> {
    const nowIso = options?.now ?? new Date().toISOString();
    const nowMs = Date.parse(nowIso);
    const enforceTimeGate = options?.enforceTimeGate ?? false;
    const obligatoryContext = options?.obligatoryContext ?? true;
    const existingList = await this.repository.getMistakePatterns(userId);
    const changed: MistakePattern[] = [];

    for (const code of drilledPatternCodes) {
      const found = existingList.find((row) => row.patternCode === code);
      if (!found) continue;
      if (!obligatoryContext) {
        // Learner avoided target structure — do NOT advance mastery.
        continue;
      }

      const gateBlocked =
        enforceTimeGate && found.nextProbeAt && nowMs < Date.parse(found.nextProbeAt);
      const obligatoryAttempts = (found.obligatoryAttempts ?? 0) + 1;

      if (gateBlocked) {
        const recorded: MistakePattern = {
          ...found,
          obligatoryAttempts,
          updatedAt: nowIso,
        };
        changed.push(await this.repository.upsertMistakePattern(recorded));
        continue;
      }

      const cleanStreak = found.cleanStreak + 1;
      const nextStage = Math.min(SPACING_INTERVALS_DAYS.length, (found.probeStage ?? 0) + 1);
      const nextIntervalDays =
        SPACING_INTERVALS_DAYS[Math.min(SPACING_INTERVALS_DAYS.length - 1, nextStage - 1)];
      const halfLifeDays = Math.min(90, Math.round((found.halfLifeDays ?? 1) * 2 * 100) / 100);
      const nextProbeAt = new Date(nowMs + nextIntervalDays * 86_400_000).toISOString();

      const masteryStatus = enforceTimeGate
        ? nextStage >= 3
          ? 'resolved'
          : nextStage >= 2
            ? 'improving'
            : 'active'
        : cleanStreak >= RESOLVED_STREAK_THRESHOLD
          ? 'resolved'
          : cleanStreak >= IMPROVING_STREAK_THRESHOLD
            ? 'improving'
            : 'active';

      const next: MistakePattern = {
        ...found,
        cleanStreak,
        masteryStatus,
        resolvedAt: masteryStatus === 'resolved' ? (found.resolvedAt ?? nowIso) : null,
        lastCleanAt: nowIso,
        nextProbeAt,
        halfLifeDays,
        probeStage: nextStage,
        obligatoryAttempts,
        updatedAt: nowIso,
      };
      changed.push(await this.repository.upsertMistakePattern(next));
    }

    return changed;
  }

  public async getWeaknessQueue(
    userId: string,
    includeResolved = false,
  ): Promise<MistakePattern[]> {
    const rows = await this.repository.getMistakePatterns(userId);
    const filtered = includeResolved
      ? rows
      : rows.filter((row) => row.masteryStatus !== 'resolved');

    const statusWeight = (status: MistakePattern['masteryStatus']) =>
      status === 'active' ? 100 : status === 'improving' ? 40 : 0;

    return [...filtered].sort((a, b) => {
      const scoreA =
        statusWeight(a.masteryStatus) + a.occurrences * 10 + (a.l1Transfer !== 'none' ? 5 : 0);
      const scoreB =
        statusWeight(b.masteryStatus) + b.occurrences * 10 + (b.l1Transfer !== 'none' ? 5 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.lastSeenAt.localeCompare(a.lastSeenAt);
    });
  }

  public async getDueRetests(
    userId: string,
    options?: { enforceTrailingAvg?: boolean },
  ): Promise<SkillLevel[]> {
    const levels = await this.repository.getSkillLevels(userId);
    if (options?.enforceTrailingAvg) {
      return levels.filter((row) => isRetestReady(row));
    }
    return levels.filter((row) => row.sessionsSinceRetest >= row.retestThreshold);
  }

  public async isRedundantForUser(
    userId: string,
    skill: SkillType,
    itemKey: string,
    embedding: number[],
    threshold = SIMILARITY_THRESHOLD,
    options?: { bypassReason?: AntiRedundancyBypassReason },
  ): Promise<{ isRedundant: boolean; maxSimilarity: number; bypassed?: boolean }> {
    // Whitelist longitudinal 60-day Mirror Tasks, Micro-4/3/2 repeats, and Mistake Memory probes.
    if (options?.bypassReason) {
      return { isRedundant: false, maxSimilarity: 0, bypassed: true };
    }
    const result = await this.repository.checkPromptRedundancy(
      userId,
      skill,
      itemKey,
      embedding,
      threshold,
    );
    return {
      isRedundant: result.isRedundant,
      maxSimilarity: result.maxSimilarity,
    };
  }

  public buildMirrorTaskPrompt(skill: SkillType, cefr: CefrLevel): DailySessionItem {
    return {
      skill,
      itemKind: 'prompt',
      itemKey: `mirror:${skill}:${cefr}`,
      title: '60-Day Longitudinal Mirror Task',
      promptText:
        'Re-answer your Day 1 benchmark prompt without looking back. Compare your mid-clause pauses and mean length of run (MLR) directly.',
      targetCefr: cefr,
      topicTags: ['mirror', 'benchmark'],
      targetedMistakes: [],
    };
  }

  private buildProceduralCandidate(
    skill: SkillType,
    cefr: CefrLevel,
    interests: string[],
    targetedMistake: MistakePattern | undefined,
    attemptOffset: number,
  ): {
    itemKey: string;
    title: string;
    promptText: string;
    topicTags: string[];
    topicSignature: string;
    targetedCodes: string[];
  } {
    const seq = this.seedCounter + attemptOffset;
    const domainPool =
      interests.length > 0 && seq % 3 === 0
        ? interests.map(
            (interest, idx) =>
              `${interest} ${PROCEDURAL_DOMAINS[(seq + idx * 5) % PROCEDURAL_DOMAINS.length]}`,
          )
        : PROCEDURAL_DOMAINS;
    const domain =
      domainPool[
        (seq * 7 +
          (skill === 'speaking' ? 3 : skill === 'thinking' ? 11 : skill === 'writing' ? 19 : 23)) %
          domainPool.length
      ];
    const angle = PROCEDURAL_ANGLES[(seq * 5 + skill.length * 3) % PROCEDURAL_ANGLES.length];
    const register =
      PROCEDURAL_REGISTERS[(seq * 3 + (skill === 'writing' ? 2 : 5)) % PROCEDURAL_REGISTERS.length];
    const constraint = PROCEDURAL_CONSTRAINTS[(seq * 11 + 1) % PROCEDURAL_CONSTRAINTS.length];

    const mistakeClause = targetedMistake
      ? ` Target phrasing: avoid "${targetedMistake.badExample}" and use "${targetedMistake.goodExample}".`
      : '';
    const title = `${domain}: ${angle}`;
    const promptText = `[${skill.toUpperCase()} ${cefr}] Deliver a ${register} covering ${domain} and its ${angle}, ${constraint}.${mistakeClause}`;
    const topicSignature = `${skill}|${domain}|${angle}|${register}|${constraint}`;
    const itemKey = `prompt:${skill}:${cefr}:${seq}:${domain.replace(/\s+/g, '_')}:${angle.replace(/\s+/g, '_')}`;

    return {
      itemKey,
      title,
      promptText,
      topicTags: [domain.split(' ')[0], angle.split(' ')[0]],
      topicSignature,
      targetedCodes: targetedMistake ? [targetedMistake.patternCode] : [],
    };
  }

  public async buildDailySession(
    userId: string,
    options?: { dayIndex?: number; similarityThreshold?: number },
  ): Promise<DailySessionPlan> {
    const [profile, skills, activeMistakes, allChunks] = await Promise.all([
      this.repository.getProfile(userId),
      this.repository.getSkillLevels(userId),
      this.getWeaknessQueue(userId, false),
      this.repository.getActiveChunks(userId),
    ]);
    if (!profile || skills.length === 0) {
      throw new Error(`Learner profile ${userId} is not initialized.`);
    }

    const nowMs = Date.now();
    const dueChunk = allChunks.find(
      (chunk) =>
        chunk.status === 'queued' &&
        nowMs >= Date.parse(chunk.eligibleAfter) &&
        nowMs <= Date.parse(chunk.expiresAt),
    );

    const threshold = options?.similarityThreshold ?? SIMILARITY_THRESHOLD;
    const dueRetestSkills = skills
      .filter((row) => row.sessionsSinceRetest >= row.retestThreshold)
      .map((row) => row.skill);
    const targetedMistakeCodes = activeMistakes.slice(0, 3).map((m) => m.patternCode);
    const items: DailySessionItem[] = [];
    const now = new Date().toISOString();

    const listeningCefr = skills.find((s) => s.skill === 'listening')?.cefrLevel ?? 'B2';
    const youtubeCandidates =
      this.repository.mode === 'mock'
        ? await this.youtube.fetchCandidateVideos(listeningCefr, profile.interests)
        : [];
    const storedUnseenClips =
      this.repository.mode === 'supabase'
        ? await this.repository.getUnseenListeningClips(userId, listeningCefr, profile.interests, 5)
        : [];

    for (const skill of ALL_SKILLS) {
      const level = skills.find((s) => s.skill === skill)?.cefrLevel ?? 'B1';
      const matchingMistake = activeMistakes.find((m) => m.skill === skill) ?? activeMistakes[0];
      let accepted: DailySessionItem | null = null;
      let acceptedEmbedding: number[] = [];
      let acceptedSignature = '';

      if (skill === 'listening' && storedUnseenClips.length > 0) {
        for (const clip of storedUnseenClips) {
          const itemKey = `clip:${clip.youtubeVideoId}:${clip.startSec}-${clip.endSec}`;
          const topicSig = `clip|${clip.title}|${clip.startSec}-${clip.endSec}|${clip.verifiedCefr}`;
          const embedding = await this.embeddings.embed(topicSig);
          const check = await this.isRedundantForUser(
            userId,
            'listening',
            itemKey,
            embedding,
            threshold,
          );
          if (!check.isRedundant) {
            accepted = {
              skill: 'listening',
              itemKind: 'clip',
              itemKey,
              title: clip.title,
              promptText: `Listen with subtitles hidden (${clip.durationSec}s, ${clip.wpm} WPM, ${clip.verifiedCefr}) and summarize the implied meaning.`,
              targetCefr: level,
              topicTags: clip.topicTags,
              targetedMistakes: matchingMistake ? [matchingMistake.patternCode] : [],
              clipId: clip.id,
            };
            acceptedEmbedding = embedding;
            acceptedSignature = topicSig;
            break;
          }
        }
      } else if (skill === 'listening' && youtubeCandidates.length > 0) {
        const dayHint = options?.dayIndex ?? this.seedCounter;
        for (let idx = 0; idx < youtubeCandidates.length; idx += 1) {
          const candidate = youtubeCandidates[(dayHint + idx) % youtubeCandidates.length];
          const sliceStartIdx = ((dayHint + idx) * 2) % 4;
          const clip = await this.youtube.buildClipFromCandidate(candidate, sliceStartIdx);
          if (!clip) continue;
          const itemKey = `clip:${clip.youtubeVideoId}:${clip.startSec}-${clip.endSec}`;
          const topicSig = `clip|${clip.title}|${clip.startSec}-${clip.endSec}|${clip.verifiedCefr}`;
          const embedding = await this.embeddings.embed(topicSig);
          const check = await this.isRedundantForUser(
            userId,
            'listening',
            itemKey,
            embedding,
            threshold,
          );
          if (!check.isRedundant) {
            accepted = {
              skill: 'listening',
              itemKind: 'clip',
              itemKey,
              title: clip.title,
              promptText: `Listen with subtitles hidden (${clip.durationSec}s, ${clip.wpm} WPM, ${clip.verifiedCefr}) and summarize the implied meaning.`,
              targetCefr: level,
              topicTags: clip.topicTags,
              targetedMistakes: matchingMistake ? [matchingMistake.patternCode] : [],
              clipId: clip.id,
            };
            acceptedEmbedding = embedding;
            acceptedSignature = topicSig;
            break;
          }
        }
      }

      if (!accepted) {
        for (let attempt = 0; attempt < 250; attempt += 1) {
          const candidate = this.buildProceduralCandidate(
            skill,
            level,
            profile.interests,
            matchingMistake,
            attempt,
          );
          const embedding = await this.embeddings.embed(candidate.topicSignature);
          const check = await this.isRedundantForUser(
            userId,
            skill,
            candidate.itemKey,
            embedding,
            threshold,
          );
          if (!check.isRedundant) {
            accepted = {
              skill,
              itemKind: 'prompt',
              itemKey: candidate.itemKey,
              title: candidate.title,
              promptText: candidate.promptText,
              targetCefr: level,
              topicTags: candidate.topicTags,
              targetedMistakes: candidate.targetedCodes,
            };
            acceptedEmbedding = embedding;
            acceptedSignature = candidate.topicSignature;
            this.seedCounter += attempt + 1;
            break;
          }
        }
      }

      if (!accepted) {
        throw new Error(`Unable to generate non-redundant prompt for skill ${skill}`);
      }

      if (dueChunk && skill === 'writing') {
        accepted = {
          ...accepted,
          promptText: `${accepted.promptText} Naturally weave in the phrase "${dueChunk.chunkText}".`,
        };
        await this.repository.markChunkReused(userId, dueChunk.id);
      }

      await this.repository.addSeenItem({
        id: stableId('seen'),
        userId,
        skill,
        itemKind: accepted.itemKind,
        itemKey: accepted.itemKey,
        clipId: accepted.clipId ?? null,
        topicSignature: acceptedSignature,
        embedding: acceptedEmbedding,
        seenAt: now,
      });

      items.push(accepted);
    }

    const sessionId = newUuid();
    const plan: DailySessionPlan = DailySessionPlanSchema.parse({
      sessionId,
      userId,
      generatedAt: now,
      dueRetestSkills,
      targetedMistakeCodes,
      items,
    });

    await this.repository.addSession({
      id: sessionId,
      userId,
      sessionType: 'daily',
      status: 'in_progress',
      targetSkills: [...ALL_SKILLS],
      planJson: plan,
      startedAt: now,
      completedAt: null,
    });

    return plan;
  }

  public async runLevelUpRetest(
    userId: string,
    skill: SkillType,
    submission: RetestSubmission,
  ): Promise<LevelUpRetestOutcome> {
    const levels = await this.repository.getSkillLevels(userId);
    const current = levels.find((row) => row.skill === skill);
    if (!current) {
      throw new Error(`Missing skill_level row for ${userId}/${skill}`);
    }

    const graded = await this.grading.gradeAttempt({
      skill: skill === 'writing' ? 'speaking' : skill,
      sessionType: 'level_up_test',
      prompt: `Periodic CEFR Level-Up Re-test (${current.cefrLevel}) for ${skill}.`,
      transcript: submission.transcriptOrText,
      fillerCount: submission.fillerCount ?? 0,
      pauseEvents: [],
      responseLatencyMs: submission.responseLatencyMs ?? null,
      targetCefr: current.cefrLevel,
    });

    const decision = evaluatePromotionDecision(
      current.cefrLevel,
      graded.result.rubric.overallScore,
      graded.result.rubric.dimensions,
      current.consecutiveLowRetests ?? 0,
    );

    const updatedBase = await this.repository.applyLevelUpRetestAtomic(
      userId,
      skill,
      decision.newCefr,
      graded.result.rubric.overallScore,
      0.86,
    );
    const updatedSkill = await this.repository.updateSkillRetestTracking(userId, skill, {
      consecutiveLowRetests: decision.consecutiveLowRetests,
    });

    return {
      skill,
      decision,
      updatedSkill: { ...updatedBase, consecutiveLowRetests: updatedSkill.consecutiveLowRetests },
      modelUsed: graded.modelUsed,
      overallScore: graded.result.rubric.overallScore,
    };
  }
}
