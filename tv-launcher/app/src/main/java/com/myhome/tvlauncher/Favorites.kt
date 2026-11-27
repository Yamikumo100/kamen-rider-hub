package com.myhome.tvlauncher

data class Favorite(
    val label: String,
    /** Package names to try, in order. The first one that's installed wins. */
    val packages: List<String>,
    /** Color behind the icon if the app has no wide banner. */
    val accent: Int,
)

/**
 * The apps shown in the big top row, in order.
 * Add, remove or reorder entries here, then rebuild.
 * To find a package name: adb shell pm list packages | grep -i <name>
 */
object Favorites {
    val APPS = listOf(
        Favorite("YouTube", listOf("com.google.android.youtube.tv"), 0xFFCC0000.toInt()),
        Favorite("HBO Max", listOf("com.wbd.stream"), 0xFF5822B4.toInt()),
        Favorite("Disney+", listOf("com.disney.disneyplus"), 0xFF113CCF.toInt()),
        Favorite("Tubi", listOf("com.tubitv"), 0xFFFA382F.toInt()),
        Favorite("Crunchyroll", listOf("com.crunchyroll.crunchyroid"), 0xFFF47521.toInt()),
    )
}

/**
 * A custom name and icon for one HDMI input.
 * If [banner] is set, that image fills the whole tile instead of the small icon, and the name
 * isn't printed over it (the image is expected to say it already).
 */
data class InputStyle(val name: String, val icon: Int, val banner: Int? = null)

/**
 * Custom names and icons for your HDMI inputs, by port number.
 * The number is the one in the TV's own name for the port (HDMI 1, HDMI 2, ...).
 * Ports you don't list here keep the TV's name and a plain HDMI icon.
 *
 * Available icons: R.drawable.ic_pc, ic_console, ic_disc_player, ic_hdmi
 */
object InputOverrides {
    val BY_PORT = mapOf(
        1 to InputStyle("PC", R.drawable.ic_pc),
        2 to InputStyle("Nintendo Switch 2", R.drawable.ic_console, banner = R.drawable.banner_switch2),
        3 to InputStyle("4K Blu-ray", R.drawable.ic_disc_player),
    )
}
