"""Kamen Rider Hub: the parts of the desktop app that are the same on Linux and Windows.

mediahub.py (Linux, GTK + WebKit) and mediahub_windows.py (Windows, Edge WebView2 via
pywebview) both answer the page's bridge commands with these.
"""
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request

APP_DIR = os.path.dirname(os.path.abspath(__file__))
UI_DIR = os.path.join(APP_DIR, "ui")
IS_WINDOWS = sys.platform == "win32"

if IS_WINDOWS:
    CONFIG_DIR = os.path.join(os.environ.get("APPDATA") or os.path.expanduser("~"), "KamenRiderHub")
else:
    CONFIG_DIR = os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.expanduser("~/.config"), "mediahub")
STATE_FILE = os.path.join(CONFIG_DIR, "state.json")
WINDOW_FILE = os.path.join(CONFIG_DIR, "window.json")
MAX_IMPORT_BYTES = 5 * 1024 * 1024


def is_web_url(url):
    return isinstance(url, str) and url.startswith(("http://", "https://"))


def is_local_url(url):
    """True for your own machine / home network / Tailscale (works without internet)."""
    import ipaddress
    host = urllib.parse.urlparse(url).hostname or ""
    if host in ("localhost",) or host.endswith((".local", ".ts.net")):
        return True
    try:
        ip = ipaddress.ip_address(host)
        return ip.is_private or ip.is_loopback or ip in ipaddress.ip_network("100.64.0.0/10")
    except ValueError:
        return False


# ---- your list and settings (state.json; holds API keys, so only you can read it)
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
    os.chmod(tmp, 0o600)  # (on Windows your user folder is already private)
    os.replace(tmp, STATE_FILE)


def load_window():
    try:
        with open(WINDOW_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def save_window(data):
    try:
        os.makedirs(CONFIG_DIR, exist_ok=True)
        with open(WINDOW_FILE, "w", encoding="utf-8") as f:
            json.dump(data, f)
    except OSError as exc:
        print("could not save window size:", exc)


# ---- network
def offline_test():
    return bool(os.environ.get("MEDIAHUB_TEST_OFFLINE"))


def net_status():
    """Is the internet reachable? (TMDB is what needs it.)"""
    if offline_test():
        return False
    try:
        socket.create_connection(("api.themoviedb.org", 443), timeout=4).close()
        return True
    except OSError:
        return False


def http_request(args):
    """A request for the page, without the browser's cross-site limits. Returns {status, body}."""
    url = args.get("url")
    method = (args.get("method") or "GET").upper()
    if not is_web_url(url) or method not in ("GET", "POST", "DELETE"):
        raise ValueError("only http(s) GET/POST/DELETE requests are allowed")
    headers = {"User-Agent": "MediaHub/0.1", **(args.get("headers") or {})}
    data = None
    if args.get("json") is not None:
        data = json.dumps(args["json"]).encode("utf-8")
        headers["Content-Type"] = "application/json"
    # Test mode: MEDIAHUB_TEST_OFFLINE=1 makes internet requests fail (your own server still works)
    if offline_test() and not is_local_url(url):
        raise RuntimeError("Network error: <urlopen error [Errno -3] Temporary failure in name resolution> (test offline)")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return {"status": resp.status, "body": resp.read().decode("utf-8", "replace")}
    except urllib.error.HTTPError as exc:
        return {"status": exc.code, "body": exc.read().decode("utf-8", "replace")}
    except Exception as exc:
        raise RuntimeError(f"Network error: {exc}")


def yt_episodes(show):
    """Episodes of a show Toei streams on YouTube (see youtube_feed.py)."""
    if offline_test():
        raise RuntimeError("Network error: offline (test)")
    sys.path.insert(0, APP_DIR)
    import youtube_feed
    try:
        return youtube_feed.episodes(show)
    except Exception as exc:
        raise RuntimeError(f"Network error: {exc}")


# ---- copy-protected services (Netflix etc.) open in a Chrome-type browser's app window
# (those can play Widevine DRM video; the app's own web view can't).
CHROMIUM_BINARIES = [
    ("google-chrome-stable", "Google Chrome"), ("google-chrome", "Google Chrome"),
    ("brave-browser", "Brave"), ("microsoft-edge", "Microsoft Edge"), ("vivaldi", "Vivaldi"),
    ("chromium", "Chromium"), ("chromium-browser", "Chromium"),
]
CHROMIUM_FLATPAKS = [
    ("com.google.Chrome", "Google Chrome"), ("com.brave.Browser", "Brave"),
    ("com.microsoft.Edge", "Microsoft Edge"), ("org.chromium.Chromium", "Chromium"),
]
# Windows: where the installers put them (Edge comes with Windows, so there's always one)
WINDOWS_BROWSERS = [
    (r"Google\Chrome\Application\chrome.exe", "Google Chrome"),
    (r"BraveSoftware\Brave-Browser\Application\brave.exe", "Brave"),
    (r"Microsoft\Edge\Application\msedge.exe", "Microsoft Edge"),
    (r"Vivaldi\Application\vivaldi.exe", "Vivaldi"),
]


def find_chromium():
    """(command list, name) of a browser that can play Netflix etc., or None."""
    if IS_WINDOWS:
        roots = [os.environ.get(v) for v in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA")]
        for rel, name in WINDOWS_BROWSERS:
            for root in filter(None, roots):
                path = os.path.join(root, rel)
                if os.path.isfile(path):
                    return [path], name
        return None
    for binary, name in CHROMIUM_BINARIES:
        path = shutil.which(binary)
        if path:
            return [path], name
    if shutil.which("flatpak"):
        for app_id, name in CHROMIUM_FLATPAKS:
            if subprocess.run(["flatpak", "info", app_id], capture_output=True).returncode == 0:
                return ["flatpak", "run", app_id], name
    return None


def open_app_window(found, url):
    """Open url in its own browser app window (no tabs or address bar). Returns the browser's name."""
    if not is_web_url(url):
        raise ValueError("only http(s) URLs are allowed")
    if not found:
        raise RuntimeError("no-browser")
    kwargs = {"creationflags": 0x00000008} if IS_WINDOWS else {"start_new_session": True}  # (DETACHED_PROCESS)
    subprocess.Popen(found[0] + [f"--app={url}"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                     stderr=subprocess.DEVNULL, **kwargs)
    return found[1]


def check_import(path):
    if os.path.getsize(path) > MAX_IMPORT_BYTES:
        raise ValueError("That file is too big to be a Kamen Rider Hub backup")
    with open(path, encoding="utf-8") as f:
        return {"name": os.path.basename(path), "content": f.read()}
