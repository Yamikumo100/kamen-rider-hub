package com.myhome.tvlauncher

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.widget.TextView
import android.widget.Toast
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

/** The launcher's own settings: background color, splash screen, and a shortcut to the TV's settings. */
class SettingsActivity : Activity() {

    private lateinit var themeName: TextView
    private lateinit var splashValue: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setBackgroundDrawable(Themes.background(this))
        setContentView(R.layout.activity_settings)

        themeName = findViewById(R.id.theme_name)
        splashValue = findViewById(R.id.splash_value)

        val row = findViewById<RecyclerView>(R.id.row_themes)
        val adapter = TileAdapter()
        row.layoutManager = LinearLayoutManager(this, RecyclerView.HORIZONTAL, false)
        row.adapter = adapter
        adapter.submit(buildThemeTiles())
        showThemeName()

        // Start on the swatch for the color that's in use right now.
        val selected = Prefs.themeIndex(this)
        row.scrollToPosition(selected)
        row.post { row.findViewHolderForAdapterPosition(selected)?.itemView?.requestFocus() }

        showSplashValue()
        findViewById<android.view.View>(R.id.row_splash).setOnClickListener {
            Prefs.setSplashEnabled(this, !Prefs.splashEnabled(this))
            showSplashValue()
        }
        findViewById<android.view.View>(R.id.row_system).setOnClickListener {
            try {
                startActivity(Intent(Settings.ACTION_SETTINGS))
            } catch (e: Exception) {
                Toast.makeText(this, R.string.open_failed, Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun buildThemeTiles(): List<Tile> {
        val heightPx = resources.getDimensionPixelSize(R.dimen.input_tile_h)
        return Themes.ALL.mapIndexed { index, theme ->
            Tile(
                key = "theme:${theme.name}",
                label = theme.name,
                kind = TileKind.INPUT,
                image = Themes.preview(this, theme, heightPx),
                isBanner = true,
                accent = theme.center,
                onClick = { choose(index) },
            )
        }
    }

    private fun choose(index: Int) {
        Prefs.setThemeIndex(this, index)
        // Live preview: this screen changes right away, the home screen updates when you go back.
        window.setBackgroundDrawable(Themes.background(this))
        showThemeName()
    }

    private fun showThemeName() {
        themeName.text = getString(R.string.settings_background) + ": " + Themes.ALL[Prefs.themeIndex(this)].name
    }

    private fun showSplashValue() {
        splashValue.setText(if (Prefs.splashEnabled(this)) R.string.settings_on else R.string.settings_off)
    }
}
