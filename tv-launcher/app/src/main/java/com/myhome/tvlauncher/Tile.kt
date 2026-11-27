package com.myhome.tvlauncher

import android.graphics.drawable.Drawable

enum class TileKind { APP, INPUT, GRID }

/**
 * One focusable tile on the home screen.
 *
 * @param key      stable id, used to skip needless redraws
 * @param image    app banner, app icon, or an input icon
 * @param isBanner true when [image] is a wide banner that should fill the tile
 * @param accent   background color behind icons (apps that have no banner)
 */
data class Tile(
    val key: String,
    val label: String,
    val kind: TileKind,
    val image: Drawable?,
    val isBanner: Boolean,
    val accent: Int,
    val onClick: () -> Unit,
    /** Set to false when the image already shows the name (like a logo). */
    val showLabel: Boolean = true,
)
