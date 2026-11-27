"""Episodes of shows Toei streams officially on YouTube (used by mediahub.py and tv_server.py).

Only the shows listed in SHOWS can be read. Episodes are found in two public places,
so re-uploads still turn up even if Toei puts them somewhere new or retitles them a little:
  1. the show's official playlist page
  2. a search of the official channel for the show's name
A video counts as an episode when its title names the show and an episode number
("KAMEN RIDER MY-TH | #11", "... Episode 11", "... EP11"), it isn't a clip/teaser/
preview/compilation, and it's at least 15 minutes long.
Each episode's upload date comes from its public watch page (fetched once per video,
remembered in ~/.config/mediahub/yt-dates.json). Results are kept for 20 minutes.
"""
import json
import os
import re
import tempfile
import threading
import time
import urllib.parse
import urllib.request

TOEI = "UC7pddu3yyzkzFEiXfQLex3w"   # "TOEI TOKUSATSU WORLD OFFICIAL"


def _titled(name):
    """Episodes titled "KAMEN RIDER <NAME> | #12" (the channel's usual style)."""
    return re.compile(r"^KAMEN RIDER" + (r"\s+" + re.escape(name) if name else "") + r"\s*\|\s*#(\d{1,3})\s*$", re.I)


SHOWS = {
    # show id -> official playlist on Toei's channel, a channel search for re-uploads, how its episodes are
    # titled, and whether to look up upload dates (only shows that leave YouTube on a schedule need them)
    "myth": {
        "playlist": "PLZM4yPsYEvN0", "channel": TOEI, "search": "KAMEN RIDER MY-TH", "dates": True,
        "title": re.compile(r"MY-?TH\b.*?(?:#|\bEPISODE\s*|\bEP\.?\s*)(\d{1,3})\b", re.I),
    },
    "rider1971": {"playlist": "PLKytEzmkU5jI", "channel": TOEI, "search": "KAMEN RIDER", "title": _titled("")},
    "kuuga": {"playlist": "PLTeDJNqiZ7Uk", "channel": TOEI, "search": "KAMEN RIDER KUUGA", "title": _titled("KUUGA")},
    "agito": {"playlist": "PL4rzcHfrDGhkp8QdBcspAt0K2w8zm3ycV", "channel": TOEI, "search": "KAMEN RIDER AGITO", "title": _titled("AGITO")},
    "kabuto": {"playlist": "PL4rzcHfrDGhlsRcoUsX9GIqK78qCz-ZC2", "channel": TOEI, "search": "KAMEN RIDER KABUTO", "title": _titled("KABUTO")},
    "exaid": {"playlist": "PLRbPLAwA2c3o", "channel": TOEI, "search": "KAMEN RIDER EX-AID", "title": _titled("EX-AID")},
    "zeztz": {"playlist": "PLK4udCtPz63k", "channel": TOEI, "search": "KAMEN RIDER ZEZTZ", "title": _titled("ZEZTZ")},
}
NOT_EPISODES = re.compile(r"\b(clip|teaser|trailer|preview|compilation|digest|reaction|recap|highlights?|panel|interview|making)\b", re.I)
MIN_SECONDS = 15 * 60
CACHE_SECONDS = 20 * 60
DATES_FILE = os.path.join(os.path.expanduser("~/.config"), "mediahub", "yt-dates.json")
UA = {"User-Agent": "Mozilla/5.0", "Accept-Language": "en"}
_cache = {}
_lock = threading.Lock()


def _get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as resp:
        return resp.read().decode("utf-8", "replace")


def _initial_data(html):
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    return json.loads(m.group(1)) if m else None


def _walk(node, key, out):
    if isinstance(node, dict):
        if key in node:
            out.append(node[key])
        for v in node.values():
            _walk(v, key, out)
    elif isinstance(node, list):
        for v in node:
            _walk(v, key, out)


def _seconds(text):
    if not text or not re.fullmatch(r"\d+(:\d+){1,2}", text):
        return 0
    total = 0
    for p in text.split(":"):
        total = total * 60 + int(p)
    return total


def _from_playlist(info):
    """(video id, title, seconds) from the playlist page."""
    data = _initial_data(_get(f"https://www.youtube.com/playlist?list={info['playlist']}&hl=en"))
    found, out = [], []
    _walk(data or {}, "lockupViewModel", found)
    for item in found:
        try:
            title = item["metadata"]["lockupMetadataViewModel"]["title"]["content"]
        except (KeyError, TypeError):
            continue
        length = re.search(r'"text": "(\d+:\d+(?::\d+)?)"', json.dumps(item))
        out.append((item.get("contentId") or "", title, _seconds(length.group(1) if length else "")))
    return out


def _from_channel_search(info):
    """(video id, title, seconds) from a search of the official channel."""
    q = urllib.parse.quote(info["search"])  # (search is a backup source; the playlist is the main one)
    data = _initial_data(_get(f"https://www.youtube.com/channel/{info['channel']}/search?query={q}&hl=en"))
    found, out = [], []
    _walk(data or {}, "videoRenderer", found)
    for v in found:
        title = "".join(r.get("text", "") for r in v.get("title", {}).get("runs", []))
        out.append((v.get("videoId") or "", title, _seconds(v.get("lengthText", {}).get("simpleText"))))
    return out


def _load_dates():
    try:
        with open(DATES_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _save_dates(dates):
    os.makedirs(os.path.dirname(DATES_FILE), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(DATES_FILE), suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(dates, f, indent=1)
    os.replace(tmp, DATES_FILE)


def _published(video_id, dates):
    """Upload time (ISO 8601) from the public watch page; remembered per video."""
    if video_id in dates:
        return dates[video_id]
    try:
        html = _get(f"https://www.youtube.com/watch?v={video_id}&hl=en")
        m = re.search(r'"(?:publishDate|uploadDate)":"([^"]+)"', html) or re.search(r'itemprop="datePublished" content="([^"]+)"', html)
        dates[video_id] = m.group(1) if m else None
    except Exception:
        return None                              # try again next time
    return dates[video_id]


def episodes(show):
    """[{n, id, title, seconds, published}] for the episodes currently on YouTube, oldest first.
    If Toei has the same episode up twice (say, a re-upload), the newest upload wins."""
    info = SHOWS.get(show)
    if not info:
        raise ValueError(f"unknown show {show!r}")
    with _lock:
        hit = _cache.get(show)
        if hit and time.time() - hit[0] < CACHE_SECONDS:
            return hit[1]
    videos, errors = {}, []
    for source in (_from_playlist, _from_channel_search):
        try:
            for vid, title, secs in source(info):
                if re.fullmatch(r"[\w-]{11}", vid):
                    videos.setdefault(vid, (title.strip(), secs))
        except Exception as exc:                 # one source failing is fine; both failing isn't
            errors.append(f"{source.__name__}: {exc}")
    if len(errors) == 2:
        raise RuntimeError("Couldn't read the episode list from YouTube (" + "; ".join(errors) + ")")
    dates = _load_dates()
    before = dict(dates)
    eps = {}
    for vid, (title, secs) in videos.items():
        num = info["title"].search(title)
        if not num or NOT_EPISODES.search(title) or (secs and secs < MIN_SECONDS):
            continue
        ep = {"n": int(num.group(1)), "id": vid, "title": title, "seconds": secs,
              "published": _published(vid, dates) if info.get("dates") else None}
        cur = eps.get(ep["n"])
        if not cur or (ep["published"] or "") > (cur["published"] or ""):
            eps[ep["n"]] = ep
    if dates != before:
        try:
            _save_dates(dates)
        except OSError:
            pass
    result = [eps[k] for k in sorted(eps)]
    with _lock:
        _cache[show] = (time.time(), result)
    return result


if __name__ == "__main__":
    import sys
    for show in sys.argv[1:] or SHOWS:
        eps = episodes(show)
        print(show, len(eps), "episodes:", [e["n"] for e in eps])
