#!/usr/bin/env bash
# Builds and installs the Windows version ON your Windows PC, from this computer, over SSH.
# Unlike the GitHub build, it includes the artwork that isn't on GitHub (the logo as the
# .exe's icon, show posters), straight from this folder.
#
#   WINPC=user@pc-address bash windows/build-on-pc.sh
#
# Needs: SSH into the PC with a key (OpenSSH Server on the PC), and Python's "py" launcher there.
set -euo pipefail
: "${WINPC:?set WINPC=user@address of the Windows PC}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
cd "$ROOT"
# Everything git tracks (as it is now, saved or not), plus the artwork kept out of git
{ git ls-files; ls ui/logo.svg ui/icon.ico 2>/dev/null; ls ui/posters/* 2>/dev/null; } | sort -u > "$TMP/files"
python3 -I -c "
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as z:
    for f in open(sys.argv[2]).read().split():
        z.write(f)
" "$TMP/krhub-src.zip" "$TMP/files"
echo "==> Sending $(wc -l < "$TMP/files") files to $WINPC"
scp -q -o BatchMode=yes "$TMP/krhub-src.zip" "$WINPC:Downloads/krhub-src.zip"
scp -q -o BatchMode=yes windows/build-on-pc.ps1 "$WINPC:krhub-build.ps1"
echo "==> Building and installing on the PC"
ssh -o BatchMode=yes "$WINPC" 'powershell -NoProfile -ExecutionPolicy Bypass -File krhub-build.ps1'
ssh -o BatchMode=yes "$WINPC" 'del krhub-build.ps1'
