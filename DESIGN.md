# Cadence v5 — Design System (Single Source of Truth)

Editorial-grade adult English output coaching school combining **Gallery Chalk** warmth (`#FBFBF9`), **Pitch Obsidian** cinema contrast bands (`#090A0F`), **Obsidian Ink** primary pills (`#0D0E12`), and **Signal Vermilion** telemetry accents (`#FF4D2D`) — paired with bespoke architectural inline SVG studio artwork.

Inspired by the Top-50 Learning Platforms teardown ([TOP_50_BENCHMARK.md](./design-research/TOP_50_BENCHMARK.md)): Brilliant.org (gallery chalk, serif authority, fanned interactive vector card deck), MasterClass (pitch-black cinema canvas), Babbel (warm gallery canvas + vermilion), Promova ("Speak before you're ready"), Lingoda (docked credibility metric strip), Preply (fluency arc gauge & ratio bars), Teenage Engineering (hardware broadcast REC deck), and DeepL Write (calm 2-column split diff desk).

---

## 1. Color Tokens

### Light Mode (Gallery Chalk + Pitch Obsidian Stage Contrast)
| Token | Value | Role |
|---|---|---|
| `--bg-canvas` | `#FBFBF9` | Primary Gallery Chalk editorial background |
| `--bg-surface` | `#FFFFFF` | Elevated cards, inputs, auth card |
| `--bg-surface-glass` | `rgba(251, 251, 249, 0.88)` | Sticky floating glass pill navigation |
| `--bg-elevated` | `#F7F6F2` | Secondary controls, subtle nested panels |
| `--bg-inset` | `#F3F2EE` | Segmented tab tracks, progress bar tracks |
| `--border-subtle` | `#ECEAE4` | Quiet internal dividers |
| `--border-hairline` | `#E6E4DE` | Crisp 1px card and control borders |
| `--border-strong` | `#D1CEC5` | Hover/active borders |
| `--ink-primary` | `#0D0E12` | Primary headings, body emphasis, primary pill bg |
| `--ink-secondary` | `#4A4B4E` | Supporting prose (WCAG AA > 8:1 on chalk) |
| `--ink-tertiary` | `#66676B` | Muted labels, metadata (WCAG AA > 5.4:1 on chalk) |

### Pitch Obsidian Contrast Surfaces (Always Dark — Both Modes)
| Token | Value | Role |
|---|---|---|
| `--obsidian-canvas` | `#090A0F` | Full-bleed Hero Command Stage, CEFR band, Cinema theater |
| `--obsidian-card` | `#12141C` | Nested stage cards, Focus Next hero card, REC console |
| `--obsidian-elevated` | `#1A1D28` | Secondary obsidian pills & hover surfaces |
| `--obsidian-border` | `#232632` | Crisp dark 1px hairline border |
| `--obsidian-ink` | `#F7F7F5` | Crisp headline & body ink on obsidian |
| `--obsidian-muted` | `#A4A6B0` | Secondary muted copy on obsidian (WCAG AA > 7.5:1) |

### Signature Accent — Signal Vermilion
| Token | Value | Role |
|---|---|---|
| `--vermilion` | `#FF4D2D` | Live REC lamp, hero progress arc, cinema Play pill, L1 highlight |
| `--vermilion-hover` | `#E03A1B` | Hover state for solid vermilion CTAs |
| `--vermilion-dark` | `#FF5A3C` | Dark-mode calibrated vermilion |
| `--vermilion-soft` | `#FFEDE9` | Light-mode soft vermilion tint |
| `--on-vermilion` | `#090A0F` | High-contrast ink on solid `#FF4D2D` (5.53:1 WCAG AA) |
| `--on-vermilion-soft` | `#BA1D00` | High-contrast text on `#FFEDE9` (7.1:1 WCAG AA) |

### Semantic Status & Diff Tokens
| Token | Light | Dark | Role |
|---|---|---|---|
| Positive / Added | `#15803D` / `#ECFDF3` / `#14532D` | `#34D399` / `#0B2C22` / `#6EE7B7` | Resolved patterns, `<ins>` diff tokens |
| Warning / Filler | `#B45309` / `#FFFBEB` / `#92400E` | `#FBBF24` / `#2F210B` / `#FCD34D` | Filler highlights, improving patterns |
| Danger / Removed | `#B91C1C` / `#FFEDEA` / `#991B1B` | `#F87171` / `#35151A` / `#FCA5A5` | Active errors, `<del>` diff tokens |

### Dark Mode (`.dark` — Velvet Broadcast Obsidian)
- `--bg-canvas`: `#090A0F`
- `--bg-surface`: `#12141C`
- `--bg-surface-glass`: `rgba(18, 20, 28, 0.88)`
- `--bg-elevated`: `#1A1D28`
- `--bg-inset`: `#202432`
- `--border-subtle`: `#1C1F2B`
- `--border-hairline`: `#262A38`
- `--border-strong`: `#3A3F52`
- `--ink-primary`: `#F7F7F5`
- `--ink-secondary`: `#ABAAB0`
- `--ink-tertiary`: `#8A8D99`
- `--nav-active-bg`: `#F7F7F5` / `--nav-active-ink`: `#090A0F`

---

## 2. Typography Triad
- **Display & Editorial Serif (`Fraunces`):** Optical serif (`500`, `600`, `700` + subtle italic), tight negative tracking (`-0.03em` to `-0.035em`). Used for monumental hero headlines, landing section titles, dashboard stage greetings, and studio page titles.
- **UI & Body (`Plus Jakarta Sans`):** Clean modern geometric-humanist sans (`400`–`800`). Controls, body prose, buttons, cards.
- **Telemetry (`JetBrains Mono`):** `tabular-nums`, `500`–`600`. Strictly for CEFR tiers (`A1`–`C2`), WPM, latency timers, clock readouts, cache hashes, and diff stats.

---

## 3. Architecture & Layout Rules
- **No left admin sidebar.** Floating glass pill top bar on desktop (`max-w-[1200px]`), floating obsidian capsule bottom dock on mobile (`390×844`) with `pb-28` on `<main>`.
- **Full-Bleed Contrast Rhythm:** Alternate calm Gallery Chalk sections (`#FBFBF9`) with dramatic Pitch Obsidian bands (`#090A0F`):
  - **Landing Page:** Sticky glass nav → Monumental `Fraunces` hero + fanned 5-card studio arc → Docked 4-metric credibility strip → Interactive 4-Studio Demo tabs → Full-bleed Pitch Obsidian band (Passive Apps vs. Cadence + CEFR A1–C2 Multi-Skill Ladder) → Interactive FR/AR/DZ Transfer Lab → Embedded `#auth-studio` conversion card → Quiet editorial footer.
  - **Authenticated Dashboard:** Full-bleed Pitch Obsidian Hero Command Stage (fine SVG acoustic contour wave art + `Fraunces` greeting + Vermilion `FluencyArcGauge` + Unified CEFR A1–C2 Ladder + Vermilion CTA) → Level-Up Banner & Daily Session → Asymmetric Today's Training Floor (Pitch Obsidian **Focus Next** card + 3 illustrated Gallery Chalk studio cards with bespoke inline SVG micro-art).
  - **Listening Cinema Studio:** Persistent 4-skill switcher → Full-bleed Pitch Obsidian cinema theater (`Subtitles locked off · cc_load_policy=0`, SVG acoustic waves, Vermilion Play trigger) → Chalk Implicit Comprehension & Transcript Reveal Gate.
  - **Speaking & Thinking Broadcast Console:** Persistent 4-skill switcher → Hardware-inspired Pitch Obsidian REC console (Vermilion REC lamp, ring timer, bold vertical waveform bars, latency readout) → Chalk Captured Transcript (filler & pause pills) + Natural Native Rewrite + Shadow Audio bar + Accent-Neutral Rubric rings.
  - **Writing Editorial Diff Desk:** Persistent 4-skill switcher → Calm 2-column split desk (`Raw draft` left, pill tone switcher `Conversational | Concise | Professional` + inline `<del>`/`<ins>` diff tokens + FR/AR/DZ transfer cards right).

---

## 4. Explicit Bans (From Top-50 Audit)
- Zero discount, promo, or sale countdown ribbons.
- Zero cartoon mascots, 3D avatars, glowing neon AI orbs, streak flames, hearts, or confetti.
- Zero always-on translated subtitles.
- Zero external stock photo URLs — bespoke CSS & inline SVG artwork only.
- Zero excessive ALL-CAPS eyebrows, decorative arrows on every button, or single colored/italic accent words inside every headline.
- WCAG AA contrast strictly enforced (never white text on `#FF4D2D` small buttons — use `#090A0F` ink on `#FF4D2D`, and `#BA1D00` on `#FFEDE9`).

---

## 5. Verification & Stitch Provenance
- **Stitch v5 Project:** `https://stitch.google.com/projects/11773276717866352811`
- **Generated Screens:** Landing Desktop (`1440×900`), Landing Mobile (`390×884`), Dashboard Desktop (`1440×900`), Dashboard Mobile (`390×884`), Listening Cinema Studio (`1440×900`), Speaking & Thinking Broadcast Console (`1440×900`), Writing Editorial Diff Desk (`1440×900`).
- **Accessibility & Test Contracts:** All existing Vitest accessible queries (`Sign in`, `Sign up`, `Magic link`, `Enter studio`, `Start offline coaching session`, `Start recording`, `Stop & analyze`, `Subtitles locked off`, `Reveal transcript`, `Analyze & compare tones`, `Inline word diff`, `Retry loading clip`, etc.) remain 100% intact.
