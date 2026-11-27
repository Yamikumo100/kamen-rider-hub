package com.myhome.tvlauncher

import android.content.Context
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import kotlin.math.min

/**
 * One background look: a diagonal three-color gradient plus a soft glow in the top-right corner.
 * Keep the colors dark so the white text and logo stay readable.
 */
data class BackgroundTheme(
    val name: String,
    val start: Int,
    val center: Int,
    val end: Int,
    val glow: Int,
)

object Themes {
    /** Add, remove or edit entries here. Colors are 0xAARRGGBB. The first one is the default. */
    val ALL = listOf(
        BackgroundTheme("Midnight", 0xFF0B1020.toInt(), 0xFF141A33.toInt(), 0xFF2A1747.toInt(), 0x444F46E5),
        BackgroundTheme("Ocean", 0xFF06141F.toInt(), 0xFF0B2A40.toInt(), 0xFF0E4A5A.toInt(), 0x4438BDF8),
        BackgroundTheme("Forest", 0xFF08140F.toInt(), 0xFF0F2A1D.toInt(), 0xFF1B4332.toInt(), 0x4434D399),
        BackgroundTheme("Sunset", 0xFF1A0B14.toInt(), 0xFF3B1230.toInt(), 0xFF6B2438.toInt(), 0x44FB923C),
        BackgroundTheme("Plum", 0xFF120A1F.toInt(), 0xFF241338.toInt(), 0xFF3F1D5C.toInt(), 0x44A855F7),
        BackgroundTheme("Crimson", 0xFF150608.toInt(), 0xFF2B0D12.toInt(), 0xFF4A141C.toInt(), 0x44EF4444),
        BackgroundTheme("Graphite", 0xFF0E0F12.toInt(), 0xFF1A1C21.toInt(), 0xFF262A31.toInt(), 0x33FFFFFF),
        BackgroundTheme("Black", 0xFF000000.toInt(), 0xFF000000.toInt(), 0xFF000000.toInt(), 0x00000000),
    )

    /** The background you picked, sized for the full screen. */
    fun background(context: Context): Drawable {
        val metrics = context.resources.displayMetrics
        val base = min(metrics.widthPixels, metrics.heightPixels)
        return build(ALL[Prefs.themeIndex(context)], base, outlined = false, cornerPx = 0f)
    }

    /** A small version for the picker, with a thin outline so it stands out on its own color. */
    fun preview(context: Context, theme: BackgroundTheme, heightPx: Int): Drawable {
        val density = context.resources.displayMetrics.density
        return build(theme, heightPx, outlined = true, cornerPx = 12f * density)
    }

    private fun build(theme: BackgroundTheme, basePx: Int, outlined: Boolean, cornerPx: Float): Drawable {
        val gradient = GradientDrawable(
            GradientDrawable.Orientation.TL_BR,
            intArrayOf(theme.start, theme.center, theme.end),
        )
        gradient.setCornerRadius(cornerPx)
        if (outlined) gradient.setStroke(3, 0x40FFFFFF)

        val glow = GradientDrawable()
        glow.setGradientType(GradientDrawable.RADIAL_GRADIENT)
        glow.setGradientCenter(0.85f, 0.05f)
        glow.setGradientRadius(basePx * 0.7f)
        glow.setColors(intArrayOf(theme.glow, 0x00000000))

        return LayerDrawable(arrayOf<Drawable>(gradient, glow))
    }
}
