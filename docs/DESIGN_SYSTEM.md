# Design System — Cadence v5.1

> **Single Source of Truth:** [`../DESIGN.md`](../DESIGN.md) and [`../src/index.css`](../src/index.css) (Stitch v5 Project `11773276717866352811`).

Cadence uses an editorial adult English coaching school aesthetic: **Gallery Chalk** (`#FBFBF9`), **Soft Mist-Slate** featured cards (`#EEF1F6`), **Architectural Slate** contrast studio stages (`#2A3346` / `#343F55`), and **Signal Vermilion** telemetry accents (`#FF5232`) — with zero neon purple/indigo gradients and zero emoji chrome.

## 1. Color Tokens

### Light Mode (Gallery Chalk + Soft Mist-Slate + Architectural Slate Stage)

| Semantic Token | Light Value | Role |
|---|---|---|
| `--bg-canvas` | `#fbfbf9` | Primary Gallery Chalk background |
| `--bg-surface` | `#ffffff` | Cards, inputs, auth card |
| `--bg-surface-glass` | `rgba(251, 251, 249, 0.88)` | Sticky floating glass pill navigation |
| `--bg-elevated` | `#f6f7f9` | Secondary controls, nested panels |
| `--bg-inset` | `#f0f2f6` | Segmented tab tracks, progress tracks |
| `--bg-featured` | `#eef1f6` | Featured cards (`Focus next`, hero card, Placement/Profile banners) |
| `--border-featured` | `#d6dde9` | Hairline border for Soft Mist-Slate surfaces |
| `--border-subtle` | `#e9ecf2` | Quiet internal dividers |
| `--border-hairline` | `#e1e5ed` | Crisp `1px` card & control borders |
| `--border-strong` | `#c8d0df` | Hover / active borders |
| `--ink-primary` | `#1a2130` | Primary headings & emphasis |
| `--ink-secondary` | `#4a5468` | Supporting prose (> 7.4:1 contrast) |
| `--ink-tertiary` | `#667085` | Labels & metadata (> 4.9:1 contrast) |
| `--obsidian-canvas` | `#2a3346` | Hero Command Stage, Cinema monitor, REC console |
| `--obsidian-card` | `#343f55` | Nested stage cards |
| `--obsidian-elevated` | `#3e4b65` | Secondary slate pills & hover state |
| `--obsidian-border` | `#495774` | Slate `1px` hairline border |
| `--obsidian-ink` | `#f8f9fb` | Crisp headline/body ink on slate |
| `--obsidian-muted` | `#c4cddf` | Muted copy on slate |
| `--vermilion` | `#ff5232` | Live REC lamp, hero arc, Play pill, L1 highlight |
| `--vermilion-hover` | `#e53f20` | Vermilion hover state |
| `--vermilion-soft` | `#ffede9` | Soft vermilion tint |
| `--on-vermilion` | `#171c26` | Ink on solid `#ff5232` (5.6:1 WCAG AA) |
| `--on-vermilion-soft` | `#b82104` | Ink on `#ffede9` (6.8:1 WCAG AA) |

### Skill & Semantic Status Accents (Light Mode)

| Role | Accent | Surface Tint | Border |
|---|---|---|---|
| Listening | `#ff5232` | `#ffede9` | `#fec8be` |
| Speaking | `#c2410c` | `#fff1eb` | `#fed7aa` |
| Thinking | `#b45309` | `#fffbeb` | `#fde68a` |
| Writing / Positive | `#15803d` | `#ecfdf3` | `#bbf7d0` |
| Warning | `#b45309` | `#fffbeb` | `#fde68a` |
| Danger | `#b91c1c` | `#ffedea` | `#fec8be` |

### Dark Mode (`.dark` — Velvet Slate)

- `--bg-canvas`: `#151a25` · `--bg-surface`: `#1e2534` · `--bg-surface-glass`: `rgba(30, 37, 52, 0.88)`
- `--bg-elevated`: `#262f42` · `--bg-inset`: `#2e384e` · `--bg-featured`: `#232b3d` · `--border-featured`: `#384560`
- `--obsidian-canvas`: `#1b2232` · `--obsidian-card`: `#252e42` · `--obsidian-elevated`: `#2f3b54` · `--obsidian-border`: `#3c4a66`
- `--ink-primary`: `#f6f7fa` · `--ink-secondary`: `#c0c7d6` · `--ink-tertiary`: `#9aa4b8`
- `--nav-active-bg`: `#f6f7fa` · `--nav-active-ink`: `#151a25` · `--vermilion`: `#ff664a`

## 2. Typography Triad

- **Display / Editorial Serif (`--font-display`):** `Fraunces`, Georgia, serif (`500`, `600`, `700`, tight `-0.03em` to `-0.035em` tracking).
- **UI & Body (`--font-sans`):** `Plus Jakarta Sans`, sans-serif (`400`–`800`).
- **Telemetry (`--font-mono`):** `JetBrains Mono`, monospace (`tabular-nums`) for CEFR tiers & Plus-Levels (`A1`, `A2.1`–`B2.2`, `C1`–`C2`), WPM/SPM, latency CV, timers, cache hashes, and diff counts.

## 3. Component Primitives & Layout Architecture (`max-w-[1200px]`)

- **Primitives (`src/components/ui/`):** `shadcn/ui`-style Radix wrappers (`badge`, `brand-mark`, `button`, `card`, `gauges`, `input`, `label`, `progress`, `separator`, `tabs`, `textarea`).
- **Radii:** Controls `12px` (`--radius-control`), cards `20px` (`--radius-card`), frames `24px` (`--radius-frame`), pills/badges `9999px`.
- **Navigation (no left admin sidebar):**
  - Desktop (`>= 768px`): Sticky floating glass pill top bar (`Dashboard`, `Practice`, `Weaknesses`, `Profile`, theme toggle, user pill).
  - Mobile (`< 768px`, iPhone 12 `390×844px`): Floating Architectural Slate capsule bottom dock respecting `env(safe-area-inset-bottom)`.
- **Browser History Routing (`src/lib/routing.ts`):** Clean paths `/`, `/practice/{listening|speaking|thinking|writing}`, `/weaknesses`, `/profile`, `/placement?step={speaking|thinking|writing|results}` synced with `history.pushState` / `popstate` (while preserving Supabase Auth hash callbacks).

## 4. Accessibility & Motion Rules

- Minimum touch targets: `44px × 44px` on primary buttons and mobile navigation controls.
- Non-color indicators on diffs (`<del>` line-through, `<ins>` underline) and pause pills (`mid-clause` vs `plan pause`).
- Keyboard-focusable custom playback controls over `youtube-nocookie.com` (never swallow focus).
- Visible `:focus-visible` rings (`--ring-accent`) and `@media (prefers-reduced-motion: reduce)` support.
