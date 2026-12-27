import type { DetectedMistake, MistakePattern, SkillType } from '../domain/types';
import { stableId } from '../lib/hash';
import { mockDb } from '../lib/mockDb';

export const IMPROVING_STREAK_THRESHOLD = 2;
export const RESOLVED_STREAK_THRESHOLD = 4;

/**
 * Adaptive Engine Service — Mistake Memory module (Sprint 4).
 * Sprint 6 extends this service with 2-year pgvector anti-redundancy daily session
 * building and periodic level-up re-test orchestration.
 */
export class AdaptiveEngineService {
  /**
   * Upserts detected mistakes into Mistake Memory.
   * Any recurrence increments `occurrences`, resets `cleanStreak = 0`,
   * and sets `masteryStatus = 'active'` (even if previously improving or resolved).
   */
  public recordMistakes(
    userId: string,
    skill: SkillType,
    mistakes: DetectedMistake[],
  ): MistakePattern[] {
    const now = new Date().toISOString();
    const existingList = mockDb.getMistakePatterns(userId);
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
        mockDb.upsertMistakePattern(next);
        updated.push(next);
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
        mockDb.upsertMistakePattern(created);
        updated.push(created);
      }
    }

    return updated;
  }

  /**
   * Records a clean attempt against targeted mistake patterns.
   * Progression: cleanStreak >= 2 -> 'improving', cleanStreak >= 4 -> 'resolved'.
   */
  public recordCleanAttempt(
    userId: string,
    _skill: SkillType,
    drilledPatternCodes: string[],
  ): MistakePattern[] {
    const now = new Date().toISOString();
    const existingList = mockDb.getMistakePatterns(userId);
    const changed: MistakePattern[] = [];

    for (const code of drilledPatternCodes) {
      const found = existingList.find((row) => row.patternCode === code);
      if (!found) continue;
      const cleanStreak = found.cleanStreak + 1;
      const masteryStatus =
        cleanStreak >= RESOLVED_STREAK_THRESHOLD
          ? 'resolved'
          : cleanStreak >= IMPROVING_STREAK_THRESHOLD
            ? 'improving'
            : 'active';

      const next: MistakePattern = {
        ...found,
        cleanStreak,
        masteryStatus,
        resolvedAt: masteryStatus === 'resolved' ? found.resolvedAt ?? now : null,
        updatedAt: now,
      };
      mockDb.upsertMistakePattern(next);
      changed.push(next);
    }

    return changed;
  }

  /**
   * Returns weakness queue sorted by priority: active first, then improving,
   * weighted by occurrence count, L1 transfer specificity, and recency.
   */
  public getWeaknessQueue(
    userId: string,
    includeResolved = false,
  ): MistakePattern[] {
    const rows = mockDb.getMistakePatterns(userId);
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
}
