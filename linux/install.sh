#!/usr/bin/env bash
# Kamen Rider Hub for Linux: installs it for you (no admin needed, except for missing system parts).
#   ./install.sh            install or update, and add it to your app menu
#   ./install.sh --remove   take it off again (your list and settings in ~/.config/mediahub are kept)
set -euo pipefail
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
APP="$DATA/kamen-rider-hub"
ICONS="$DATA/icons/hicolor"
ENTRY="$DATA/applications/mediahub.desktop"

if [ "${1:-}" = "--remove" ]; then
  rm -rf "$APP" "$ENTRY" "$ICONS/scalable/apps/mediahub.svg" "$ICONS"/*/apps/mediahub.png
  update-desktop-database "$DATA/applications" >/dev/null 2>&1 || true
  echo "Kamen Rider Hub removed. (Your list and settings are still in ~/.config/mediahub.)"
  exit 0
fi

# ---- the system parts it needs: Python with GTK and WebKitGTK, and GStreamer to play videos
have_webkit() { python3 -c "import gi; gi.require_version('Gtk','3.0'); gi.require_version('WebKit2','4.1'); from gi.repository import Gtk, WebKit2" >/dev/null 2>&1; }
have_video() { command -v gst-inspect-1.0 >/dev/null 2>&1 && gst-inspect-1.0 avdec_h264 >/dev/null 2>&1; }
if command -v apt-get >/dev/null; then
  NEED="python3-gi gir1.2-gtk-3.0 gir1.2-webkit2-4.1 gstreamer1.0-plugins-good gstreamer1.0-libav gstreamer1.0-tools"
  INSTALL="sudo apt-get install -y $NEED"
elif command -v dnf >/dev/null; then
  INSTALL="sudo dnf install -y python3-gobject gtk3 webkit2gtk4.1 gstreamer1-plugins-good gstreamer1-plugin-libav gstreamer1"
elif command -v pacman >/dev/null; then
  INSTALL="sudo pacman -S --needed python-gobject gtk3 webkit2gtk-4.1 gst-plugins-good gst-libav"
elif command -v zypper >/dev/null; then
  INSTALL="sudo zypper install -y python3-gobject typelib-1_0-WebKit2-4_1 gstreamer-plugins-good gstreamer-plugins-libav"
else
  INSTALL=""
fi
if ! have_webkit || ! have_video; then
  echo "Kamen Rider Hub needs a few system parts first (GTK, WebKitGTK and video playback)."
  if [ -n "$INSTALL" ]; then
    echo "This will run:  $INSTALL"
    read -r -p "Install them now? [Y/n] " ok
    case "${ok:-y}" in [Yy]*) $INSTALL ;; *) echo "Run that yourself, then run ./install.sh again."; exit 1 ;; esac
  else
    echo "Install with your package manager: Python GObject (PyGObject), WebKitGTK 4.1, GStreamer good + libav plugins."
    exit 1
  fi
  have_webkit || { echo "WebKitGTK still isn't available to Python; see the README."; exit 1; }
fi

# ---- copy the app (so this download folder can be deleted afterwards)
if [ "$SRC" != "$APP" ]; then
  mkdir -p "$APP"
  rm -rf "$APP/ui"
  cp -r "$SRC/." "$APP/"
fi
chmod +x "$APP/mediahub.py" "$APP/install.sh"

# ---- app menu entry and icon
install -Dm644 "$APP/ui/logo.svg" "$ICONS/scalable/apps/mediahub.svg"
for size in 48 128 256; do
  mkdir -p "$ICONS/${size}x${size}/apps"
  python3 -c "import gi, sys; gi.require_version('GdkPixbuf', '2.0'); from gi.repository import GdkPixbuf as G; G.Pixbuf.new_from_file_at_size(sys.argv[1], int(sys.argv[3]), int(sys.argv[3])).savev(sys.argv[2], 'png', [], [])" \
    "$APP/ui/logo.svg" "$ICONS/${size}x${size}/apps/mediahub.png" "$size" || true
done
touch "$ICONS"; gtk-update-icon-cache -f -t "$ICONS" >/dev/null 2>&1 || true
mkdir -p "$(dirname "$ENTRY")"
cat > "$ENTRY" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Kamen Rider Hub
Comment=Kamen Rider shows from your server, YouTube and your streaming services
Exec=python3 "$APP/mediahub.py"
Icon=mediahub
Categories=AudioVideo;Video;Player;
StartupWMClass=mediahub
DESKTOP
update-desktop-database "$(dirname "$ENTRY")" >/dev/null 2>&1 || true
echo
echo "Kamen Rider Hub is installed. Open it from your app menu, or run:"
echo "  python3 \"$APP/mediahub.py\""
