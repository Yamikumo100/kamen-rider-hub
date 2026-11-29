# Kamen Rider Hub

A self-hosted streaming hub, themed around tokusatsu (Kamen Rider, Super Sentai, Ultraman).
It runs on a Linux laptop and is used from the laptop, a phone and a Google TV:

| Part | Folder | What it is |
| --- | --- | --- |
| Desktop app (Linux) | `mediahub.py`, `ui/` | GTK/WebKit window with the web interface |
| Desktop app (Windows) | `mediahub_windows.py`, `windows/` | The same interface in an Edge WebView2 window |
| TV / phone server | `tv_server.py` | Serves the same interface on port 8097 to the TV and phone, behind an access key |
| Phone app | `android-phone/` | Android app that shows the hub over Wi-Fi or Tailscale ([how to build it](android-phone/README.md)) |
| TV launcher | `tv-launcher/` | Google TV home screen, plus remote-button remaps, a Sources menu and a Quick settings panel |
| Your videos | Jellyfin | See [SETUP-JELLYFIN.md](SETUP-JELLYFIN.md) |

What it does:

- **Unified search:** search once and see which of *your* services stream a title
  (Netflix, Disney+, HBO Max, Prime Video, Hulu, Apple TV+, YouTube, Twitch).
- **One watchlist:** *Watching*, *Want to watch* and *Finished*, shared across all services.
- **One-click launch:** the **Open** button takes you to that title on the right service.
- **Your own server:** connect Jellyfin and play your own movies and shows inside the app.

Commercial services (Netflix and the rest) don't allow other apps to play their
video, so for those Media Hub opens the service in your browser. Only Jellyfin
plays inside the app.

## Run it

Nothing to install. It uses Python, GTK and WebKit, which come with Zorin OS.

**Download:** get `KamenRiderHub-linux.tar.gz` from the
[Releases page](https://github.com/Yamikumo100/kamen-rider-hub/releases), unpack it and run
`./install.sh` in that folder. It checks for the system parts it needs (offering to install them),
copies the app to `~/.local/share/kamen-rider-hub` and adds it to your app menu.

**From the source code:**

```bash
python3 mediahub.py
```

To add it to your app menu:

```bash
bash install-desktop-entry.sh
```

## Windows

Download `KamenRiderHub-windows.zip` from the
[Releases page](https://github.com/Yamikumo100/kamen-rider-hub/releases), unzip it and open
`KamenRiderHub.exe` in the unzipped folder.

To run from the source code instead, install Python from python.org and double-click
`windows/run-from-source.bat`.

**Building on your own PC** (also includes the show posters that aren't on GitHub):
with SSH into the PC set up, run on the laptop

```bash
WINPC=user@pc-address bash windows/build-on-pc.sh
```

It sends the code and artwork, builds with PyInstaller on the PC, installs to
`%LOCALAPPDATA%\Programs\KamenRiderHub` with Start menu and desktop shortcuts, and opens it.

**Linked to the laptop:** put a `link.json` in `%APPDATA%\KamenRiderHub` and the Windows
app uses the laptop's list, settings and API keys (through `tv_server.py`, like the phone and TV),
so there's nothing to set up:

```json
{ "servers": ["http://192.168.1.101:8097", "http://100.x.y.z:8097"], "token": "<contents of ~/.config/mediahub/tv-token>" }
```

Addresses are tried in order. When the laptop is off it uses its last copy and sends any changes later.
Without `link.json` it keeps its own list (Settings → Data & privacy → Export / Import to copy one over).

## Game controllers

Xbox, PlayStation, Switch Pro, 8BitDo and other controllers work on every version:
Linux, Windows, the phone app and the TV. Press any button and a highlight appears,
like on the TV. Moving the mouse hides it again.

| Button | Does |
| --- | --- |
| D-pad / left stick | Move the highlight |
| A | Select (in the player: play / pause) |
| B / View | Back |
| X | A card's ↺ / ✕ buttons |
| Y | Search |
| LB / RB | Previous / next page |
| LT / RT | Scroll (in the player: skip back / ahead) |
| Menu / Start | Jump to the menu (in the player: play / pause) |
| Right stick | Scroll |

## First-time setup

1. **TMDB key (free):** make an account at themoviedb.org, then go to
   Settings → API and copy the **API Read Access Token**. Paste it into
   Media Hub → Settings.
2. **Your country:** set the 2-letter code (US, GB, CA…). What's available differs by country.
3. **My services:** untick services you don't subscribe to.
4. **Jellyfin (optional):** see [SETUP-JELLYFIN.md](SETUP-JELLYFIN.md).

Your list and settings are saved to `~/.config/mediahub/state.json`. Only your
user account can read that file.

## Phone and TV apps

Both Android apps need to know where the laptop is and its access key. Neither is in
git. Copy [local.properties.example](local.properties.example) to
`android-phone/local.properties` and `tv-launcher/local.properties` and fill them in.
The key is created by `tv_server.py` the first time it runs, in `~/.config/mediahub/tv-token`.

Build and install the phone app: see [android-phone/README.md](android-phone/README.md).

Build and install the TV launcher with `bash tv-launcher/update-tv.sh`
(set `TV=ip:port` for your TV's adb address). See [tv-launcher/README.md](tv-launcher/README.md).

The app's logo is included (`ui/logo.svg`, `ui/icon.ico` and the phone app's icons). Other official
artwork (show posters, console banners, the TV launcher's images) isn't. Add your own images at the same
paths: `ui/posters/` and `tv-launcher/app/src/main/res/drawable-nodpi/`.

## Files

| File | What it is |
| --- | --- |
| `mediahub.py` | The Linux desktop window and a small bridge for saving data, network requests and opening links |
| `mediahub_windows.py` | The Windows desktop window (pywebview) |
| `hub_core.py` | The bridge's commands, shared by the Linux and Windows apps |
| `ui/gamepad.js` | Game controller support |
| `.github/workflows/build.yml` | Builds the Windows and Linux downloads on GitHub |
| `linux/install.sh` | The Linux download's installer |
| `ui/` | The interface (`app.js`, `style.css`, `tv.js` for remote control, `history.js`, `youtube.js`, `player.js`) |
| `tv_server.py` | Serves the interface to the TV and phone |
| `youtube_feed.py` | Reads public YouTube channel feeds for the free episodes |
| `SETUP-JELLYFIN.md` | How to set up your own streaming server |
| `install-desktop-entry.sh` | Adds Media Hub to the app menu |

## Shortcuts

- `/` or `Ctrl+F` jumps to search.
- `Esc` closes the details window or the player.
- `Ctrl+Shift+I` opens developer tools for debugging.

Catalog data from TMDB. This product uses the TMDB API but is not endorsed or
certified by TMDB. Streaming availability is provided by JustWatch.
