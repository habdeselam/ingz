# Blockers to Verify (Manual External Gates)

All external integrations are cleanly mocked behind adapters so Cadence builds, runs, and passes 100% of automated tests locally with zero live keys. Complete these manual steps when deploying to production:

## 1. Cloud Supabase Project & Migrations
- [x] Create a Supabase cloud project (`english`, ref `yngvxlssvdlhuwptbngz`, `pgvector` + `pgcrypto` installed in `extensions` schema).
- [x] Copy Project URL and Publishable Key into local `.env.local` and set `VITE_USE_MOCKS=false`.
- [x] Push all 5 database migrations in `supabase/migrations/` (`initial_schema`, `storage_and_placement_rpc`, `anti_redundancy_pgvector_rpc`, `auth_onboarding_trigger`, `seed_youtube_channels`). Security Advisor: 0 warnings/errors.
- [x] Storage buckets `recordings` (private) and `tts-cache` (authenticated read) created via migration policies.

## 2. Server-Only API Keys (Supabase Edge Function Secrets)
Do **NOT** put any of these keys into `VITE_*` variables or client source code. Enter them securely in [Supabase Dashboard → Edge Functions → Secrets](https://supabase.com/dashboard/project/yngvxlssvdlhuwptbngz/functions/secrets):
- [x] `LLM_API_KEY` (Google AI Studio Gemini key configured in Supabase Secrets)
- [x] `LLM_FAST_MODEL` & `LLM_EVAL_MODEL` (configured in Supabase Secrets)
- [x] `EMBEDDING_API_URL` (Gemini OpenAI-compat embeddings; falls back to `LLM_API_KEY`, normalized to 384-d L2 unit vector in `embed`)
- [x] `STT_API_KEY` & `STT_API_URL` (Groq Whisper endpoint configured in Supabase Secrets)
- [ ] `TTS_API_KEY` & `TTS_API_URL` *(optional paid neural TTS — free browser `window.speechSynthesis` shadowing fallback is active on HTTP 503)*
- [x] `YOUTUBE_API_KEY` (YouTube Data API v3 for `search.list`/`videos.list` metadata only — **never** `captions.download`)
- [x] `TRANSCRIPT_API_URL` & `TRANSCRIPT_API_KEY` (Supadata `x-api-key` transcript API configured in Supabase Secrets)
- [x] `ALLOWED_ORIGINS` (configured for local dev; add production domain before public launch)
- [x] Deploy all 5 Edge Functions (`grade-attempt`, `embed`, `stt-transcribe`, `tts-synthesize`, `youtube-pipeline` — all `ACTIVE` on `yngvxlssvdlhuwptbngz`).

## 3. Real YouTube Channel Seeding & Embed QA
- [x] Seed curated real English-language creator channel IDs (`UC...`, 24 chars) into `public.youtube_channels` (6 verified channels: TED-Ed, Veritasium, Kurzgesagt, Vox, Fireship, Marques Brownlee).
- [x] Wire live ingestion via `youtube-pipeline` Edge Function (Supadata `x-api-key` + `listening_clips`/`listening_questions` cache upsert).
- [ ] Spot-check live YouTube IFrame embeds after signing in to confirm third-party embedding is enabled and `cc_load_policy=0` keeps captions off by default.

## 4. Physical Device QA (iPhone 12 — iOS Safari)
- [ ] Verify microphone permission prompt and `MediaRecorder` `audio/mp4` recording quality on a physical iPhone 12 running Safari.
- [ ] Confirm `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` clear the notch and home indicator in standalone PWA mode ("Add to Home Screen").
- [ ] Confirm `window.speechSynthesis` fallback playback works after user gesture on iOS Safari alongside cached TTS audio playback.
