-- Curated Per-Level English-Listening Playlists & Video Catalog Migration (000009)
-- Strictly additive & idempotent. Preserves 000001-000008 schemas and RPC signatures.
-- Enables >200 curated English-listening videos per CEFR level (including long-form
-- lessons, podcasts, compilations, and live classes) with strict CEFR isolation.

-- ============================================================================
-- 1. SEED 5 ADDITIONAL VERIFIED DEDICATED ENGLISH-LEARNING CHANNELS
-- ============================================================================

insert into public.youtube_channels (
  channel_id,
  title,
  topic_tags,
  accent_region,
  base_cefr_hint,
  is_active
)
values
  (
    'UCTRHegh7UqWuKRymXoqzbzA',
    'Easy English',
    array['listening', 'conversation', 'everyday']::text[],
    'north_american',
    'A1',
    true
  ),
  (
    'UCTvMDjmhpuYU8Wfvf54Fzvw',
    'English Easy Practice',
    array['listening', 'stories', 'conversation', 'podcast']::text[],
    'north_american',
    'A2',
    true
  ),
  (
    'UCNbeSPp8RYKmHUliYBUDizg',
    'Oxford Online English',
    array['listening', 'grammar', 'exam', 'conversation']::text[],
    'british',
    'B1',
    true
  ),
  (
    'UC9d2mNoH8coSqtnotE81Tww',
    'RealLife English',
    array['listening', 'podcast', 'accents', 'fluency']::text[],
    'international',
    'B2',
    true
  ),
  (
    'UC2L7vR43LKuBXXV2AentEMw',
    'Luke''s English Podcast',
    array['listening', 'podcast', 'idioms', 'culture', 'comedy']::text[],
    'british',
    'C2',
    true
  )
on conflict (channel_id) do update
set
  title = excluded.title,
  topic_tags = excluded.topic_tags,
  accent_region = excluded.accent_region,
  base_cefr_hint = excluded.base_cefr_hint,
  is_active = true;

-- ============================================================================
-- 2. CURATED YOUTUBE PLAYLISTS (STRICTLY TAGGED BY CEFR LEVEL)
-- ============================================================================

create table if not exists public.youtube_playlists (
  id uuid primary key default gen_random_uuid(),
  playlist_id text not null unique check (playlist_id ~ '^PL[A-Za-z0-9_-]{10,48}$'),
  channel_id uuid references public.youtube_channels (id) on delete set null,
  title text not null,
  channel_title text not null,
  cefr_level public.cefr_level_enum not null,
  accent_region text not null default 'international',
  topic_tags text[] not null default array['listening']::text[],
  focus_summary text not null default '',
  video_count integer not null default 0 check (video_count >= 0),
  is_active boolean not null default true,
  last_fetched_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists youtube_playlists_cefr_active_idx
  on public.youtube_playlists (cefr_level, is_active);

create index if not exists youtube_playlists_channel_id_idx
  on public.youtube_playlists (channel_id);

grant select on public.youtube_playlists to authenticated;
grant select, insert, update on public.youtube_playlists to service_role;

alter table public.youtube_playlists enable row level security;

do $$ begin
  create policy youtube_playlists_select_auth on public.youtube_playlists
    for select to authenticated
    using (is_active = true);
exception when duplicate_object then null; end $$;

-- ============================================================================
-- 3. LISTENING VIDEO CATALOG (>200 UNIQUE VIDEOS PER CEFR LEVEL, NO MAX CAP)
-- ============================================================================

create table if not exists public.listening_video_catalog (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.youtube_playlists (id) on delete cascade,
  channel_id uuid references public.youtube_channels (id) on delete set null,
  youtube_video_id text not null unique check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null,
  channel_title text not null,
  accent_region text not null default 'international',
  cefr_level public.cefr_level_enum not null,
  duration_sec integer check (duration_sec is null or duration_sec >= 60),
  playlist_position integer not null default 0 check (playlist_position >= 0),
  topic_tags text[] not null default array['listening']::text[],
  is_active boolean not null default true,
  transcript_unavailable boolean not null default false,
  last_served_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists listening_video_catalog_cefr_pick_idx
  on public.listening_video_catalog (cefr_level, is_active, transcript_unavailable, last_served_at nulls first);

create index if not exists listening_video_catalog_playlist_idx
  on public.listening_video_catalog (playlist_id, playlist_position);

create index if not exists listening_video_catalog_channel_idx
  on public.listening_video_catalog (channel_id);

grant select on public.listening_video_catalog to authenticated;
grant select, insert, update on public.listening_video_catalog to service_role;

alter table public.listening_video_catalog enable row level security;

do $$ begin
  create policy listening_video_catalog_select_auth on public.listening_video_catalog
    for select to authenticated
    using (is_active = true);
exception when duplicate_object then null; end $$;

-- ============================================================================
-- 4. EXTEND LISTENING_CLIPS WITH PLAYLIST LINK & FULL SOURCE VIDEO DURATION
-- ============================================================================

alter table public.listening_clips
  add column if not exists playlist_id uuid references public.youtube_playlists (id) on delete set null;

alter table public.listening_clips
  add column if not exists source_duration_sec integer
  check (source_duration_sec is null or source_duration_sec >= 45);

create index if not exists listening_clips_playlist_id_idx
  on public.listening_clips (playlist_id);

-- ============================================================================
-- 5. STRICT CEFR ISOLATION IN get_unseen_listening_clips RPC (3-arg signature)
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
    where c.verified_cefr = p_cefr
      and not exists (
        select 1
        from public.user_seen_items u
        where u.user_id = v_uid
          and u.item_kind = 'clip'
          and u.clip_id = c.id
      )
    order by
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
