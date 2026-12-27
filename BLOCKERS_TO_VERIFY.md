# Blockers to Verify (Manual External Gates)

All external integrations are cleanly mocked behind adapters so Cadence builds, runs, and passes 100% of automated tests locally with zero live keys. Complete these manual steps when deploying to production:

## 1. Cloud Supabase Project & Migrations
- [x] Create a Supabase cloud project (`english`, ref `yngvxlssvdlhuwptbngz`, `pgvector` + `pgcrypto` installed in `extensions` schema).
- [x] Copy Project URL and Publishable Key into local `.env.local` and set `VITE_USE_MOCKS=false`.
- [x] Push all 4 database migrations in `supabase/migrations/` (`initial_schema`, `storage_and_placement_rpc`, `anti_redundancy_pgvector_rpc`, `auth_onboarding_trigger`). Security Advisor: 0 warnings/errors.
- [x] Storage buckets `recordings` (private) and `tts-cache` (authenticated read) created via migration policies.

## 2. Server-Only API Keys (Supabase Edge Function Secrets)
Do **NOT** put any of these keys into `VITE_*` variables or client source code. Enter them securely in [Supabase Dashboard → Edge Functions → Secrets](https://supabase.com/dashboard/project/yngvxlssvdlhuwptbngz/functions/secrets):
- [ ] `LLM_API_KEY` (OpenAI / Anthropic / Gemini-compatible key — required first for grading & placement)
- [ ] `LLM_FAST_MODEL` (optional override; defaults to `gpt-4o-mini`)
- [ ] `LLM_EVAL_MODEL` (optional override; defaults to `gpt-4o`)
- [ ] `EMBEDDING_API_URL` & `EMBEDDING_API_KEY` (optional fallback to `LLM_API_KEY`, 384-d embeddings)
- [ ] `STT_API_KEY` & `STT_API_URL` (Whisper/Deepgram endpoint preserving filler words and word-level timestamps)
- [ ] `TTS_API_KEY` & `TTS_API_URL` (neural TTS voice generator for cached native rewrite shadowing)
- [ ] `YOUTUBE_API_KEY` (YouTube Data API v3 for `search`/`videos` metadata only — **never** `captions.download`)
- [ ] `TRANSCRIPT_API_URL` & `TRANSCRIPT_API_KEY` (production third-party transcript API key replacing local `youtube-transcript-api`)
- [ ] `ALLOWED_ORIGINS` (set `http://localhost:5173` for dev, plus your production domain later)
- [x] Deploy all 5 Edge Functions (`grade-attempt`, `embed`, `stt-transcribe`, `tts-synthesize`, `youtube-pipeline` — all `ACTIVE` v1 on `yngvxlssvdlhuwptbngz`).

## 3. Real YouTube Channel Seeding & Embed QA
- [ ] Seed curated real English-language creator channel IDs (`UC...`, 24 chars) into `public.youtube_channels`.
- [ ] Run transcript ingestion via `scripts/fetch_youtube_transcript.py` (`youtube-transcript-api`) locally or through the production transcript provider.
- [ ] Spot-check live YouTube IFrame embeds to confirm third-party embedding is enabled and `cc_load_policy=0` keeps captions off by default.

## 4. Physical Device QA (iPhone 12 — iOS Safari)
- [ ] Verify microphone permission prompt and `MediaRecorder` `audio/mp4` recording quality on a physical iPhone 12 running Safari.
- [ ] Confirm `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` clear the notch and home indicator in standalone PWA mode ("Add to Home Screen").
- [ ] Confirm `window.speechSynthesis` fallback playback works after user gesture on iOS Safari alongside cached TTS audio playback.
