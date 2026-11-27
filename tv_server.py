#!/usr/bin/env python3
"""Kamen Rider Hub for TV — serves the Kamen Rider Hub interface to the Google TV app.

The TV app is a full-screen web view that loads Kamen Rider Hub from this laptop, so the
TV and the laptop share one list, one set of settings and one Jellyfin server.

Security: every request needs the secret token in ~/.config/mediahub/tv-token
(the TV app has it built in). Without it nothing is served, so other devices on
your Wi-Fi can't read your settings or API keys. Network requests passed through
for the TV are limited to TMDB and your own Jellyfin server (plus the episode list of
the YouTube shows in youtube_feed.py). The YouTube player page (/yt-player.html) is
served to anyone: it's the same for everyone and holds nothing private.

Runs as a user service: systemctl --user status mediahub-tv
"""
import hmac
import json
import os
import secrets
import socket
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP_DIR = os.path.dirname(os.path.abspath(__file__))
UI_DIR = os.path.join(APP_DIR, "ui")
import sys  # noqa: E402
sys.path.insert(0, APP_DIR)  # (run with python3 -I, which leaves the app folder off the path)
import youtube_feed  # noqa: E402
CONFIG_DIR = os.path.join(os.path.expanduser("~/.config"), "mediahub")
STATE_FILE = os.path.join(CONFIG_DIR, "state.json")
TOKEN_FILE = os.path.join(CONFIG_DIR, "tv-token")
PORT = int(os.environ.get("MEDIAHUB_TV_PORT", "8097"))
JELLYFIN_PORT = 8096
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json"}


def get_token():
    os.makedirs(CONFIG_DIR, exist_ok=True)
    if not os.path.exists(TOKEN_FILE):
        fd = os.open(TOKEN_FILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(secrets.token_hex(24))
    with open(TOKEN_FILE) as f:
        return f.read().strip()


TOKEN = get_token()


def load_state():
    try:
        with open(STATE_FILE, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def save_state(state):
    os.makedirs(CONFIG_DIR, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=CONFIG_DIR, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
    os.chmod(tmp, 0o600)
    os.replace(tmp, STATE_FILE)


def my_addresses():
    """This laptop's own addresses (Jellyfin requests may use any of them)."""
    addrs = {"localhost", "127.0.0.1"}
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None):
            addrs.add(info[4][0])
    except OSError:
        pass
    try:  # the address used to reach the network
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("192.0.2.1", 9))
        addrs.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    return addrs


class Handler(BaseHTTPRequestHandler):
    server_version = "MediaHubTV/1.0"

    def log_message(self, fmt, *args):  # quiet, except errors
        if args and str(args[1] if len(args) > 1 else "").startswith(("4", "5")):
            super().log_message(fmt, *args)

    # ---- auth: token in the URL once (sets a cookie), then the cookie
    def authorised(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        given = (q.get("token") or [""])[0] or self.headers.get("X-MediaHub-Token", "")
        if not given:
            c = SimpleCookie(self.headers.get("Cookie", ""))
            given = c["mh_token"].value if "mh_token" in c else ""
        return bool(given) and hmac.compare_digest(given, TOKEN)

    def send(self, code, body, ctype="application/json", extra=None):
        data = body if isinstance(body, bytes) else body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def host_name(self):
        return (self.headers.get("Host") or "localhost").rsplit(":", 1)[0].strip("[]")

    # ---- static files
    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/yt-player.html":
            # The YouTube player page holds nothing private, and the laptop app (which isn't
            # "paired") needs it too: YouTube won't play inside a page opened from a file.
            with open(os.path.join(UI_DIR, "yt-player.html"), "rb") as f:
                return self.send(200, f.read(), TYPES[".html"])
        if not self.authorised():
            return self.send(403, "Kamen Rider Hub: this device isn't paired.", "text/plain")
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/ping":
            return self.send(200, json.dumps({"ok": True, "jfUrl": f"http://{self.host_name()}:{JELLYFIN_PORT}"}))
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        full = os.path.realpath(os.path.join(UI_DIR, rel))
        if not full.startswith(os.path.realpath(UI_DIR) + os.sep) or not os.path.isfile(full):
            return self.send(404, "not found", "text/plain")
        with open(full, "rb") as f:
            data = f.read()
        extra = {}
        if rel == "index.html":
            # Tell the page it runs on the TV, and where Jellyfin is from the TV's point of view
            inject = (f'<script>window.MH_REMOTE = {{ jfUrl: "http://{self.host_name()}:{JELLYFIN_PORT}" }};</script>\n'
                      f'  <script src="app.js"></script>').encode()
            data = data.replace(b'<script src="app.js"></script>', inject, 1)
            extra["Set-Cookie"] = f"mh_token={TOKEN}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000"
        self.send(200, data, TYPES.get(os.path.splitext(full)[1], "application/octet-stream"), extra)

    # ---- the bridge (same commands as the desktop app, minus desktop-only ones)
    def do_POST(self):
        if not self.authorised():
            return self.send(403, json.dumps({"ok": False, "error": "not paired"}))
        if urllib.parse.urlparse(self.path).path != "/api/bridge":
            return self.send(404, json.dumps({"ok": False, "error": "not found"}))
        try:
            length = min(int(self.headers.get("Content-Length", "0")), 8 * 1024 * 1024)
            msg = json.loads(self.rfile.read(length) or b"{}")
            cmd, args = msg.get("cmd"), msg.get("args") or {}
            ok, data = True, None
            if cmd == "load_state":
                data = load_state()
            elif cmd == "save_state":
                save_state(args.get("state"))
            elif cmd in ("http_get", "http_request"):
                data = self.proxy(args)
            elif cmd == "net_status":
                try:
                    socket.create_connection(("api.themoviedb.org", 443), timeout=4).close()
                    data = True
                except OSError:
                    data = False
            elif cmd == "yt_episodes":
                data = youtube_feed.episodes(str(args.get("show", "")))
            elif cmd == "log":
                print("[tv]", args.get("level", "log"), str(args.get("msg", ""))[:500], flush=True)
            else:
                ok, data = False, f"not available on the TV: {cmd}"
        except Exception as exc:  # report errors to the page like the desktop bridge does
            ok, data = False, str(exc)
        self.send(200, json.dumps({"ok": ok, "data": data}))

    def proxy(self, args):
        url = args.get("url") or ""
        method = (args.get("method") or "GET").upper()
        u = urllib.parse.urlparse(url)
        state = load_state() or {}
        jf_host = urllib.parse.urlparse((state.get("settings") or {}).get("jfUrl") or "").hostname
        allowed = (u.scheme == "https" and u.hostname == "api.themoviedb.org") or (
            u.scheme == "http" and u.port == JELLYFIN_PORT and u.hostname in (my_addresses() | {jf_host, self.host_name()}))
        if not allowed or method not in ("GET", "POST", "DELETE"):
            raise ValueError("That request isn't allowed from the TV")
        # Jellyfin is on this laptop: talk to it locally whatever address the TV used
        if u.port == JELLYFIN_PORT:
            url = u._replace(netloc=f"127.0.0.1:{JELLYFIN_PORT}").geturl()
        headers = {"User-Agent": "MediaHubTV/1.0", **(args.get("headers") or {})}
        data = None
        if args.get("json") is not None:
            data = json.dumps(args["json"]).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                return {"status": resp.status, "body": resp.read().decode("utf-8", "replace")}
        except urllib.error.HTTPError as exc:
            return {"status": exc.code, "body": exc.read().decode("utf-8", "replace")}
        except Exception as exc:
            raise RuntimeError(f"Network error: {exc}")


if __name__ == "__main__":
    print(f"Kamen Rider Hub for TV on port {PORT}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
