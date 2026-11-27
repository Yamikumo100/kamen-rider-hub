#!/usr/bin/env bash
# Adds Kamen Rider Hub to your app menu, pointing at this folder.
# Run it again if you move the folder.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/applications/mediahub.desktop"
mkdir -p "$(dirname "$DEST")"
# Install the logo as a themed icon (GNOME refreshes these reliably)
ICONS="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor"
install -Dm644 "$DIR/ui/logo.svg" "$ICONS/scalable/apps/mediahub.svg"
for size in 48 128 256; do
  mkdir -p "$ICONS/${size}x${size}/apps"
  python3 -c "import gi, sys; gi.require_version('GdkPixbuf', '2.0'); from gi.repository import GdkPixbuf as G; G.Pixbuf.new_from_file_at_size(sys.argv[1], int(sys.argv[3]), int(sys.argv[3])).savev(sys.argv[2], 'png', [], [])" \
    "$DIR/ui/logo.svg" "$ICONS/${size}x${size}/apps/mediahub.png" "$size"
done
touch "$ICONS"
gtk-update-icon-cache -f -t "$ICONS" >/dev/null 2>&1 || true
cat > "$DEST" <<EOF
[Desktop Entry]
Type=Application
Name=Kamen Rider Hub
Comment=Kamen Rider shows from your server, YouTube and your streaming services
Exec=python3 "$DIR/mediahub.py"
Icon=mediahub
Categories=AudioVideo;Video;Player;
StartupWMClass=mediahub
EOF
chmod +x "$DIR/mediahub.py"
update-desktop-database "$(dirname "$DEST")" >/dev/null 2>&1 || true
echo "Added Kamen Rider Hub to your app menu ($DEST)"
