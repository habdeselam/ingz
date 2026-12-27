# Engineering Standards — Cadence (AI English Output Coach)

This document tracks the active UI/UX, PostgreSQL/Supabase, security, and React performance standards enforced across the Cadence codebase (`feat/sla-upgrades-v1`).

## 1. UI/UX & Anti-Generic-AI Design Standards

- **Aesthetic identity (Cadence v5.1 — see `../DESIGN.md`):** Gallery Chalk light mode (`#FBFBF9` canvas, `#FFFFFF` surface, `#EEF1F6` Soft Mist-Slate featured cards, `#1A2130` ink) paired with Architectural Slate contrast studio stages (`#2A3346` / `#343F55`) and a Velvet Slate dark mode (`.dark`: `#151A25` canvas, `#1E2534` surface, `#F6F7FA` ink).
- **Forbidden defaults:** No neon purple/indigo gradients, no pitch-black card walls, no emoji structural icons, no tracked ALL-CAPS eyebrow clutter, and no uniform bloated drop shadows.
- **Signature accent:** Signal Vermilion (`#FF5232` light / `#FF664A` dark) for active REC lamps, progress arcs, Play pills, and L1 highlights (`#171C26` ink on solid `#FF5232`, 5.6:1 AA). Semantic status colors (`positive` `#15803D`, `warning` `#B45309`, `danger` `#B91C1C`) are reserved for diffs, rubric bands, timers, pause tags, and L1 transfer cues.
- **Typography triad:**
  - Display / editorial headings: `'Fraunces', Georgia, serif`
  - UI & prose: `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif`
  - CEFR tiers/Plus-Levels, WPM/SPM, latency CV, timers, cache hashes: `'JetBrains Mono', ui-monospace, monospace` (`tabular-nums`)
- **UI primitives & layout:** Accessible Radix-based `shadcn/ui` primitives in `src/components/ui/`. Floating glass pill top bar on desktop (`max-w-[1200px]`, no left admin sidebar) and floating Architectural Slate capsule bottom dock on mobile (`390×844px`, `env(safe-area-inset-bottom)`).
- **Routing:** Browser History API routing via `src/lib/routing.ts` (`/`, `/practice/{tab}`, `/weaknesses`, `/profile`, `/placement?step={stage}`), never stripping Supabase Auth callback hash fragments.
- **Accessibility (WCAG 2.1 AA):** >= 4.5:1 contrast in both themes, `<del>`/`<ins>` semantic diffs, keyboard-accessible custom YouTube playback controls (`cc_load_policy=0`), `:focus-visible` rings, and `@media (prefers-reduced-motion: reduce)`.

## 2. PostgreSQL, Supabase & Edge Function Standards

- **RLS everywhere:** `ENABLE ROW LEVEL SECURITY` on all 11 `public` tables; `FORCE ROW LEVEL SECURITY` on all 7 user-owned tables (`profiles`, `skill_levels`, `practice_sessions`, `session_attempts`, `mistake_patterns`, `user_seen_items`, `active_chunks`).
- **Fast ownership predicates:** Always wrap `auth.uid()` in `(select auth.uid())`.
- **Role targeting:** Never use deprecated `auth.role()`. Always use `TO authenticated` paired with ownership predicates on user tables.
- **UPDATE policy discipline:** Every `UPDATE` policy declares both `USING (...)` and `WITH CHECK (...)` with a matching `SELECT` policy.
- **Least-privilege cache/catalog grants (`000006`):** `youtube_channels`, `listening_clips`, `listening_questions`, and `tts_audio_cache` are `SELECT TO authenticated` only; explicit `service_role` write grants are scoped exclusively to those 4 tables for Edge Functions (`youtube-pipeline`, `tts-synthesize`).
- **Functions, triggers & RPCs:** Default to `SECURITY INVOKER` with `set search_path = ''` (except `check_prompt_redundancy` using `public, extensions` for pgvector operator resolution). `public.handle_new_user()` (`000004`) is the sole `SECURITY DEFINER` trigger function, uses `set search_path = ''`, and explicitly revokes `EXECUTE` from `public, anon, authenticated`.
- **Data types & indexing:** `uuid` PKs, `text`, `timestamptz`, `numeric`, `jsonb` + GIN (`jsonb_path_ops`), `vector(384)` HNSW (`vector_cosine_ops`), FK and RLS filter indexes.
- **Fail-closed runtime boundary:** `createRuntimeServices()` (`src/services/runtimeFactory.ts`) refuses to fall back to `mockDb` when `VITE_USE_MOCKS=false` and Supabase is unconfigured. UI components (`src/components/`, `src/state/`) must never import `mockDb` directly.
- **5 Hardened Edge Functions (`supabase/functions/`):** All share `_shared/cors.ts` (`ALLOWED_ORIGINS` allow-list), `_shared/auth.ts` (`supabase.auth.getUser(token)`, zero `SUPABASE_SERVICE_ROLE_KEY`), `_shared/http.ts` (byte-limited JSON parsing, clean errors with no `.stack`), `_shared/schemas.ts` (`.strict()` Zod validation), and `_shared/models.ts` (server-side `FAST_MODEL` / `EVAL_MODEL` routing). `_shared/admin.ts` isolates `service_role` strictly to shared cache writes, and `_shared/rubrics.ts` enforces the strict IELTS/Cambridge examiner prompt, 6-band anchors, and deterministic score caps.
- **Storage policies:** Private `recordings` bucket scopes `SELECT`, `INSERT`, `UPDATE`, and `DELETE` strictly to `(storage.foldername(name))[1] = (select auth.uid())::text`. `tts-cache` is `SELECT TO authenticated`.

## 3. Security, Privacy & Calibration Gates

- **Zero secrets in client bundle:** Only `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_USE_MOCKS`, and `VITE_EDGE_FUNCTION_BASE_URL` exist on the client. All provider keys and `SUPABASE_SERVICE_ROLE_KEY` live exclusively in Supabase Edge Function secrets.
- **No `captions.download`:** Forbidden everywhere in `src/` and `supabase/`. Use `scripts/fetch_youtube_transcript.py` (`youtube-transcript-api`, local/MVP) or pluggable third-party transcript APIs (`_shared/transcript.ts`).
- **XSS & injection prevention:** Zero `dangerouslySetInnerHTML`, `eval()`, `new Function()`, or SQL string concatenation. YouTube IDs match `/^[A-Za-z0-9_-]{11}$/` and embed strictly via `youtube-nocookie.com` with `URLSearchParams`.
- **No debug/token logging:** Zero `console.log` in `src/components/` and `src/services/`; zero token, auth header, API key, or `.stack` logging in `supabase/functions/`.
- **Automated CI gates (all run on `npm test`):**
  - `src/test/rlsPolicy.test.ts` — DDL, RLS, `000004` trigger, and `000007` hardening invariants
  - `src/test/edgeSecurity.test.ts` — CORS, JWT, server-side tier routing, body caps, `validateGradeOutput`
  - `src/test/edgeFunctions.test.ts` — 5 Edge Functions, `PAUSE_THRESHOLD_MS = 250`, transcript adapters, service-role isolation
  - `src/test/securityAudit.test.ts` — client/Edge/migration/`dist/` secret scan & `mockDb` UI boundary check
  - `src/test/maghrebiCanary.test.ts` — 24-sample Maghrebi strict CEFR grading regression canary

## 4. React Performance & Media Lifecycle Standards

- **Direct imports:** Individual named imports from `lucide-react` and Radix UI primitives.
- **Parallelized I/O:** Use `Promise.all()` for independent repository/service fetches.
- **Clean media & timer lifecycle:** Store transient timers in `useRef`; always stop `MediaStream` tracks and close Web Audio `AudioContext` on unmount/reset (`src/lib/audioVad.ts`); use `mediaRecorder.start(1000)` (`IOS_MEDIA_RECORDER_TIMESLICE_MS`) for iOS Safari `audio/mp4` stability.
- **Keyed round/mode remounts:** Key stateful drill components (`<AudioRecorder key="c432-..." />`, `<TrilingualBurstPanel key={thinkingFormat} />`) so round transitions reset cleanly in one render without stale state races.
