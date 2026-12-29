"""Harvest curated 2023+, 5-35 min English-listening YouTube playlists via bot-free endpoints.

Uses ONLY:
  1. yt-dlp extract_flat=True on playlists to read video IDs, titles, durations, and positions.
  2. Official YouTube Atom RSS feeds to read exact ISO-8601 published_at dates.
  3. Official YouTube oEmbed endpoint to confirm public embeddability (HTTP 200).

Generates:
  - supabase/migrations/20261229000013_listening_v2_resources.sql
  - src/data/curatedEnglishPlaylists.ts

Usage:
  python scripts/harvest_english_playlists.py
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

import yt_dlp

VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
PLAYLIST_ID_RE = re.compile(r"^(PL|UU)[A-Za-z0-9_-]{10,48}$")
MIN_DURATION_SEC = 300
MAX_DURATION_SEC = 2100
MIN_PUBLISHED_AT = "2023-01-01T00:00:00Z"
MIN_SEED_PER_LEVEL = 15
MAX_PER_PLAYLIST_SCAN = 120
MAX_SQL_BYTES = 500_000

RSS_NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "yt": "http://www.youtube.com/xml/schemas/2015",
}

LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")

FORBIDDEN_TITLE_PATTERNS = (
    "#shorts",
    "#short",
    "[private",
    "[deleted",
    "24/7",
    "live stream",
    "members only",
    "in indonesian",
    "in amharic",
    "in bambara",
    "in lingala",
    "in korean",
    "in vietnamese",
    "academy tour",
    "black friday",
    "inside rachel's english academy",
)


@dataclass(frozen=True)
class ChannelSpec:
    channel_id: str
    title: str
    topic_tags: tuple[str, ...]
    accent_region: str
    base_cefr_hint: str


@dataclass(frozen=True)
class PlaylistSpec:
    playlist_id: str
    cefr_level: str
    channel_id: str
    channel_title: str
    title: str
    accent_region: str
    topic_tags: tuple[str, ...]
    focus_summary: str


CHANNEL_SPECS: tuple[ChannelSpec, ...] = (
    ChannelSpec(
        "UCKyTokYo0nK2OA-az-sDijA",
        "VOA Learning English",
        ("listening", "news", "everyday", "podcast", "beginner"),
        "north_american",
        "A1",
    ),
    ChannelSpec(
        "UCvgLaFuTGGRXl0eyvBRCifA",
        "Easy English (Easy Languages)",
        ("listening", "street_interviews", "conversation", "everyday"),
        "international",
        "A1",
    ),
    ChannelSpec(
        "UCeTVoczn9NOZA9blls3YgUg",
        "EnglishClass101",
        ("listening", "conversation", "everyday", "beginner"),
        "north_american",
        "A2",
    ),
    ChannelSpec(
        "UCHaHD477h-FeBbVh9Sh7syA",
        "BBC Learning English",
        ("listening", "news", "science", "career", "culture"),
        "british",
        "B1",
    ),
    ChannelSpec(
        "UCZJJTxA36ZPNTJ1WFIByaeA",
        "Learn English with Bob the Canadian",
        ("listening", "everyday", "conversation", "culture"),
        "canadian",
        "B1",
    ),
    ChannelSpec(
        "UCKgpamMlm872zkGDcBJHYDg",
        "Learn English with TV Series",
        ("listening", "cinema", "connected_speech", "slang", "podcast"),
        "international",
        "B2",
    ),
    ChannelSpec(
        "UCxJGMJbjokfnr2-s4_RXPxQ",
        "Speak English with Vanessa",
        ("listening", "conversation", "everyday", "fluency"),
        "north_american",
        "B2",
    ),
    ChannelSpec(
        "UCsooa4yRKGN_zEE8iknghZA",
        "TED-Ed",
        ("listening", "science", "history", "philosophy", "ideas"),
        "north_american",
        "C1",
    ),
    ChannelSpec(
        "UCvn_XCl_mgQmt3sD753zdJA",
        "Rachel's English",
        ("listening", "pronunciation", "connected_speech", "conversation"),
        "north_american",
        "C1",
    ),
    ChannelSpec(
        "UCAuUUnT6oDeKwE6v1NGQxug",
        "TED Talks",
        ("listening", "ideas", "psychology", "technology", "rhetoric"),
        "international",
        "C2",
    ),
    ChannelSpec(
        "UCX6b17PVsYBQ0ip5gyeme-Q",
        "Crash Course",
        ("listening", "science", "history", "politics", "ai"),
        "north_american",
        "C2",
    ),
)

PLAYLIST_SPECS: tuple[PlaylistSpec, ...] = (
    # ========================= A1 =========================
    PlaylistSpec(
        "PLUiFeF9KuaPYRDgyYcC0A0IZNtiyIcOtp",
        "A1",
        "UCvgLaFuTGGRXl0eyvBRCifA",
        "Easy English (Easy Languages)",
        "Super Easy English",
        "international",
        ("listening", "street_interviews", "everyday", "beginner"),
        "Slower-paced street interviews with real speakers in natural environments.",
    ),
    PlaylistSpec(
        "PLUiFeF9KuaPabTQ1HEZ3pvD-JkiiqZRu9",
        "A1",
        "UCvgLaFuTGGRXl0eyvBRCifA",
        "Easy English (Easy Languages)",
        "Slow Easy English",
        "international",
        ("listening", "everyday", "beginner"),
        "Slow, clearly enunciated real-world English for early comprehension.",
    ),
    PlaylistSpec(
        "PL5bLw9Uguvv3f18h-aWDKGhWezjp4OQzs",
        "A1",
        "UCeTVoczn9NOZA9blls3YgUg",
        "EnglishClass101",
        "English Three-Step Series",
        "north_american",
        ("listening", "conversation", "everyday", "beginner"),
        "Structured three-step dialogues with slow speech and clear breakdowns.",
    ),
    PlaylistSpec(
        "PLd9hCvj34W5hZxGsu5etKF6bZ9w4Ap2hl",
        "A1",
        "UCKyTokYo0nK2OA-az-sDijA",
        "VOA Learning English",
        "Learning English Podcast (Slow American)",
        "north_american",
        ("listening", "podcast", "news", "beginner"),
        "Recent slow, clearly articulated American English news and culture podcasts.",
    ),
    # ========================= A2 =========================
    PlaylistSpec(
        "PLcetZ6gSk96_IQnT7zKUjp7GtQeeGDI1a",
        "A2",
        "UCHaHD477h-FeBbVh9Sh7syA",
        "BBC Learning English",
        "Real Easy English",
        "british",
        ("listening", "conversation", "everyday"),
        "Accessible British conversations on everyday topics at clear pacing.",
    ),
    PlaylistSpec(
        "PLUiFeF9KuaPZiJqP0dcYoCvZ3dgUYcts2",
        "A2",
        "UCvgLaFuTGGRXl0eyvBRCifA",
        "Easy English (Easy Languages)",
        "Real Everyday Conversations",
        "international",
        ("listening", "conversation", "everyday"),
        "Authentic elementary-friendly dialogues in natural everyday settings.",
    ),
    PlaylistSpec(
        "PLUiFeF9KuaPYmR2weCDV2zCrrSEnP7p71",
        "A2",
        "UCvgLaFuTGGRXl0eyvBRCifA",
        "Easy English (Easy Languages)",
        "The Easy English Podcast",
        "international",
        ("listening", "podcast", "everyday"),
        "Clear, modern learner podcast episodes covering everyday phrasing.",
    ),
    PlaylistSpec(
        "UUeTVoczn9NOZA9blls3YgUg",
        "A2",
        "UCeTVoczn9NOZA9blls3YgUg",
        "EnglishClass101",
        "Recent Beginner & Everyday Lessons",
        "north_american",
        ("listening", "conversation", "everyday"),
        "Latest 5-35 minute American English listening and usage lessons.",
    ),
    # ========================= B1 =========================
    PlaylistSpec(
        "PLcetZ6gSk96-FECmH9l7Vlx5VDigvgZpt",
        "B1",
        "UCHaHD477h-FeBbVh9Sh7syA",
        "BBC Learning English",
        "6 Minute English",
        "british",
        ("listening", "news", "science", "psychology"),
        "Modern 6-minute British episodes covering AI, culture, science, and daily life.",
    ),
    PlaylistSpec(
        "PLcetZ6gSk96-8vlsfui2jrM0CAJ4MfrMT",
        "B1",
        "UCHaHD477h-FeBbVh9Sh7syA",
        "BBC Learning English",
        "Learning English from the News",
        "british",
        ("listening", "news", "career"),
        "Intermediate headline breakdowns training real news comprehension.",
    ),
    PlaylistSpec(
        "PLQut38RVINETJDG9hzlMPp62gDRCPKmrH",
        "B1",
        "UCZJJTxA36ZPNTJ1WFIByaeA",
        "Learn English with Bob the Canadian",
        "Everyday English & Walk Around Lessons",
        "canadian",
        ("listening", "everyday", "culture"),
        "Practical real-world Canadian English vlogs in a clear, neutral accent.",
    ),
    PlaylistSpec(
        "PLQut38RVINETUdy7QL5GN6UPDlURhlscb",
        "B1",
        "UCZJJTxA36ZPNTJ1WFIByaeA",
        "Learn English with Bob the Canadian",
        "Concise Live English Lessons",
        "canadian",
        ("listening", "conversation", "everyday"),
        "Tightly edited Q&A-free live lessons focused on natural spoken English.",
    ),
    PlaylistSpec(
        "PLUiFeF9KuaPYJrmMK6RhEN-u1rHaYcoUE",
        "B1",
        "UCvgLaFuTGGRXl0eyvBRCifA",
        "Easy English (Easy Languages)",
        "Easy English Street Interviews",
        "international",
        ("listening", "street_interviews", "conversation"),
        "Unscripted natural street interviews with mixed accents and filler words.",
    ),
    # ========================= B2 =========================
    PlaylistSpec(
        "PLlpAWCqcstzoaQQMEU2d5YnZ1FZ60mtoJ",
        "B2",
        "UCKgpamMlm872zkGDcBJHYDg",
        "Learn English with TV Series",
        "Learn English with Podcasts & Interviews",
        "international",
        ("listening", "podcast", "connected_speech", "slang"),
        "Authentic interviews and podcasts broken down for fast natural speech.",
    ),
    PlaylistSpec(
        "UUKgpamMlm872zkGDcBJHYDg",
        "B2",
        "UCKgpamMlm872zkGDcBJHYDg",
        "Learn English with TV Series",
        "Learn English with TV Series & Movies (Recent)",
        "international",
        ("listening", "cinema", "connected_speech", "slang"),
        "Recent movie and TV scene breakdowns teaching slang and reductions.",
    ),
    PlaylistSpec(
        "UUxJGMJbjokfnr2-s4_RXPxQ",
        "B2",
        "UCxJGMJbjokfnr2-s4_RXPxQ",
        "Speak English with Vanessa",
        "Conversational American English (Recent)",
        "north_american",
        ("listening", "conversation", "everyday", "fluency"),
        "Practical conversational American English with natural phrasing and rhythm.",
    ),
    PlaylistSpec(
        "PLUiFeF9KuaPaHLtlLdROxtmQJhahOXo7q",
        "B2",
        "UCvgLaFuTGGRXl0eyvBRCifA",
        "Easy English (Easy Languages)",
        "British Culture Street Interviews",
        "british",
        ("listening", "street_interviews", "culture"),
        "Unscripted British street interviews covering culture, idioms, and tone.",
    ),
    PlaylistSpec(
        "PLcetZ6gSk96-PF8EvW5280NI79fUWilWD",
        "B2",
        "UCHaHD477h-FeBbVh9Sh7syA",
        "BBC Learning English",
        "Learning English for Work",
        "british",
        ("listening", "career", "conversation"),
        "Upper-intermediate workplace English training nuance and professional tone.",
    ),
    # ========================= C1 =========================
    PlaylistSpec(
        "UUsooa4yRKGN_zEE8iknghZA",
        "C1",
        "UCsooa4yRKGN_zEE8iknghZA",
        "TED-Ed",
        "TED-Ed Animated Lectures (5m+)",
        "north_american",
        ("listening", "science", "history", "ideas"),
        "Recent crisp animated lectures packed with high-level academic vocabulary.",
    ),
    PlaylistSpec(
        "PLJicmE8fK0EhWPEDSksryaxiDvIKysnSR",
        "C1",
        "UCsooa4yRKGN_zEE8iknghZA",
        "TED-Ed",
        "TED-Ed Ethical Dilemmas",
        "north_american",
        ("listening", "philosophy", "ideas"),
        "Nuanced thought experiments testing inference and abstract reasoning.",
    ),
    PlaylistSpec(
        "PLEYPfy94feSs",
        "C1",
        "UCAuUUnT6oDeKwE6v1NGQxug",
        "TED Talks",
        "TED Talks: AI & the Future of Work",
        "international",
        ("listening", "technology", "career", "ideas"),
        "Contemporary public talks on AI, economics, and modern work.",
    ),
    PlaylistSpec(
        "PLe3qqz7JaEDM",
        "C1",
        "UCAuUUnT6oDeKwE6v1NGQxug",
        "TED Talks",
        "TED Talks: Psychology & Ideas",
        "international",
        ("listening", "psychology", "ideas"),
        "Engaging native talks examining behavior, persuasion, and human thinking.",
    ),
    PlaylistSpec(
        "PL8dPuuaLjXtMDCIyvFA5gbgd9AOsRGOr0",
        "C1",
        "UCX6b17PVsYBQ0ip5gyeme-Q",
        "Crash Course",
        "Crash Course: Futures of AI",
        "north_american",
        ("listening", "ai", "technology", "science"),
        "Fast-paced breakdowns of artificial intelligence concepts and implications.",
    ),
    PlaylistSpec(
        "PL8dPuuaLjXtPW_ofbxdHNciuLoTRLPMgB",
        "C1",
        "UCX6b17PVsYBQ0ip5gyeme-Q",
        "Crash Course",
        "Crash Course: Biology",
        "north_american",
        ("listening", "science", "ideas"),
        "Rapid domain-rich biology lectures forcing quick listening comprehension.",
    ),
    PlaylistSpec(
        "PLrqHrGoMJdTRceuok5qNUsiI86nI0vWrc",
        "C1",
        "UCvn_XCl_mgQmt3sD753zdJA",
        "Rachel's English",
        "English in Real Life & Pronunciation",
        "north_american",
        ("listening", "pronunciation", "connected_speech"),
        "Deep dives into linking, reductions, and stress patterns in fast American speech.",
    ),
    # ========================= C2 =========================
    PlaylistSpec(
        "UUAuUUnT6oDeKwE6v1NGQxug",
        "C2",
        "UCAuUUnT6oDeKwE6v1NGQxug",
        "TED Talks",
        "TED Talks Main Stage (Recent)",
        "international",
        ("listening", "ideas", "rhetoric", "technology"),
        "Recent native keynote talks with varied accents and complex argumentation.",
    ),
    PlaylistSpec(
        "PLSFVfsR3BOwI",
        "C2",
        "UCAuUUnT6oDeKwE6v1NGQxug",
        "TED Talks",
        "TED Talks: Communication & Rhetoric",
        "international",
        ("listening", "rhetoric", "career", "ideas"),
        "Master-level talks dissecting persuasion, framing, and subtext.",
    ),
    PlaylistSpec(
        "PL8dPuuaLjXtMuxfQl-TBfSHokgpbLvKX9",
        "C2",
        "UCX6b17PVsYBQ0ip5gyeme-Q",
        "Crash Course",
        "Crash Course: Geology",
        "north_american",
        ("listening", "science", "history"),
        "Fast-paced 2026 earth science episodes dense with specialized terminology.",
    ),
    PlaylistSpec(
        "PL8dPuuaLjXtMLFBLgZgEDglkTrApbatwk",
        "C2",
        "UCX6b17PVsYBQ0ip5gyeme-Q",
        "Crash Course",
        "Crash Course: Political Theory",
        "north_american",
        ("listening", "politics", "philosophy", "ideas"),
        "High-density political theory lectures demanding sustained rapid parsing.",
    ),
    PlaylistSpec(
        "PL8dPuuaLjXtNDV8GjzfScxgEe4OgIlh3c",
        "C2",
        "UCX6b17PVsYBQ0ip5gyeme-Q",
        "Crash Course",
        "Crash Course: Religions",
        "north_american",
        ("listening", "history", "culture", "philosophy"),
        "Rapid comparative history and culture lectures rich in nuance.",
    ),
    PlaylistSpec(
        "UUX6b17PVsYBQ0ip5gyeme-Q",
        "C2",
        "UCX6b17PVsYBQ0ip5gyeme-Q",
        "Crash Course",
        "Crash Course Latest Series",
        "north_american",
        ("listening", "science", "politics", "history"),
        "Latest rapid-fire educational episodes across science, politics, and history.",
    ),
)


def sql_str(value: str) -> str:
    cleaned = value.replace("\x00", "").replace("\r", " ").replace("\n", " ")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return "'" + cleaned.replace("'", "''") + "'"


def sql_text_array(tags: tuple[str, ...]) -> str:
    items = ", ".join(sql_str(t) for t in tags)
    return f"array[{items}]::text[]"


def ts_str(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace("'", "\\'")
    return f"'{escaped}'"


def is_title_eligible(title: str) -> bool:
    clean = title.strip()
    if not clean:
        return False
    lower = clean.lower()
    if lower in ("deleted video", "private video"):
        return False
    return not any(pat in lower for pat in FORBIDDEN_TITLE_PATTERNS)


def fetch_rss_dates(spec: PlaylistSpec) -> dict[str, str]:
    """Return {video_id: iso_published_at} from official YouTube Atom RSS feed."""
    if spec.playlist_id.startswith("UU"):
        url = f"https://www.youtube.com/feeds/videos.xml?channel_id={spec.channel_id}"
    else:
        url = f"https://www.youtube.com/feeds/videos.xml?playlist_id={spec.playlist_id}"

    dates: dict[str, str] = {}
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/atom+xml,application/xml"})
        with urllib.request.urlopen(req, timeout=12) as resp:
            xml_bytes = resp.read()
        root = ET.fromstring(xml_bytes)
        for entry in root.findall("atom:entry", RSS_NS):
            vid_el = entry.find("yt:videoId", RSS_NS)
            pub_el = entry.find("atom:published", RSS_NS)
            if vid_el is None or pub_el is None or not vid_el.text or not pub_el.text:
                continue
            vid = vid_el.text.strip()
            pub = pub_el.text.strip()
            if VIDEO_ID_RE.match(vid) and len(pub) >= 10:
                # Normalize to UTC ISO-8601 string
                if pub.endswith("Z") or "+" in pub[10:] or "-" in pub[10:]:
                    dates[vid] = pub
                else:
                    dates[vid] = f"{pub}Z"
    except Exception as ex:
        print(f"WARN rss {spec.playlist_id}: {ex}", file=sys.stderr, flush=True)
    return dates


def check_oembed(video_id: str) -> bool:
    url = f"https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={video_id}&format=json"
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                return resp.status == 200
        except urllib.error.HTTPError as err:
            if err.code in (401, 403, 404):
                return False
            if attempt == 0:
                continue
            return False
        except Exception:
            if attempt == 0:
                continue
            return False
    return False


def fetch_playlist_candidates(spec: PlaylistSpec) -> tuple[PlaylistSpec, list[dict[str, object]]]:
    assert PLAYLIST_ID_RE.match(spec.playlist_id), f"Invalid playlist ID: {spec.playlist_id}"
    rss_dates = fetch_rss_dates(spec)

    opts = {
        "quiet": True,
        "no_warnings": True,
        "extract_flat": True,
        "playlistend": MAX_PER_PLAYLIST_SCAN,
    }
    candidates: list[dict[str, object]] = []
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(
                f"https://www.youtube.com/playlist?list={spec.playlist_id}",
                download=False,
            )
        entries = info.get("entries") or []
        for idx, entry in enumerate(entries):
            if not entry:
                continue
            vid = str(entry.get("id") or "").strip()
            title = str(entry.get("title") or "").strip()
            if not VIDEO_ID_RE.match(vid) or not is_title_eligible(title):
                continue
            raw_dur = entry.get("duration")
            if not isinstance(raw_dur, (int, float)):
                continue
            dur_sec = int(round(raw_dur))
            if dur_sec < MIN_DURATION_SEC or dur_sec > MAX_DURATION_SEC:
                continue
            published_at = rss_dates.get(vid)
            if not published_at or published_at < MIN_PUBLISHED_AT:
                continue
            cleaned_title = re.sub(r"\s+", " ", title.replace("\x00", "")).strip()[:180]
            candidates.append(
                {
                    "youtube_video_id": vid,
                    "title": cleaned_title,
                    "duration_sec": dur_sec,
                    "published_at": published_at,
                    "playlist_position": idx,
                    "spec": spec,
                }
            )
    except Exception as ex:
        print(f"WARN flat {spec.playlist_id}: {ex}", file=sys.stderr, flush=True)

    return spec, candidates


def build_migration_sql(selected_videos: list[dict[str, object]]) -> str:
    lines: list[str] = [
        "-- Listening Overhaul v2: 2023+ only, 5-35 min (300-2100s), curated 11-channel catalog",
        "-- Generated by scripts/harvest_english_playlists.py from official RSS + oEmbed + flat playlists.",
        "-- Resolves channel/playlist UUIDs dynamically via subqueries (no hardcoded generated IDs).",
        "",
        "-- 1. Allow both PL... playlists and UU... uploads playlists",
        "alter table public.youtube_playlists drop constraint if exists youtube_playlists_playlist_id_check;",
        "alter table public.youtube_playlists add constraint youtube_playlists_playlist_id_check",
        "  check (playlist_id ~ '^(PL|UU)[A-Za-z0-9_-]{10,48}$');",
        "",
        "-- 2. Purge legacy cached clips & old catalog pool before tightening constraints",
        "delete from public.listening_clips;",
        "delete from public.listening_video_catalog;",
        "update public.youtube_playlists set is_active = false, video_count = 0, last_fetched_at = null;",
        "update public.youtube_channels set is_active = false;",
        "",
        "-- 3. Add published_at & verified_embeddable_at and enforce >= 2023 and 300-2100s checks",
        "alter table public.listening_video_catalog",
        "  add column if not exists published_at timestamptz not null default '2023-01-01T00:00:00Z'::timestamptz;",
        "",
        "alter table public.listening_video_catalog",
        "  add column if not exists verified_embeddable_at timestamptz;",
        "",
        "alter table public.listening_video_catalog",
        "  drop constraint if exists listening_video_catalog_duration_sec_check;",
        "",
        "alter table public.listening_video_catalog",
        "  alter column duration_sec set not null;",
        "",
        "alter table public.listening_video_catalog",
        "  add constraint listening_video_catalog_duration_sec_check",
        "  check (duration_sec between 300 and 2100);",
        "",
        "alter table public.listening_video_catalog",
        "  drop constraint if exists listening_video_catalog_published_at_check;",
        "",
        "alter table public.listening_video_catalog",
        "  add constraint listening_video_catalog_published_at_check",
        "  check (published_at >= '2023-01-01T00:00:00Z'::timestamptz);",
        "",
        "create index if not exists listening_video_catalog_published_idx",
        "  on public.listening_video_catalog (cefr_level, is_active, published_at desc);",
        "",
        "alter table public.listening_clips",
        "  add column if not exists published_at timestamptz;",
        "",
        "create index if not exists listening_clips_published_idx",
        "  on public.listening_clips (verified_cefr, published_at desc);",
        "",
        "-- Needed for self-healing purge of blocked embeds by youtube-pipeline",
        "grant delete on public.listening_clips to service_role;",
        "",
        "-- 4. Per-user watched video tracking with strict RLS",
        "create table if not exists public.user_watched_videos (",
        "  id uuid primary key default gen_random_uuid(),",
        "  user_id uuid not null references public.profiles (id) on delete cascade,",
        "  youtube_video_id text not null check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),",
        "  cefr_level public.cefr_level_enum not null,",
        "  is_watched boolean not null default true,",
        "  watched_at timestamptz not null default now(),",
        "  unique (user_id, youtube_video_id)",
        ");",
        "",
        "create index if not exists user_watched_videos_user_id_idx",
        "  on public.user_watched_videos (user_id, is_watched, watched_at desc);",
        "",
        "grant select, insert, update on public.user_watched_videos to authenticated;",
        "",
        "alter table public.user_watched_videos enable row level security;",
        "alter table public.user_watched_videos force row level security;",
        "",
        "do $$ begin",
        "  create policy user_watched_videos_select_own on public.user_watched_videos",
        "    for select to authenticated",
        "    using ((select auth.uid()) = user_id);",
        "exception when duplicate_object then null; end $$;",
        "",
        "do $$ begin",
        "  create policy user_watched_videos_insert_own on public.user_watched_videos",
        "    for insert to authenticated",
        "    with check ((select auth.uid()) = user_id);",
        "exception when duplicate_object then null; end $$;",
        "",
        "do $$ begin",
        "  create policy user_watched_videos_update_own on public.user_watched_videos",
        "    for update to authenticated",
        "    using ((select auth.uid()) = user_id)",
        "    with check ((select auth.uid()) = user_id);",
        "exception when duplicate_object then null; end $$;",
        "",
        "-- 5. Upsert the 11 curated channels",
        "insert into public.youtube_channels (",
        "  channel_id,",
        "  title,",
        "  topic_tags,",
        "  accent_region,",
        "  base_cefr_hint,",
        "  is_active,",
        "  last_fetched_at",
        ")",
        "values",
    ]

    ch_rows = [
        "  ("
        f"{sql_str(ch.channel_id)}, "
        f"{sql_str(ch.title)}, "
        f"{sql_text_array(ch.topic_tags)}, "
        f"{sql_str(ch.accent_region)}, "
        f"{sql_str(ch.base_cefr_hint)}::public.cefr_level_enum, "
        "true, null)"
        for ch in CHANNEL_SPECS
    ]
    lines.append(",\n".join(ch_rows))
    lines.extend(
        [
            "on conflict (channel_id) do update",
            "set",
            "  title = excluded.title,",
            "  topic_tags = excluded.topic_tags,",
            "  accent_region = excluded.accent_region,",
            "  base_cefr_hint = excluded.base_cefr_hint,",
            "  is_active = true,",
            "  last_fetched_at = null;",
            "",
            "-- 6. Upsert curated playlists (last_fetched_at = null triggers first weekly API sync)",
            "insert into public.youtube_playlists (",
            "  playlist_id,",
            "  channel_id,",
            "  title,",
            "  channel_title,",
            "  cefr_level,",
            "  accent_region,",
            "  topic_tags,",
            "  focus_summary,",
            "  is_active,",
            "  last_fetched_at",
            ")",
            "values",
        ]
    )

    pl_rows = [
        "  ("
        f"{sql_str(sp.playlist_id)}, "
        f"(select id from public.youtube_channels where channel_id = {sql_str(sp.channel_id)}), "
        f"{sql_str(sp.title)}, "
        f"{sql_str(sp.channel_title)}, "
        f"{sql_str(sp.cefr_level)}::public.cefr_level_enum, "
        f"{sql_str(sp.accent_region)}, "
        f"{sql_text_array(sp.topic_tags)}, "
        f"{sql_str(sp.focus_summary)}, "
        "true, null)"
        for sp in PLAYLIST_SPECS
    ]
    lines.append(",\n".join(pl_rows))
    lines.extend(
        [
            "on conflict (playlist_id) do update",
            "set",
            "  channel_id = excluded.channel_id,",
            "  title = excluded.title,",
            "  channel_title = excluded.channel_title,",
            "  cefr_level = excluded.cefr_level,",
            "  accent_region = excluded.accent_region,",
            "  topic_tags = excluded.topic_tags,",
            "  focus_summary = excluded.focus_summary,",
            "  is_active = true,",
            "  last_fetched_at = null;",
            "",
        ]
    )

    if selected_videos:
        pl_idx_map = {sp.playlist_id: idx + 1 for idx, sp in enumerate(PLAYLIST_SPECS)}
        cte_rows = ",\n".join(
            f"    ({idx + 1}, {sql_str(sp.playlist_id)})"
            for idx, sp in enumerate(PLAYLIST_SPECS)
        )
        val_rows = []
        for item in selected_videos:
            sp: PlaylistSpec = item["spec"]  # type: ignore[assignment]
            val_rows.append(
                f"    ({pl_idx_map[sp.playlist_id]}, {sql_str(str(item['youtube_video_id']))}, "
                f"{sql_str(str(item['title']))}, {int(item['duration_sec'])}, "  # type: ignore[arg-type]
                f"{sql_str(str(item['published_at']))}::timestamptz, {int(item['playlist_position'])})"  # type: ignore[arg-type]
            )
        lines.extend(
            [
                "-- 7. Seed RSS + oEmbed verified 2023+, 5-35 min catalog videos",
                "with pl_map(idx, playlist_id) as (",
                "  values",
                cte_rows,
                "),",
                "v_data(pl_idx, youtube_video_id, title, duration_sec, published_at, playlist_position) as (",
                "  values",
                ",\n".join(val_rows),
                ")",
                "insert into public.listening_video_catalog (",
                "  playlist_id,",
                "  channel_id,",
                "  youtube_video_id,",
                "  title,",
                "  channel_title,",
                "  accent_region,",
                "  cefr_level,",
                "  duration_sec,",
                "  published_at,",
                "  verified_embeddable_at,",
                "  playlist_position,",
                "  topic_tags,",
                "  is_active",
                ")",
                "select",
                "  p.id,",
                "  p.channel_id,",
                "  v.youtube_video_id,",
                "  v.title,",
                "  p.channel_title,",
                "  p.accent_region,",
                "  p.cefr_level,",
                "  v.duration_sec,",
                "  v.published_at,",
                "  now(),",
                "  v.playlist_position,",
                "  p.topic_tags,",
                "  true",
                "from v_data v",
                "join pl_map m on m.idx = v.pl_idx",
                "join public.youtube_playlists p on p.playlist_id = m.playlist_id",
                "on conflict (youtube_video_id) do update",
                "set",
                "  playlist_id = excluded.playlist_id,",
                "  channel_id = excluded.channel_id,",
                "  title = excluded.title,",
                "  channel_title = excluded.channel_title,",
                "  accent_region = excluded.accent_region,",
                "  cefr_level = excluded.cefr_level,",
                "  duration_sec = excluded.duration_sec,",
                "  published_at = excluded.published_at,",
                "  verified_embeddable_at = now(),",
                "  playlist_position = excluded.playlist_position,",
                "  topic_tags = excluded.topic_tags,",
                "  is_active = true;",
                "",
            ]
        )

    lines.extend(
        [
            "update public.youtube_playlists p",
            "set video_count = (",
            "  select count(*)::integer",
            "  from public.listening_video_catalog v",
            "  where v.playlist_id = p.id and v.is_active = true",
            ")",
            "where p.is_active = true;",
            "",
            "-- 8. Upgrade get_unseen_listening_clips RPC (same 3-arg signature)",
            "create or replace function public.get_unseen_listening_clips(",
            "  p_cefr public.cefr_level_enum,",
            "  p_topic_tags text[] default array[]::text[],",
            "  p_limit integer default 5",
            ")",
            "returns setof public.listening_clips",
            "language plpgsql",
            "security invoker",
            "set search_path = ''",
            "as $$",
            "declare",
            "  v_uid uuid := (select auth.uid());",
            "begin",
            "  if v_uid is null then",
            "    raise exception 'Authentication required';",
            "  end if;",
            "",
            "  return query",
            "    select c.*",
            "    from public.listening_clips c",
            "    where c.verified_cefr = p_cefr",
            "      and c.published_at >= '2023-01-01T00:00:00Z'::timestamptz",
            "      and c.source_duration_sec between 300 and 2100",
            "      and not exists (",
            "        select 1",
            "        from public.user_seen_items u",
            "        where u.user_id = v_uid",
            "          and u.item_kind = 'clip'",
            "          and u.clip_id = c.id",
            "      )",
            "      and not exists (",
            "        select 1",
            "        from public.user_watched_videos w",
            "        where w.user_id = v_uid",
            "          and w.youtube_video_id = c.youtube_video_id",
            "          and w.is_watched = true",
            "      )",
            "    order by",
            "      coalesce(array_length(array(",
            "        select unnest(c.topic_tags) intersect select unnest(p_topic_tags)",
            "      ), 1), 0) desc,",
            "      c.published_at desc,",
            "      c.created_at desc",
            "    limit greatest(1, least(p_limit, 25));",
            "end;",
            "$$;",
            "",
            "grant execute on function public.get_unseen_listening_clips(",
            "  public.cefr_level_enum,",
            "  text[],",
            "  integer",
            ") to authenticated;",
            "",
        ]
    )
    return "\n".join(lines)


def build_ts_module(count_by_playlist: dict[str, int]) -> str:
    lines: list[str] = [
        "import type { CefrLevel, YouTubePlaylist } from '../domain/types';",
        "",
        "/**",
        " * Curated 2023+, 5-35 min English-listening YouTube playlists tagged strictly by CEFR level",
        " * (A1-C2) across the 11 selected channels.",
        " * Generated by scripts/harvest_english_playlists.py.",
        " */",
        "export const CURATED_ENGLISH_PLAYLISTS: readonly YouTubePlaylist[] = [",
    ]
    for sp in PLAYLIST_SPECS:
        count = count_by_playlist.get(sp.playlist_id, 0)
        tags_ts = ", ".join(ts_str(t) for t in sp.topic_tags)
        lines.extend(
            [
                "  {",
                f"    id: {ts_str('pl-' + sp.playlist_id)},",
                f"    playlistId: {ts_str(sp.playlist_id)},",
                f"    channelId: {ts_str(sp.channel_id)},",
                f"    title: {ts_str(sp.title)},",
                f"    channelTitle: {ts_str(sp.channel_title)},",
                f"    cefrLevel: {ts_str(sp.cefr_level)},",
                f"    accentRegion: {ts_str(sp.accent_region)},",
                f"    topicTags: [{tags_ts}],",
                f"    focusSummary: {ts_str(sp.focus_summary)},",
                f"    videoCount: {count},",
                "  },",
            ]
        )
    lines.extend(
        [
            "];",
            "",
            "export function getCuratedPlaylistsForCefr(cefr: CefrLevel): YouTubePlaylist[] {",
            "  return CURATED_ENGLISH_PLAYLISTS.filter((pl) => pl.cefrLevel === cefr)",
            "    .map((pl) => ({ ...pl, topicTags: [...pl.topicTags] }))",
            "    .sort((a, b) => b.videoCount - a.videoCount || a.title.localeCompare(b.title));",
            "}",
            "",
        ]
    )
    return "\n".join(lines)


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    print(f"Harvesting {len(PLAYLIST_SPECS)} curated 2023+ (5-35 min) playlists...", flush=True)

    with ThreadPoolExecutor(max_workers=8) as pool:
        fetched = list(pool.map(fetch_playlist_candidates, PLAYLIST_SPECS))

    raw_by_playlist: dict[str, list[dict[str, object]]] = {}
    for spec, items in fetched:
        raw_by_playlist[spec.playlist_id] = items

    # Global deduplication preserving playlist order and prioritizing A1->C2 assignment
    deduped_items: list[dict[str, object]] = []
    seen_ids: set[str] = set()
    for sp in PLAYLIST_SPECS:
        for item in raw_by_playlist.get(sp.playlist_id, []):
            vid = str(item["youtube_video_id"])
            if vid in seen_ids:
                continue
            seen_ids.add(vid)
            deduped_items.append(item)

    print(f"Verifying embeddability via YouTube oEmbed for {len(deduped_items)} videos...", flush=True)
    with ThreadPoolExecutor(max_workers=10) as pool:
        embed_flags = list(pool.map(lambda it: check_oembed(str(it["youtube_video_id"])), deduped_items))

    verified_videos = [it for it, ok in zip(deduped_items, embed_flags) if ok]
    count_by_playlist: dict[str, int] = {}
    count_by_level: dict[str, int] = {lvl: 0 for lvl in LEVELS}
    for item in verified_videos:
        sp: PlaylistSpec = item["spec"]  # type: ignore[assignment]
        count_by_playlist[sp.playlist_id] = count_by_playlist.get(sp.playlist_id, 0) + 1
        count_by_level[sp.cefr_level] += 1

    print("\n=== PER-PLAYLIST VERIFIED 2023+ (5-35m, oEmbed 200) ===")
    for sp in PLAYLIST_SPECS:
        print(
            f"  {sp.cefr_level} | {sp.playlist_id:34s} | count={count_by_playlist.get(sp.playlist_id, 0):2d} | {sp.title}",
            flush=True,
        )

    print("\n=== PER-CEFR SUMMARY ===")
    below_min: list[str] = []
    for lvl in LEVELS:
        cnt = count_by_level[lvl]
        print(f"  {lvl}: {cnt} verified seed videos", flush=True)
        if cnt < MIN_SEED_PER_LEVEL:
            below_min.append(f"{lvl}={cnt}")

    mig_path = repo_root / "supabase" / "migrations" / "20261229000013_listening_v2_resources.sql"
    ts_path = repo_root / "src" / "data" / "curatedEnglishPlaylists.ts"

    sql_content = build_migration_sql(verified_videos)
    sql_bytes = len(sql_content.encode("utf-8"))
    if sql_bytes >= MAX_SQL_BYTES:
        print(f"ERROR: Generated SQL size {sql_bytes} >= {MAX_SQL_BYTES} bytes!", file=sys.stderr)
        return 2

    mig_path.write_text(sql_content, encoding="utf-8")
    ts_path.write_text(build_ts_module(count_by_playlist), encoding="utf-8")
    print(f"\nWrote {mig_path.name} ({sql_bytes} bytes, {len(verified_videos)} verified videos)", flush=True)
    print(f"Wrote {ts_path.name} ({len(PLAYLIST_SPECS)} playlists)", flush=True)

    if below_min:
        print(
            f"ERROR: Levels below minimum {MIN_SEED_PER_LEVEL}: {', '.join(below_min)}",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
