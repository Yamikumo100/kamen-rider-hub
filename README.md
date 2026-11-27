# Kamen Rider Hub

A self-hosted streaming hub, themed around tokusatsu (Kamen Rider, Super Sentai, Ultraman).
It runs on a Linux laptop and is used from the laptop, a phone and a Google TV:

| Part | Folder | What it is |
| --- | --- | --- |
| Desktop app | `mediahub.py`, `ui/` | GTK/WebKit window with the web interface |
| TV / phone server | `tv_server.py` | Serves the same interface on port 8097 to the TV and phone, behind an access key |
| Phone app | `android-phone/` | Android app that shows the hub over Wi-Fi or Tailscale |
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

```bash
python3 mediahub.py
```

To add it to your app menu:

```bash
bash install-desktop-entry.sh
```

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

Build and install the TV launcher with `bash tv-launcher/update-tv.sh`
(set `TV=ip:port` for your TV's adb address). See [tv-launcher/README.md](tv-launcher/README.md).

Official artwork (show posters, the series emblem, console banners) isn't included in
this repository. Add your own images at the same paths: `ui/posters/`, `ui/logo.svg`,
`android-phone/app/src/main/assets/logo.svg`, the phone app icons (`android-phone/app/src/main/res/mipmap-*/`) and `tv-launcher/app/src/main/res/drawable-nodpi/`.

## Files

| File | What it is |
| --- | --- |
| `mediahub.py` | The desktop window and a small bridge for saving data, network requests and opening links |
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
