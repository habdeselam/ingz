import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const EXPECTED_TABLES = [
  'profiles',
  'skill_levels',
  'youtube_channels',
  'listening_clips',
  'listening_questions',
  'practice_sessions',
  'session_attempts',
  'mistake_patterns',
  'user_seen_items',
  'tts_audio_cache',
];

function readSql(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), 'utf8');
}

describe('PostgreSQL schema & RLS policy assertions', () => {
  const docsSql = readSql('docs/03_DATABASE_SCHEMA.sql');
  const migrationSql = readSql('supabase/migrations/20261227000001_initial_schema.sql');

  it('defines all required tables and enables RLS on every public table', () => {
    for (const sql of [docsSql, migrationSql]) {
      for (const table of EXPECTED_TABLES) {
        expect(sql).toContain(`create table if not exists public.${table}`);
        expect(sql).toContain(`alter table public.${table} enable row level security;`);
      }
    }
  });

  it('uses (select auth.uid()), TO authenticated, and never uses deprecated auth.role()', () => {
    for (const sql of [docsSql, migrationSql]) {
      expect(sql).not.toMatch(/auth\.role\s*\(\)/i);
      const policyMatches = sql.match(/create policy[\s\S]*?;/gi) ?? [];
      expect(policyMatches.length).toBeGreaterThanOrEqual(18);

      for (const policy of policyMatches) {
        expect(policy).toMatch(/to authenticated/i);
        if (/for update/i.test(policy)) {
          expect(policy).toMatch(/using\s*\(/i);
          expect(policy).toMatch(/with check\s*\(/i);
        }
        if (/auth\.uid\(\)/.test(policy)) {
          expect(policy).toContain('(select auth.uid())');
        }
      }
    }
  });

  it('enforces 45-90s clip duration check, pgvector HNSW indexes, and FK indexes', () => {
    expect(migrationSql).toContain('check (duration_sec between 45 and 90)');
    expect(migrationSql).toContain('using hnsw (embedding vector_cosine_ops)');
    expect(migrationSql).toContain('skill_levels_user_id_idx');
    expect(migrationSql).toContain('listening_clips_channel_id_idx');
    expect(migrationSql).toContain('listening_questions_clip_id_idx');
    expect(migrationSql).toContain('practice_sessions_user_id_idx');
    expect(migrationSql).toContain('session_attempts_session_id_idx');
    expect(migrationSql).toContain('session_attempts_user_id_idx');
    expect(migrationSql).toContain('session_attempts_clip_id_idx');
    expect(migrationSql).toContain('mistake_patterns_user_id_idx');
    expect(migrationSql).toContain('user_seen_items_user_id_idx');
    expect(migrationSql).toContain('user_seen_items_clip_id_idx');
  });

  it('defines hardened handle_new_user onboarding trigger with empty search_path and revoked EXECUTE', () => {
    const triggerSql = readSql('supabase/migrations/20261227000004_auth_onboarding_trigger.sql');
    expect(triggerSql).toMatch(/create or replace function public\.handle_new_user\(\)/i);
    expect(triggerSql).toMatch(/security definer/i);
    expect(triggerSql).toMatch(/set search_path = ''/i);
    expect(triggerSql).toMatch(/insert into public\.profiles/i);
    expect(triggerSql).toMatch(/on conflict \(id\) do nothing/i);
    expect(triggerSql).toMatch(/insert into public\.skill_levels/i);
    expect(triggerSql).toMatch(/on conflict \(user_id, skill\) do nothing/i);
    for (const skill of ['listening', 'speaking', 'thinking', 'writing']) {
      expect(triggerSql).toContain(`'${skill}'`);
    }
    expect(triggerSql).toContain("'A1'");
    expect(triggerSql).toMatch(
      /revoke execute on function public\.handle_new_user\(\) from public, anon, authenticated/i,
    );
    expect(triggerSql).not.toMatch(/grant execute on function public\.handle_new_user/i);
  });

  it('hardens migration 000007 (active_chunks RLS, idempotent guards, backward-compatible RPCs)', () => {
    const slaSql = readSql('supabase/migrations/20261227000007_sla_upgrades.sql');
    expect(slaSql).not.toMatch(/auth\.role\s*\(\)/i);
    expect(slaSql).toContain('create table if not exists public.active_chunks');
    expect(slaSql).toContain('alter table public.active_chunks enable row level security;');
    expect(slaSql).toContain('alter table public.active_chunks force row level security;');
    expect(slaSql).toContain(
      'grant select, insert, update, delete on public.active_chunks to authenticated;',
    );
    expect(slaSql).toContain('add column if not exists spm');
    expect(slaSql).toContain('add column if not exists lexical_coverage');
    expect(slaSql).toContain('add column if not exists consecutive_low_retests');
    expect(slaSql).toContain('add column if not exists trailing_avg_score');
    expect(slaSql).toContain('add column if not exists next_probe_at');
    expect(slaSql).toContain('add column if not exists half_life_days');
    expect(slaSql).toContain("set search_path = ''");
    const policies = slaSql.match(/create policy[\s\S]*?;/gi) ?? [];
    expect(policies.length).toBeGreaterThanOrEqual(4);
    for (const p of policies) {
      expect(p).toMatch(/to authenticated/i);
      expect(p).toContain('(select auth.uid()) = user_id');
      if (/for update/i.test(p)) {
        expect(p).toMatch(/using\s*\(/i);
        expect(p).toMatch(/with check\s*\(/i);
      }
    }
  });

  it('hardens migration 000009 (curated playlists, video catalog, strict CEFR RPC)', () => {
    const sql = readSql('supabase/migrations/20261229000009_curated_playlists_catalog.sql');
    expect(sql).not.toMatch(/auth\.role\s*\(\)/i);
    expect(sql).toContain('create table if not exists public.youtube_playlists');
    expect(sql).toContain('create table if not exists public.listening_video_catalog');
    expect(sql).toContain('alter table public.youtube_playlists enable row level security;');
    expect(sql).toContain('alter table public.listening_video_catalog enable row level security;');
    expect(sql).toContain('grant select on public.youtube_playlists to authenticated;');
    expect(sql).toContain('grant select on public.listening_video_catalog to authenticated;');
    expect(sql).toContain(
      'grant select, insert, update on public.youtube_playlists to service_role;',
    );
    expect(sql).toContain(
      'grant select, insert, update on public.listening_video_catalog to service_role;',
    );
    expect(sql).toContain('where c.verified_cefr = p_cefr');
    expect(sql).toContain("set search_path = ''");
    const policies = sql.match(/create policy[\s\S]*?;/gi) ?? [];
    expect(policies.length).toBeGreaterThanOrEqual(2);
    for (const p of policies) {
      expect(p).toMatch(/to authenticated/i);
    }
  });

  it('hardens migration 000013 (2023+ & 5-35m catalog checks, PL/UU playlists, user_watched_videos RLS, RPC filters)', () => {
    const sql = readSql('supabase/migrations/20261229000013_listening_v2_resources.sql');
    expect(sql).not.toMatch(/auth\.role\s*\(\)/i);
    expect(sql).toContain("check (playlist_id ~ '^(PL|UU)[A-Za-z0-9_-]{10,48}$')");
    expect(sql).toContain('check (duration_sec between 300 and 2100)');
    expect(sql).toContain("check (published_at >= '2023-01-01T00:00:00Z'::timestamptz)");
    expect(sql).toContain('create table if not exists public.user_watched_videos');
    expect(sql).toContain('alter table public.user_watched_videos enable row level security;');
    expect(sql).toContain('alter table public.user_watched_videos force row level security;');
    expect(sql).toContain(
      'grant select, insert, update on public.user_watched_videos to authenticated;',
    );
    expect(sql).toContain("set search_path = ''");
    expect(sql).toContain("c.published_at >= '2023-01-01T00:00:00Z'::timestamptz");
    expect(sql).toContain('c.source_duration_sec between 300 and 2100');
    expect(sql).toContain('from public.user_watched_videos w');
    const policies = sql.match(/create policy[\s\S]*?;/gi) ?? [];
    expect(policies.length).toBeGreaterThanOrEqual(3);
    for (const p of policies) {
      expect(p).toMatch(/to authenticated/i);
      expect(p).toContain('(select auth.uid()) = user_id');
      if (/for update/i.test(p)) {
        expect(p).toMatch(/using\s*\(/i);
        expect(p).toMatch(/with check\s*\(/i);
      }
    }
  });
});
