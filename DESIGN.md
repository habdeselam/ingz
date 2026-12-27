---
name: 'Cadence v3 — Architectural Language Studio'
description: 'Single source of truth design system for Cadence, synthesized from the 10-platform UX benchmark and Google Stitch project 11254644107161098269.'
stitchProjectUrl: 'https://stitch.google.com/projects/11254644107161098269'
---

# Cadence v3 — Design System (`DESIGN.md`)

**Architectural Language Studio** — a calm, tactile, high-precision workspace inspired by hardware audio recorders and modern editorial typography tools. Replaces gamified EdTech clutter with diagnostic clarity: hairline-divided KPI strips, independent A1–C2 CEFR grading, subtitle-free immersion, and inline non-judgmental output annotation.

- **Benchmark basis:** [design-research/DESIGN_BENCHMARK.md](./design-research/DESIGN_BENCHMARK.md) (10 platforms scraped via Firecrawl + 10 Desktop/Mobile visual captures in [design-research/screenshots](./design-research/screenshots)).
- **Stitch source project:** `https://stitch.google.com/projects/11254644107161098269` (7 generated screens: `AuthDesktop`, `AuthMobile`, `SkillDashboardDesktop`, `SkillDashboardMobile`, `ListeningStudio`, `SpeakingThinkingStudio`, `WritingStudio`).

---

## 1. Non-Negotiable Constraints

- **Do:** Crisp `1px` hairline borders, tonal surface stepping (`canvas` → `surface` → `elevated` → `inset`), `tabular-nums` monospace telemetry, obsidian `#0B0D10` 16:9 media monitor frame for subtitle-free clips, clean CSS/SVG geometry, `>= 44px` primary touch targets, and WCAG AA contrast (`>= 4.5:1` body/caption text).
- **Don't:** Cartoon mascots, glowing AI orbs, hearts/lives, streak flames, confetti, neon purple/indigo/cyan gradients, orange-magenta gradient CTAs, always-on subtitles, flashcard flip mechanics, promo banners, floating chat widgets, or `border-l-4` stripe clutter.
- **Instant Dark-Mode Switching Contract:** Preserve `.theme-switching *, .theme-switching *::before, .theme-switching *::after { transition: none !important; }` in `src/index.css` so toggling `.dark` switches every surface, border, button, badge, and tab in a single frame with zero lagging transitions.

---

## 2. Color Tokens (WCAG AA Verified)

All tokens map directly to CSS custom properties in [src/index.css](./src/index.css).

| Role / CSS Variable | Light Mode (Warm Paper) | Dark Mode (Obsidian) | Usage |
|---|---|---|---|
| `--bg-canvas` | `#F6F5F1` | `#0B0D10` | Viewport background |
| `--bg-surface` | `#FFFFFF` | `#13161B` | Primary cards, sidebar rail, modals |
| `--bg-surface-glass` | `rgba(255,255,255,0.88)` | `rgba(19,22,27,0.88)` | Mobile sticky top header & bottom nav |
| `--bg-elevated` | `#FAF9F6` | `#181C23` | Nested consoles, preview wells, recorder deck |
| `--bg-inset` | `#EFECE6` | `#1A1F26` | Segmented tracks, input wells, diffs, option rows |
| `--border-subtle` | `#E7E5DE` | `#1F252E` | Inner dividers, quiet wells |
| `--border-hairline` | `#DFDDD6` | `#262C35` | Primary `1px` card & control borders |
| `--border-strong` | `#C5C1B7` | `#39424F` | Hover borders, idle waveform bars |
| `--ink-primary` | `#14171A` | `#F2F4F7` | Headings, primary copy, KPI values |
| `--ink-secondary` | `#4E5661` | `#9AA3B0` | Descriptions, labels, inactive nav |
| `--ink-tertiary` | `#666E7A` | `#848E9D` | Captions, metadata (AA `>= 4.5:1`) |
| `--accent` | `#0E5A43` | `#23A87D` | Primary actions, active rail bar, Focus-Next pill |
| `--accent-hover` | `#0A4634` | `#2DB98B` | Primary hover |
| `--accent-soft` | `#E7F3EE` | `#0E261E` | Active nav bg, Focus-Next wash, CEFR pill fill |
| `--on-accent-soft` | `#0E5A43` | `#5CE0B1` | High-contrast ink on `--accent-soft` |
| `--accent-border` | `#BFD9CE` | `#1D483A` | Focus-Next border, CEFR badge border |
| `--on-accent` | `#FFFFFF` | `#041911` | Text/icons on `--accent` |
| `--status-positive` / bg / on-soft / border | `#136C48` / `#E8F5EE` / `#136C48` / `#B7DFCA` | `#34C78D` / `#0F291F` / `#34C78D` / `#1C4D3B` | Diff `<ins>`, clean streaks, resolved status |
| `--status-warning` / bg / on-soft / border | `#9C5706` / `#FDF4E7` / `#7C4404` / `#F0D1A5` | `#F2B84B` / `#2B200B` / `#F2B84B` / `#523B12` | Fillers (`"um"`), improving status, urgent countdown |
| `--status-danger` / bg / on-soft / border | `#B42318` / `#FDECEC` / `#B42318` / `#F5C2BE` | `#F26D62` / `#2D1311` / `#F26D62` / `#5C221E` | Diff `<del>`, L1 transfer flags, active mistakes |
| `--media-surface` | `#0B0D10` | `#0B0D10` | Dedicated studio monitor frame for 16:9 YouTube clips |
| `--media-border` | `#1F252E` | `#262C35` | Hairline border around media monitor frame |
| `--media-ink` | `#F2F4F7` | `#F2F4F7` | Title & telemetry inside monitor frame |
| `--media-ink-muted` | `#9AA3B0` | `#9AA3B0` | Speaker/accent metadata inside monitor frame |

---

## 3. Typography & Telemetry Rules

- **UI & Display Sans:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` — tight tracking (`-0.03em` display, `-0.025em` page titles, `-0.015em` card titles).
- **Telemetry Mono:** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace` with `font-variant-numeric: tabular-nums` — CEFR tiers (`A1`–`C2`), scores (`76 / 100`), durations (`60s`), speech rates (`154 WPM`), latencies (`1.20s`), countdowns (`4s left`), re-test ratios (`9/12`), diff stats (`-5 removed / +6 added`), cache hashes.
- **Scale:**
  - Auth Hero `h1`: `clamp(1.85rem, 3.3vw, 2.5rem)` / `1.12` / `600`
  - Page `h1`: `1.75rem` / `1.18` / `600`
  - Card / Studio Section `h2`: `1rem`–`1.125rem` / `1.3` / `600`
  - Body: `0.875rem`–`0.9375rem` / `1.5` / `400`
  - Labels & Telemetry Chips: `0.75rem` (`12px`) / `1.3` / `500–600`

---

## 4. Layout Grid, Spacing, Radius & Motion

- **Desktop (`>= 768px`):** Fixed `256px` left rail (`--bg-surface`, `1px` right hairline) + centered studio container (`max-w-[1120px]` on Dashboard & split studios: Listening, Speaking/Thinking, Writing; `max-w-3xl` on Weaknesses, Placement, Profile) with `32px`–`40px` horizontal padding.
- **Mobile (`< 768px`):** Single-column layout, `56px` sticky glass top header (`pt-safe`), `64px` fixed thumb-zone bottom bar (`pb-safe`), `pb-24` main scroll clearance, zero horizontal overflow (`scrollWidth <= innerWidth` at `390px`).
- **Radii:** Segmented thumb `6px`, control/button/input/inset `9px`, card `14px`, media/preview frame `16px`, pills/badges `9999px`.
- **Elevation:** Flat-first hairline craft — light mode `0 1px 2px rgba(20, 23, 26, 0.03)`; dark mode `inset 0 1px 0 rgba(255, 255, 255, 0.04)`. Zero glowing shadows.
- **Motion:** Mechanical hardware precision — `100ms ease-out` interactive states, `200ms cubic-bezier(0.2, 0, 0, 1)` surface entrances, active waveform bars only while recording/playing, full `prefers-reduced-motion` support.

---

## 5. Studio Layout & Component Specifications

1. **App Shell (`AppShell.tsx`):** Fixed `256px` rail with 4-bar `BrandMark`, `Dashboard`, `Practice`, `Weaknesses`, `Profile`, `3px` left accent bar on active route, bottom theme switch + learner initials card. Mobile sticky top bar + 4-tab pill bottom bar.
2. **Auth / Onboarding (`AuthScreen.tsx`):** Clean top bar (`Cadence / Output coach` + theme toggle), desktop split (`1.15fr / 0.85fr`): left editorial hero + `Live studio diagnostic preview` (4-skill CEFR strip with Thinking highlighted, 60s clip waveform card, inline French transfer diff); right tabbed auth card (`Sign in` / `Sign up` / `Magic link` or offline demo setup with topic chips + `Enter studio`). Mobile orders Headline → Auth card → Studio preview.
3. **Skill Dashboard (`SkillDashboard.tsx` + `DailySessionRunner.tsx` + `LevelUpBanner.tsx`):**
   - Header + `Start/Retake placement test` button.
   - Single bordered **3-column hairline KPI strip** (`Avg score /100`, `Skills 4`, `Next re-test`) with tabular mono numerals.
   - Inline emerald `Level-up re-test unlocked` banner when due.
   - `Today's adaptive session` card with `Build daily session` / `Regenerate unseen` CTA and 2×2 unseen prompt cards (`SKILL · TARGET` eyebrow + prompt + arrow).
   - 2×2 independent CEFR skill grid displaying large tabular-mono score (`76`, `64`, `61`, `78`) beside CEFR pill; lowest-scoring skill receives `--accent-soft` wash, `--accent-border`, and solid Forest Pine `Focus next` pill; footer tracks `Re-test progress X/12` + `Open ->` above the slim progress bar.
4. **Listening Studio (`ListeningStudio.tsx` + `YouTubeClipPlayer.tsx`):**
   - Two-column desktop grid (`lg:grid-cols-[1.35fr_0.95fr]`): left holds **Obsidian `#0B0D10` 16:9 media monitor frame** (`Subtitles locked off · cc_load_policy=0` top-left, slice clock top-right, emerald play control + acoustic bars in offline preview, bottom gradient bar with title/speaker + `Replay slice`), plus the `Transcript` card beneath; right holds implicit comprehension questions, Written/Spoken summary toggle, and `Submit answers & reveal transcript`.
5. **Speaking & Thinking Studio (`SpeakingThinkingStudio.tsx` + `AudioRecorder.tsx` + `ShadowPlayer.tsx`):**
   - Header with right-aligned segmented `Speaking` / `Thinking` toggle.
   - Full-width prompt bar card (`Target B1`, prompt text, `Next prompt`).
   - Full-width horizontal **studio recorder console strip** (`Ready to record` / `Recording` / `Capture complete`, mono `Latency` pill, countdown/elapsed readout, 16-bar waveform, primary record/stop/again button).
   - Post-analysis: `lg:grid-cols-2` side-by-side `Annotated transcript` (warning-tinted fillers, mono pause chips, latency band) + `Natural native rewrite` (`ShadowPlayer` inline bar with `Play rewrite`, `0.85x Slow` / `1.0x Native`, `Loop`, cache hash chip), followed by full-width hairline-divided 4-column `Accent-neutral rubric`.
6. **Writing Studio (`WritingStudio.tsx` + `WritingDiffView.tsx`):**
   - Header with right-aligned `Target CEFR · FAST_MODEL` mono badge + full-width prompt bar card.
   - Two-column desktop workspace (`lg:grid-cols-[0.88fr_1.12fr]` when results are present, clean full width prior): left holds `Raw draft` editor + live word count + `Analyze & compare tones`; right holds CEFR + score, 3-tone segmented control (`Conversational`, `Concise`, `Professional`), inline word diff well (`-X removed / +Y added`, `<del>` / `<ins>`), and selectable L1 transfer pills (`French transfer`, `Arabic transfer`, `Darja transfer`, `Style / clarity`) above an explanation well.
7. **Weaknesses Queue (`WeaknessDrillQueue.tsx`) & Placement (`PlacementFlow.tsx`):** Unified `DESIGN.md` `Card`, `Button`, `Badge`, `Textarea`, `Progress`, and `Tabs`-style segmented chrome with zero legacy inline style overrides.
