-- Sprint 6 Migration: 2-Year Anti-Redundancy pgvector RPCs & Level-Up Retest RPC
-- All functions use SECURITY INVOKER and fixed search_path = '' so RLS stays enforced.

-- ============================================================================
-- 1. CHECK PROMPT / CLIP REDUNDANCY (exact item_key + cosine similarity >= 0.85)
-- ============================================================================

create or replace function public.check_prompt_redundancy(
  p_skill public.skill_type_enum,
  p_item_key text,
  p_embedding vector(384),
  p_similarity_threshold double precision default 0.85
)
returns table (
  is_redundant boolean,
  max_similarity double precision,
  matched_item_key text
)
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_exact boolean := false;
  v_best_sim double precision := 0;
  v_best_key text := null;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select exists (
    select 1
    from public.user_seen_items u
    where u.user_id = v_uid
      and u.item_key = p_item_key
  ) into v_exact;

  if v_exact then
    return query select true, 1.0::double precision, p_item_key;
    return;
  end if;

  select
    (1 - (u.embedding <=> p_embedding))::double precision,
    u.item_key
  into v_best_sim, v_best_key
  from public.user_seen_items u
  where u.user_id = v_uid
    and u.skill = p_skill
  order by u.embedding <=> p_embedding asc
  limit 1;

  v_best_sim := coalesce(v_best_sim, 0);

  return query
    select
      (v_best_sim >= p_similarity_threshold),
      v_best_sim,
      v_best_key;
end;
$$;

grant execute on function public.check_prompt_redundancy(
  public.skill_type_enum,
  text,
  vector,
  double precision
) to authenticated;

-- ============================================================================
-- 2. GET UNSEEN LISTENING CLIPS FOR LEARNER CEFR & INTERESTS
-- ============================================================================

create or replace function public.get_unseen_listening_clips(
  p_cefr public.cefr_level_enum,
  p_topic_tags text[] default array[]::text[],
  p_limit integer default 5
)
returns setof public.listening_clips
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  return query
    select c.*
    from public.listening_clips c
    where not exists (
      select 1
      from public.user_seen_items u
      where u.user_id = v_uid
        and u.item_kind = 'clip'
        and u.clip_id = c.id
    )
    order by
      case when c.verified_cefr = p_cefr then 0 else 1 end asc,
      coalesce(array_length(array(
        select unnest(c.topic_tags) intersect select unnest(p_topic_tags)
      ), 1), 0) desc,
      c.created_at desc
    limit greatest(1, least(p_limit, 25));
end;
$$;

grant execute on function public.get_unseen_listening_clips(
  public.cefr_level_enum,
  text[],
  integer
) to authenticated;

-- ============================================================================
-- 3. ATOMIC LEVEL-UP RE-TEST RESULT APPLICATION
-- ============================================================================

create or replace function public.apply_level_up_retest_result(
  p_skill public.skill_type_enum,
  p_new_cefr public.cefr_level_enum,
  p_numeric_score numeric,
  p_confidence numeric default 0.85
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

  if p_numeric_score < 0 or p_numeric_score > 100 then
    raise exception 'Score must be between 0 and 100';
  end if;

  update public.skill_levels
  set
    cefr_level = p_new_cefr,
    numeric_score = round(p_numeric_score::numeric, 2),
    confidence = round(greatest(0, least(1, p_confidence))::numeric, 3),
    sessions_since_retest = 0,
    last_graded_at = now(),
    updated_at = now()
  where user_id = v_uid and skill = p_skill
  returning * into v_row;

  if not found then
    raise exception 'Skill level row missing for %', p_skill;
  end if;

  return v_row;
end;
$$;

grant execute on function public.apply_level_up_retest_result(
  public.skill_type_enum,
  public.cefr_level_enum,
  numeric,
  numeric
) to authenticated;
