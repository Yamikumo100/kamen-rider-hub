# TV Home: custom launcher for your Philips Google TV

An Apple TV-style home screen:

- Big top row with **Disney+, HBO Max, YouTube, Tubi, Crunchyroll**
- A row of your **HDMI inputs** (detected automatically from the TV)
- Clock and date, plus buttons for **All apps** and **Settings** (background color, splash screen on/off, and a link to the TV's own settings)
- Focused tiles grow and lift, like tvOS

It's a normal Android TV app. It doesn't modify the system, and uninstalling it puts you back on the stock home screen.

> This project was written without being compiled (no Android SDK was available where it was written). If Android Studio shows an error on first build, paste it back and it'll be a quick fix.

## 1. Build the APK (on your laptop)

1. Install **Android Studio** (https://developer.android.com/studio).
2. **File > Open** and pick this `TvLauncher` folder. Let Gradle sync finish (first time downloads a few hundred MB).
3. If Studio offers to **upgrade the Android Gradle Plugin / Gradle**, accept.
4. **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
5. The APK lands at `app/build/outputs/apk/debug/app-debug.apk`.

## 2. Install and test it (safe)

With your ADB connection to the TV working (`adb devices` shows it as `device`):

```
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.myhome.tvlauncher/.MainActivity
```

The launcher opens on the TV. Check that:

- Your five apps show up (any that aren't installed are skipped)
- Your HDMI inputs show up in the Inputs row, and selecting one switches to it
- The D-pad moves smoothly and **Back** does nothing on the home screen
- The grid button opens All Apps, and the gear opens Settings

## 3. Make the Home button open it (Google TV)

Google TV sends the Home button to Google's own launcher no matter which app is the default, so this takes two parts: set the default home, then turn on a small helper that catches the Home key.

**Do not disable Google's launcher** (`com.google.android.apps.tv.launcherx`). On a Philips Google TV that left a black screen after a reboot.

1. Make sure Google's launcher is still on. This should print nothing:
   ```
   adb shell pm list packages -d | grep launcherx
   ```
   If it prints a line, run `adb shell pm enable com.google.android.apps.tv.launcherx`.

2. Set the default home:
   ```
   adb shell cmd package set-home-activity --user 0 com.myhome.tvlauncher/.MainActivity
   ```

3. Check that it took. The last line of the output should mention `com.myhome.tvlauncher/.MainActivity`:
   ```
   adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME
   ```

4. Turn on the Home-button helper. First see whether another accessibility service is already set:
   ```
   adb shell settings get secure enabled_accessibility_services
   ```
   If it prints `null`, run:
   ```
   adb shell settings put secure enabled_accessibility_services com.myhome.tvlauncher/.HomeKeyService
   adb shell settings put secure accessibility_enabled 1
   ```
   If it prints something else, keep it and add ours after a colon, like `existing.service/.Name:com.myhome.tvlauncher/.HomeKeyService`.

5. Optional, lets the launcher start on its own: `adb shell cmd appops set com.myhome.tvlauncher AUTO_START allow`

6. Press **Home** on the remote, both from inside an app and from the launcher itself.

A Google TV software update can undo this. If Home goes back to Google's screen, repeat step 4.

## 4. Undo everything

```
adb shell settings put secure enabled_accessibility_services ''
adb uninstall com.myhome.tvlauncher
```

(Use the first line only if no other accessibility service was set before.) The TV goes back to Google's home screen.

## Customize it

| What | Where |
| --- | --- |
| Which apps are in the big row, and their order | `Favorites.kt` |
| Names and icons of your HDMI inputs (`InputOverrides`) | `Favorites.kt` |
| Background color presets (names, colors) | `Themes.kt` |
| The top-left logo (size: `layout_height` of `@+id/logo`) | `res/drawable-nodpi/logo.png`, `res/layout/activity_main.xml` |
| Background colors | `res/values/colors.xml` |
| Tile sizes and corner roundness | `res/values/dimens.xml` |
| Focus zoom amount | `FOCUS_SCALE` in `TileAdapter.kt` |
| Columns in the All Apps grid | `SPAN_COUNT` in `AllAppsActivity.kt` |

To add an app, find its package name with `adb shell pm list packages | grep -i <name>` and add a line to `Favorites.kt`.

## Notes

- **HDMI inputs** appear only if the TV exposes them to apps. If the Inputs row is empty, tell me and we'll switch to a different method.
- Apps with a wide banner image show it; the rest get their icon on a colored tile.
- This is a debug build signed with a debug key. That's fine for your own TV.
