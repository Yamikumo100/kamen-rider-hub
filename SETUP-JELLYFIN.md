# Your own streaming service with Jellyfin

Jellyfin is a free, open-source media server. You put your movies and shows in
a folder, and Jellyfin streams them to Media Hub, a web browser, your phone
(Jellyfin app on Android/iOS) and most smart TVs. It's like your own Netflix.

Your system (Zorin OS 18, based on Ubuntu 24.04 "noble") is supported by
Jellyfin's official installer.

## 1. Install the server

Open a terminal and run:

```bash
curl -fsSL https://repo.jellyfin.org/install-debuntu.sh | sudo bash
```

This adds Jellyfin's official package repository and installs the server.
It starts automatically, now and every time the computer boots.

Check that it's running:

```bash
systemctl status jellyfin --no-pager
```

## 2. Put your media in folders

Jellyfin likes one folder per type, named clearly:

```
~/Media/Movies/Inception (2010)/Inception (2010).mkv
~/Media/Shows/Severance/Season 01/Severance S01E01.mkv
```

Jellyfin runs as its own `jellyfin` user, so let it read your media folder:

```bash
mkdir -p ~/Media/Movies ~/Media/Shows
sudo setfacl -R -m u:jellyfin:rx ~/Media
sudo setfacl -m u:jellyfin:x ~
```

(Only rip or download media you have the right to use.)

## 3. First-time setup in the browser

1. Open <http://localhost:8096>
2. Create your admin user (pick your own password, and keep it somewhere safe).
3. Add libraries: **Movies** pointing to `~/Media/Movies` and **Shows**
   pointing to `~/Media/Shows` (the full path is `/home/<you>/Media/...`).
4. Finish the wizard and let it scan.

## 4. Connect Media Hub

1. In Jellyfin web: **Dashboard → API Keys → +**, name it "Media Hub", and copy the key.
2. In Media Hub: **Settings → Jellyfin**. Enter `http://localhost:8096` and
   paste the key. Click **Test connection**, then **Save settings**.

Your server now shows up on Home and in search. Click any item to play it inside Media Hub.

## Watching on other devices

- **Same Wi-Fi:** find this computer's address with `hostname -I` and open
  `http://<that-address>:8096` on the other device, or install the Jellyfin
  app and enter that address.
- **Away from home:** the safest option is a private network such as
  Tailscale (free for personal use), rather than opening ports on your router.

## Optional: hardware-accelerated transcoding

If videos stutter when converting, go to **Dashboard → Playback → Transcoding**
and turn on hardware acceleration (VA-API for Intel/AMD graphics, NVENC for NVIDIA).
