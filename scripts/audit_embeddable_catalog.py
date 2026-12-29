"""Audit all 1,590 curated catalog YouTube videos for public embeddability.

Checks each video's YouTube watch page playabilityStatus + playableInEmbed flag,
flags confirmed non-embeddable/unavailable videos plus the 14 known hygiene outliers
(3 Spanish-titled videos + 11 EnglishClass101 24/7 livestreams), and generates:
  - supabase/migrations/20261229000012_prune_unembeddable_videos.sql
  - summary JSON printed to stdout for updating curatedEnglishPlaylists.ts

Usage:
  python scripts/audit_embeddable_catalog.py
"""

from __future__ import annotations

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
MIGRATIONS = [
    ROOT / "supabase/migrations/20261229000010_seed_playlists_a1_b1.sql",
    ROOT / "supabase/migrations/20261229000011_seed_playlists_b2_c2.sql",
]
OUT_SQL = ROOT / "supabase/migrations/20261229000012_prune_unembeddable_videos.sql"
OUT_JSON = ROOT / "scripts/audit_embeddable_results.json"

HYGIENE_OUTLIER_IDS: set[str] = {
    # 3 Spanish-titled videos leaked into creator playlists
    "FVQ2ZnfO7ZA",
    "OlIQht5Wyc8",
    "BBIidStL9Wc",
    # 11 EnglishClass101 "Learn English 24/7" livestreams in B1
    "_3MyZJ3kVBE",
    "0kW9r3sH23g",
    "4Gt9FcNuv7U",
    "6AQk2RelHD0",
    "DQeRCLNEBdk",
    "EH1ml65d-1E",
    "JH0uQ0Lyuq0",
    "Nf4oy4D2oCo",
    "RSSK7vSH_O4",
    "tVPngYsAzHA",
    "YZNCXUQOxh4",
}

MIN_ACTIVE_PER_LEVEL = 201
STATUS_RE = re.compile(r'"playabilityStatus"\s*:\s*\{\s*"status"\s*:\s*"([^"]+)"')
EMBED_RE = re.compile(r'"playableInEmbed"\s*:\s*(true|false)')


def parse_migration(path: Path) -> tuple[dict[str, tuple[str, str, str]], dict[str, str]]:
    """Return (pl_meta[pl_id] = (cefr, channel, title), video_to_pl[video_id] = pl_id)."""
    text = path.read_text(encoding="utf-8")
    pl_meta: dict[str, tuple[str, str, str]] = {}
    for m in re.finditer(
        r"\('(PL[A-Za-z0-9_-]+)',\s*(?:null|\(select[^)]+\)),\s*'((?:[^']|'')*)',\s*'((?:[^']|'')*)',\s*'(A1|A2|B1|B2|C1|C2)'",
        text,
    ):
        pl_id = m.group(1)
        title = m.group(2).replace("''", "'")
        channel = m.group(3).replace("''", "'")
        cefr = m.group(4)
        pl_meta[pl_id] = (cefr, channel, title)

    idx_to_pl: dict[int, str] = {}
    for m in re.finditer(r"\((\d+),\s*'(PL[A-Za-z0-9_-]+)'\)", text):
        idx_to_pl[int(m.group(1))] = m.group(2)

    video_to_pl: dict[str, str] = {}
    for m in re.finditer(r"\((\d+),\s*'([A-Za-z0-9_-]{11})',", text):
        idx = int(m.group(1))
        vid = m.group(2)
        if idx in idx_to_pl:
            video_to_pl[vid] = idx_to_pl[idx]

    return pl_meta, video_to_pl


def check_video(video_id: str) -> tuple[str, str]:
    """Return (video_id, outcome) using YouTube's documented public oEmbed endpoint.

    HTTP 200 -> ok (public & embeddable)
    HTTP 401/403 -> no_embed (embedding disabled or private)
    HTTP 404 -> unavailable (deleted/not found)
    Other/network/429 -> unknown
    """
    if video_id in HYGIENE_OUTLIER_IDS:
        return video_id, "hygiene"

    url = f"https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={video_id}&format=json"
    req = urllib.request.Request(url, headers={"Accept": "application/json"})

    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                if resp.status == 200:
                    return video_id, "ok"
                return video_id, "unknown"
        except urllib.error.HTTPError as err:
            if err.code in (401, 403):
                return video_id, "no_embed"
            if err.code == 404:
                return video_id, "unavailable"
            if err.code == 429:
                return video_id, "rate_limited"
            if attempt == 0:
                continue
            return video_id, "unknown"
        except Exception:
            if attempt == 0:
                continue
            return video_id, "unknown"

    return video_id, "unknown"


def main() -> int:
    pl_meta: dict[str, tuple[str, str, str]] = {}
    video_to_pl: dict[str, str] = {}
    for mig in MIGRATIONS:
        pm, vp = parse_migration(mig)
        pl_meta.update(pm)
        video_to_pl.update(vp)

    video_ids = sorted(video_to_pl.keys())
    print(f"Scanning {len(video_ids)} unique catalog videos across {len(pl_meta)} playlists...")

    outcomes: dict[str, str] = {}
    with ThreadPoolExecutor(max_workers=10) as pool:
        for vid, outcome in pool.map(check_video, video_ids):
            outcomes[vid] = outcome

    # Summarize by CEFR level and playlist
    cefr_counts: dict[str, dict[str, int]] = defaultdict(
        lambda: {"ok": 0, "no_embed": 0, "unavailable": 0, "hygiene": 0, "unknown": 0, "rate_limited": 0}
    )
    pl_remaining: dict[str, int] = defaultdict(int)
    pl_blocked: dict[str, int] = defaultdict(int)
    blocked_ids: list[str] = []

    for vid in video_ids:
        pl_id = video_to_pl[vid]
        cefr = pl_meta[pl_id][0]
        outcome = outcomes[vid]
        cefr_counts[cefr][outcome] += 1
        if outcome in {"no_embed", "unavailable", "hygiene"}:
            blocked_ids.append(vid)
            pl_blocked[pl_id] += 1
        else:
            pl_remaining[pl_id] += 1

    print("\n=== PER-CEFR SUMMARY ===")
    below_min: list[str] = []
    for cefr in ["A1", "A2", "B1", "B2", "C1", "C2"]:
        c = cefr_counts[cefr]
        active = c["ok"] + c["unknown"] + c["rate_limited"]
        if active < MIN_ACTIVE_PER_LEVEL:
            below_min.append(f"{cefr}={active}")
        print(
            f"{cefr}: active={active:3d} (ok={c['ok']:3d}, unknown={c['unknown']:2d}, rl={c['rate_limited']:2d}) | "
            f"blocked={c['no_embed'] + c['unavailable'] + c['hygiene']:3d} "
            f"(no_embed={c['no_embed']:2d}, unavailable={c['unavailable']:2d}, hygiene={c['hygiene']:2d})"
        )

    blocked_sorted = sorted(set(blocked_ids))
    # Always ensure DTGiMpY_xVM is purged
    if "DTGiMpY_xVM" not in blocked_sorted:
        blocked_sorted.append("DTGiMpY_xVM")
        blocked_sorted.sort()

    print(f"\nTotal blocked video IDs: {len(blocked_sorted)}")

    sql_lines = [
        "-- Prune confirmed non-embeddable, unavailable, and hygiene-outlier videos",
        "-- from public.listening_video_catalog and purge any matching cached clips.",
        "",
        "update public.listening_video_catalog",
        "set is_active = false",
        "where youtube_video_id in (",
    ]
    for i in range(0, len(blocked_sorted), 10):
        chunk = ", ".join(f"'{vid}'" for vid in blocked_sorted[i : i + 10])
        suffix = "," if i + 10 < len(blocked_sorted) else ""
        sql_lines.append(f"  {chunk}{suffix}")
    sql_lines.extend(
        [
            ");",
            "",
            "delete from public.listening_clips",
            "where youtube_video_id in (",
        ]
    )
    for i in range(0, len(blocked_sorted), 10):
        chunk = ", ".join(f"'{vid}'" for vid in blocked_sorted[i : i + 10])
        suffix = "," if i + 10 < len(blocked_sorted) else ""
        sql_lines.append(f"  {chunk}{suffix}")
    sql_lines.extend(
        [
            ");",
            "",
            "update public.youtube_playlists p",
            "set video_count = coalesce((",
            "    select count(*)",
            "    from public.listening_video_catalog c",
            "    where c.playlist_id = p.id and c.is_active = true",
            "  ), 0),",
            "  is_active = exists (",
            "    select 1",
            "    from public.listening_video_catalog c",
            "    where c.playlist_id = p.id and c.is_active = true",
            "  );",
            "",
        ]
    )

    OUT_SQL.write_text("\n".join(sql_lines), encoding="utf-8")
    print(f"Wrote {OUT_SQL}")

    report = {
        "total_scanned": len(video_ids),
        "total_blocked": len(blocked_sorted),
        "cefr_counts": dict(cefr_counts),
        "playlist_counts": {
            pl_id: {
                "cefr": pl_meta[pl_id][0],
                "channel": pl_meta[pl_id][1],
                "title": pl_meta[pl_id][2],
                "remaining": pl_remaining[pl_id],
                "blocked": pl_blocked[pl_id],
            }
            for pl_id in sorted(pl_meta.keys())
        },
        "blocked_ids": blocked_sorted,
    }
    OUT_JSON.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_JSON}")

    changed_playlists = [
        (pl_id, info) for pl_id, info in report["playlist_counts"].items() if info["blocked"] > 0
    ]
    print(f"\nPlaylists with pruned videos ({len(changed_playlists)}):")
    for pl_id, info in changed_playlists:
        print(
            f"  {info['cefr']} | {pl_id} | {info['title'][:45]:45s} | "
            f"blocked={info['blocked']:2d} remaining={info['remaining']:2d}"
        )

    if below_min:
        print(f"\nWARNING: Levels below {MIN_ACTIVE_PER_LEVEL}: {', '.join(below_min)}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
