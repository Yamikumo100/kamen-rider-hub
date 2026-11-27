package com.myhome.tvlauncher

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.provider.Settings
import android.util.Log
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent

/**
 * Remote buttons, seen before the TV handles them:
 *  - the Discovery+ button opens Kamen Rider Hub (the TV would otherwise open Discovery+,
 *    or the Play Store page for it when it isn't installed)
 *  - the Sources button opens our own Sources menu (SourcesActivity); the TV's own one does nothing
 *    on this set (it hands the press to a Realtek app that isn't installed)
 *  - the Settings button opens the TV's Settings; the TV's own one opens Google TV's quick panel,
 *    which is part of the Google TV home screen that this launcher replaces, so it did nothing
 *  - the profile button (the person icon) opens our Quick settings panel (QuickSettingsActivity)
 *  - the Home button is left alone (set [OPEN_TV_HOME_ON_HOME] to send it to TV Home instead)
 *
 * It only looks at those keys. It reads no screen content and sends nothing anywhere.
 * Key presses are noted in the system log as "KRHubKeys" (key codes only), which is how the
 * Discovery+ button's code was found. To turn it off: TV Settings → Accessibility, or
 *   adb shell settings put secure enabled_accessibility_services ''
 */
class HomeKeyService : AccessibilityService() {

    companion object {
        const val TAG = "KRHubKeys"
        const val OPEN_TV_HOME_ON_HOME = false
        // The Discovery+ button on the Philips remote (RC 860GA)
        val HUB_KEYS = setOf(KeyEvent.KEYCODE_BUTTON_13)   // key 200
        // The Sources button
        val SOURCES_KEYS = setOf(KeyEvent.KEYCODE_TV_INPUT)  // key 178
        // The Settings (gear) button
        val SETTINGS_KEYS = setOf(KeyEvent.KEYCODE_SETTINGS) // key 176
        // The profile (person) button
        val QUICK_SETTINGS_KEYS = setOf(KeyEvent.KEYCODE_PROFILE_SWITCH)   // key 288
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {}

    override fun onInterrupt() {}

    override fun onKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0)
            Log.i(TAG, "key ${event.keyCode} (${KeyEvent.keyCodeToString(event.keyCode)}) scan ${event.scanCode}")
        val target = when {
            event.keyCode in HUB_KEYS -> Intent(this, MediaHubActivity::class.java)
            event.keyCode in SOURCES_KEYS -> Intent(this, SourcesActivity::class.java)
            event.keyCode in SETTINGS_KEYS -> Intent(Settings.ACTION_SETTINGS)
            event.keyCode in QUICK_SETTINGS_KEYS -> Intent(this, QuickSettingsActivity::class.java)
            OPEN_TV_HOME_ON_HOME && event.keyCode == KeyEvent.KEYCODE_HOME -> Intent(this, MainActivity::class.java)
            else -> return false
        }
        // Act when the button is released. Swallow both the press and the release so the TV never
        // sees the key, but only if we really managed to open ours.
        if (event.action == KeyEvent.ACTION_UP) return open(target)
        return lastOpenWorked
    }

    private var lastOpenWorked = true

    private fun open(target: Intent): Boolean {
        lastOpenWorked = try {
            startActivity(target.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
            true
        } catch (e: Exception) {
            false          // (if ours can't open, let the TV handle the key normally)
        }
        return lastOpenWorked
    }
}
