Kamen Rider Hub for Linux
=========================

Install:   open a terminal in this folder and run   ./install.sh
           It checks for the system parts it needs (GTK, WebKitGTK, video
           playback), offers to install any that are missing, then copies
           the app to ~/.local/share/kamen-rider-hub and adds it to your
           app menu. You can delete this folder afterwards.

Update:    download the new version and run ./install.sh again.
Remove:    ~/.local/share/kamen-rider-hub/install.sh --remove
           (your list and settings in ~/.config/mediahub are kept)

First start: Kamen Rider Hub asks for a free TMDB key (to search every
service) and, if you have one, your Jellyfin server.

TV and phone: tv_server.py (in the app folder) serves Kamen Rider Hub to
the Google TV launcher and the Android phone app. See the README on GitHub.

Works on Ubuntu / Zorin / Mint / Debian, Fedora, Arch and openSUSE.
