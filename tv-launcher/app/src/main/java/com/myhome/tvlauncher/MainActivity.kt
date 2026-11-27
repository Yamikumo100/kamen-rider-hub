package com.myhome.tvlauncher

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.tv.TvContract
import android.media.tv.TvInputInfo
import android.media.tv.TvInputManager
import android.os.Bundle
import android.view.View
import android.widget.Toast
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

class MainActivity : Activity() {

    private lateinit var rowApps: RecyclerView
    private lateinit var rowInputs: RecyclerView
    private lateinit var labelInputs: View

    private val appsAdapter = TileAdapter()
    private val inputsAdapter = TileAdapter()

    private var appKeys: List<String> = emptyList()
    private var inputKeys: List<String> = emptyList()
    private var didInitialFocus = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setBackgroundDrawable(Themes.background(this))
        setContentView(R.layout.activity_main)

        rowApps = findViewById(R.id.row_apps)
        rowInputs = findViewById(R.id.row_inputs)
        labelInputs = findViewById(R.id.label_inputs)

        rowApps.layoutManager = LinearLayoutManager(this, RecyclerView.HORIZONTAL, false)
        rowApps.adapter = appsAdapter
        rowInputs.layoutManager = LinearLayoutManager(this, RecyclerView.HORIZONTAL, false)
        rowInputs.adapter = inputsAdapter

        findViewById<View>(R.id.btn_all_apps).setOnClickListener {
            startActivity(Intent(this, AllAppsActivity::class.java))
        }
        findViewById<View>(R.id.btn_settings).setOnClickListener {
            startActivity(Intent(this, SettingsActivity::class.java))
        }

        playSplash()
    }

    /** Logo fades in, holds for a moment, then the whole splash fades away to the home screen. */
    private fun playSplash() {
        val splash = findViewById<View>(R.id.splash)
        if (!Prefs.splashEnabled(this)) {
            splash.visibility = View.GONE
            return
        }
        splash.background = Themes.background(this)
        val logo = findViewById<View>(R.id.splash_logo)
        logo.scaleX = 0.92f
        logo.scaleY = 0.92f
        logo.animate()
            .alpha(1f)
            .scaleX(1f)
            .scaleY(1f)
            .setDuration(500)
            .withEndAction {
                splash.animate()
                    .alpha(0f)
                    .setStartDelay(600)
                    .setDuration(400)
                    .withEndAction { splash.visibility = View.GONE }
                    .start()
            }
            .start()
    }

    override fun onResume() {
        super.onResume()
        // Pick up a background color chosen in Settings.
        window.setBackgroundDrawable(Themes.background(this))
        refresh()
        // Right after the TV boots, the HDMI inputs can take a moment to appear, so look again.
        rowApps.postDelayed({ refresh() }, 3000)
    }

    // Pressing Home while this screen is already running lands here (launchMode=singleTask).
    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        rowApps.scrollToPosition(0)
        rowInputs.scrollToPosition(0)
        focusFirstTile()
    }

    // This is the home screen: Back should do nothing.
    @Suppress("OVERRIDE_DEPRECATION")
    override fun onBackPressed() {
    }

    private fun refresh() {
        // A problem reading one list must never stop the home screen from starting.
        val apps = runCatching { buildAppTiles() }.getOrDefault(emptyList())
        val newAppKeys = apps.map { it.key }
        if (newAppKeys != appKeys) {
            appKeys = newAppKeys
            appsAdapter.submit(apps)
        }

        val inputs = runCatching { buildInputTiles() }.getOrDefault(emptyList())
        val newInputKeys = inputs.map { it.key }
        if (newInputKeys != inputKeys) {
            inputKeys = newInputKeys
            inputsAdapter.submit(inputs)
        }
        val inputVisibility = if (inputs.isEmpty()) View.GONE else View.VISIBLE
        labelInputs.visibility = inputVisibility
        rowInputs.visibility = inputVisibility

        if (!didInitialFocus) {
            didInitialFocus = true
            focusFirstTile()
        }
    }

    private fun focusFirstTile() {
        rowApps.post {
            val first = rowApps.findViewHolderForAdapterPosition(0)?.itemView
            if (first != null) {
                first.requestFocus()
            } else {
                // None of the favorites are installed: land on the All Apps button instead.
                findViewById<View>(R.id.btn_all_apps).requestFocus()
            }
        }
    }

    private fun buildAppTiles(): List<Tile> {
        val pm = packageManager
        return Favorites.APPS.mapNotNull { fav ->
            val pkg = fav.packages.firstOrNull { p ->
                pm.getLeanbackLaunchIntentForPackage(p) != null || pm.getLaunchIntentForPackage(p) != null
            } ?: return@mapNotNull null

            val intent = pm.getLeanbackLaunchIntentForPackage(pkg)
                ?: pm.getLaunchIntentForPackage(pkg)
                ?: return@mapNotNull null

            val banner = runCatching { pm.getActivityBanner(intent) }.getOrNull()
                ?: runCatching { pm.getApplicationBanner(pkg) }.getOrNull()
            val image = banner ?: runCatching { pm.getApplicationIcon(pkg) }.getOrNull()

            Tile(
                key = "app:$pkg",
                label = fav.label,
                kind = TileKind.APP,
                image = image,
                isBanner = banner != null,
                accent = fav.accent,
                onClick = { launch(intent) },
            )
        }
    }

    /** Kamen Rider Hub sits first in the Inputs row, before PC: your shows from the laptop + all your services. */
    private fun mediaHubTile() = Tile(
        key = "mediahub",
        label = getString(R.string.media_hub),
        kind = TileKind.INPUT,
        image = getDrawable(R.drawable.banner_mediahub),
        isBanner = true,                 // the picture fills the tile and already shows the name
        accent = 0xFF222842.toInt(),
        onClick = { launch(Intent(this, MediaHubActivity::class.java)) },
        showLabel = false,
    )

    private fun buildInputTiles(): List<Tile> = listOf(mediaHubTile()) + buildHdmiTiles()

    private fun buildHdmiTiles(): List<Tile> {
        val manager = getSystemService(Context.TV_INPUT_SERVICE) as? TvInputManager ?: return emptyList()
        val inputs = runCatching { manager.tvInputList }.getOrNull() ?: return emptyList()
        // Matches the port number in names like "HDMI 1" or "HDMI1".
        val portPattern = Regex("""hdmi\s*-?\s*(\d+)""", RegexOption.IGNORE_CASE)

        return inputs
            .filter { it.type == TvInputInfo.TYPE_HDMI && !it.isHidden(this) }
            .map { info ->
                val label = (info.loadCustomLabel(this) ?: info.loadLabel(this)).toString()
                val port = portPattern.find(label)?.groupValues?.get(1)?.toIntOrNull()
                Triple(label, port, info)
            }
            // Keep the ports in their physical order: HDMI 1, HDMI 2, HDMI 3...
            .sortedWith(
                compareBy<Triple<String, Int?, TvInputInfo>>(
                    { it.second ?: Int.MAX_VALUE },
                    { it.first.lowercase() },
                ),
            )
            .map { (label, port, info) ->
                // Your own name and icon for this port, if you set one in Favorites.kt.
                val custom = port?.let { InputOverrides.BY_PORT[it] }
                val banner = custom?.banner
                Tile(
                    key = "input:${info.id}",
                    label = custom?.name ?: label,
                    kind = TileKind.INPUT,
                    image = getDrawable(banner ?: custom?.icon ?: R.drawable.ic_hdmi),
                    isBanner = banner != null,
                    accent = 0xFF26304D.toInt(),
                    onClick = { openInput(info.id) },
                    showLabel = banner == null,
                )
            }
    }

    private fun openInput(inputId: String) {
        val uri = TvContract.buildChannelUriForPassthroughInput(inputId)
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (e: Exception) {
            Toast.makeText(this, R.string.input_failed, Toast.LENGTH_LONG).show()
        }
    }

    private fun launch(intent: Intent) {
        try {
            startActivity(intent)
        } catch (e: Exception) {
            Toast.makeText(this, R.string.open_failed, Toast.LENGTH_SHORT).show()
        }
    }
}
