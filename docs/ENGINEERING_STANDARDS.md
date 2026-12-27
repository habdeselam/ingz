# Engineering Standards — Cadence (AI English Output Coach)

This document locks the UI/UX, PostgreSQL/Supabase, security, and React performance standards activated in Phase 0. Every sprint commit MUST comply with these rules.

## 1. UI/UX & Anti-Generic-AI Design Standards

- **Aesthetic identity:** Warm Architectural Paper light mode (`#F7F7F5` canvas, `#FFFFFF` surface, `#EFEFEB` inset, `#14171A` ink) with an optional Crisp Obsidian dark mode (`.dark`: `#0D0F12` canvas, `#15181D` surface, `#1D2229` inset, `#F2F4F7` ink).
- **Forbidden defaults:** No neon purple/indigo gradients (`#4F46E5` banned), no glassmorphism blobs, no uniform soft-grey card shadows, no emoji structural icons, no tracked ALL-CAPS eyebrow labels above every heading, no decorative animated entrances on every section.
- **Single high-contrast accent:** Editorial Forest Pine (`#0F5C45` light / `#2BB686` dark) for primary CTAs, active tabs, and focus rings. Semantic colors (`positive` `#156F4B`, `danger` `#B42318`, `warning` `#A15C07`) are reserved strictly for diffs, rubric bands, timers, and L1 transfer indicators.
- **Typography:**
  - UI & editorial prose: `'Inter', -apple-system, BlinkMacSystemFont, sans-serif` with body measure capped at `<= 68ch`.
  - CEFR badges, timers, WPM, latency metrics, hash IDs: `'JetBrains Mono', ui-monospace, monospace` with `tabular-nums`.
- **Borders & spacing:** Crisp `1px solid` hairline borders (`#DDDCD6` light / `#272D36` dark). Strict 4/8px spacing rhythm.
- **Icons:** Direct named imports from `lucide-react`, uniform `1.75` stroke width, `aria-hidden="true"` when decorative beside visible text.
- **Mobile-first PWA (iPhone 12, 390×844px):** Respect `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`. Minimum `44×44px` tap targets. Fixed thumb-zone bottom navigation (`< 768px`), slim left rail on desktop (`>= 768px`).
- **Accessibility (WCAG 2.1 AA):** Normal text contrast >= 4.5:1 in both themes, color is never the sole indicator (diffs use `<del>`/`<ins>` + strikethrough/underline), visible `:focus-visible` rings, semantic native controls (`<button>`, `<label>`, `aria-pressed`, `aria-current="page"`), and `@media (prefers-reduced-motion: reduce)` disables non-essential animation.
- **Copywriting:** Active voice, sentence case, plain user-centric labels (e.g., "Save draft", "Replay clip", "Start diagnostic"). Empty/error states explain what happened and the next step.

## 2. PostgreSQL & Supabase Backend Standards

- **RLS everywhere:** `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` on every table in `public`. Add `FORCE ROW LEVEL SECURITY` on all user-owned tables.
- **Fast ownership predicates:** Always wrap `auth.uid()` inside `(select auth.uid())` so Postgres evaluates it once per statement instead of per row.
- **Role targeting:** Never use deprecated `auth.role()`. Specify `TO authenticated` explicitly on policies, always paired with an ownership predicate for user tables.
- **UPDATE policy discipline:** Every `UPDATE` policy MUST declare both `USING (...)` and `WITH CHECK (...)`, and the table MUST have a corresponding `SELECT` policy.
- **Catalog & cache isolation:** Shared tables (`youtube_channels`, `listening_clips`, `listening_questions`, `tts_audio_cache`) allow `SELECT TO authenticated` only. Writes happen exclusively through `service_role` Edge Functions/pipelines.
- **Functions & RPCs:** Default to `SECURITY INVOKER`. Any unavoidable `SECURITY DEFINER` function must live outside exposed schemas (or restrict `EXECUTE`), set `search_path = ''`, and validate `(select auth.uid())` internally.
- **Data types & indexing:** Use `uuid` PKs, `text` (not arbitrary `varchar`), `timestamptz` (not `timestamp`), `numeric` for scores, `jsonb` with GIN `jsonb_path_ops` for queried metadata, and `vector(384)` with HNSW (`vector_cosine_ops`) for semantic anti-redundancy. Index every foreign key column and every RLS filter column.
- **ACID multi-table updates:** Wrap placement grading completion, daily attempt counter increments, and level-up retest transitions inside Postgres RPC transactions.
- **Storage policies:** User recordings bucket (`recordings`) scopes `INSERT`, `SELECT`, `UPDATE`, and `DELETE` strictly to folder prefix `(storage.foldername(name))[1] = (select auth.uid())::text`. Upsert operations require `INSERT` + `SELECT` + `UPDATE`.
- **Zod boundary validation:** Every LLM response, STT payload, transcript feed, and Edge Function payload MUST be validated with strict Zod schemas before state mutation or persistence.

## 3. Security Auditing Standards (OWASP Top 10)

- **Zero secrets in client bundle:** Never place LLM, STT, TTS, YouTube, Transcript API, or Supabase `service_role` keys in `src/` or `VITE_*` variables. Client env vars are limited to `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_USE_MOCKS`, and `VITE_EDGE_FUNCTION_BASE_URL`.
- **No `captions.download`:** Never call or reference YouTube Data API v3 `captions.download`. Use `youtube-transcript-api` (local/MVP) or a pluggable production transcript provider.
- **XSS & injection prevention:** Zero `dangerouslySetInnerHTML`, `eval()`, `new Function()`, or string-concatenated SQL. Sanitize YouTube video IDs strictly against `/^[A-Za-z0-9_-]{11}$/` and construct `youtube-nocookie.com` embed URLs via `URLSearchParams`.
- **Auth safety:** Never trust `user_metadata` for authorization decisions in RLS.
- **Dependency hygiene:** Commit `package-lock.json` and avoid unnecessary transitive dependencies.
- **Automated audit gate:** `src/test/securityAudit.test.ts` and `src/test/rlsPolicy.test.ts` verify forbidden patterns and SQL RLS invariants on every `npm run verify`.

## 4. React Performance Standards

- **Direct imports:** Import individual icons from `lucide-react` (no namespace imports).
- **No waterfalls:** Parallelize independent async calls with `Promise.all()`.
- **Minimal re-renders:** Derive computed values during render rather than synchronizing with `useEffect`. Use functional `setState(prev => ...)` for stable callbacks. Store transient timers/timestamps in `useRef`.
- **Bundle hygiene:** Keep mock adapters lightweight and cleanly separated behind interfaces. Avoid heavy runtime libraries when native Web APIs (`crypto.subtle`, `MediaRecorder`, `speechSynthesis`, `URLSearchParams`) suffice.
