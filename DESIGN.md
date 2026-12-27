# Cadence v5.1 — Design System (Single Source of Truth)

Editorial-grade adult English output coaching school combining **Gallery Chalk** warmth (`#FBFBF9`), **Soft Mist-Slate** featured cards (`#EEF1F6`), **Architectural Slate** studio stages (`#2A3346` / `#343F55` — softened from pitch black per user feedback), and **Signal Vermilion** telemetry accents (`#FF5232`) — paired with bespoke architectural inline SVG studio artwork.

Inspired by the Top-50 Learning Platforms teardown ([TOP_50_BENCHMARK.md](./design-research/TOP_50_BENCHMARK.md)): Brilliant.org (gallery chalk, serif authority, fanned interactive vector card deck), MasterClass (dramatic studio stage contrast), Babbel (warm gallery canvas + vermilion), Promova ("Speak before you're ready"), Lingoda (docked credibility metric strip), Preply (fluency arc gauge & ratio bars), Teenage Engineering (hardware broadcast REC deck), and DeepL Write (calm 2-column split diff desk).

---

## 1. Color Tokens

### Light Mode (Gallery Chalk + Soft Mist-Slate + Architectural Slate Stage)
| Token | Value | Role |
|---|---|---|
| `--bg-canvas` | `#FBFBF9` | Primary Gallery Chalk editorial background |
| `--bg-surface` | `#FFFFFF` | Elevated cards, inputs, auth card |
| `--bg-surface-glass` | `rgba(251, 251, 249, 0.88)` | Sticky floating glass pill navigation |
| `--bg-elevated` | `#F6F7F9` | Secondary controls, subtle nested panels |
| `--bg-inset` | `#F0F2F6` | Segmented tab tracks, progress bar tracks |
| `--bg-featured` | `#EEF1F6` | Featured cards (`Focus next`, hero card `03`, Placement & Profile banners) |
| `--border-featured` | `#D6DDE9` | Hairline border for Soft Mist-Slate banners |
| `--border-subtle` | `#E9ECF2` | Quiet internal dividers |
| `--border-hairline` | `#E1E5ED` | Crisp 1px card and control borders |
| `--border-strong` | `#C8D0DF` | Hover/active borders |
| `--ink-primary` | `#1A2130` | Primary headings, body emphasis |
| `--ink-secondary` | `#4A5468` | Supporting prose (WCAG AA > 7.4:1 on chalk) |
| `--ink-tertiary` | `#667085` | Muted labels, metadata (WCAG AA > 4.9:1 on chalk) |

### Architectural Slate Contrast Surfaces (Softer Than Pitch Black)
| Token | Light Mode | Dark Mode | Role |
|---|---|---|---|
| `--obsidian-canvas` | `#2A3346` | `#1B2232` | Hero Command Stage, CEFR band, Cinema theater, REC deck |
| `--obsidian-card` | `#343F55` | `#252E42` | Nested stage cards, inner tracks |
| `--obsidian-elevated` | `#3E4B65` | `#2F3B54` | Secondary slate pills & hover surfaces |
| `--obsidian-border` | `#495774` | `#3C4A66` | Crisp slate 1px hairline border |
| `--obsidian-ink` | `#F8F9FB` | `#F8F9FB` | Crisp headline & body ink on slate (> 10.5:1 AAA) |
| `--obsidian-muted` | `#C4CDDF` | `#C4CDDF` | Secondary muted copy on slate (> 7.2:1 AAA) |

### Signature Accent — Signal Vermilion
| Token | Value | Role |
|---|---|---|
| `--vermilion` | `#FF5232` | Live REC lamp, hero progress arc, cinema Play pill, L1 highlight |
| `--vermilion-hover` | `#E53F20` | Hover state for solid vermilion CTAs |
| `--vermilion-soft` | `#FFEDE9` | Light-mode soft vermilion tint |
| `--on-vermilion` | `#171C26` | High-contrast ink on solid `#FF5232` (5.6:1 WCAG AA) |
| `--on-vermilion-soft` | `#B82104` | High-contrast text on `#FFEDE9` (6.8:1 WCAG AA) |

### Dark Mode (`.dark` — Velvet Slate)
- `--bg-canvas`: `#151A25`
- `--bg-surface`: `#1E2534`
- `--bg-surface-glass`: `rgba(30, 37, 52, 0.88)`
- `--bg-elevated`: `#262F42`
- `--bg-inset`: `#2E384E`
- `--bg-featured`: `#232B3D` / `--border-featured`: `#384560`
- `--ink-primary`: `#F6F7FA` / `--ink-secondary`: `#C0C7D6` / `--ink-tertiary`: `#9AA4B8`
- `--nav-active-bg`: `#F6F7FA` / `--nav-active-ink`: `#151A25`

---

## 2. Typography Triad
- **Display & Editorial Serif (`Fraunces`):** Optical serif (`500`, `600`, `700` + subtle italic), tight negative tracking (`-0.03em` to `-0.035em`).
- **UI & Body (`Plus Jakarta Sans`):** Clean modern geometric-humanist sans (`400`–`800`).
- **Telemetry (`JetBrains Mono`):** `tabular-nums`, `500`–`600`. Strictly for CEFR tiers (`A1`–`C2`), WPM, latency timers, clock readouts, cache hashes, and diff stats.

---

## 3. Architecture & Full-Width Studio Layouts (`max-w-[1200px]`)
- **No left admin sidebar.** Floating glass pill top bar on desktop, floating Architectural Slate capsule bottom dock on mobile (`390×844`).
- **Landing Page:** Sticky glass nav → Monumental `Fraunces` hero + fanned 5-card studio arc (`03 Thinking Sprint` in Soft Mist-Slate) → Docked 4-metric credibility strip → Interactive 4-Studio Demo tabs → Architectural Slate band (Passive Apps vs. Cadence + CEFR A1–C2 Ladder) → Interactive FR/AR/DZ Transfer Lab → Embedded `#auth-studio` card → Quiet editorial footer.
- **Dashboard:** Architectural Slate Hero Command Stage (SVG acoustic contour wave art + `Fraunces` greeting + Vermilion `FluencyArcGauge` + Unified CEFR A1–C2 Ladder) → Level-Up Banner → Asymmetric Training Floor (**Soft Mist-Slate** `Focus next` card + 3 Chalk studio cards) → Daily Session Runner.
- **Placement Diagnostic:** Full-width Soft Mist-Slate header & 4-step editorial stepper → asymmetric 2-column stage workspace (Listening media/fallback + Implicit Response Desk; Speaking prompt/recorder + Live Telemetry grid; Thinking sprint cards + Latency Guide; Writing draft + Grading Checklist; Diagnostic Report with `FluencyArcGauge`).
- **Learner Profile:** Full-width Soft Mist-Slate identity banner → 2-column editorial dossier (4-skill CEFR progress rings & clickable studios, live interactive prompt interest selector, L1 transfer calibration cards, studio theme & privacy panel).
- **Weaknesses Queue:** Full-width Mistake Memory desk with 3-tile KPI strip (`Active`, `Improving`, `Resolved`), pill filter groups, and 2-column editorial pattern grid.
- **Listening Cinema, Speaking/Thinking Console & Writing Diff Desk:** Persistent 4-skill switcher, Architectural Slate cinema/REC hardware consoles, and calm 2-column diff desk:
  - **Listening:** 6-step Sandwich Flow (`Prediction → Blind Play 1 → 30s Gist Retell → Blind Play 2 → Implicit Check → 3–8s Micro-Decoding`) with hardened caption-locked custom JS playback bar (`cc_load_policy=0&controls=0&disablekb=1&fs=0`).
  - **Speaking:** 250ms Web Audio RMS VAD waveform console, Micro-4/3/2 compression round tracker (`90s → 60s → 45s`), 2-stage shadowing ladder (Sync `0.85x → 1.0x` + Blind `1.0x`), and 45s unscripted corrective retry.
  - **Thinking:** Interleaved Trilingual Maghrebi Interference Bursts (`darija_l1`, `msa_arabic`, `french_l2`, `co_interference`) + Taboo-Word Cognate Bypass cards (`TrilingualBurstPanel`), Latency CV band, and adaptive p75 timers (`8s–22s`).
  - **Writing:** Tabbed Focused Repair Diff (top 3 fixes, direct/indirect cues) vs. Tone Upgrades (`+ Pin chunk 3–8d reuse`), mandatory Blind Micro-Rewrite Gate, and 60s spoken defense handoff.
  - **Dashboard & Weaknesses:** Derived CEFR Plus-Levels (`A2.1–B2.2`), readiness-gated re-test banner (`>= 20` sessions & trailing avg `>= 75`), and HLR recall / time-gated probe badges (`1d/3d/10d/30d/90d`).

---

## 4. Verification & Stitch Provenance
- **Stitch v5 Project:** `https://stitch.google.com/projects/11773276717866352811`
- **All Vitest & Security Contracts:** **18/18 test files, 87/87 tests passing** (`authScreen`, `browserHistory`, `placementFlow`, `speakingThinking`, `speakingFluency`, `thinkingTrilingual`, `writingMistakes`, `youtubeListening`, `antiRedundancySoak`, `strictExaminer`, `maghrebiCanary`, `rlsPolicy`, `runtimeFactory`, `edgeSecurity`, `edgeFunctions`, `securityAudit`, `domain`, `placement`).
