---
name: 'Cadence v4 — Crisp Consumer Flagship (Speak × Preply)'
description: 'Ground-up consumer flagship redesign: pure white & cool ice bento surfaces (deep midnight navy dark mode), electric Cobalt Blue pill CTAs, Plus Jakarta Sans display typography, floating top glass pill navbar, and Preply-style radial gauges.'
---

# Cadence v4 — Design System (`DESIGN.md`)

**Crisp Consumer Flagship (Speak × Preply)** — completely rebuilt from zero, replacing the old beige paper / forest green / left-sidebar aesthetic with an airy, high-energy, confidence-building consumer coaching platform.

## Core Changes From v3
- **Navigation:** Removed the `256px` left sidebar. Replaced with a **floating glass pill top navbar** on desktop (`max-w-[1160px]`) and a **floating capsule bottom dock** on mobile.
- **Palette:** Pure white (`#FFFFFF`) bento cards over cool ice canvas (`#F4F7FC`), electric **Cobalt Blue** (`#2563EB`) pill CTAs, **Deep Midnight Navy** (`#080E1E`) dark mode, plus clean **skill-coded accents**:
  - Listening — Cobalt (`#2563EB` / `#60A5FA`)
  - Speaking — Coral-Rose (`#E11D48` / `#FB7185`)
  - Thinking — Amber (`#D97706` / `#FBBF24`)
  - Writing — Ocean Teal (`#0891B2` / `#22D3EE`)
- **Typography:** **Plus Jakarta Sans** (`400–800`, tight `-0.035em` display tracking) + **JetBrains Mono** (`tabular-nums` strictly for live telemetry: CEFR, WPM, latency, countdowns, diff stats).
- **Geometry & Depth:** `24px` bento cards (`--radius-card`), `28px` hero showcase & cinema frames (`--radius-frame`), `9999px` pill buttons/nav/tabs, `14px` inputs/wells, soft consumer ambient shadows (`--surface-shadow`).
- **Data Visualization:** Preply-inspired **`FluencyArcGauge`** (`180°` SVG semi-circle) and **`SkillProgressRing`** (`360°` circular progress rings).
- **Instant Theme Toggle:** Preserves `.theme-switching * { transition: none !important; }`.
