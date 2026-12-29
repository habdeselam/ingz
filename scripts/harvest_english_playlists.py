"""Harvest curated per-level English-listening YouTube playlists via yt-dlp.

Generates:
  - supabase/migrations/20261229000010_seed_playlists_a1_b1.sql
  - supabase/migrations/20261229000011_seed_playlists_b2_c2.sql
  - src/data/curatedEnglishPlaylists.ts

Guarantees >200 unique verified videos per CEFR level (A1-C2), preserving
long-form lessons, podcasts, compilations, and live classes (>= 900s) with
no upper duration cap.

Usage:
  python scripts/harvest_english_playlists.py
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
import re
import sys

import yt_dlp

VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
PLAYLIST_ID_RE = re.compile(r"^PL[A-Za-z0-9_-]{10,48}$")
MIN_VIDEOS_PER_LEVEL = 210
TARGET_VIDEOS_PER_LEVEL = 265
MAX_PER_PLAYLIST_SCAN = 150
BATCH_SIZE = 50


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


PLAYLIST_SPECS: tuple[PlaylistSpec, ...] = (
    # ========================= A1 =========================
    PlaylistSpec(
        "PLd9hCvj34W5it4a-RMzhlwNJ-edf5HU3Q",
        "A1",
        "UCKyTokYo0nK2OA-az-sDijA",
        "VOA Learning English",
        "Let's Learn English Level 1",
        "north_american",
        ("listening", "everyday", "beginner"),
        "Guided beginner American English story course with slow articulation.",
    ),
    PlaylistSpec(
        "PLd9hCvj34W5gfXecA2uPRsKv9q5L5nQng",
        "A1",
        "UCKyTokYo0nK2OA-az-sDijA",
        "VOA Learning English",
        "Let's Learn English with Anna",
        "north_american",
        ("listening", "everyday", "conversation"),
        "Clear, repetitive beginner dialogues for foundational ear training.",
    ),
    PlaylistSpec(
        "PL5bLw9Uguvv11fx6bS68yK5OeXAqLU3mW",
        "A1",
        "UCeTVoczn9NOZA9blls3YgUg",
        "Learn English with EnglishClass101.com",
        "Listening Comprehension for Absolute Beginners",
        "north_american",
        ("listening", "conversation", "beginner"),
        "Short structured absolute-beginner listening drills and checks.",
    ),
    PlaylistSpec(
        "PL5bLw9Uguvv3Mjnzd0YGmu-lGRWRWv-cU",
        "A1",
        "UCeTVoczn9NOZA9blls3YgUg",
        "Learn English with EnglishClass101.com",
        "Listening Comprehension for Beginners",
        "north_american",
        ("listening", "conversation", "everyday"),
        "Practical beginner scenarios paced for clear word segmentation.",
    ),
    PlaylistSpec(
        "PL5bLw9Uguvv0tJiyUI9hq1PcBtXgkyuzn",
        "A1",
        "UCeTVoczn9NOZA9blls3YgUg",
        "Learn English with EnglishClass101.com",
        "All English Listening Compilations (Long)",
        "north_american",
        ("listening", "longform", "everyday"),
        "Long-form beginner listening marathons for sustained exposure.",
    ),
    PlaylistSpec(
        "PLhPfBpTj6VpS0Ph5TmDIXODyCM6jAq4EC",
        "A1",
        "UCTRHegh7UqWuKRymXoqzbzA",
        "Easy English",
        "Everyday Life Conversations",
        "north_american",
        ("listening", "conversation", "everyday"),
        "Animated everyday dialogues covering core survival situations.",
    ),
    PlaylistSpec(
        "PLD6t6ckHsruaRfDAXr75fd8e9hnCG-AYI",
        "A1",
        "UCNbeSPp8RYKmHUliYBUDizg",
        "Oxford Online English",
        "English Lessons for Beginners",
        "british",
        ("listening", "grammar", "everyday"),
        "Clear British English foundational listening and speaking lessons.",
    ),
    PlaylistSpec(
        "PLpODSd__yLPVVlSZo3RpAOiRZWHaUAoDb",
        "A1",
        "UCTvMDjmhpuYU8Wfvf54Fzvw",
        "English Easy Practice",
        "English Listening Stories",
        "north_american",
        ("listening", "stories", "everyday"),
        "Simple, engaging beginner stories with slow repetition.",
    ),
    # ========================= A2 =========================
    PlaylistSpec(
        "PLd9hCvj34W5hWkRym8sljiEvEBJ1JGIu5",
        "A2",
        "UCKyTokYo0nK2OA-az-sDijA",
        "VOA Learning English",
        "Let's Learn English Level 2",
        "north_american",
        ("listening", "everyday", "career"),
        "Elementary-to-pre-intermediate workplace and daily life storylines.",
    ),
    PlaylistSpec(
        "PLd9hCvj34W5hZxGsu5etKF6bZ9w4Ap2hl",
        "A2",
        "UCKyTokYo0nK2OA-az-sDijA",
        "VOA Learning English",
        "Learning English Podcast (Long)",
        "north_american",
        ("listening", "podcast", "news", "longform"),
        "Full-length slow American news and culture podcast episodes.",
    ),
    PlaylistSpec(
        "PLd9hCvj34W5gR8u7liXqZeWLsVnhR5ZPV",
        "A2",
        "UCKyTokYo0nK2OA-az-sDijA",
        "VOA Learning English",
        "American Stories",
        "north_american",
        ("listening", "stories", "culture"),
        "Adapted classic American short stories read at learner pace.",
    ),
    PlaylistSpec(
        "PLcetZ6gSk96_IQnT7zKUjp7GtQeeGDI1a",
        "A2",
        "UCHaHD477h-FeBbVh9Sh7syA",
        "BBC Learning English",
        "Real Easy English",
        "british",
        ("listening", "conversation", "everyday"),
        "Unscripted yet accessible British conversations on everyday topics.",
    ),
    PlaylistSpec(
        "PLQut38RVINERv5kB4-MiyohSEfen5idan",
        "A2",
        "UCZJJTxA36ZPNTJ1WFIByaeA",
        "Learn English with Bob the Canadian",
        "Simple English Conversations",
        "canadian",
        ("listening", "conversation", "everyday"),
        "Clear Canadian English dialogues built for elementary listeners.",
    ),
    PlaylistSpec(
        "PLQut38RVINERkVGsP3poamBXVbXoE1rJ0",
        "A2",
        "UCZJJTxA36ZPNTJ1WFIByaeA",
        "Learn English with Bob the Canadian",
        "Full Live English Lessons (Long)",
        "canadian",
        ("listening", "longform", "culture", "everyday"),
        "Full-length interactive Canadian English live listening sessions.",
    ),
    PlaylistSpec(
        "PL5bLw9Uguvv0NCvhJhQ039iQPbQrCtISy",
        "A2",
        "UCeTVoczn9NOZA9blls3YgUg",
        "Learn English with EnglishClass101.com",
        "Daily English Conversations",
        "north_american",
        ("listening", "conversation", "everyday"),
        "Fast-track everyday exchanges for building listening automaticity.",
    ),
    PlaylistSpec(
        "PLpODSd__yLPUxOf8TfnkPbWFLqfxXbwDn",
        "A2",
        "UCTvMDjmhpuYU8Wfvf54Fzvw",
        "English Easy Practice",
        "English Conversations",
        "north_american",
        ("listening", "conversation", "stories"),
        "Practical pre-intermediate listening dialogues with clear pacing.",
    ),
    PlaylistSpec(
        "PLpODSd__yLPULp9c7RaFXF4W8yxRnMZgd",
        "A2",
        "UCTvMDjmhpuYU8Wfvf54Fzvw",
        "English Easy Practice",
        "Learning English Podcast (Long)",
        "north_american",
        ("listening", "podcast", "longform"),
        "Long-form learner podcasts for relaxed continuous listening.",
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
        "Classic British intermediate listening episodes on real-world ideas.",
    ),
    PlaylistSpec(
        "PLcetZ6gSk969Tk3cxyIF0_RKRuM60zK9Q",
        "B1",
        "UCHaHD477h-FeBbVh9Sh7syA",
        "BBC Learning English",
        "6 Minute English Box Sets (Long)",
        "british",
        ("listening", "longform", "news", "culture"),
        "Extended multi-episode BBC listening box sets for deep practice.",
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
        "PL5bLw9Uguvv1VRVl3gHBt-FcM__k3UY9L",
        "B1",
        "UCeTVoczn9NOZA9blls3YgUg",
        "Learn English with EnglishClass101.com",
        "Listening Comprehension for Intermediate Learners",
        "north_american",
        ("listening", "conversation", "career"),
        "Structured intermediate American dialogues with implied meaning.",
    ),
    PlaylistSpec(
        "PL5bLw9Uguvv3y3SMlFY-NCU_shH6djsks",
        "B1",
        "UCeTVoczn9NOZA9blls3YgUg",
        "Learn English with EnglishClass101.com",
        "Learn English LIVE with Alisha (Long)",
        "north_american",
        ("listening", "longform", "grammar", "conversation"),
        "Full-length live American English sessions covering real usage.",
    ),
    PlaylistSpec(
        "PLD_5T89Ssbn3XcQx6hLXT-PluORTUFPft",
        "B1",
        "UCrRiVfHqBIIvSgKmgnSY66g",
        "mmmEnglish",
        "Conversation Practice with Native Speakers",
        "australian",
        ("listening", "conversation", "career"),
        "Natural Australian English conversations and active listening drills.",
    ),
    PlaylistSpec(
        "PLD_5T89Ssbn34NTe8n1JBmR8jbC15RfSA",
        "B1",
        "UCrRiVfHqBIIvSgKmgnSY66g",
        "mmmEnglish",
        "English Conversation Training",
        "australian",
        ("listening", "conversation", "everyday"),
        "Practical speaking and listening turns at intermediate pace.",
    ),
    PlaylistSpec(
        "PLd9hCvj34W5jekhcE7BPlwkEqFiLrS_Wk",
        "B1",
        "UCKyTokYo0nK2OA-az-sDijA",
        "VOA Learning English",
        "TALK2US English Conversation (Long)",
        "north_american",
        ("listening", "longform", "conversation"),
        "Long-form live discussion episodes with natural intermediate flow.",
    ),
    # ========================= B2 =========================
    PlaylistSpec(
        "PLKWcPfZiScgApTbS43FUY2Bl7Vatt1-r-",
        "B2",
        "UCxJGMJbjokfnr2-s4_RXPxQ",
        "Speak English With Vanessa",
        "English Listening Lessons",
        "north_american",
        ("listening", "conversation", "everyday"),
        "Upper-intermediate American listening lessons with natural rhythm.",
    ),
    PlaylistSpec(
        "PLBnagvvWXEU4",
        "B2",
        "UCxJGMJbjokfnr2-s4_RXPxQ",
        "Speak English With Vanessa",
        "Real English Conversations",
        "north_american",
        ("listening", "longform", "conversation", "psychology"),
        "Unscripted full-length American conversations between native speakers.",
    ),
    PlaylistSpec(
        "PLKWcPfZiScgDvnz7bSAR7nm1r3Y6WpBgY",
        "B2",
        "UCxJGMJbjokfnr2-s4_RXPxQ",
        "Speak English With Vanessa",
        "Live English Lessons (Long)",
        "north_american",
        ("listening", "longform", "fluency"),
        "Extended live American Q&A and conversation coaching sessions.",
    ),
    PlaylistSpec(
        "PLYCXLjOiLD_Di512yvsJb3oyJSgYkkju4",
        "B2",
        "UCLvWfeNuywHjhxI17zkMqBg",
        "English with Greg",
        "Understand Real English (Listening)",
        "british",
        ("listening", "connected_speech", "pronunciation"),
        "Fast real-world British speech decoded for upper-intermediate ears.",
    ),
    PlaylistSpec(
        "PLYCXLjOiLD_BWX9QcdZAjGJ3Z7u8UgA1e",
        "B2",
        "UCLvWfeNuywHjhxI17zkMqBg",
        "English with Greg",
        "B2 Upper-Intermediate English",
        "british",
        ("listening", "grammar", "career"),
        "Structured B2 listening, nuance, and upper-intermediate usage.",
    ),
    PlaylistSpec(
        "PLYCXLjOiLD_BdfKu1-kzE-2u5TL3Ht3ah",
        "B2",
        "UCLvWfeNuywHjhxI17zkMqBg",
        "English with Greg",
        "British Connected Speech",
        "british",
        ("listening", "connected_speech", "pronunciation"),
        "Focused training on British linking, elision, and weak forms.",
    ),
    PlaylistSpec(
        "PLrqHrGoMJdTQHLIkaW-L89_RXbt4FZliI",
        "B2",
        "UCvn_XCl_mgQmt3sD753zdJA",
        "Rachel's English",
        "Real English Conversation",
        "north_american",
        ("listening", "conversation", "connected_speech"),
        "Natural American dialogue breakdowns with authentic reductions.",
    ),
    PlaylistSpec(
        "PLrqHrGoMJdTQjpAE9LLYcpGqFOVQOyT7n",
        "B2",
        "UCvn_XCl_mgQmt3sD753zdJA",
        "Rachel's English",
        "American Pronunciation via Conversation (Long)",
        "north_american",
        ("listening", "longform", "pronunciation", "connected_speech"),
        "Long-form analysis of real American speech rhythm and linking.",
    ),
    PlaylistSpec(
        "PLcetZ6gSk968DQPgqGfu6GOJ4yEoQAu4h",
        "B2",
        "UCHaHD477h-FeBbVh9Sh7syA",
        "BBC Learning English",
        "Live English Classes (Long)",
        "british",
        ("listening", "longform", "career", "news"),
        "Full-length interactive British English classes on real topics.",
    ),
    PlaylistSpec(
        "PLcetZ6gSk969oGvAI0e4_PgVnlGbm64bp",
        "B2",
        "UCHaHD477h-FeBbVh9Sh7syA",
        "BBC Learning English",
        "English at Work",
        "british",
        ("listening", "career", "conversation"),
        "Workplace narrative series practicing polite nuance and tone.",
    ),
    PlaylistSpec(
        "PL2x4U6OI0-pjWn95DKYSRvhcMARCHD7sr",
        "B2",
        "UC9d2mNoH8coSqtnotE81Tww",
        "RealLife English",
        "Longer Lessons to Improve Your English",
        "international",
        ("listening", "longform", "fluency", "accents"),
        "Deep-dive lessons on natural phrasing and multi-accent listening.",
    ),
    # ========================= C1 =========================
    PlaylistSpec(
        "PLzMXToX8Kzqhgsq9k0De5_5udvO6w9FzZ",
        "C1",
        "UCz4tgANd4yy8Oe0iXCdSWfA",
        "English with Lucy",
        "English Listening Practice",
        "british",
        ("listening", "connected_speech", "culture"),
        "Advanced British listening tests and real-speed comprehension.",
    ),
    PlaylistSpec(
        "PLzMXToX8Kzqj3tX3m3vbIkrhyQzXFK3Mc",
        "C1",
        "UCz4tgANd4yy8Oe0iXCdSWfA",
        "English with Lucy",
        "Advanced English",
        "british",
        ("listening", "idioms", "career", "culture"),
        "C1-level idioms, register shifts, and nuanced British usage.",
    ),
    PlaylistSpec(
        "PLlpAWCqcstzoaQQMEU2d5YnZ1FZ60mtoJ",
        "C1",
        "UCKgpamMlm872zkGDcBJHYDg",
        "Learn English With TV Series",
        "Learn English with Podcasts (Long)",
        "international",
        ("listening", "podcast", "longform", "connected_speech"),
        "Real native podcasts dissected for slang, humor, and fast speech.",
    ),
    PlaylistSpec(
        "PLlpAWCqcstzpmyRgyqRYd1oJwMkoM93ih",
        "C1",
        "UCKgpamMlm872zkGDcBJHYDg",
        "Learn English With TV Series",
        "Learn English with Movies (Long)",
        "international",
        ("listening", "cinema", "longform", "slang"),
        "Fast ungraded film scenes explained phrase by phrase.",
    ),
    PlaylistSpec(
        "PLlpAWCqcstzrNwr2P5-AktnOT3swKWFZi",
        "C1",
        "UCKgpamMlm872zkGDcBJHYDg",
        "Learn English With TV Series",
        "Learn British English with TV Series",
        "british",
        ("listening", "cinema", "idioms", "slang"),
        "Authentic British TV dialogue covering regional slang and tone.",
    ),
    PlaylistSpec(
        "PLSDAUlgd1e1NTjKuE7JMOyRjsR_b3x7-W",
        "C1",
        "UCGLGVRO_9qDc8VDGGMTcUiQ",
        "Speak English With Tiffani",
        "Real English Conversations (Long)",
        "north_american",
        ("listening", "longform", "fluency", "conversation"),
        "Extended natural American conversations for advanced flow.",
    ),
    PlaylistSpec(
        "PLSDAUlgd1e1P-anDTdAVDFLSdkQol3hKk",
        "C1",
        "UCGLGVRO_9qDc8VDGGMTcUiQ",
        "Speak English With Tiffani",
        "English Masterclasses (Long)",
        "north_american",
        ("listening", "longform", "thinking", "career"),
        "Full-length fluency masterclasses on structuring complex ideas.",
    ),
    PlaylistSpec(
        "PL5bLw9Uguvv0Q6yEZUcNMs0uQDYpffIx4",
        "C1",
        "UCeTVoczn9NOZA9blls3YgUg",
        "Learn English with EnglishClass101.com",
        "Listening Comprehension for Advanced Learners",
        "north_american",
        ("listening", "career", "conversation"),
        "High-speed American dialogues testing inference and subtext.",
    ),
    PlaylistSpec(
        "PL2x4U6OI0-phN-q-n3YT02-f425PvMYlY",
        "C1",
        "UC9d2mNoH8coSqtnotE81Tww",
        "RealLife English",
        "RealLife English Podcast (Long)",
        "international",
        ("listening", "podcast", "longform", "accents"),
        "Long-form unscripted English podcast across global accents.",
    ),
    PlaylistSpec(
        "PLYCXLjOiLD_DSGbe7UPvp4gkLsh-LRyZV",
        "C1",
        "UCLvWfeNuywHjhxI17zkMqBg",
        "English with Greg",
        "C1 Advanced English",
        "british",
        ("listening", "idioms", "career"),
        "Subtle British phrasing, tone, and C1 exam-grade comprehension.",
    ),
    # ========================= C2 =========================
    PlaylistSpec(
        "PLAy2UiT23ET0kS4D9_ao821NnpklUYYWH",
        "C2",
        "UC2L7vR43LKuBXXV2AentEMw",
        "Luke's English Podcast",
        "Learn British English with Luke (Long)",
        "british",
        ("listening", "podcast", "longform", "idioms", "culture"),
        "Long unscripted British podcast packed with humor and nuance.",
    ),
    PlaylistSpec(
        "PLAy2UiT23ET1GA951P4EvZoztWpanX420",
        "C2",
        "UC2L7vR43LKuBXXV2AentEMw",
        "Luke's English Podcast",
        "Full Audio Episodes (Long)",
        "british",
        ("listening", "podcast", "longform", "comedy"),
        "Full-length native-speed episodes training C2 stamina.",
    ),
    PlaylistSpec(
        "PLAy2UiT23ET2xbaKbc0CLqLBBWUYxeZCW",
        "C2",
        "UC2L7vR43LKuBXXV2AentEMw",
        "Luke's English Podcast",
        "Unscripted Rambling (Long)",
        "british",
        ("listening", "longform", "idioms", "culture"),
        "Spontaneous, dense native British monologues with colloquial flair.",
    ),
    PlaylistSpec(
        "PLbvnlSJNf_DbTn-7NIRn8gW2rj1KQsT8u",
        "C2",
        "UC8pPDhxSn1nee70LRKJ0p3g",
        "English Addict with Mr Duncan",
        "Live Streams (Long)",
        "british",
        ("listening", "longform", "culture", "conversation"),
        "Long unscripted British live broadcasts covering culture and idioms.",
    ),
    PlaylistSpec(
        "PLYLEwH7oTUtg",
        "C2",
        "UC8pPDhxSn1nee70LRKJ0p3g",
        "English Addict with Mr Duncan",
        "Full English Lessons",
        "british",
        ("listening", "idioms", "culture"),
        "Comprehensive British English episodes steeped in wordplay.",
    ),
    PlaylistSpec(
        "PLbvnlSJNf_DbYzig2kYGtx_UtqsD7EYAc",
        "C2",
        "UC8pPDhxSn1nee70LRKJ0p3g",
        "English Addict with Mr Duncan",
        "Mr Duncan Explains Topics",
        "british",
        ("listening", "idioms", "culture", "cinema"),
        "Nuanced cultural commentary exploring tricky idiomatic meaning.",
    ),
    PlaylistSpec(
        "PLbvnlSJNf_DbsIVnI4jp9mmwDHbICa2_d",
        "C2",
        "UC8pPDhxSn1nee70LRKJ0p3g",
        "English Addict with Mr Duncan",
        "Live English Stream Archive (Long)",
        "british",
        ("listening", "longform", "culture", "conversation"),
        "Archive of extended live unscripted British English broadcasts.",
    ),
    PlaylistSpec(
        "PLD6t6ckHsruYbd2TIXMcD63uFXjyIpRhQ",
        "C2",
        "UCNbeSPp8RYKmHUliYBUDizg",
        "Oxford Online English",
        "IELTS & Academic Mastery",
        "british",
        ("listening", "exam", "career"),
        "High-precision academic and exam-level listening preparation.",
    ),
)

LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")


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


def fetch_playlist(spec: PlaylistSpec) -> tuple[PlaylistSpec, list[dict[str, object]]]:
    assert PLAYLIST_ID_RE.match(spec.playlist_id), f"Invalid playlist ID: {spec.playlist_id}"
    opts = {
        "quiet": True,
        "no_warnings": True,
        "extract_flat": True,
        "playlistend": MAX_PER_PLAYLIST_SCAN,
    }
    videos: list[dict[str, object]] = []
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
            if not VIDEO_ID_RE.match(vid):
                continue
            lower_title = title.lower()
            if (
                not title
                or "[deleted" in lower_title
                or "[private" in lower_title
                or "deleted video" == lower_title
                or "private video" == lower_title
                or "#shorts" in lower_title
                or "#short " in lower_title
            ):
                continue
            raw_dur = entry.get("duration")
            duration_sec: int | None = None
            if isinstance(raw_dur, (int, float)) and raw_dur > 0:
                rounded = int(round(raw_dur))
                if rounded < 60:
                    continue
                duration_sec = rounded
            cleaned_title = re.sub(r"\s+", " ", title.replace("\x00", "")).strip()[:180]
            videos.append(
                {
                    "youtube_video_id": vid,
                    "title": cleaned_title,
                    "duration_sec": duration_sec,
                    "playlist_position": idx,
                    "spec": spec,
                }
            )
    return spec, videos


def build_migration_sql(
    header_label: str,
    specs: list[PlaylistSpec],
    selected_videos: list[dict[str, object]],
    levels: tuple[str, ...],
) -> str:
    lines: list[str] = [
        f"-- Curated English-Listening Playlist Seed ({header_label})",
        "-- Generated by scripts/harvest_english_playlists.py from verified live YouTube playlists.",
        "-- Resolves channel/playlist UUIDs dynamically via subqueries (no hardcoded generated IDs).",
        "",
        "insert into public.youtube_playlists (",
        "  playlist_id,",
        "  channel_id,",
        "  title,",
        "  channel_title,",
        "  cefr_level,",
        "  accent_region,",
        "  topic_tags,",
        "  focus_summary,",
        "  is_active",
        ")",
        "values",
    ]
    pl_rows: list[str] = []
    for sp in specs:
        pl_rows.append(
            "  ("
            f"{sql_str(sp.playlist_id)}, "
            f"(select id from public.youtube_channels where channel_id = {sql_str(sp.channel_id)}), "
            f"{sql_str(sp.title)}, "
            f"{sql_str(sp.channel_title)}, "
            f"{sql_str(sp.cefr_level)}::public.cefr_level_enum, "
            f"{sql_str(sp.accent_region)}, "
            f"{sql_text_array(sp.topic_tags)}, "
            f"{sql_str(sp.focus_summary)}, "
            "true)"
        )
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
            "  is_active = true;",
            "",
        ]
    )

    pl_idx_map = {sp.playlist_id: idx + 1 for idx, sp in enumerate(specs)}
    cte_rows = ",\n".join(
        f"    ({idx + 1}, {sql_str(sp.playlist_id)})" for idx, sp in enumerate(specs)
    )
    val_rows: list[str] = []
    for item in selected_videos:
        sp: PlaylistSpec = item["spec"]  # type: ignore[assignment]
        dur = item["duration_sec"]
        dur_sql = "null::int" if dur is None else str(int(dur))  # type: ignore[arg-type]
        val_rows.append(
            f"    ({pl_idx_map[sp.playlist_id]}, {sql_str(str(item['youtube_video_id']))}, "
            f"{sql_str(str(item['title']))}, {dur_sql}, {int(item['playlist_position'])})"  # type: ignore[arg-type]
        )

    lines.extend(
        [
            "with pl_map(idx, playlist_id) as (",
            "  values",
            cte_rows,
            "),",
            "v_data(pl_idx, youtube_video_id, title, duration_sec, playlist_position) as (",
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
            "  playlist_position = excluded.playlist_position,",
            "  topic_tags = excluded.topic_tags,",
            "  is_active = true;",
            "",
        ]
    )

    levels_sql = ", ".join(sql_str(lvl) for lvl in levels)
    lines.extend(
        [
            "update public.youtube_playlists p",
            "set video_count = (",
            "  select count(*)::integer",
            "  from public.listening_video_catalog v",
            "  where v.playlist_id = p.id and v.is_active = true",
            ")",
            f"where p.cefr_level in ({levels_sql});",
            "",
        ]
    )
    return "\n".join(lines)


def build_ts_module(specs: list[PlaylistSpec], count_by_playlist: dict[str, int]) -> str:
    lines: list[str] = [
        "import type { CefrLevel, YouTubePlaylist } from '../domain/types';",
        "",
        "/**",
        " * Curated dedicated English-listening YouTube playlists tagged strictly by CEFR level",
        " * (A1-C2), including long-form lessons, podcasts, compilations, and live classes.",
        " * Generated by scripts/harvest_english_playlists.py.",
        " */",
        "export const CURATED_ENGLISH_PLAYLISTS: readonly YouTubePlaylist[] = [",
    ]
    for sp in specs:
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
    print(f"Harvesting {len(PLAYLIST_SPECS)} curated playlists...", flush=True)

    with ThreadPoolExecutor(max_workers=10) as pool:
        fetched = list(pool.map(fetch_playlist, PLAYLIST_SPECS))

    raw_by_playlist: dict[str, list[dict[str, object]]] = {}
    for spec, vids in fetched:
        raw_by_playlist[spec.playlist_id] = vids

    seen_global: set[str] = set()
    selected_by_level: dict[str, list[dict[str, object]]] = {lvl: [] for lvl in LEVELS}
    count_by_playlist: dict[str, int] = {}

    for lvl in LEVELS:
        lvl_specs = [sp for sp in PLAYLIST_SPECS if sp.cefr_level == lvl]
        # Build per-playlist unique candidate queues respecting global dedup.
        queues: list[list[dict[str, object]]] = []
        for sp in lvl_specs:
            q: list[dict[str, object]] = []
            for item in raw_by_playlist.get(sp.playlist_id, []):
                vid = str(item["youtube_video_id"])
                if vid in seen_global:
                    continue
                seen_global.add(vid)
                q.append(item)
            queues.append(q)

        # Round-robin across playlists for balanced representation while preserving long videos.
        picked: list[dict[str, object]] = []
        pointers = [0] * len(queues)
        while len(picked) < TARGET_VIDEOS_PER_LEVEL:
            progressed = False
            for qi, q in enumerate(queues):
                if pointers[qi] < len(q):
                    item = q[pointers[qi]]
                    pointers[qi] += 1
                    picked.append(item)
                    sp = item["spec"]  # type: ignore[assignment]
                    count_by_playlist[sp.playlist_id] = count_by_playlist.get(sp.playlist_id, 0) + 1
                    progressed = True
                    if len(picked) >= TARGET_VIDEOS_PER_LEVEL:
                        break
            if not progressed:
                break

        selected_by_level[lvl] = picked
        long_cnt = sum(
            1 for v in picked if isinstance(v["duration_sec"], int) and v["duration_sec"] >= 900
        )
        print(f"Level {lvl}: {len(picked)} unique videos (15m+ long: {long_cnt})", flush=True)
        if len(picked) < MIN_VIDEOS_PER_LEVEL:
            print(
                f"ERROR: Level {lvl} has {len(picked)} < {MIN_VIDEOS_PER_LEVEL} videos!",
                file=sys.stderr,
            )
            return 1

    # Write migrations 000010 (A1-B1) and 000011 (B2-C2)
    mig_dir = repo_root / "supabase" / "migrations"
    a1_b1_levels = ("A1", "A2", "B1")
    b2_c2_levels = ("B2", "C1", "C2")

    a1_b1_specs = [sp for sp in PLAYLIST_SPECS if sp.cefr_level in a1_b1_levels]
    b2_c2_specs = [sp for sp in PLAYLIST_SPECS if sp.cefr_level in b2_c2_levels]
    a1_b1_vids = [v for lvl in a1_b1_levels for v in selected_by_level[lvl]]
    b2_c2_vids = [v for lvl in b2_c2_levels for v in selected_by_level[lvl]]

    m10_path = mig_dir / "20261229000010_seed_playlists_a1_b1.sql"
    m11_path = mig_dir / "20261229000011_seed_playlists_b2_c2.sql"
    ts_path = repo_root / "src" / "data" / "curatedEnglishPlaylists.ts"

    m10_sql = build_migration_sql("A1-B1", a1_b1_specs, a1_b1_vids, a1_b1_levels)
    m11_sql = build_migration_sql("B2-C2", b2_c2_specs, b2_c2_vids, b2_c2_levels)
    ts_code = build_ts_module(list(PLAYLIST_SPECS), count_by_playlist)

    m10_path.write_text(m10_sql, encoding="utf-8")
    m11_path.write_text(m11_sql, encoding="utf-8")
    ts_path.write_text(ts_code, encoding="utf-8")

    print(
        f"Wrote {m10_path.name} ({len(m10_sql.encode('utf-8'))} bytes, {len(a1_b1_vids)} videos)",
        flush=True,
    )
    print(
        f"Wrote {m11_path.name} ({len(m11_sql.encode('utf-8'))} bytes, {len(b2_c2_vids)} videos)",
        flush=True,
    )
    print(f"Wrote {ts_path.name} ({len(PLAYLIST_SPECS)} playlists)", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
