-- Explicit least-privilege grants for service_role on shared cache/catalog tables
-- written exclusively by Edge Functions (`youtube-pipeline`, `tts-synthesize`).
grant usage on schema public to service_role;
grant select, insert, update on public.youtube_channels to service_role;
grant select, insert, update on public.listening_clips to service_role;
grant select, insert, update on public.listening_questions to service_role;
grant select, insert, update on public.tts_audio_cache to service_role;
