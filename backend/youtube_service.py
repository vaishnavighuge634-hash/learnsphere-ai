import logging
import os
import re
import requests

logger = logging.getLogger("learnsphere.youtube")

YOUTUBE_SEARCH_URL = "https://www.googleapis.com/youtube/v3/search"
YOUTUBE_VIDEOS_URL = "https://www.googleapis.com/youtube/v3/videos"
YOUTUBE_TIMEOUT_SECONDS = 15


def sanitize_youtube_text(text: str) -> str:
    """Remove any configured API keys from error or log messages."""
    cleaned = str(text or "").strip()
    for env_var in ("YOUTUBE_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"):
        secret = (os.getenv(env_var) or "").strip()
        if secret:
            cleaned = cleaned.replace(secret, "***REDACTED***")
    return cleaned


def get_youtube_api_key() -> str:
    """Read YOUTUBE_API_KEY from environment without ever exposing its value."""
    api_key = (os.getenv("YOUTUBE_API_KEY") or "").strip()
    if not api_key or api_key == "your_youtube_data_api_v3_key_here":
        raise PermissionError(
            "YOUTUBE_API_KEY is not configured. Add a valid YouTube Data API v3 key "
            "to your root .env file and restart the backend server."
        )
    return api_key


def is_youtube_api_configured() -> bool:
    """Return True if a non-placeholder YOUTUBE_API_KEY is present."""
    api_key = (os.getenv("YOUTUBE_API_KEY") or "").strip()
    return bool(api_key and api_key != "your_youtube_data_api_v3_key_here")


def parse_iso8601_duration(duration_str: str) -> str:
    """Convert YouTube ISO-8601 duration (e.g. PT1H5M30S) into HH:MM:SS or MM:SS."""
    if not duration_str:
        return ""
    match = re.match(r"^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$", duration_str)
    if not match:
        return ""
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    if hours > 0:
        return f"{hours}:{minutes:02d}:{seconds:02d}"
    return f"{minutes}:{seconds:02d}"


def _handle_youtube_http_error(response: requests.Response) -> None:
    """Inspect YouTube Data API error responses and raise user-friendly errors."""
    status = response.status_code
    reason = ""
    message = ""
    try:
        payload = response.json()
        err = payload.get("error", {})
        message = err.get("message", "")
        errors_list = err.get("errors", [])
        if errors_list and isinstance(errors_list, list):
            reason = errors_list[0].get("reason", "")
    except Exception:
        pass

    safe_msg = sanitize_youtube_text(message)
    logger.error("YouTube API HTTP %s (reason=%s): %s", status, reason, safe_msg)

    if reason in ("quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded") or status == 429:
        raise RuntimeError(
            "YouTube Data API daily quota exceeded. Please try again later or check your Google Cloud quota."
        )
    if status in (400, 401, 403) or reason in ("keyInvalid", "forbidden", "accessNotConfigured"):
        raise PermissionError(
            "YouTube API authentication failed or YouTube Data API v3 is not enabled for YOUTUBE_API_KEY."
        )
    raise RuntimeError(f"YouTube API returned an error (HTTP {status}). Please try again.")


def _extract_thumbnail(snippet: dict) -> str:
    """Select the highest-quality thumbnail URL available from a YouTube snippet."""
    thumbnails = snippet.get("thumbnails") or {}
    for size in ("high", "medium", "default"):
        url = (thumbnails.get(size) or {}).get("url")
        if url:
            return url
    return ""


def search_youtube_videos(query: str, max_results: int = 9, page_token: str | None = None) -> dict:
    """Search YouTube Data API v3 for educational videos and enrich with durations."""
    cleaned_query = (query or "").strip()
    if not cleaned_query:
        raise ValueError("Search query cannot be empty.")

    api_key = get_youtube_api_key()
    clamped_max = max(1, min(int(max_results), 25))

    search_params = {
        "part": "snippet",
        "q": cleaned_query,
        "type": "video",
        "maxResults": clamped_max,
        "safeSearch": "moderate",
        "key": api_key,
    }
    if page_token:
        search_params["pageToken"] = page_token.strip()

    try:
        search_resp = requests.get(
            YOUTUBE_SEARCH_URL, params=search_params, timeout=YOUTUBE_TIMEOUT_SECONDS
        )
    except requests.Timeout as error:
        raise TimeoutError("YouTube search request timed out. Please try again.") from error
    except requests.RequestException as error:
        logger.error("Network error during YouTube search: %s", sanitize_youtube_text(error))
        raise ConnectionError("Unable to reach YouTube Data API. Check your internet connection.") from error

    if not search_resp.ok:
        _handle_youtube_http_error(search_resp)

    search_data = search_resp.json()
    items = search_data.get("items") or []
    video_ids = [
        (item.get("id") or {}).get("videoId")
        for item in items
        if (item.get("id") or {}).get("videoId")
    ]

    details_by_id = {}
    if video_ids:
        try:
            details_resp = requests.get(
                YOUTUBE_VIDEOS_URL,
                params={
                    "part": "snippet,contentDetails",
                    "id": ",".join(video_ids),
                    "key": api_key,
                },
                timeout=YOUTUBE_TIMEOUT_SECONDS,
            )
            if details_resp.ok:
                for detail_item in details_resp.json().get("items") or []:
                    vid = detail_item.get("id")
                    if vid:
                        details_by_id[vid] = detail_item
        except requests.RequestException as error:
            logger.warning("Could not enrich video durations: %s", sanitize_youtube_text(error))

    results = []
    for item in items:
        video_id = (item.get("id") or {}).get("videoId")
        if not video_id:
            continue

        detail = details_by_id.get(video_id) or {}
        snippet = detail.get("snippet") or item.get("snippet") or {}
        content_details = detail.get("contentDetails") or {}

        results.append({
            "video_id": video_id,
            "title": snippet.get("title") or "Untitled Video",
            "description": snippet.get("description") or "",
            "channel_name": snippet.get("channelTitle") or "Unknown Channel",
            "published_at": snippet.get("publishedAt") or "",
            "duration": parse_iso8601_duration(content_details.get("duration", "")),
            "thumbnail_url": _extract_thumbnail(snippet),
            "youtube_url": f"https://www.youtube.com/watch?v={video_id}",
        })

    page_info = search_data.get("pageInfo") or {}
    return {
        "query": cleaned_query,
        "results": results,
        "next_page_token": search_data.get("nextPageToken"),
        "prev_page_token": search_data.get("prevPageToken"),
        "total_results": int(page_info.get("totalResults", len(results))),
    }


def get_youtube_video_details(video_id: str) -> dict:
    """Retrieve metadata for a single YouTube video via the official Data API v3."""
    cleaned_id = (video_id or "").strip()
    if not cleaned_id or not re.match(r"^[A-Za-z0-9_-]{6,20}$", cleaned_id):
        raise ValueError("Invalid YouTube video ID.")

    api_key = get_youtube_api_key()
    try:
        resp = requests.get(
            YOUTUBE_VIDEOS_URL,
            params={
                "part": "snippet,contentDetails",
                "id": cleaned_id,
                "key": api_key,
            },
            timeout=YOUTUBE_TIMEOUT_SECONDS,
        )
    except requests.Timeout as error:
        raise TimeoutError("YouTube video details request timed out.") from error
    except requests.RequestException as error:
        logger.error("Network error fetching video details: %s", sanitize_youtube_text(error))
        raise ConnectionError("Unable to reach YouTube Data API.") from error

    if not resp.ok:
        _handle_youtube_http_error(resp)

    items = resp.json().get("items") or []
    if not items:
        raise FileNotFoundError(f"YouTube video '{cleaned_id}' was not found.")

    item = items[0]
    snippet = item.get("snippet") or {}
    content_details = item.get("contentDetails") or {}

    return {
        "video_id": cleaned_id,
        "title": snippet.get("title") or "Untitled Video",
        "description": snippet.get("description") or "",
        "channel_name": snippet.get("channelTitle") or "Unknown Channel",
        "published_at": snippet.get("publishedAt") or "",
        "duration": parse_iso8601_duration(content_details.get("duration", "")),
        "thumbnail_url": _extract_thumbnail(snippet),
        "youtube_url": f"https://www.youtube.com/watch?v={cleaned_id}",
        "import_notice": (
            "YouTube Data API search does not grant permission to download video or audio. "
            "Use an authorized video/audio file upload, an authorized .txt/.srt transcript upload, "
            "or paste an authorized transcript to index this knowledge."
        ),
    }
