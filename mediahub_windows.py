#!/usr/bin/env python3
"""Kamen Rider Hub for Windows.

The same interface (ui/) as the Linux app, in a Microsoft Edge WebView2 window
(through pywebview, which comes with Windows 10/11). Python answers the page's bridge
commands with hub_core.py, the code shared with the Linux app.

Your list and settings are kept in %APPDATA%\\KamenRiderHub\\state.json.
Run from source:  py -m pip install pywebview  then  py mediahub_windows.py
(It also runs on Linux, which is how it's tested: python3 mediahub_windows.py)
"""
import functools
import json
import os
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

APP_DIR = getattr(sys, "_MEIPASS", None) or os.path.dirname(os.path.abspath(__file__))  # (_MEIPASS: the .exe)
sys.path.insert(0, APP_DIR)
import hub_core  # noqa: E402

try:
    import webview  # noqa: E402  (pywebview)
    IMPORT_ERROR = None
except Exception:  # (reported by run(), which can show it)
    import traceback
    webview, IMPORT_ERROR = None, traceback.format_exc()

UI_DIR = os.path.join(APP_DIR, "ui")


# ---- The interface is served from this computer only (127.0.0.1), so that YouTube's player,
# which won't play inside a page opened from a file, works like on Linux.
class UiFiles(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        # Artwork that isn't in this build (the show posters aren't on GitHub):
        # from the copy kept on this computer, else fetched from the linked laptop and kept
        path = urllib.parse.unquote(urllib.parse.urlparse(self.path).path).lstrip("/")
        if (path.lower().endswith(ART_TYPES) and ".." not in path
                and not os.path.isfile(os.path.join(UI_DIR, *path.split("/")))):
            data = artwork(path)
            if data is not None:
                self.send_response(200)
                self.send_header("Content-Type", self.guess_type(path))
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


ART_TYPES = (".svg", ".png", ".jpg", ".jpeg", ".webp")
ART_DIR = os.path.join(hub_core.CONFIG_DIR, "artwork")


def artwork(path):
    """Bytes of a missing picture, or None: the saved copy, else from the laptop (then saved)."""
    saved = os.path.join(ART_DIR, *path.split("/"))
    if os.path.isfile(saved):
        with open(saved, "rb") as f:
            return f.read()
    link = hub_core.load_link()
    if not link:
        return None
    for server in link["servers"]:
        req = urllib.request.Request(server.rstrip("/") + "/" + urllib.parse.quote(path),
                                     headers={"X-MediaHub-Token": link["token"], "User-Agent": "MediaHubWindows/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = resp.read()
        except Exception:
            continue
        try:
            os.makedirs(os.path.dirname(saved), exist_ok=True)
            with open(saved, "wb") as f:
                f.write(data)
        except OSError:
            pass
        return data
    return None


def set_icon(window):
    """The window's (and taskbar's) icon: icon.ico made from the logo (in the build; older builds fetched it)."""
    if not hub_core.IS_WINDOWS:
        return
    path = os.path.join(UI_DIR, "icon.ico")
    if not os.path.isfile(path):
        if artwork("icon.ico") is None:
            return
        path = os.path.join(ART_DIR, "icon.ico")
    try:
        import clr
        clr.AddReference("System.Drawing")
        from System import Action
        from System.Drawing import Icon
        form = window.native                               # (the Windows Forms window pywebview made)
        icon = Icon(path)
        form.Invoke(Action(lambda: setattr(form, "Icon", icon)))
        print("icon set", flush=True)
    except Exception as exc:
        print("could not set the icon:", exc, flush=True)


def serve_ui():
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(UiFiles, directory=UI_DIR))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server.server_address[1]


class Bridge:
    """window.pywebview.api.bridge(): the same commands as mediahub.py answers on Linux."""

    def __init__(self):
        self._window = None       # (names starting with _ aren't shown to the page)
        self._services = {}
        self._fullscreen = False      # (the window, right now)
        self._video_full = False      # (a video asked for full screen)
        self._tv_mode = False         # (TV mode: always full screen)
        self._url = None              # (the page's address, without ?mode=tv)
        self._size = None             # (window.json's contents, kept up to date by main())

    def _full(self):
        want = self._tv_mode or self._video_full
        if want != self._fullscreen and self._window is not None:
            self._fullscreen = want
            self._window.toggle_fullscreen()
        self._chromium = None

    def bridge(self, message):
        try:
            msg = json.loads(message)
            cmd, args = msg.get("cmd"), msg.get("args") or {}
            return {"ok": True, "data": self._run(cmd, args)}
        except Exception as exc:
            return {"ok": False, "data": str(exc)}

    def _browser(self):
        if self._chromium is None:
            self._chromium = hub_core.find_chromium() or False
        return self._chromium

    def _run(self, cmd, args):
        if cmd == "load_state":
            return hub_core.load_state()
        if cmd == "save_state":
            return hub_core.save_state(args.get("state"))
        if cmd in ("http_get", "http_request"):
            return hub_core.http_request(args)
        if cmd == "net_status":
            return hub_core.net_status()
        if cmd == "yt_episodes":
            return hub_core.yt_episodes(str(args.get("show", "")))
        if cmd == "log":
            print("[ui]", args.get("level", "log"), args.get("msg", ""), flush=True)
            return None
        if cmd == "open_url":
            if hub_core.is_web_url(args.get("url")):
                webbrowser.open(args["url"])
            return None
        if cmd == "drm_browser":
            found = self._browser()
            return found[1] if found else None
        if cmd == "open_app_window":
            return hub_core.open_app_window(self._browser(), args.get("url"))
        if cmd == "open_in_app":
            return self._open_in_app(str(args.get("id", "")), str(args.get("name", "")), args.get("url"))
        if cmd == "installed_apps":
            return []                                  # (Linux app ids, like VacuumTube: none on Windows)
        if cmd == "launch_desktop_app":
            raise RuntimeError("not-installed")
        if cmd == "window_fullscreen":
            self._video_full = bool(args.get("on"))
            self._full()
            return None
        if cmd == "set_mode":                          # TV mode / PC mode (this computer only)
            self._tv_mode = bool(args.get("tv"))
            if self._size is not None:
                self._size["tvMode"] = self._tv_mode
                hub_core.save_window(self._size)
            # (reload just after answering the page, so the answer has somewhere to go)
            def switch():
                self._window.load_url(self._url + ("&mode=tv" if self._tv_mode else ""))
                self._full()
            threading.Timer(0.2, switch).start()
            return None
        if cmd == "save_file":
            return self._save_file(args.get("name"), str(args.get("content", "")))
        if cmd == "open_file":
            return self._open_file()
        raise ValueError(f"unknown command {cmd}")

    # YouTube / Twitch (no copy protection) in their own window; logins are kept
    def _open_in_app(self, service_id, name, url):
        if not hub_core.is_web_url(url) or not service_id.isidentifier():
            raise ValueError("bad service or URL")
        win = self._services.get(service_id)
        if win is not None:
            try:
                win.load_url(url)
                win.restore()
                return None
            except Exception:
                pass                                   # (it was closed)
        win = webview.create_window(f"{name} — Kamen Rider Hub", url, width=1280, height=800,
                                    background_color="#08090A")
        win.events.closed += lambda: self._services.pop(service_id, None)
        self._services[service_id] = win
        return None

    def _documents(self):
        docs = os.path.join(os.path.expanduser("~"), "Documents")
        return docs if os.path.isdir(docs) else os.path.expanduser("~")

    def _save_file(self, name, content):
        picked = self._window.create_file_dialog(
            webview.SAVE_DIALOG, directory=self._documents(),
            save_filename=os.path.basename(name or "mediahub-backup.json"))
        if not picked:
            return None
        path = picked if isinstance(picked, str) else picked[0]
        with open(path, "w", encoding="utf-8") as f:
            f.write(content)
        return path

    def _open_file(self):
        picked = self._window.create_file_dialog(
            webview.OPEN_DIALOG, directory=self._documents(),
            file_types=("Kamen Rider Hub backups (*.json)", "All files (*.*)"))
        if not picked:
            return None
        return hub_core.check_import(picked[0])


def main():
    prefs = (hub_core.load_state() or {}).get("prefs") or {}
    saved = hub_core.load_window() if prefs.get("rememberWindow", True) else {}
    width = max(640, int(saved.get("width", 1320)))
    height = max(480, int(saved.get("height", 860)))

    port = serve_ui()
    url = f"http://127.0.0.1:{port}/index.html?host=pywebview"
    tv_mode = bool(hub_core.load_window().get("tvMode"))   # (kept even when the window size isn't)
    if os.environ.get("MEDIAHUB_TEST_PAGE"):
        url += "&page=" + os.environ["MEDIAHUB_TEST_PAGE"]

    api = Bridge()
    window = webview.create_window("Kamen Rider Hub", url + ("&mode=tv" if tv_mode else ""), js_api=api,
                                   width=width, height=height, min_size=(640, 480), background_color="#08090A",
                                   maximized=bool(saved.get("maximized") or prefs.get("startMaximized")),
                                   fullscreen=tv_mode)
    api._window, api._url, api._tv_mode, api._fullscreen = window, url, tv_mode, tv_mode
    size = {"width": width, "height": height, "maximized": bool(saved.get("maximized")), "tvMode": tv_mode}
    api._size = size

    def resized(w, h):
        if not size["maximized"] and not api._fullscreen:
            size.update(width=w, height=h)

    def maximized():
        size["maximized"] = True

    def restored():
        size["maximized"] = False

    def closing():
        # Let the player save where you are (Jellyfin) before the window goes away
        done = threading.Event()

        def stop_player():
            try:
                window.evaluate_js("typeof playerOpen === 'function' && playerOpen() && closePlayer();"
                                   " window.ytEscape && ytEscape(true); true")
                time.sleep(0.8)
            except Exception:
                pass
            done.set()
        threading.Thread(target=stop_player, daemon=True).start()
        done.wait(2)
        hub_core.save_window(size if prefs.get("rememberWindow", True) else {"tvMode": size["tvMode"]})

    window.events.resized += resized
    window.events.maximized += maximized
    window.events.restored += restored
    window.events.closing += closing
    window.events.loaded += lambda *_: print("window loaded", flush=True)
    window.events.shown += lambda *_: threading.Thread(target=set_icon, args=(window,), daemon=True).start()

    # Test mode: MEDIAHUB_CLOSE_AFTER=<seconds> closes the window after that long
    if os.environ.get("MEDIAHUB_CLOSE_AFTER"):
        threading.Timer(float(os.environ["MEDIAHUB_CLOSE_AFTER"]), window.destroy).start()

    webview.start(debug=bool(os.environ.get("MEDIAHUB_DEBUG")), private_mode=False,
                  storage_path=os.path.join(hub_core.CONFIG_DIR, "webview"))


def run():
    """Start the app; any error goes to a log file and a message box (the .exe has no console)."""
    log_path = os.path.join(hub_core.CONFIG_DIR, "kamenriderhub.log")
    try:
        os.makedirs(hub_core.CONFIG_DIR, exist_ok=True)
        if sys.stdout is None or getattr(sys, "frozen", False):
            log = open(log_path, "w", encoding="utf-8", buffering=1)
            sys.stdout = sys.stderr = log
    except OSError:
        pass
    print("Kamen Rider Hub for Windows starting; python", sys.version.split()[0],
          "pywebview", getattr(webview, "__version__", "?"), flush=True)
    try:
        if IMPORT_ERROR:
            raise RuntimeError("pywebview didn't load:\n" + IMPORT_ERROR)
        main()
    except Exception:
        import traceback
        traceback.print_exc()
        sys.stdout.flush()
        if hub_core.IS_WINDOWS and not os.environ.get("MEDIAHUB_NO_DIALOG"):
            import ctypes
            ctypes.windll.user32.MessageBoxW(
                None, f"Kamen Rider Hub couldn't start.\n\nThe details are in:\n{log_path}",
                "Kamen Rider Hub", 0x10)
        sys.exit(1)


if __name__ == "__main__":
    run()
