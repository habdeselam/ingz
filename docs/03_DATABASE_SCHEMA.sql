-- Cadence — AI English Output Coach Platform
-- Canonical PostgreSQL + pgvector Schema & Strict RLS Policies
-- Synchronized with supabase/migrations/20261227000001_initial_schema.sql

create extension if not exists pgcrypto with schema extensions;
create extension if not exists vector with schema extensions;

-- ============================================================================
-- ENUMS
-- ============================================================================

do $$ begin
  create type public.skill_type_enum as enum ('listening', 'speaking', 'thinking', 'writing');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.cefr_level_enum as enum ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_type_enum as enum ('placement', 'daily', 'weakness_drill', 'level_up_test');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_status_enum as enum ('in_progress', 'completed', 'abandoned');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.mastery_status_enum as enum ('active', 'improving', 'resolved');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.l1_transfer_enum as enum ('none', 'french', 'arabic', 'darja');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.question_type_enum as enum ('implicit_inference', 'speaker_attitude', 'implied_consequence');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.writing_tone_enum as enum ('conversational', 'concise', 'professional');
exception when duplicate_object then null; end $$;

-- ============================================================================
-- UTILITY TRIGGER: updated_at
-- ============================================================================

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- TABLES
-- ============================================================================

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  native_languages text[] not null default array['arabic', 'darja', 'french']::text[],
  interests text[] not null default array['technology', 'psychology', 'career']::text[],
  preferred_theme text not null default 'light' check (preferred_theme in ('light', 'dark')),
  placement_completed boolean not null default false,
  daily_goal_minutes integer not null default 15 check (daily_goal_minutes between 5 and 90),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- 2. Independent Skill Levels (4 rows per user)
create table if not exists public.skill_levels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill public.skill_type_enum not null,
  cefr_level public.cefr_level_enum not null default 'B1',
  numeric_score numeric(5,2) not null default 50.00 check (numeric_score >= 0 and numeric_score <= 100),
  confidence numeric(4,3) not null default 0.500 check (confidence >= 0 and confidence <= 1),
  sessions_since_retest integer not null default 0 check (sessions_since_retest >= 0),
  retest_threshold integer not null default 12 check (retest_threshold between 10 and 15),
  last_graded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, skill)
);

create index if not exists skill_levels_user_id_idx on public.skill_levels (user_id);

create trigger skill_levels_updated_at
  before update on public.skill_levels
  for each row execute function public.handle_updated_at();

-- 3. Curated Human YouTube Channels (shared catalog; writes via service_role)
create table if not exists public.youtube_channels (
  id uuid primary key default gen_random_uuid(),
  channel_id text not null unique check (channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  title text not null,
  topic_tags text[] not null default array[]::text[],
  accent_region text not null default 'general',
  base_cefr_hint public.cefr_level_enum not null default 'B2',
  is_active boolean not null default true,
  last_fetched_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists youtube_channels_topic_tags_gin on public.youtube_channels using gin (topic_tags);

-- 4. Sliced & Dual-Verified Listening Clips (shared cache; writes via service_role)
create table if not exists public.listening_clips (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid references public.youtube_channels (id) on delete set null,
  youtube_video_id text not null check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null,
  speaker_label text not null default 'Speaker',
  accent_region text not null default 'general',
  start_sec integer not null check (start_sec >= 0),
  end_sec integer not null check (end_sec > start_sec),
  duration_sec integer generated always as (end_sec - start_sec) stored check (duration_sec between 45 and 90),
  transcript_text text not null,
  transcript_segments jsonb not null default '[]'::jsonb,
  transcript_source text not null default 'youtube_transcript_api' check (transcript_source in ('youtube_transcript_api', 'third_party_api', 'seeded_mock')),
  wpm integer not null check (wpm between 40 and 300),
  slang_density_score numeric(4,3) not null default 0.000 check (slang_density_score >= 0 and slang_density_score <= 1),
  idiom_count integer not null default 0 check (idiom_count >= 0),
  verified_cefr public.cefr_level_enum not null,
  topic_tags text[] not null default array[]::text[],
  content_hash text not null unique,
  embedding vector(384),
  created_at timestamptz not null default now(),
  unique (youtube_video_id, start_sec, end_sec)
);

create index if not exists listening_clips_channel_id_idx on public.listening_clips (channel_id);
create index if not exists listening_clips_cefr_idx on public.listening_clips (verified_cefr);
create index if not exists listening_clips_topic_tags_gin on public.listening_clips using gin (topic_tags);
create index if not exists listening_clips_embedding_hnsw on public.listening_clips using hnsw (embedding vector_cosine_ops);

-- 5. Cached Implicit-Meaning Listening Questions (shared cache; writes via service_role)
create table if not exists public.listening_questions (
  id uuid primary key default gen_random_uuid(),
  clip_id uuid not null references public.listening_clips (id) on delete cascade,
  target_cefr public.cefr_level_enum not null,
  cache_hash text not null unique,
  questions_json jsonb not null,
  summary_prompt text not null,
  model_used text not null,
  created_at timestamptz not null default now()
);

create index if not exists listening_questions_clip_id_idx on public.listening_questions (clip_id);
create index if not exists listening_questions_json_gin on public.listening_questions using gin (questions_json jsonb_path_ops);

-- 6. Practice Sessions
create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_type public.session_type_enum not null,
  status public.session_status_enum not null default 'in_progress',
  target_skills public.skill_type_enum[] not null default array['listening', 'speaking', 'thinking', 'writing']::public.skill_type_enum[],
  plan_json jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists practice_sessions_user_id_idx on public.practice_sessions (user_id);
create index if not exists practice_sessions_user_status_idx on public.practice_sessions (user_id, status, started_at desc);

-- 7. Session Attempts
create table if not exists public.session_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.practice_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill public.skill_type_enum not null,
  clip_id uuid references public.listening_clips (id) on delete set null,
  prompt_text text not null,
  prompt_item_key text not null,
  user_response_text text,
  audio_storage_path text,
  transcript_text text,
  filler_count integer not null default 0 check (filler_count >= 0),
  pause_events jsonb not null default '[]'::jsonb,
  response_latency_ms integer check (response_latency_ms is null or response_latency_ms >= 0),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  selected_tone public.writing_tone_enum,
  rubric_json jsonb not null default '{}'::jsonb,
  diff_json jsonb,
  native_rewrite text,
  assigned_cefr public.cefr_level_enum,
  numeric_score numeric(5,2) check (numeric_score is null or (numeric_score >= 0 and numeric_score <= 100)),
  model_used text,
  created_at timestamptz not null default now()
);

create index if not exists session_attempts_session_id_idx on public.session_attempts (session_id);
create index if not exists session_attempts_user_id_idx on public.session_attempts (user_id);
create index if not exists session_attempts_clip_id_idx on public.session_attempts (clip_id);
create index if not exists session_attempts_user_skill_created_idx on public.session_attempts (user_id, skill, created_at desc);
create index if not exists session_attempts_rubric_gin on public.session_attempts using gin (rubric_json jsonb_path_ops);

-- 8. Mistake Memory Patterns
create table if not exists public.mistake_patterns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill public.skill_type_enum not null,
  pattern_code text not null,
  category text not null,
  label text not null,
  l1_transfer public.l1_transfer_enum not null default 'none',
  bad_example text not null,
  good_example text not null,
  explanation text not null,
  occurrences integer not null default 1 check (occurrences >= 1),
  clean_streak integer not null default 0 check (clean_streak >= 0),
  mastery_status public.mastery_status_enum not null default 'active',
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, pattern_code)
);

create index if not exists mistake_patterns_user_id_idx on public.mistake_patterns (user_id);
create index if not exists mistake_patterns_user_status_idx on public.mistake_patterns (user_id, mastery_status, occurrences desc);

create trigger mistake_patterns_updated_at
  before update on public.mistake_patterns
  for each row execute function public.handle_updated_at();

-- 9. 2-Year Anti-Redundancy Seen History (exact key + pgvector embedding)
create table if not exists public.user_seen_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill public.skill_type_enum not null,
  item_kind text not null check (item_kind in ('clip', 'prompt')),
  item_key text not null,
  clip_id uuid references public.listening_clips (id) on delete set null,
  topic_signature text not null,
  embedding vector(384) not null,
  seen_at timestamptz not null default now(),
  unique (user_id, item_key)
);

create index if not exists user_seen_items_user_id_idx on public.user_seen_items (user_id);
create index if not exists user_seen_items_clip_id_idx on public.user_seen_items (clip_id);
create index if not exists user_seen_items_user_skill_idx on public.user_seen_items (user_id, skill, seen_at desc);
create index if not exists user_seen_items_embedding_hnsw on public.user_seen_items using hnsw (embedding vector_cosine_ops);

-- 10. Normalized Content-Hash TTS Rewrite Cache (shared; writes via service_role)
create table if not exists public.tts_audio_cache (
  cache_hash text primary key,
  normalized_text text not null,
  voice_id text not null,
  storage_path text not null,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- EXPLICIT DATA API GRANTS
-- ============================================================================

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.skill_levels to authenticated;
grant select on public.youtube_channels to authenticated;
grant select on public.listening_clips to authenticated;
grant select on public.listening_questions to authenticated;
grant select, insert, update on public.practice_sessions to authenticated;
grant select, insert, update on public.session_attempts to authenticated;
grant select, insert, update, delete on public.mistake_patterns to authenticated;
grant select, insert on public.user_seen_items to authenticated;
grant select on public.tts_audio_cache to authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

alter table public.skill_levels enable row level security;
alter table public.skill_levels force row level security;

alter table public.youtube_channels enable row level security;
alter table public.listening_clips enable row level security;
alter table public.listening_questions enable row level security;
alter table public.tts_audio_cache enable row level security;

alter table public.practice_sessions enable row level security;
alter table public.practice_sessions force row level security;

alter table public.session_attempts enable row level security;
alter table public.session_attempts force row level security;

alter table public.mistake_patterns enable row level security;
alter table public.mistake_patterns force row level security;

alter table public.user_seen_items enable row level security;
alter table public.user_seen_items force row level security;

-- profiles
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- skill_levels
create policy skill_levels_select_own on public.skill_levels
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy skill_levels_insert_own on public.skill_levels
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy skill_levels_update_own on public.skill_levels
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- shared catalog & cache tables (read-only for authenticated users)
create policy youtube_channels_select_auth on public.youtube_channels
  for select to authenticated
  using (is_active = true);

create policy listening_clips_select_auth on public.listening_clips
  for select to authenticated
  using (verified_cefr is not null);

create policy listening_questions_select_auth on public.listening_questions
  for select to authenticated
  using (clip_id is not null);

create policy tts_audio_cache_select_auth on public.tts_audio_cache
  for select to authenticated
  using (cache_hash is not null);

-- practice_sessions
create policy practice_sessions_select_own on public.practice_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy practice_sessions_insert_own on public.practice_sessions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy practice_sessions_update_own on public.practice_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- session_attempts
create policy session_attempts_select_own on public.session_attempts
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy session_attempts_insert_own on public.session_attempts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy session_attempts_update_own on public.session_attempts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- mistake_patterns
create policy mistake_patterns_select_own on public.mistake_patterns
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy mistake_patterns_insert_own on public.mistake_patterns
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy mistake_patterns_update_own on public.mistake_patterns
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy mistake_patterns_delete_own on public.mistake_patterns
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- user_seen_items
create policy user_seen_items_select_own on public.user_seen_items
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy user_seen_items_insert_own on public.user_seen_items
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
