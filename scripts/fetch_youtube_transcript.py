"""Local/MVP transcript bridge using youtube-transcript-api.

Why this exists:
YouTube Data API v3 caption download is restricted to video owners (HTTP 403 on
third-party videos). This script fetches public transcripts locally via
`youtube-transcript-api` and prints normalized JSON segments to stdout.

Usage:
  pip install youtube-transcript-api
  python scripts/fetch_youtube_transcript.py <VIDEO_ID>
"""

import json
import re
import sys

VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


def main() -> int:
    if len(sys.argv) != 2:
        print(json.dumps({"error": "Usage: fetch_youtube_transcript.py <VIDEO_ID>"}))
        return 2

    video_id = sys.argv[1].strip()
    if not VIDEO_ID_RE.match(video_id):
        print(json.dumps({"error": "Invalid YouTube video ID format"}))
        return 2

    try:
        from youtube_transcript_api import YouTubeTranscriptApi  # type: ignore
    except ImportError:
        print(json.dumps({"error": "Install dependency: pip install youtube-transcript-api"}))
        return 1

    try:
        raw_segments = YouTubeTranscriptApi.get_transcript(video_id, languages=["en"])
        segments = [
            {
                "text": str(seg.get("text", "")).strip(),
                "startSec": float(seg.get("start", 0.0)),
                "durationSec": float(seg.get("duration", 0.0)),
            }
            for seg in raw_segments
            if str(seg.get("text", "")).strip()
        ]
        print(json.dumps({"videoId": video_id, "source": "youtube_transcript_api", "segments": segments}))
        return 0
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"error": str(exc)}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
