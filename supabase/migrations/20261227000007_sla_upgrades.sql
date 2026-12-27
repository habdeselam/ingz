-- SLA Upgrades Migration (000007)
-- Strictly additive & idempotent. Preserves 000001-000006 schemas and RPC signatures.
-- Hardened RLS: (select auth.uid()) = user_id, TO authenticated, ENABLE/FORCE RLS.

-- ============================================================================
-- 1. ACTIVE CHUNKS QUEUE (Zero-flashcard delayed re-elicitation, +3 to +8 days)
-- ============================================================================

create table if not exists public.active_chunks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  chunk_text text not null,
  source_skill public.skill_type_enum not null default 'writing',
  source_tone public.writing_tone_enum,
  context_note text not null default '',
  status text not null default 'queued' check (status in ('queued', 're_elicited', 'mastered')),
  eligible_after timestamptz not null default (now() + interval '3 days'),
  expires_at timestamptz not null default (now() + interval '8 days'),
  times_reused integer not null default 0 check (times_reused >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, chunk_text)
);

create index if not exists active_chunks_user_id_idx on public.active_chunks (user_id);
create index if not exists active_chunks_user_due_idx
  on public.active_chunks (user_id, status, eligible_after);

drop trigger if exists active_chunks_updated_at on public.active_chunks;
create trigger active_chunks_updated_at
  before update on public.active_chunks
  for each row execute function public.handle_updated_at();

grant select, insert, update, delete on public.active_chunks to authenticated;

alter table public.active_chunks enable row level security;
alter table public.active_chunks force row level security;

do $$ begin
  create policy active_chunks_select_own on public.active_chunks
    for select to authenticated
    using ((select auth.uid()) = user_id);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy active_chunks_insert_own on public.active_chunks
    for insert to authenticated
    with check ((select auth.uid()) = user_id);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy active_chunks_update_own on public.active_chunks
    for update to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy active_chunks_delete_own on public.active_chunks
    for delete to authenticated
    using ((select auth.uid()) = user_id);
exception when duplicate_object then null; end $$;

-- ============================================================================
-- 2. LISTENING CLIPS — SPM, lexical coverage, speaker count, reduction windows
-- ============================================================================

alter table public.listening_clips
  add column if not exists spm integer check (spm is null or spm between 60 and 450);

alter table public.listening_clips
  add column if not exists lexical_coverage numeric(4,3)
  check (lexical_coverage is null or (lexical_coverage >= 0 and lexical_coverage <= 1));

alter table public.listening_clips
  add column if not exists speaker_count integer not null default 1
  check (speaker_count >= 1);

alter table public.listening_clips
  add column if not exists reduction_windows jsonb not null default '[]'::jsonb;

-- ============================================================================
-- 3. SKILL LEVELS — Readiness gating & 2-consecutive-low-exam demotion guard
-- ============================================================================

alter table public.skill_levels
  add column if not exists consecutive_low_retests integer not null default 0
  check (consecutive_low_retests >= 0);

alter table public.skill_levels
  add column if not exists trailing_avg_score numeric(5,2)
  check (trailing_avg_score is null or (trailing_avg_score >= 0 and trailing_avg_score <= 100));

alter table public.skill_levels
  drop constraint if exists skill_levels_retest_threshold_check;

alter table public.skill_levels
  add constraint skill_levels_retest_threshold_check
  check (retest_threshold between 10 and 30);

alter table public.skill_levels
  alter column retest_threshold set default 20;

-- ============================================================================
-- 4. MISTAKE PATTERNS — Time-gated obligatory-context probes & HLR half-life
-- ============================================================================

alter table public.mistake_patterns
  add column if not exists next_probe_at timestamptz;

alter table public.mistake_patterns
  add column if not exists last_clean_at timestamptz;

alter table public.mistake_patterns
  add column if not exists half_life_days numeric(6,2) not null default 1.00
  check (half_life_days > 0);

alter table public.mistake_patterns
  add column if not exists probe_stage integer not null default 0
  check (probe_stage between 0 and 5);

alter table public.mistake_patterns
  add column if not exists obligatory_attempts integer not null default 0
  check (obligatory_attempts >= 0);

-- ============================================================================
-- 5. BACKWARD-COMPATIBLE RPC ENHANCEMENT (same 3-arg signature)
--    Tracks trailing_avg_score alongside numeric_score on daily completions.
-- ============================================================================

create or replace function public.complete_daily_attempt_and_increment_counter(
  p_skill public.skill_type_enum,
  p_score numeric,
  p_cefr public.cefr_level_enum default null
)
returns public.skill_levels
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.skill_levels;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_score < 0 or p_score > 100 then
    raise exception 'Score must be between 0 and 100';
  end if;

  update public.skill_levels
  set
    numeric_score = round((numeric_score * 0.65 + p_score * 0.35)::numeric, 2),
    trailing_avg_score = round((coalesce(trailing_avg_score, numeric_score) * 0.65 + p_score * 0.35)::numeric, 2),
    cefr_level = coalesce(p_cefr, cefr_level),
    sessions_since_retest = sessions_since_retest + 1,
    last_graded_at = now(),
    updated_at = now()
  where user_id = v_uid and skill = p_skill
  returning * into v_row;

  if not found then
    raise exception 'Skill level record not found for %', p_skill;
  end if;

  return v_row;
end;
$$;

grant execute on function public.complete_daily_attempt_and_increment_counter(
  public.skill_type_enum,
  numeric,
  public.cefr_level_enum
) to authenticated;
