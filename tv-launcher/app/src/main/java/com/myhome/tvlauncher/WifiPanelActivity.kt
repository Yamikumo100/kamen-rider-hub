package com.myhome.tvlauncher

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.NetworkCapabilities
import android.net.wifi.WifiInfo
import android.net.wifi.WifiManager
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import java.net.Inet4Address

/**
 * Wi-Fi, without going into the TV's Settings: what you're connected to, how strong the signal is,
 * whether the internet works, your TV's address, and the networks nearby.
 * (Android only lets the TV's own Settings switch to a different network, so that one row says so.)
 */
class WifiPanelActivity : SidePanelActivity() {

    private val wifi by lazy { applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager }
    private val cm by lazy { getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager }
    private var shown = false

    private val scanDone = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) = draw()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The network's name and the nearby list need the location permission (Android's rule for Wi-Fi names)
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), 1)
        draw()
    }

    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, perms, results)
        scan(); draw()
    }

    override fun onResume() {
        super.onResume()
        registerReceiver(scanDone, IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION))
        scan()
    }

    override fun onPause() {
        super.onPause()
        runCatching { unregisterReceiver(scanDone) }
    }

    @Suppress("DEPRECATION")
    private fun scan() = runCatching { wifi.startScan() }

    private fun hasLocation() = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    @Suppress("DEPRECATION")
    private fun draw() {
        val rows = mutableListOf<Row>()
        val net = cm.activeNetwork
        val caps = cm.getNetworkCapabilities(net)
        val link: LinkProperties? = cm.getLinkProperties(net)
        val ip = link?.linkAddresses?.map { it.address }?.firstOrNull { it is Inet4Address }?.hostAddress
        val internet = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
        val onWifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
        val info: WifiInfo? = (caps?.transportInfo as? WifiInfo) ?: runCatching { wifi.connectionInfo }.getOrNull()

        rows += heading(getString(R.string.wifi_now))
        when {
            !wifi.isWifiEnabled && caps?.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) == true ->
                rows += Row("status", getString(R.string.qs_ethernet), listOfNotNull(ip?.let { "IP $it" }).joinToString(), R.drawable.ic_wifi) {}
            !wifi.isWifiEnabled -> rows += Row("status", getString(R.string.wifi_off), getString(R.string.wifi_off_note), R.drawable.ic_wifi, dim = true) {}
            onWifi && info != null -> {
                val name = info.ssid?.trim('"')?.takeIf { it.isNotBlank() && it != WifiManager.UNKNOWN_SSID.trim('<', '>') && !it.contains("unknown ssid") }
                    ?: getString(if (hasLocation()) R.string.wifi_hidden_name else R.string.wifi_name_needs_permission)
                val band = if (info.frequency >= 5900) "6 GHz" else if (info.frequency >= 4900) "5 GHz" else if (info.frequency > 0) "2.4 GHz" else null
                rows += Row("status", name, getString(if (internet) R.string.wifi_internet_ok else R.string.wifi_no_internet),
                    R.drawable.ic_wifi, highlight = true) {}
                rows += Row("signal", getString(R.string.wifi_signal, signalWord(info.rssi)),
                    listOfNotNull(band, info.linkSpeed.takeIf { it > 0 }?.let { "$it Mbps" }).joinToString(" · "), R.drawable.ic_signal) {}
                if (ip != null) rows += Row("ip", getString(R.string.wifi_address), ip, R.drawable.ic_info) {}
            }
            else -> rows += Row("status", getString(R.string.qs_not_connected), null, R.drawable.ic_wifi, dim = true) {}
        }

        // Nearby networks (strongest first, one line per name)
        if (wifi.isWifiEnabled && hasLocation()) {
            val current = info?.ssid?.trim('"')
            val nearby = runCatching { wifi.scanResults }.getOrDefault(emptyList())
                .filter { !it.SSID.isNullOrBlank() && it.SSID != current }
                .groupBy { it.SSID }.map { (_, list) -> list.maxBy { it.level } }
                .sortedByDescending { it.level }.take(8)
            if (nearby.isNotEmpty()) {
                rows += heading(getString(R.string.wifi_nearby))
                nearby.forEach { r ->
                    val locked = listOf("WPA", "WEP", "SAE", "PSK", "EAP").any { r.capabilities.contains(it) }
                    rows += Row("net:${r.SSID}", r.SSID,
                        listOf(signalWord(r.level), getString(if (locked) R.string.wifi_locked else R.string.wifi_open)).joinToString(" · "),
                        R.drawable.ic_signal, dim = true) {
                        Toast.makeText(this, R.string.wifi_switch_toast, Toast.LENGTH_LONG).show()
                    }
                }
            }
        }

        rows += heading(getString(R.string.wifi_more))
        rows += Row("refresh", getString(R.string.wifi_refresh), null, R.drawable.ic_refresh) { scan(); draw() }
        rows += Row("change", getString(R.string.wifi_change), getString(R.string.wifi_change_note), R.drawable.ic_settings, dim = true) {
            if (start(Intent(Settings.ACTION_WIFI_SETTINGS))) finish()
        }
        showPanel(getString(R.string.qs_wifi), getString(R.string.panel_hint), rows, focusKey = "status", animate = !shown)
        shown = true
    }

    private fun signalWord(rssi: Int) = getString(when (WifiManager.calculateSignalLevel(rssi, 5)) {
        4 -> R.string.signal_excellent; 3 -> R.string.signal_good; 2 -> R.string.signal_fair; else -> R.string.signal_weak
    })
}
