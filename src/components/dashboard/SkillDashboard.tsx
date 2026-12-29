import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { formatCefrPlusLevel, isRetestReady, SKILL_LABELS } from '../../domain/cefr';
import type { SkillType } from '../../domain/types';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { DailySessionRunner } from '../session/DailySessionRunner';
import { Button } from '../ui/button';
import { FluencyArcGauge, SkillProgressRing } from '../ui/gauges';
import { Progress } from '../ui/progress';
import { LevelUpBanner } from './LevelUpBanner';

const SKILL_META: Record<
  SkillType,
  {
    subtitle: string;
    ctaLabel: string;
    color: string;
    ladderColor: string;
  }
> = {
  listening: {
    subtitle: 'Real 45–90s YouTube clips with subtitles locked off until submit.',
    ctaLabel: 'Open theater',
    color: 'var(--vermilion)',
    ladderColor: '#F7F7F5',
  },
  speaking: {
    subtitle: 'Filler highlights, pause telemetry, and shadowable native rewrites.',
    ctaLabel: 'Open console',
    color: 'var(--ink-primary)',
    ladderColor: '#FF4D2D',
  },
  thinking: {
    subtitle: 'Timed anti-translation sprints measuring your instant reflexes.',
    ctaLabel: 'Start sprint',
    color: 'var(--vermilion)',
    ladderColor: '#FF4D2D',
  },
  writing: {
    subtitle: 'Conversational, Concise, and Professional tones with L1 diffs.',
    ctaLabel: 'Open diff desk',
    color: 'var(--status-positive)',
    ladderColor: '#F7F7F5',
  },
};

function StudioCardArt({ skill }: { skill: SkillType }) {
  if (skill === 'listening') {
    return (
      <div className="h-[88px] rounded-[14px] bg-[var(--obsidian-canvas)] px-4 flex items-center justify-center overflow-hidden">
        <svg viewBox="0 0 180 56" className="w-full h-12" aria-hidden="true">
          <path
            d="M4 28 C 28 8, 52 48, 78 28 S 132 8, 176 28"
            fill="none"
            stroke="rgba(248,249,251,0.28)"
            strokeWidth="1.8"
          />
          <path
            d="M4 28 C 30 46, 56 10, 82 28 S 136 46, 176 28"
            fill="none"
            stroke="#FF5232"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="90" cy="28" r="10" fill="#FF5232" />
          <polygon points="88,24 88,32 95,28" fill="#171C26" />
        </svg>
      </div>
    );
  }
  if (skill === 'speaking') {
    return (
      <div className="h-[88px] rounded-[14px] bg-[var(--bg-inset)] px-4 flex items-center justify-center gap-2">
        {[28, 54, 86, 46, 92, 60, 74, 38, 24].map((h, i) => (
          <span
            key={i}
            className="w-1.5 rounded-full"
            style={{
              height: `${Math.round(h * 0.56)}px`,
              backgroundColor:
                i === 2 || i === 4
                  ? 'var(--vermilion)'
                  : i > 6
                    ? 'var(--border-strong)'
                    : 'var(--ink-primary)',
            }}
          />
        ))}
      </div>
    );
  }
  if (skill === 'thinking') {
    return (
      <div className="h-[88px] rounded-[14px] bg-[var(--obsidian-canvas)] flex items-center justify-center">
        <svg viewBox="0 0 68 68" className="h-14 w-14" aria-hidden="true">
          <circle cx="34" cy="34" r="24" fill="none" stroke="#45526E" strokeWidth="5" />
          <circle
            cx="34"
            cy="34"
            r="24"
            fill="none"
            stroke="#FF5232"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="150.8"
            strokeDashoffset="36"
            transform="rotate(-90 34 34)"
          />
          <text
            x="34"
            y="38"
            textAnchor="middle"
            fill="#F8F9FB"
            fontSize="11"
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            20s
          </text>
        </svg>
      </div>
    );
  }
  return (
    <div className="h-[88px] rounded-[14px] bg-[var(--bg-inset)] px-4 flex flex-col justify-center gap-2.5">
      <div className="flex items-center gap-2">
        <span className="h-1.5 w-14 rounded-full bg-[#DC2626]/75" />
        <span className="h-1.5 w-16 rounded-full bg-[#15803D]/70" />
      </div>
      <span className="h-1.5 w-full rounded-full bg-[var(--ink-primary)]" />
      <span className="h-1.5 w-3/4 rounded-full bg-[var(--border-strong)]" />
    </div>
  );
}

export function SkillDashboard() {
  const { profile, skills, navigate, setRoute } = useApp();
  const [retestSkill, setRetestSkill] = useState<SkillType | null>(null);
  const dueSkills = skills.filter((row) => isRetestReady(row));

  const avgScore =
    skills.length > 0
      ? Math.round(skills.reduce((sum, item) => sum + item.numericScore, 0) / skills.length)
      : 0;
  const minSessionsRemaining =
    skills.length > 0
      ? Math.min(
          ...skills.map((item) => Math.max(0, item.retestThreshold - item.sessionsSinceRetest)),
        )
      : 12;
  const placementDone = Boolean(profile?.placementCompleted);

  const focusSkill =
    skills.length > 0
      ? skills.reduce((lowest, current) =>
          current.numericScore < lowest.numericScore ? current : lowest,
        ).skill
      : null;

  const focusRow = focusSkill ? (skills.find((s) => s.skill === focusSkill) ?? null) : null;
  const secondarySkills = skills.filter((s) => s.skill !== focusSkill);

  const handleOpenSkill = (skill: SkillType) => {
    navigate('practice', { practiceTab: skill as PracticeTab });
  };

  return (
    <div className="space-y-8">
      {/* Full-Width Pitch Obsidian Hero Command Stage with Acoustic Contour SVG */}
      <section className="relative overflow-hidden rounded-[26px] bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border border-[var(--obsidian-border)] shadow-[var(--surface-shadow-lg)] p-6 sm:p-8 lg:p-10">
        {/* Architectural Acoustic Contour Wave Art */}
        <svg
          viewBox="0 0 1200 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-90"
          aria-hidden="true"
        >
          <path
            d="M0 130 C 180 70, 340 165, 560 110 S 940 50, 1200 118"
            fill="none"
            stroke="rgba(247,247,245,0.08)"
            strokeWidth="1.2"
          />
          <path
            d="M0 148 C 210 92, 390 176, 620 124 S 980 68, 1200 136"
            fill="none"
            stroke="rgba(247,247,245,0.05)"
            strokeWidth="1.2"
          />
          <path
            d="M0 118 C 190 158, 410 74, 650 118 S 960 148, 1200 92"
            fill="none"
            stroke="rgba(255,77,45,0.42)"
            strokeWidth="1.6"
          />
        </svg>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1.2fr_0.62fr_0.96fr] gap-6 lg:gap-7 items-center">
          {/* Greeting & Primary CTA */}
          <div className="space-y-4">
            <p className="font-mono-metric text-[11px] font-medium text-[var(--obsidian-muted)]">
              {(profile?.nativeLanguages ?? ['french', 'arabic'])
                .map((l) => l.slice(0, 2).toUpperCase())
                .join(' / ')}{' '}
              track ·{' '}
              {dueSkills.length > 0 ? 'Re-test ready' : `${minSessionsRemaining} until re-test`}
            </p>
            <h1 className="font-display text-[2.1rem] sm:text-[2.7rem] lg:text-[2.85rem] font-semibold tracking-[-0.032em] leading-[1.05] text-[var(--obsidian-ink)]">
              {profile?.displayName
                ? `Ready, ${profile.displayName}. Keep your output pace steady.`
                : 'Your output pace is steady.'}
            </h1>
            <p className="text-[13px] sm:text-sm leading-relaxed text-[var(--obsidian-muted)] max-w-[44ch]">
              Each skill is graded independently from A1 to C2 with accent-neutral rubrics and live
              transfer tracking.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant="vermilion"
                onClick={() =>
                  placementDone && focusSkill ? handleOpenSkill(focusSkill) : setRoute('placement')
                }
              >
                {placementDone && focusSkill
                  ? `Open ${SKILL_LABELS[focusSkill]}`
                  : 'Start placement test'}
              </Button>
              {placementDone ? (
                <Button variant="dark" size="sm" onClick={() => setRoute('placement')}>
                  <SlidersHorizontal size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Retake placement test</span>
                </Button>
              ) : null}
            </div>
          </div>

          {/* Nested Architectural Slate Output Ratio Arc Gauge */}
          <div className="rounded-[20px] bg-[var(--obsidian-card)] border border-[var(--obsidian-border)] p-5 flex flex-col items-center justify-center gap-3">
            <FluencyArcGauge
              value={avgScore}
              label="Output ratio"
              size={156}
              accentColor="#FF5232"
              trackColor="#465370"
              valueColor="#F8F9FB"
              labelColor="#C4CDDF"
              showPercent
            />
            <div className="w-full flex items-center justify-between text-[11px] font-mono-metric text-[var(--obsidian-muted)] pt-2 border-t border-[var(--obsidian-border)]">
              <span>{skills.length} skills</span>
              <span>{dueSkills.length > 0 ? 'Test due' : `${minSessionsRemaining} left`}</span>
            </div>
          </div>

          {/* Nested Architectural Slate Unified CEFR A1–C2 Multi-Skill Ladder */}
          <div className="rounded-[20px] bg-[var(--obsidian-card)] border border-[var(--obsidian-border)] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--obsidian-ink)]">CEFR A1–C2 Ladder</p>
              <span className="font-mono-metric text-[10px] text-[var(--obsidian-muted)]">
                Independent
              </span>
            </div>
            <div className="space-y-3">
              {skills.map((item) => {
                const meta = SKILL_META[item.skill];
                return (
                  <div key={item.skill} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--obsidian-ink)]">
                        {SKILL_LABELS[item.skill]}
                      </span>
                      <span
                        className="font-mono-metric font-semibold"
                        style={{ color: meta.ladderColor === '#FF4D2D' ? '#FF9480' : '#F8F9FB' }}
                      >
                        {formatCefrPlusLevel(item.cefrLevel, item.numericScore)} ·{' '}
                        {Math.round(item.numericScore)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#45526E] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(8, Math.round(item.numericScore))}%`,
                          backgroundColor: meta.ladderColor === '#FF4D2D' ? '#FF5232' : '#F8F9FB',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <LevelUpBanner dueSkills={dueSkills} onStartRetest={(skill) => setRetestSkill(skill)} />

      {/* Today's Training Floor — Soft Mist-Slate Focus Next + 3 Chalk Studio Cards */}
      <section aria-label="Independent skill CEFR levels" className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-[1.75rem] sm:text-[2.1rem] font-semibold tracking-[-0.03em]">
            Today&apos;s training floor
          </h2>
          <span className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
            4 Studios · 1 Focus next
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.35fr_0.9fr_0.9fr_0.9fr]">
          {focusRow ? (
            <button
              key={focusRow.skill}
              type="button"
              onClick={() => handleOpenSkill(focusRow.skill)}
              className="group w-full h-full text-left rounded-[22px] bg-[var(--bg-featured)] text-[var(--ink-primary)] border-[1.5px] border-[var(--vermilion-border)] shadow-[var(--surface-shadow)] p-6 flex flex-col justify-between gap-6 cursor-pointer transition-transform duration-150 hover:-translate-y-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vermilion)]"
            >
              <div className="w-full flex items-start justify-between gap-3">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[var(--vermilion-soft)] border border-[var(--vermilion-border)] text-[var(--on-vermilion-soft)] font-mono-metric text-[11px] font-semibold">
                  Focus next · {SKILL_LABELS[focusRow.skill]}
                </span>
                <span className="font-mono-metric text-[11px] text-[var(--ink-tertiary)]">
                  {focusRow.sessionsSinceRetest}/{focusRow.retestThreshold}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <h3 className="font-display text-[1.6rem] sm:text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--ink-primary)]">
                    Sharpen your {SKILL_LABELS[focusRow.skill].toLowerCase()} output.
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)] max-w-[32ch]">
                    {SKILL_META[focusRow.skill].subtitle}
                  </p>
                </div>

                <SkillProgressRing
                  value={focusRow.numericScore}
                  size={66}
                  strokeWidth={6}
                  color="var(--vermilion)"
                  trackColor="var(--border-strong)"
                >
                  <span className="font-mono-metric text-xs font-semibold text-[var(--ink-primary)]">
                    {formatCefrPlusLevel(focusRow.cefrLevel, focusRow.numericScore)}
                  </span>
                </SkillProgressRing>
              </div>

              <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="font-mono-metric text-xs text-[var(--ink-secondary)]">
                  Score {Math.round(focusRow.numericScore)}/100 · Accent-neutral
                </span>
                <span className="inline-flex items-center min-h-[38px] px-4 rounded-full bg-[var(--vermilion)] text-[var(--on-vermilion)] text-xs font-bold group-hover:bg-[var(--vermilion-hover)] transition-colors">
                  Open studio
                </span>
              </div>
            </button>
          ) : null}

          {secondarySkills.map((item) => {
            const meta = SKILL_META[item.skill];
            return (
              <button
                key={item.skill}
                type="button"
                onClick={() => handleOpenSkill(item.skill)}
                className="group w-full h-full text-left rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--surface-shadow)] p-5 flex flex-col justify-between gap-4 cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] hover:-translate-y-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vermilion)]"
              >
                <div className="w-full space-y-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-metric">
                    <span className="font-semibold text-[var(--ink-secondary)]">
                      {SKILL_LABELS[item.skill]}
                    </span>
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {formatCefrPlusLevel(item.cefrLevel, item.numericScore)} ·{' '}
                      {Math.round(item.numericScore)}
                    </span>
                  </div>

                  <StudioCardArt skill={item.skill} />

                  <div className="space-y-1">
                    <h3 className="text-[16px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                      {SKILL_LABELS[item.skill]} studio
                    </h3>
                    <p className="text-[12px] leading-relaxed text-[var(--ink-secondary)]">
                      {meta.subtitle}
                    </p>
                  </div>
                </div>

                <div className="w-full space-y-2 pt-1">
                  <Progress
                    value={item.sessionsSinceRetest}
                    max={item.retestThreshold}
                    indicatorColor={meta.color}
                    aria-label={`${SKILL_LABELS[item.skill]} sessions until re-test`}
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-metric text-[11px] text-[var(--ink-tertiary)]">
                      {item.sessionsSinceRetest}/{item.retestThreshold}
                    </span>
                    <span className="font-semibold text-[var(--ink-primary)] group-hover:text-[var(--on-vermilion-soft)] transition-colors">
                      {meta.ctaLabel}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <DailySessionRunner
        activeRetestSkill={retestSkill}
        onClearRetest={() => setRetestSkill(null)}
        isPrimary={placementDone}
      />
    </div>
  );
}
