# Kamen Rider Hub for Android phones

Kamen Rider Hub on your phone, at home and away. It's the same app as on the laptop and the TV, with a layout made for phones:

- **Shared everything**: your list, watch progress, settings and Jellyfin server come from your laptop, so a show you pause on the TV picks up where you left off on the phone.
- **At home** it connects over your Wi-Fi. **Away** it connects through [Tailscale](https://tailscale.com).
- **Plays your own library** from Jellyfin, plus the free episodes Toei streams on YouTube.
- **Opens your streaming services** (Netflix, Disney+, YouTube and so on) in their own phone apps, or in the browser if the app isn't installed.
- **Game controllers** work too. Press any button and a highlight appears that you can move around, like on the TV.
- A phone layout: a menu bar along the bottom, rows you swipe sideways, and full-screen show pages.
- In the player, tap to show or hide the controls, and double-tap the left or right side to skip back or ahead. Videos play full screen with the status bar hidden, and the screen stays on while one is playing.
- **Back** steps back inside Kamen Rider Hub (the player, details, pages) before it leaves the app.

The phone app is a small shell. The pages themselves come from `tv_server.py` on your laptop, so updates to the app's look and features reach the phone without reinstalling it.

## What you need

- A Linux laptop running Kamen Rider Hub's server, `tv_server.py` (see below)
- An Android phone with Android 8.0 or newer
- To build the app: [Android Studio](https://developer.android.com/studio) (or the Android SDK and JDK 17+ for the command line)
- For use away from home: Tailscale installed and signed in on both the laptop and the phone

## 1. Start the server on the laptop

The phone app gets everything from `tv_server.py` (port 8097). Start it from the repository folder:

```bash
python3 tv_server.py
```

To have it start by itself each time you log in, save this as `~/.config/systemd/user/mediahub-tv.service` (change the path to where your copy is):

```ini
[Unit]
Description=Kamen Rider Hub server for the TV and phone
After=network-online.target

[Service]
ExecStart=/usr/bin/python3 -I %h/Documents/MediaHub/tv_server.py
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
```

Then turn it on:

```bash
systemctl --user enable --now mediahub-tv.service
```

The first time the server runs, it creates an access key in `~/.config/mediahub/tv-token`. Every request has to include this key, so only your own devices can use the server.

## 2. Tell the app where the laptop is

The laptop's addresses and the access key are kept out of git. Copy [`local.properties.example`](../local.properties.example) to `android-phone/local.properties` and fill it in:

```properties
sdk.dir=/home/YOU/Android/Sdk
mediahub.addresses=192.168.1.101,100.x.y.z
mediahub.token=PASTE_THE_KEY_HERE
```

- **`mediahub.addresses`**: where the phone can reach the laptop, separated by commas. Use the laptop's address on your Wi-Fi (`hostname -I`), plus its Tailscale address (`tailscale ip -4`) if you want to use it away from home. The app tries all of them at once and uses the first one that answers.
- **`mediahub.token`**: the contents of `~/.config/mediahub/tv-token` on the laptop.
- **`sdk.dir`**: Android Studio fills this in by itself. You only need it for command-line builds.

These values are built into the app. **Don't share the APK you build**: anyone who has it can reach your server.

## 3. Build the APK

**With Android Studio:** choose **File > Open**, pick the `android-phone` folder and wait for Gradle to finish syncing. The first sync downloads a few hundred MB. Then choose **Build > Build Bundle(s) / APK(s) > Build APK(s)**.

**From the command line** (with the Android SDK and Gradle 8.7):

```bash
cd android-phone
gradle assembleDebug
```

Either way, the APK ends up at `app/build/outputs/apk/debug/app-debug.apk`.

## 4. Install it on your phone

Pick one:

- **USB cable:** turn on USB debugging on the phone (Settings > About phone, tap *Build number* seven times, then Settings > System > Developer options), plug it in and run:
  ```bash
  adb install -r app/build/outputs/apk/debug/app-debug.apk
  ```
- **Copy the file over:** send the APK to your phone (for example over USB file transfer or Quick Share) and open it. Android will ask you to allow installing apps from that source the first time.

To update the app later, build again and install over the top. Your list and settings live on the laptop, so nothing is lost.

## Using it

Open **Kamen Rider Hub** from your apps. It shows "Connecting to your laptop…" for a moment, then Home.

If it says **"Can't reach Kamen Rider Hub"**:

- Make sure the laptop is on and awake and `tv_server.py` is running (`systemctl --user status mediahub-tv`).
- At home, make sure the phone is on the same Wi-Fi as the laptop.
- Away from home, make sure Tailscale is turned on on the phone.
- Check that the key in `local.properties` matches `~/.config/mediahub/tv-token` on the laptop. With the wrong key, the server doesn't answer the phone either. If you change it, build and install again.
- Then tap **Try again**.

## How it's put together

| File | What it does |
| --- | --- |
| `app/src/main/java/com/myhome/krhub/MainActivity.kt` | The app: finds the laptop, shows the page in a WebView, handles Back, full screen and keeping the screen on |
| `app/src/main/java/com/myhome/krhub/GamepadKeys.kt` | Turns game controller buttons into Kamen Rider Hub actions |
| `app/src/main/assets/logo.svg` | The logo on the "Connecting…" screen |
| `app/build.gradle.kts` | Build settings; reads `local.properties` into the app |
| [`../ui/phone.js`](../ui/phone.js) | The phone layout on the web side (bottom menu, player controls) |

The page talks to the app through a small `MediaHubPhone` object:

- `openService(id, url, title)` opens a streaming service in its own app;
- `setPlaying(on)` keeps the screen on during a video;
- `setFullscreen(on)` hides the system bars;
- `retry()` reconnects.
