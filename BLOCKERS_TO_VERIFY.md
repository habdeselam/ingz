# Blockers to Verify (Manual External Gates)

All external integrations are cleanly mocked behind adapters so Cadence builds, runs, and passes 100% of automated tests locally with zero live keys. Complete these manual steps when deploying or validating in production:

## 1. Cloud Supabase Project & Migrations
- [x] Create a Supabase cloud project (`english`, ref `yngvxlssvdlhuwptbngz`, `pgvector` + `pgcrypto` installed in `extensions` schema).
- [x] Copy Project URL and Publishable Key into local `.env.local` and set `VITE_USE_MOCKS=false`.
- [x] Push migrations `000001`–`000006` (`initial_schema`, `storage_and_placement_rpc`, `anti_redundancy_pgvector_rpc`, `auth_onboarding_trigger`, `seed_youtube_channels`, `service_role_cache_grants`). Security Advisor: 0 warnings/errors.
- [x] Storage buckets `recordings` (private) and `tts-cache` (authenticated read) created via migration policies.
- [x] Push migration `supabase/migrations/20261227000007_sla_upgrades.sql` (`sla_upgrades` — additive `active_chunks`, `listening_clips` SPM/coverage/reduction windows, `skill_levels` readiness/demotion guard, `mistake_patterns` HLR probes, backward-compatible RPC) from `feat/sla-upgrades-v1`, then re-run Supabase Security Advisors (`get_advisors` — 0 DB/RLS advisories; only external `auth_leaked_password_protection` warning).

## 2. Server-Only API Keys & Edge Function Deploys
Do **NOT** put any of these keys into `VITE_*` variables or client source code. Enter them securely in [Supabase Dashboard → Edge Functions → Secrets](https://supabase.com/dashboard/project/yngvxlssvdlhuwptbngz/functions/secrets):
- [x] `LLM_API_KEY` (Google AI Studio Gemini key configured in Supabase Secrets)
- [x] `LLM_FAST_MODEL` & `LLM_EVAL_MODEL` (configured in Supabase Secrets)
- [x] `EMBEDDING_API_URL` (Gemini OpenAI-compat embeddings; falls back to `LLM_API_KEY`, normalized to 384-d L2 unit vector in `embed`)
- [x] `STT_API_KEY` & `STT_API_URL` (Groq Whisper endpoint configured in Supabase Secrets)
- [ ] `TTS_API_KEY` & `TTS_API_URL` *(optional paid neural TTS — free browser `window.speechSynthesis` shadowing fallback is active on HTTP 503)*
- [x] `YOUTUBE_API_KEY` (YouTube Data API v3 for `search.list`/`videos.list` metadata only — **never** `captions.download`)
- [x] `TRANSCRIPT_API_URL` & `TRANSCRIPT_API_KEY` (Supadata `x-api-key` transcript API configured in Supabase Secrets)
- [x] `ALLOWED_ORIGINS` (configured for local dev; add production domain before public launch)
- [x] Initial deploy of all 5 Edge Functions (`grade-attempt` v16, `embed`, `stt-transcribe`, `tts-synthesize`, `youtube-pipeline` — `ACTIVE` on `yngvxlssvdlhuwptbngz`).
- [x] Redeploy `grade-attempt` (v17), `stt-transcribe` (v15), and `youtube-pipeline` (v17) from `feat/sla-upgrades-v1` (`verify_jwt: true`, `import_map_path: "deno.json"`) after pushing migration `000007`.
- [ ] Confirm live `LLM_BASE_URL` / `LLM_FAST_MODEL` / `LLM_EVAL_MODEL` secret values in Supabase Secrets if a live `youtube-pipeline` call still reports HTTP 502 (the updated Edge Function now returns the exact failing model name and endpoint host/path, tries the opposite configured model on 404, normalizes Gemini `/v1beta` -> `/v1beta/openai/chat/completions`, and paces/retries Supadata requests to prevent 429 bursts).

## 3. Real YouTube Channel Seeding & Embed QA
- [x] Seed curated real English-language creator channel IDs (`UC...`, 24 chars) into `public.youtube_channels` (migration `000008` replaces the 6 legacy general-interest channels by setting `is_active = false` and activates **12 verified dedicated English-learning channels A1–C2**: VOA Learning English, EnglishClass101, Bob the Canadian, BBC Learning English, mmmEnglish, Speak English With Vanessa, English with Greg, Rachel's English, English with Lucy, Learn English With TV Series, Speak English With Tiffani, English Addict with Mr Duncan).
- [x] Wire live ingestion via `youtube-pipeline` Edge Function (v18: deterministic CEFR + `last_fetched_at` round-robin rotation strictly inside dedicated English channels, zero random/open YouTube fallback, Supadata `x-api-key`, `listening_clips`/`listening_questions` cache upsert).
- [ ] Spot-check live YouTube IFrame embeds after signing in to confirm third-party embedding is enabled, `cc_load_policy=0&controls=0&disablekb=1&fs=0` keeps captions off by default, and custom JS playback controls stay keyboard-accessible.

## 4. Physical Device QA (iPhone 12 — iOS Safari)
- [ ] Verify microphone permission prompt, `MediaRecorder` `audio/mp4` recording quality, and `mediaRecorder.start(1000)` chunk stability (`IOS_MEDIA_RECORDER_TIMESLICE_MS`) on a physical iPhone 12 running Safari.
- [ ] Verify Web Audio RMS VAD (`src/lib/audioVad.ts`) detects `>= 250ms` silent pauses accurately and cleanly closes `AudioContext` / stops `MediaStream` tracks on unmount and Micro-4/3/2 round transitions.
- [ ] Confirm `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` clear the notch and home indicator in standalone PWA mode ("Add to Home Screen").
- [ ] Confirm `window.speechSynthesis` fallback playback works after user gesture on iOS Safari alongside cached TTS audio playback.
