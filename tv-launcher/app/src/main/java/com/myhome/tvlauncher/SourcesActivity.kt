package com.myhome.tvlauncher

import android.content.Context
import android.content.Intent
import android.media.tv.TvContract
import android.media.tv.TvInputInfo
import android.media.tv.TvInputManager
import android.net.Uri
import android.os.Bundle
import android.view.KeyEvent
import android.widget.Toast

/**
 * Our own Sources menu, opened by the remote's Sources button (see HomeKeyService), because the
 * TV's own one does nothing on this set. A panel slides in on the right over whatever is showing:
 * Kamen Rider Hub, TV Home, the HDMI ports (with your names from InputOverrides), AV and Live TV.
 * Back or Sources again closes it. The one you picked last time is highlighted when it opens.
 */
class SourcesActivity : SidePanelActivity() {

    private data class Source(val key: String, val name: String, val note: String?, val icon: Int,
                              val dim: Boolean = false, val open: () -> Boolean)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val sources = runCatching { sources() }.getOrElse { listOf(hubSource(), homeSource()) }
        val last = getSharedPreferences("sources", Context.MODE_PRIVATE).getString("last", null)
        val rows = sources.map { s ->
            val picked = s.key == last
            val note = listOfNotNull(if (picked) getString(R.string.sources_last) else null, s.note).joinToString(" · ")
            Row(s.key, s.name, note, s.icon, dim = s.dim, highlight = picked) { pick(s) }
        }
        showPanel(getString(R.string.sources_title), getString(R.string.sources_hint), rows, focusKey = last)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_TV_INPUT) { finish(); return true }
        return super.onKeyDown(keyCode, event)
    }

    private fun pick(s: Source) {
        if (s.open()) {
            getSharedPreferences("sources", Context.MODE_PRIVATE).edit().putString("last", s.key).apply()
            finish()
        } else {
            Toast.makeText(this, R.string.input_failed, Toast.LENGTH_LONG).show()
        }
    }

    // ---- the list
    private fun hubSource() = Source("mediahub", getString(R.string.media_hub), null, R.drawable.ic_play) {
        start(Intent(this, MediaHubActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP))
    }
    private fun homeSource() = Source("home", getString(R.string.sources_home), null, R.drawable.ic_home) {
        start(Intent(this, MainActivity::class.java))
    }

    private fun sources(): List<Source> {
        val out = mutableListOf(hubSource(), homeSource())
        val manager = getSystemService(Context.TV_INPUT_SERVICE) as? TvInputManager ?: return out
        val portPattern = Regex("""hdmi\s*-?\s*(\d+)""", RegexOption.IGNORE_CASE)
        // The TV's own connectors only (not apps that add "channels", like Pluto or Sling)
        val inputs = manager.tvInputList.filter { !it.isHidden(this) && "/HW" in it.id && it.parentId == null }
        fun connected(info: TvInputInfo) = runCatching { manager.getInputState(info.id) }.getOrDefault(0) != TvInputManager.INPUT_STATE_DISCONNECTED

        inputs.filter { it.type == TvInputInfo.TYPE_HDMI }
            .map { info ->
                val label = (info.loadCustomLabel(this) ?: info.loadLabel(this)).toString()
                Triple(label, portPattern.find(label)?.groupValues?.get(1)?.toIntOrNull(), info)
            }
            .sortedWith(compareBy({ it.second ?: Int.MAX_VALUE }, { it.first.lowercase() }))
            .forEach { (label, port, info) ->
                val custom = port?.let { InputOverrides.BY_PORT[it] }
                val on = connected(info)
                val note = listOfNotNull(if (custom != null) label else null,
                    if (!on) getString(R.string.sources_not_connected) else null).joinToString(" · ").ifEmpty { null }
                out += Source("input:${info.id}", custom?.name ?: label, note, custom?.icon ?: R.drawable.ic_hdmi, dim = !on) {
                    start(Intent(Intent.ACTION_VIEW, TvContract.buildChannelUriForPassthroughInput(info.id)))
                }
            }
        inputs.filter { it.type != TvInputInfo.TYPE_HDMI && it.type != TvInputInfo.TYPE_TUNER }.forEach { info ->
            val label = (info.loadCustomLabel(this) ?: info.loadLabel(this)).toString()
            val on = connected(info)
            out += Source("input:${info.id}", label, if (on) null else getString(R.string.sources_not_connected), R.drawable.ic_hdmi, dim = !on) {
                start(Intent(Intent.ACTION_VIEW, TvContract.buildChannelUriForPassthroughInput(info.id)))
            }
        }
        inputs.filter { it.type == TvInputInfo.TYPE_TUNER }.forEach { info ->
            out += Source("input:${info.id}", getString(R.string.sources_live_tv), getString(R.string.sources_antenna), R.drawable.ic_antenna) {
                openTuner(info.id)
            }
        }
        return out
    }

    // Live TV: the TV's own channel app, on this input's channels
    private fun openTuner(inputId: String): Boolean {
        val uri: Uri = TvContract.buildChannelsUriForInput(inputId)
        val tvApp = "com.realtek.tv"
        if (start(Intent(Intent.ACTION_VIEW, uri).setPackage(tvApp))) return true
        packageManager.getLeanbackLaunchIntentForPackage(tvApp)?.let { if (start(it)) return true }
        return start(Intent(Intent.ACTION_VIEW, uri))
    }
}
