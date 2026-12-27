# Design System — Cadence (Editorial Paper & Obsidian)

Cadence uses a quiet, editorial study-room aesthetic engineered for focused output practice — zero neon purple/indigo gradients, zero glassmorphism clutter, zero emoji chrome.

## 1. Three-Layer Color Tokens

| Semantic Token | Light Mode (Paper) | Dark Mode (Obsidian) | Contrast / Role |
|----------------|--------------------|----------------------|-----------------|
| `--bg-canvas` | `#F7F7F5` | `#0D0F12` | App shell background |
| `--bg-surface` | `#FFFFFF` | `#15181D` | Cards, studios, inputs |
| `--bg-inset` | `#EFEFEB` | `#1D2229` | Transcript chips, metric wells |
| `--border-hairline` | `#DDDCD6` | `#272D36` | Crisp `1px solid` separation |
| `--ink-primary` | `#14171A` | `#F2F4F7` | Headings, primary copy (>= 14:1) |
| `--ink-secondary` | `#525A65` | `#9AA3B0` | Supporting text (>= 5.9:1) |
| `--accent` | `#0F5C45` | `#2BB686` | Primary CTAs, active nav, focus rings |
| `--accent-hover` | `#0B4634` | `#3FD09F` | Hover/pressed state |
| `--accent-soft` | `#E8F3EE` | `#102820` | Selected pills & subtle callouts |
| `--on-accent` | `#FFFFFF` | `#081C15` | High-contrast label on accent (>= 7.5:1) |
| `--status-positive` | `#156F4B` | `#34C78D` | Resolved mastery, `<ins>` diff |
| `--status-positive-bg` | `#E7F5EE` | `#0E281E` | Addition & resolved badge bg |
| `--status-warning` | `#A15C07` | `#F2B84B` | Fillers, countdown pressure, improving |
| `--status-warning-bg` | `#FEF6E6` | `#2B2110` | Filler / improving highlight bg |
| `--status-danger` | `#B42318` | `#F26D62` | `<del>` diff, L1 transfer, active error |
| `--status-danger-bg` | `#FEF0EE` | `#2E1614` | Deletion & L1 flag bg |

## 2. Typography Scale

- **UI & Prose (`--font-sans`):** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
- **Metrics & CEFR (`--font-mono`):** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` (`font-variant-numeric: tabular-nums`)

| Role | Size / Line-Height | Weight | Tracking |
|------|--------------------|--------|----------|
| Page Title (`h1`) | `28px / 34px` (`1.75rem`) | `600` | `-0.025em` |
| Section Heading (`h2`) | `20px / 28px` (`1.25rem`) | `600` | `-0.015em` |
| Card Title (`h3`) | `16px / 22px` (`1rem`) | `600` | `-0.01em` |
| Body Prose | `15px / 24px` (`0.9375rem`) | `400` | `0` (`max-w-[68ch]`) |
| UI Control / Label | `14px / 20px` (`0.875rem`) | `500` | `0` |
| Mono Metric / CEFR | `12px–13px / 18px` | `500–600` | `0.02em` |

## 3. Spacing, Radii & Elevation

- **Spacing rhythm:** 4/8px scale (`4, 8, 12, 16, 20, 24, 32, 48px`).
- **Radii:** Inputs/buttons `8px`, cards `12px`, pills/badges `9999px`.
- **Elevation:** Flat surface hierarchy using crisp `1px solid var(--border-hairline)` borders instead of heavy drop shadows.

## 4. Layout Wireframe (iPhone 12 — 390×844px & Desktop >= 768px)

```text
Mobile (< 768px) — Thumb-Zone Bottom Nav        Desktop (>= 768px) — Slim Left Rail
+----------------------------------+            +---------+---------------------------+
| [C] Cadence       [Theme] [User] |  56px      | [C]     |                           |
+----------------------------------+            | Cadence |  Page Heading + Action    |
|                                  |            |         |                           |
|  Page Heading                    |            | Dash    |  +---------+ +---------+  |
|  Action CTA (min 44px height)    |            | Practice|  | Listen  | | Speak   |  |
|                                  |            | Weak    |  |   B2    | |   B1    |  |
|  +----------------------------+  |            | Profile |  +---------+ +---------+  |
|  | Listening              B2  |  |            |         |  +---------+ +---------+  |
|  | Speaking               B1  |  |            |         |  | Think   | | Write   |  |
|  | Thinking               B1  |  |            | [Theme] |  |   B1    | |   B2    |  |
|  | Writing                B2  |  |            | [User]  |  +---------+ +---------+  |
|  +----------------------------+  |            +---------+---------------------------+
+----------------------------------+
|  Dash  | Practice | Weak | Prof  |  64px + env(safe-area-inset-bottom)
+----------------------------------+
```

## 5. Accessibility & Motion Rules

- Minimum touch target: `44px × 44px` on all buttons, nav items, and tone toggles.
- Diffs pair color with semantic HTML and text decoration (`<del>` line-through, `<ins>` underline).
- Transitions limited to state changes (`120–180ms ease-out` on borders, backgrounds, opacity). No looping decorative motion; `@media (prefers-reduced-motion: reduce)` collapses transitions and waveform animation.
