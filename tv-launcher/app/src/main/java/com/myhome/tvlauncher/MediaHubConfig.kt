package com.myhome.tvlauncher

/**
 * Where Kamen Rider Hub runs (your laptop) and the key that lets this TV use it.
 *
 * The laptop serves Kamen Rider Hub with tv_server.py (user service "mediahub-tv", port 8097).
 * The addresses and key come from local.properties (kept out of git), see app/build.gradle.kts:
 * mediahub.addresses (tried in order) and mediahub.token, which must match
 * ~/.config/mediahub/tv-token on the laptop. If the laptop's address changes, update it there and rebuild.
 */
object MediaHubConfig {
    const val PORT = 8097
    val ADDRESSES = BuildConfig.MEDIAHUB_ADDRESSES.split(",").map { it.trim() }.filter { it.isNotEmpty() }
    val TOKEN = BuildConfig.MEDIAHUB_TOKEN

    /** Streaming services Kamen Rider Hub can open, by its service id -> TV app package names to try. */
    val SERVICE_APPS = mapOf(
        "netflix" to listOf("com.netflix.ninja"),
        "disney" to listOf("com.disney.disneyplus"),
        "max" to listOf("com.wbd.stream", "com.hbo.hbonow"),
        "prime" to listOf("com.amazon.amazonvideo.livingroom"),
        "hulu" to listOf("com.hulu.livingroomplus"),
        "appletv" to listOf("com.apple.atve.androidtv.appletv"),
        "youtube" to listOf("com.google.android.youtube.tv"),
        "twitch" to listOf("tv.twitch.android.viewer", "tv.twitch.android.app"),
    )
}
