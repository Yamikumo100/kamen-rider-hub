package com.myhome.tvlauncher

import android.view.InputDevice
import android.view.KeyEvent

/**
 * Game controller buttons (Xbox, PlayStation, Switch Pro, 8BitDo...) for Kamen Rider Hub.
 * The page's gamepad.js does the work: we just tell it which button, mhPad('a').
 * (Android web views don't let pages read controllers themselves.)
 * Only keys that really come from a controller: the TV remote's keys are left alone.
 */
object GamepadKeys {
    private val NAMES = mapOf(
        KeyEvent.KEYCODE_BUTTON_A to "a", KeyEvent.KEYCODE_BUTTON_B to "b",
        KeyEvent.KEYCODE_BUTTON_X to "x", KeyEvent.KEYCODE_BUTTON_Y to "y",
        KeyEvent.KEYCODE_BUTTON_L1 to "lb", KeyEvent.KEYCODE_BUTTON_R1 to "rb",
        KeyEvent.KEYCODE_BUTTON_L2 to "lt", KeyEvent.KEYCODE_BUTTON_R2 to "rt",
        KeyEvent.KEYCODE_BUTTON_START to "start", KeyEvent.KEYCODE_BUTTON_SELECT to "select",
        KeyEvent.KEYCODE_DPAD_UP to "up", KeyEvent.KEYCODE_DPAD_DOWN to "down",
        KeyEvent.KEYCODE_DPAD_LEFT to "left", KeyEvent.KEYCODE_DPAD_RIGHT to "right",
        KeyEvent.KEYCODE_DPAD_CENTER to "a",
    )
    private val REPEATS = setOf("up", "down", "left", "right", "lt", "rt")

    /** The button's name if [e] is a controller button, else null (handle the key as usual). */
    fun name(e: KeyEvent): String? {
        val fromPad = e.isFromSource(InputDevice.SOURCE_GAMEPAD) || e.isFromSource(InputDevice.SOURCE_JOYSTICK)
        return if (fromPad) NAMES[e.keyCode] else null
    }

    /** Should this press be sent? (Held direction buttons repeat, the others fire once.) */
    fun fires(e: KeyEvent, name: String) =
        e.action == KeyEvent.ACTION_DOWN && (e.repeatCount == 0 || name in REPEATS)
}
