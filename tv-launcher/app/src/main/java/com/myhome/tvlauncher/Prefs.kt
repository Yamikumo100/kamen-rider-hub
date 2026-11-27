package com.myhome.tvlauncher

import android.content.Context

/** Your launcher settings, saved on the TV. */
object Prefs {
    private const val FILE = "tvhome"
    private const val KEY_THEME = "theme"
    private const val KEY_SPLASH = "splash"

    private fun prefs(context: Context) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun themeIndex(context: Context): Int =
        prefs(context).getInt(KEY_THEME, 0).coerceIn(0, Themes.ALL.lastIndex)

    fun setThemeIndex(context: Context, index: Int) {
        prefs(context).edit().putInt(KEY_THEME, index).apply()
    }

    fun splashEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_SPLASH, true)

    fun setSplashEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_SPLASH, enabled).apply()
    }
}
