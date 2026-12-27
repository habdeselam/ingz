-- Sprint 2 Migration: Atomic Placement RPC, Counter Increment RPC, and Storage Policies

-- ============================================================================
-- STORAGE BUCKETS & RLS POLICIES
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('recordings', 'recordings', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('tts-cache', 'tts-cache', false)
on conflict (id) do nothing;

-- User recordings: scoped strictly to folder prefix {auth.uid()}/...
-- Note: upsert requires INSERT + SELECT + UPDATE policies.
create policy recordings_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'recordings'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy recordings_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'recordings'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy recordings_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'recordings'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'recordings'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy recordings_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'recordings'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- TTS rewrite cache: read-only for authenticated users; writes via service_role
create policy tts_cache_select_auth on storage.objects
  for select to authenticated
  using (bucket_id = 'tts-cache');

-- ============================================================================
-- ATOMIC PLACEMENT RESULTS RPC (SECURITY INVOKER)
-- ============================================================================

create or replace function public.commit_placement_results(
  p_session_id uuid,
  p_levels jsonb
)
returns setof public.skill_levels
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_skill public.skill_type_enum;
  v_entry jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  for v_skill in
    select unnest(array['listening', 'speaking', 'thinking', 'writing']::public.skill_type_enum[])
  loop
    v_entry := p_levels -> v_skill::text;
    if v_entry is null then
      raise exception 'Missing placement grade for skill %', v_skill;
    end if;

    insert into public.skill_levels (
      user_id,
      skill,
      cefr_level,
      numeric_score,
      confidence,
      sessions_since_retest,
      last_graded_at
    )
    values (
      v_uid,
      v_skill,
      (v_entry ->> 'cefrLevel')::public.cefr_level_enum,
      (v_entry ->> 'numericScore')::numeric(5,2),
      (v_entry ->> 'confidence')::numeric(4,3),
      0,
      now()
    )
    on conflict (user_id, skill) do update set
      cefr_level = excluded.cefr_level,
      numeric_score = excluded.numeric_score,
      confidence = excluded.confidence,
      sessions_since_retest = 0,
      last_graded_at = now(),
      updated_at = now();
  end loop;

  update public.profiles
  set placement_completed = true, updated_at = now()
  where id = v_uid;

  update public.practice_sessions
  set status = 'completed', completed_at = now()
  where id = p_session_id and user_id = v_uid;

  return query
    select * from public.skill_levels
    where user_id = v_uid
    order by skill;
end;
$$;

grant execute on function public.commit_placement_results(uuid, jsonb) to authenticated;

-- ============================================================================
-- DAILY ATTEMPT COMPLETION & COUNTER INCREMENT RPC (SECURITY INVOKER)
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
