-- Round 1 Hardening Migration: Automatic Auth Onboarding Provisioning Trigger
-- Provisions public.profiles and 4 initial public.skill_levels rows at 'A1'
-- whenever a new auth.users row is created.
--
-- Security posture:
-- - SECURITY DEFINER is strictly required to insert on behalf of newly created auth.users.
-- - Uses empty search_path = '' with fully schema-qualified table references.
-- - EXECUTE is explicitly revoked from PUBLIC, anon, and authenticated so it runs
--   exclusively in the auth.users trigger context (never callable over PostgREST RPC).

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Learner'
  );

  insert into public.profiles (id, display_name)
  values (new.id, v_display_name)
  on conflict (id) do nothing;

  insert into public.skill_levels (user_id, skill, cefr_level, numeric_score, confidence, sessions_since_retest)
  values
    (new.id, 'listening'::public.skill_type_enum, 'A1'::public.cefr_level_enum, 20.00, 0.300, 0),
    (new.id, 'speaking'::public.skill_type_enum,  'A1'::public.cefr_level_enum, 20.00, 0.300, 0),
    (new.id, 'thinking'::public.skill_type_enum,  'A1'::public.cefr_level_enum, 20.00, 0.300, 0),
    (new.id, 'writing'::public.skill_type_enum,   'A1'::public.cefr_level_enum, 20.00, 0.300, 0)
  on conflict (user_id, skill) do nothing;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
