package com.myhome.tvlauncher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.media.AudioManager
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * Quick settings, opened by the remote's profile button (see HomeKeyService): volume, and shortcuts
 * to the TV's own quick Picture / Sound / Picture format / Power menus, sound output, network,
 * Sources and all of Settings. Back, or the profile button again, closes it.
 * (The Google TV quick panel it replaces belongs to the Google TV home screen, which is switched off.)
 */
class QuickSettingsActivity : SidePanelActivity() {

    private val audio by lazy { getSystemService(Context.AUDIO_SERVICE) as AudioManager }
    private lateinit var volumeText: TextView
    private lateinit var muteIcon: ImageView

    // The TV's own settings app (Realtek), which has quick menus that slide in over the picture
    private val rtk = "com.realtek.slices"
    private val rtkUi = ComponentName(rtk, "com.realtek.tv.settings.StartSettingsUIReceiver")
    private val rtkGlobal = ComponentName(rtk, "com.realtek.tv.settings.receiver.GlobalSettingsReceiver")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val rows = listOf(
            Row("wifi", getString(R.string.qs_wifi), wifiNote(), R.drawable.ic_wifi) {
                go(Intent(this, WifiPanelActivity::class.java)) },
            Row("bluetooth", getString(R.string.qs_bluetooth), bluetoothNote(), R.drawable.ic_bluetooth) {
                go(Intent(this, BluetoothPanelActivity::class.java)) },
            Row("picture", getString(R.string.qs_picture), getString(R.string.qs_picture_note), R.drawable.ic_picture) {
                broadcast(rtkUi, "com.realtek.intent.START_NEWMENU_PICTURE") },
            Row("sound", getString(R.string.qs_sound), getString(R.string.qs_sound_note), R.drawable.ic_sound) {
                broadcast(rtkUi, "com.realtek.intent.START_NEWMENU_SOUND") },
            Row("format", getString(R.string.qs_format), getString(R.string.qs_format_note), R.drawable.ic_aspect) {
                broadcast(rtkUi, "com.realtek.intent.ZoomModeNewMenu") },
            Row("output", getString(R.string.qs_output), getString(R.string.qs_output_note), R.drawable.ic_speaker) {
                go(Intent("android.settings.AUDIO_OUTPUT_SETUP")) },
            Row("power", getString(R.string.qs_power), getString(R.string.qs_power_note), R.drawable.ic_power) {
                broadcast(rtkGlobal, "com.realtek.intent.START_POWER_MODE_SELECTION") },
            Row("sources", getString(R.string.sources_title), getString(R.string.qs_sources_note), R.drawable.ic_hdmi) {
                go(Intent(this, SourcesActivity::class.java)) },
            Row("settings", getString(R.string.qs_all), null, R.drawable.ic_settings) {
                go(Intent(Settings.ACTION_SETTINGS)) },
        )
        showPanel(getString(R.string.qs_title), getString(R.string.qs_hint), rows, top = listOf(volumeRow()), columns = 2, widthDp = 470)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_PROFILE_SWITCH) { finish(); return true }
        return super.onKeyDown(keyCode, event)
    }

    // ---- volume: [ − ]  Volume 12  [ mute ]  [ + ]
    private fun volumeRow(): View {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, 0, 0, dp(10))
        }
        fun button(icon: Int, action: () -> Unit) = ImageView(this).apply {
            setImageResource(icon); setColorFilter(Color.WHITE)
            setPadding(dp(10), dp(10), dp(10), dp(10))
            makeButton(this)
            setOnClickListener { action(); showVolume() }
        }
        row.addView(button(R.drawable.ic_minus) { adjust(AudioManager.ADJUST_LOWER) }, LinearLayout.LayoutParams(dp(42), dp(42)))
        volumeText = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = 16f; gravity = Gravity.CENTER
        }
        row.addView(volumeText, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        muteIcon = button(R.drawable.ic_mute) { adjust(AudioManager.ADJUST_TOGGLE_MUTE) }
        row.addView(muteIcon, LinearLayout.LayoutParams(dp(42), dp(42)).apply { marginEnd = dp(8) })
        row.addView(button(R.drawable.ic_plus) { adjust(AudioManager.ADJUST_RAISE) }, LinearLayout.LayoutParams(dp(42), dp(42)))
        showVolume()
        return row
    }

    private fun adjust(direction: Int) = runCatching {
        audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, AudioManager.FLAG_SHOW_UI)
    }

    private fun showVolume() {
        val muted = runCatching { audio.isStreamMute(AudioManager.STREAM_MUSIC) }.getOrDefault(false)
        val v = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
        volumeText.text = if (muted) getString(R.string.qs_muted) else getString(R.string.qs_volume, v)
        muteIcon.alpha = if (muted) 1f else 0.7f
    }

    // ---- what's on now (best effort; blank if the TV won't say)
    private fun wifiNote(): String? = runCatching {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
        val caps = cm.getNetworkCapabilities(cm.activeNetwork)
        when {
            caps == null -> getString(R.string.qs_not_connected)
            caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) -> getString(R.string.qs_connected)
            caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET) -> getString(R.string.qs_ethernet)
            else -> getString(R.string.qs_connected)
        }
    }.getOrNull()

    private fun bluetoothNote(): String? = runCatching {
        val bt = (getSystemService(Context.BLUETOOTH_SERVICE) as android.bluetooth.BluetoothManager).adapter
        getString(if (bt?.isEnabled == true) R.string.qs_bt_note else R.string.qs_off)
    }.getOrDefault(getString(R.string.qs_bt_note))

    // ---- opening things
    private fun go(intent: Intent) {
        if (start(intent)) finish() else Toast.makeText(this, R.string.open_failed, Toast.LENGTH_SHORT).show()
    }

    /** The TV's own quick menus open when its settings app is sent a message. */
    private fun broadcast(to: ComponentName, action: String) {
        try {
            sendBroadcast(Intent(action).setComponent(to).addFlags(Intent.FLAG_RECEIVER_FOREGROUND))
            finish()
        } catch (e: Exception) {
            Toast.makeText(this, R.string.open_failed, Toast.LENGTH_SHORT).show()
        }
    }
}
