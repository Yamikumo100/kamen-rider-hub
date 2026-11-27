#!/usr/bin/env python3
"""Kamen Rider Hub — one desktop app for all your streaming services.

A GTK window hosting a WebKit view (ui/). Python provides a small bridge for
things a web page can't do on its own: saving your data, making network
requests without CORS limits, opening links in your default browser, showing
YouTube/Twitch inside the app, and opening copy-protected services (Netflix
etc.) in their own Chrome app window.
"""
import json
import os
import shutil
import signal
import subprocess
import tempfile
import threading
import urllib.error
import urllib.parse
import urllib.request

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
gi.require_version("Gdk", "3.0")
from gi.repository import Gdk, Gio, GLib, Gtk, WebKit2  # noqa: E402

APP_DIR = os.path.dirname(os.path.abspath(__file__))
import sys  # noqa: E402
sys.path.insert(0, APP_DIR)  # (run with python3 -I, which leaves the app folder off the path)
import youtube_feed  # noqa: E402
CONFIG_DIR = os.path.join(GLib.get_user_config_dir(), "mediahub")
STATE_FILE = os.path.join(CONFIG_DIR, "state.json")
WINDOW_FILE = os.path.join(CONFIG_DIR, "window.json")
MAX_IMPORT_BYTES = 5 * 1024 * 1024


# Chrome-type browsers can play copy-protected (Widevine DRM) video; WebKitGTK can't.
# Checked in this order; Chromium last because it usually lacks Widevine.
CHROMIUM_BINARIES = [
    ("google-chrome-stable", "Google Chrome"), ("google-chrome", "Google Chrome"),
    ("brave-browser", "Brave"), ("microsoft-edge", "Microsoft Edge"), ("vivaldi", "Vivaldi"),
    ("chromium", "Chromium"), ("chromium-browser", "Chromium"),
]
CHROMIUM_FLATPAKS = [
    ("com.google.Chrome", "Google Chrome"), ("com.brave.Browser", "Brave"),
    ("com.microsoft.Edge", "Microsoft Edge"), ("org.chromium.Chromium", "Chromium"),
]

# Look of the bar above YouTube/Twitch when they're open inside the app
BAR_CSS = b"""
.mh-bar { background: #171a21; border-bottom: 1px solid #2a2f3a; padding: 6px 10px; }
.mh-bar label { color: #e8eaf0; font-weight: bold; }
.mh-bar button { background: #1f232c; color: #e8eaf0; border: 1px solid #2a2f3a; box-shadow: none; text-shadow: none; padding: 4px 12px; border-radius: 8px; }
.mh-bar button:hover { border-color: #6c8cff; }
.mh-bar button image { color: #e8eaf0; }
"""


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


# Pages the YouTube player (ui/yt-player.html, from the TV server) may load inside Kamen Rider Hub.
# Only loads that aren't link clicks, so clicking through to YouTube still opens your browser.
YT_FRAME_HOSTS = ("youtube.com", "youtube-nocookie.com", "google.com", "googlevideo.com", "ytimg.com", "gstatic.com", "doubleclick.net")


def youtube_frame_ok(uri, action):
    if action.get_navigation_type() != WebKit2.NavigationType.OTHER:
        return False
    u = urllib.parse.urlparse(uri or "")
    if u.scheme == "http" and u.hostname == "127.0.0.1" and u.port == 8097 and u.path == "/yt-player.html":
        return True
    host = u.hostname or ""
    return u.scheme == "https" and any(host == d or host.endswith("." + d) for d in YT_FRAME_HOSTS)


def is_web_url(url):
    return isinstance(url, str) and url.startswith(("http://", "https://"))


class MediaHub:
    def __init__(self):
        self.win = Gtk.Window(title="Kamen Rider Hub")
        self.prefs = (self.load_state() or {}).get("prefs") or {}
        self.setup_window()
        Gtk.Window.set_default_icon_name("mediahub")
        try:
            self.win.set_icon_from_file(os.path.join(APP_DIR, "ui", "logo.svg"))
        except GLib.Error:
            self.win.set_icon_name("mediahub")
        self.win.connect("destroy", self.on_destroy)
        # "Please close" (from the F10 toggle, logout, etc.): save the video position, then close
        GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, signal.SIGTERM, self.close_gracefully)
        self.win.connect("key-press-event", self.on_key)

        ucm = WebKit2.UserContentManager()
        ucm.connect("script-message-received::bridge", self.on_message)
        ucm.register_script_message_handler("bridge")

        # (autoplay allowed, so the YouTube player starts on its own like on the TV)
        self.view = WebKit2.WebView(user_content_manager=ucm,
                                    website_policies=WebKit2.WebsitePolicies(autoplay=WebKit2.AutoplayPolicy.ALLOW))
        settings = self.view.get_settings()
        settings.set_enable_developer_extras(True)
        settings.set_media_playback_requires_user_gesture(False)
        settings.set_enable_fullscreen(True)
        self.view.connect("decide-policy", self.on_decide_policy)

        # Pages: "main" is Kamen Rider Hub itself; services shown in the app get their own page
        self.stack = Gtk.Stack()
        self.stack.set_transition_type(Gtk.StackTransitionType.SLIDE_LEFT_RIGHT)
        self.stack.add_named(self.view, "main")
        self.service_pages = {}
        self.chromium = None  # found lazily: (command list, name) or False
        css = Gtk.CssProvider()
        css.load_from_data(BAR_CSS)
        Gtk.StyleContext.add_provider_for_screen(self.win.get_screen(), css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)
        self.win.add(self.stack)
        uri = "file://" + os.path.join(APP_DIR, "ui", "index.html")
        # Test mode: MEDIAHUB_TEST_PLAY=<jellyfin item id> plays it on start;
        # MEDIAHUB_SNAPSHOT=<file.png> saves a picture of the window after
        # MEDIAHUB_SNAPSHOT_AFTER seconds (default 12) and quits.
        if os.environ.get("MEDIAHUB_TEST_SEARCH"):
            uri += ("&" if "?" in uri else "?") + "q=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_SEARCH"])
        if os.environ.get("MEDIAHUB_TEST_SERVICE"):
            uri += "?svc=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_SERVICE"])
            if os.environ.get("MEDIAHUB_TEST_SERVICE_URL"):
                uri += "&svcUrl=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_SERVICE_URL"], safe="")
        if os.environ.get("MEDIAHUB_TEST_PAGE"):
            uri += "?page=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_PAGE"])
            if os.environ.get("MEDIAHUB_TEST_HIDE"):
                uri += "&testHide=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_HIDE"])
            if os.environ.get("MEDIAHUB_TEST_LIST"):
                uri += "&testList=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_LIST"])
            if os.environ.get("MEDIAHUB_TEST_RESTART"):
                uri += "&testRestart=1"
            if os.environ.get("MEDIAHUB_TEST_COLLECTION"):
                uri += "&collection=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_COLLECTION"]) + "&collectionName=" + urllib.parse.quote("Kamen Rider Saber: Swordsmen Chronicles")
            if os.environ.get("MEDIAHUB_TEST_REFRESH"):
                uri += "&refresh=1"
            if os.environ.get("MEDIAHUB_TEST_TAB"):
                uri += "&stab=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_TAB"])
        if os.environ.get("MEDIAHUB_TEST_YT"):  # e.g. myth:11 plays that YouTube episode
            uri += "?ytPlay=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_YT"])
        if os.environ.get("MEDIAHUB_TEST_PLAY"):
            uri += "?play=" + urllib.parse.quote(os.environ["MEDIAHUB_TEST_PLAY"])
            for env, param in (("MEDIAHUB_TEST_SEEK", "seek"), ("MEDIAHUB_TEST_PAUSE_AT", "pauseAt"), ("MEDIAHUB_TEST_CLOSE", "close"), ("MEDIAHUB_TEST_PANEL", "panel")):
                if os.environ.get(env):
                    uri += f"&{param}=" + urllib.parse.quote(os.environ[env])
        self.view.load_uri(uri)
        self.win.show_all()
        if os.environ.get("MEDIAHUB_SNAPSHOT"):
            delay = float(os.environ.get("MEDIAHUB_SNAPSHOT_AFTER", "12"))
            GLib.timeout_add(int(delay * 1000), self.snapshot, os.environ["MEDIAHUB_SNAPSHOT"])

    # ---- window size & state (Settings → Window)
    def setup_window(self):
        width, height, maximized = 1320, 860, False
        if self.prefs.get("rememberWindow", True):
            try:
                with open(WINDOW_FILE, encoding="utf-8") as f:
                    saved = json.load(f)
                width = max(640, int(saved.get("width", width)))
                height = max(480, int(saved.get("height", height)))
                maximized = bool(saved.get("maximized"))
            except (OSError, ValueError, TypeError):
                pass
        self.win.set_default_size(width, height)
        self.size = (width, height)
        if maximized or self.prefs.get("startMaximized"):
            self.win.maximize()
        self.win.connect("configure-event", self.on_configure)

    def on_configure(self, win, _event):
        if not win.is_maximized() and not getattr(self, "fullscreen", False):
            self.size = win.get_size()
        return False

    def on_key(self, _win, event):
        if event.keyval == 0xff50 and event.state & Gdk.ModifierType.MOD1_MASK:  # Alt+Home
            self.show_main()
            return True
        if event.keyval == 0xff1b and self.stack.get_visible_child_name() == "main":  # Esc
            # Close the YouTube player even when YouTube has the keyboard (it lives in a frame)
            self.run_js(self.view, "window.ytEscape && ytEscape()")
        return False

    def close_gracefully(self):
        # Let the player save where you are (Jellyfin) before the window goes away
        self.run_js(self.view, "typeof playerOpen === 'function' && playerOpen() && closePlayer(); window.ytEscape && ytEscape(true)")
        GLib.timeout_add(1200, lambda: self.win.close() or False)
        return False

    def on_destroy(self, _win):
        if self.prefs.get("rememberWindow", True):
            try:
                os.makedirs(CONFIG_DIR, exist_ok=True)
                with open(WINDOW_FILE, "w", encoding="utf-8") as f:
                    json.dump({"width": self.size[0], "height": self.size[1], "maximized": self.win.is_maximized()}, f)
            except OSError as exc:
                print("could not save window size:", exc)
        Gtk.main_quit()

    # ---- services inside the app (YouTube, Twitch: no copy protection)
    def open_in_app(self, service_id, name, url):
        if not is_web_url(url) or not service_id.isidentifier():
            raise ValueError("bad service or URL")
        page = self.service_pages.get(service_id)
        if not page:
            page = self.build_service_page(service_id, name)
        page["view"].load_uri(url)
        self.stack.set_visible_child_name("svc-" + service_id)
        self.win.set_title(f"{name} — Kamen Rider Hub")

    def build_service_page(self, service_id, name):
        view = WebKit2.WebView()  # shares the default (persistent) context, so logins stick
        settings = view.get_settings()
        settings.set_enable_fullscreen(True)
        settings.set_enable_developer_extras(True)
        # Pop-ups and target=_blank links open in the same page
        view.connect("create", lambda v, action: v.load_request(action.get_request()) and None)

        bar = Gtk.Box(spacing=6)
        bar.get_style_context().add_class("mh-bar")
        home = Gtk.Button.new_with_label("← Kamen Rider Hub")
        home.set_tooltip_text("Back to Kamen Rider Hub (Alt+Home)")
        home.connect("clicked", lambda *_: self.show_main())
        bar.pack_start(home, False, False, 0)
        for icon, tip, action in (
            ("go-previous-symbolic", "Back", lambda *_: view.go_back()),
            ("go-next-symbolic", "Forward", lambda *_: view.go_forward()),
            ("view-refresh-symbolic", "Reload", lambda *_: view.reload()),
        ):
            b = Gtk.Button.new_from_icon_name(icon, Gtk.IconSize.BUTTON)
            b.set_tooltip_text(tip)
            b.connect("clicked", action)
            bar.pack_start(b, False, False, 0)
        title = Gtk.Label(label=name)
        bar.set_center_widget(title)
        browser = Gtk.Button.new_with_label("Open in browser")
        browser.connect("clicked", lambda *_: self.open_url(view.get_uri()))
        bar.pack_end(browser, False, False, 0)

        # Hide the bar while a video is full screen
        view.connect("enter-fullscreen", lambda *_: bar.hide() or False)
        view.connect("leave-fullscreen", lambda *_: bar.show() or False)

        box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
        box.pack_start(bar, False, False, 0)
        box.pack_start(view, True, True, 0)
        box.show_all()
        self.stack.add_named(box, "svc-" + service_id)
        page = self.service_pages[service_id] = {"view": view, "box": box}
        return page

    def show_main(self):
        # Pause anything playing on the service pages before leaving them
        for page in self.service_pages.values():
            self.run_js(page["view"], "document.querySelectorAll('video,audio').forEach(m => m.pause())")
        self.stack.set_visible_child_name("main")
        self.win.set_title("Kamen Rider Hub")

    @staticmethod
    def run_js(view, script):
        if hasattr(view, "evaluate_javascript"):
            view.evaluate_javascript(script, -1, None, None, None, None, None)
        else:
            view.run_javascript(script, None, None, None)

    # ---- services with their own installed app (e.g. VacuumTube for YouTube)
    @staticmethod
    def launch_desktop_app(desktop_id):
        if not desktop_id.endswith(".desktop"):
            raise ValueError("not an app id")
        info = Gio.DesktopAppInfo.new(desktop_id)
        if not info:
            raise RuntimeError("not-installed")
        info.launch([], None)
        return info.get_name()

    # ---- copy-protected services: their own Chrome app window (no tabs or address bar)
    def find_chromium(self):
        if self.chromium is None:
            self.chromium = False
            for binary, name in CHROMIUM_BINARIES:
                path = shutil.which(binary)
                if path:
                    self.chromium = ([path], name)
                    break
            if not self.chromium and shutil.which("flatpak"):
                for app_id, name in CHROMIUM_FLATPAKS:
                    found = subprocess.run(["flatpak", "info", app_id], capture_output=True).returncode == 0
                    if found:
                        self.chromium = (["flatpak", "run", app_id], name)
                        break
        return self.chromium

    def open_app_window(self, url):
        if not is_web_url(url):
            raise ValueError("only http(s) URLs are allowed")
        found = self.find_chromium()
        if not found:
            raise RuntimeError("no-browser")
        subprocess.Popen(found[0] + [f"--app={url}"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL, start_new_session=True)
        return found[1]

    # ---- file dialogs for backup export / import
    def save_file(self, name, content):
        dialog = Gtk.FileChooserDialog(title="Save backup", parent=self.win, action=Gtk.FileChooserAction.SAVE)
        dialog.add_buttons(Gtk.STOCK_CANCEL, Gtk.ResponseType.CANCEL, Gtk.STOCK_SAVE, Gtk.ResponseType.ACCEPT)
        dialog.set_do_overwrite_confirmation(True)
        dialog.set_current_folder(GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOCUMENTS) or os.path.expanduser("~"))
        dialog.set_current_name(os.path.basename(name or "mediahub-backup.json"))
        try:
            if dialog.run() != Gtk.ResponseType.ACCEPT:
                return None
            path = dialog.get_filename()
        finally:
            dialog.destroy()
        with open(path, "w", encoding="utf-8") as f:
            f.write(content)
        os.chmod(path, 0o600)  # may contain API keys
        return path

    def open_file(self):
        dialog = Gtk.FileChooserDialog(title="Import backup", parent=self.win, action=Gtk.FileChooserAction.OPEN)
        dialog.add_buttons(Gtk.STOCK_CANCEL, Gtk.ResponseType.CANCEL, Gtk.STOCK_OPEN, Gtk.ResponseType.ACCEPT)
        filt = Gtk.FileFilter()
        filt.set_name("Kamen Rider Hub backups (*.json)")
        filt.add_pattern("*.json")
        dialog.add_filter(filt)
        dialog.set_current_folder(GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOCUMENTS) or os.path.expanduser("~"))
        try:
            if dialog.run() != Gtk.ResponseType.ACCEPT:
                return None
            path = dialog.get_filename()
        finally:
            dialog.destroy()
        if os.path.getsize(path) > MAX_IMPORT_BYTES:
            raise ValueError("That file is too big to be a Kamen Rider Hub backup")
        with open(path, encoding="utf-8") as f:
            return {"name": os.path.basename(path), "content": f.read()}

    def snapshot(self, path):
        def done(view, result):
            try:
                view.get_snapshot_finish(result).write_to_png(path)
                print("snapshot saved", path, flush=True)
            except Exception as exc:
                print("snapshot failed", exc, flush=True)
            Gtk.main_quit()

        name = self.stack.get_visible_child_name() or "main"
        view = self.service_pages[name[4:]]["view"] if name.startswith("svc-") else self.view
        print("snapshot of", name, view.get_uri(), flush=True)
        if os.environ.get("MEDIAHUB_SNAPSHOT_SCROLL") and view is self.view:
            self.run_js(view, "document.getElementById('view').scrollTop = 1e6")
            GLib.timeout_add(400, lambda: view.get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, done) and False)
            return False
        view.get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, done)
        return False

    # ---- links: anything that isn't our own UI opens in the default browser
    def on_decide_policy(self, _view, decision, kind):
        if kind in (
            WebKit2.PolicyDecisionType.NAVIGATION_ACTION,
            WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION,
        ):
            action = decision.get_navigation_action()
            uri = action.get_request().get_uri()
            if kind == WebKit2.PolicyDecisionType.NAVIGATION_ACTION and youtube_frame_ok(uri, action):
                return False  # the YouTube player inside Kamen Rider Hub (see youtube.js)
            if is_web_url(uri):
                self.open_url(uri)
                decision.ignore()
                return True
        return False

    def open_url(self, url):
        if is_web_url(url):
            Gio.AppInfo.launch_default_for_uri(url, None)

    # ---- JS -> Python bridge
    def on_message(self, _ucm, js_result):
        try:
            value = js_result.get_js_value() if hasattr(js_result, "get_js_value") else js_result
            msg = json.loads(value.to_string())
        except Exception as exc:  # malformed message
            print("bridge: bad message", exc)
            return
        req_id, cmd, args = msg.get("id"), msg.get("cmd"), msg.get("args") or {}

        if cmd in ("http_get", "http_request"):
            threading.Thread(target=self.http_request, args=(req_id, args), daemon=True).start()
            return
        if cmd == "net_status":
            threading.Thread(target=self.net_status, args=(req_id,), daemon=True).start()
            return
        if cmd == "yt_episodes":
            threading.Thread(target=self.yt_episodes, args=(req_id, str(args.get("show", ""))), daemon=True).start()
            return
        try:
            if cmd == "load_state":
                self.reply(req_id, True, self.load_state())
            elif cmd == "save_state":
                self.save_state(args.get("state"))
                self.reply(req_id, True, None)
            elif cmd == "log":
                print("[ui]", args.get("level", "log"), args.get("msg", ""), flush=True)
                self.reply(req_id, True, None)
            elif cmd == "save_file":
                self.reply(req_id, True, self.save_file(args.get("name"), str(args.get("content", ""))))
            elif cmd == "open_file":
                self.reply(req_id, True, self.open_file())
            elif cmd == "open_in_app":
                self.open_in_app(str(args.get("id", "")), str(args.get("name", "")), args.get("url"))
                self.reply(req_id, True, None)
            elif cmd == "open_app_window":
                self.reply(req_id, True, self.open_app_window(args.get("url")))
            elif cmd == "launch_desktop_app":
                self.reply(req_id, True, self.launch_desktop_app(str(args.get("id", ""))))
            elif cmd == "installed_apps":
                ids = [str(i) for i in args.get("ids") or []]
                self.reply(req_id, True, [i for i in ids if i.endswith(".desktop") and Gio.DesktopAppInfo.new(i)])
            elif cmd == "drm_browser":
                found = self.find_chromium()
                self.reply(req_id, True, found[1] if found else None)
            elif cmd == "open_url":
                self.open_url(args.get("url"))
                self.reply(req_id, True, None)
            else:
                self.reply(req_id, False, f"unknown command {cmd}")
        except Exception as exc:
            self.reply(req_id, False, str(exc))

    def reply(self, req_id, ok, data):
        script = f"window.__bridgeReply({json.dumps(req_id)}, {json.dumps(ok)}, {json.dumps(data)});"
        if hasattr(self.view, "evaluate_javascript"):
            self.view.evaluate_javascript(script, -1, None, None, None, None, None)
        else:
            self.view.run_javascript(script, None, None, None)

    def reply_from_thread(self, req_id, ok, data):
        GLib.idle_add(lambda: self.reply(req_id, ok, data) and False)

    def yt_episodes(self, req_id, show):
        """Episodes of a show Toei streams on YouTube (see youtube_feed.py)."""
        if os.environ.get("MEDIAHUB_TEST_OFFLINE"):
            self.reply_from_thread(req_id, False, "Network error: offline (test)")
            return
        try:
            self.reply_from_thread(req_id, True, youtube_feed.episodes(show))
        except Exception as exc:
            self.reply_from_thread(req_id, False, f"Network error: {exc}")

    def net_status(self, req_id):
        """Is the internet reachable? (TMDB is what needs it.)"""
        import socket
        if os.environ.get("MEDIAHUB_TEST_OFFLINE"):
            self.reply_from_thread(req_id, True, False)
            return
        try:
            socket.create_connection(("api.themoviedb.org", 443), timeout=4).close()
            self.reply_from_thread(req_id, True, True)
        except OSError:
            self.reply_from_thread(req_id, True, False)

    def http_request(self, req_id, args):
        url = args.get("url")
        method = (args.get("method") or "GET").upper()
        if not is_web_url(url) or method not in ("GET", "POST", "DELETE"):
            self.reply_from_thread(req_id, False, "only http(s) GET/POST/DELETE requests are allowed")
            return
        headers = {"User-Agent": "MediaHub/0.1", **(args.get("headers") or {})}
        data = None
        if args.get("json") is not None:
            data = json.dumps(args["json"]).encode("utf-8")
            headers["Content-Type"] = "application/json"
        # Test mode: MEDIAHUB_TEST_OFFLINE=1 makes internet requests fail (your own server still works)
        if os.environ.get("MEDIAHUB_TEST_OFFLINE") and not is_local_url(url):
            self.reply_from_thread(req_id, False, "Network error: <urlopen error [Errno -3] Temporary failure in name resolution> (test offline)")
            return
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                body = resp.read().decode("utf-8", "replace")
                self.reply_from_thread(req_id, True, {"status": resp.status, "body": body})
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace")
            self.reply_from_thread(req_id, True, {"status": exc.code, "body": body})
        except Exception as exc:
            self.reply_from_thread(req_id, False, f"Network error: {exc}")

    # ---- persistence (~/.config/mediahub/state.json)
    def load_state(self):
        try:
            with open(STATE_FILE, encoding="utf-8") as f:
                return json.load(f)
        except FileNotFoundError:
            return None

    def save_state(self, state):
        os.makedirs(CONFIG_DIR, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=CONFIG_DIR, suffix=".tmp")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(state, f, indent=2)
        os.chmod(tmp, 0o600)  # holds your API keys
        os.replace(tmp, STATE_FILE)


if __name__ == "__main__":
    GLib.set_prgname("mediahub")
    MediaHub()
    Gtk.main()
