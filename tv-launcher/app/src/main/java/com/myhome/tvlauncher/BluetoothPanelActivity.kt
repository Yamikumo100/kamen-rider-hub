package com.myhome.tvlauncher

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Bundle
import android.widget.Toast

/**
 * Bluetooth, without going into the TV's Settings: whether it's on, your paired devices and which
 * are connected, and pairing new ones (headphones, speakers, game controllers, keyboards).
 */
@SuppressLint("MissingPermission")    // (every call is guarded by hasPermission())
class BluetoothPanelActivity : SidePanelActivity() {

    private val adapter: BluetoothAdapter? by lazy { (getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter }
    private val found = linkedMapOf<String, BluetoothDevice>()
    private val connected = mutableSetOf<String>()
    private val pairing = mutableSetOf<String>()
    private var searching = false
    private var shown = false
    private var focusKey: String? = "status"

    // Audio, headset, keyboards/controllers/remotes, LE audio
    private val profiles = listOf(BluetoothProfile.A2DP, BluetoothProfile.HEADSET, 4 /* HID host */, 22 /* LE audio */)

    private val events = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) {
            val dev: BluetoothDevice? = i?.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
            when (i?.action) {
                BluetoothDevice.ACTION_FOUND -> if (dev != null && dev.bondState != BluetoothDevice.BOND_BONDED) found[dev.address] = dev
                BluetoothAdapter.ACTION_DISCOVERY_FINISHED -> searching = false
                BluetoothAdapter.ACTION_DISCOVERY_STARTED -> searching = true
                BluetoothDevice.ACTION_BOND_STATE_CHANGED -> if (dev != null) {
                    when (i.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, -1)) {
                        BluetoothDevice.BOND_BONDED -> {
                            pairing -= dev.address; found -= dev.address
                            Toast.makeText(this@BluetoothPanelActivity, getString(R.string.bt_paired_toast, name(dev)), Toast.LENGTH_SHORT).show()
                        }
                        BluetoothDevice.BOND_NONE -> if (dev.address in pairing) {
                            pairing -= dev.address
                            Toast.makeText(this@BluetoothPanelActivity, R.string.bt_pair_failed, Toast.LENGTH_LONG).show()
                        }
                    }
                }
                BluetoothDevice.ACTION_ACL_CONNECTED -> if (dev != null) connected += dev.address
                BluetoothDevice.ACTION_ACL_DISCONNECTED -> if (dev != null) connected -= dev.address
            }
            draw()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (!hasPermission())
            requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN), 1)
        else loadConnected()
        draw()
    }

    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, perms, results)
        if (hasPermission()) loadConnected()
        draw()
    }

    override fun onResume() {
        super.onResume()
        registerReceiver(events, IntentFilter().apply {
            addAction(BluetoothDevice.ACTION_FOUND); addAction(BluetoothDevice.ACTION_BOND_STATE_CHANGED)
            addAction(BluetoothAdapter.ACTION_DISCOVERY_STARTED); addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED)
            addAction(BluetoothAdapter.ACTION_STATE_CHANGED)
            addAction(BluetoothDevice.ACTION_ACL_CONNECTED); addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED)
        })
        draw()
    }

    override fun onPause() {
        super.onPause()
        runCatching { unregisterReceiver(events) }
        if (hasPermission()) runCatching { adapter?.cancelDiscovery() }
        searching = false
    }

    private fun hasPermission() =
        checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED &&
        checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED

    /** Ask each kind of connection which devices are connected right now */
    private fun loadConnected() {
        val a = adapter ?: return
        for (p in profiles) runCatching {
            a.getProfileProxy(this, object : BluetoothProfile.ServiceListener {
                override fun onServiceConnected(profile: Int, proxy: BluetoothProfile) {
                    runCatching { proxy.connectedDevices.forEach { connected += it.address } }
                    runCatching { a.closeProfileProxy(profile, proxy) }
                    runOnUiThread { draw() }
                }
                override fun onServiceDisconnected(profile: Int) {}
            }, p)
        }
    }

    private fun name(d: BluetoothDevice) = runCatching { d.alias ?: d.name }.getOrNull()?.takeIf { it.isNotBlank() } ?: d.address

    private fun kind(d: BluetoothDevice): Int = when (runCatching { d.bluetoothClass?.majorDeviceClass }.getOrNull()) {
        BluetoothClass.Device.Major.AUDIO_VIDEO -> R.drawable.ic_headphones
        BluetoothClass.Device.Major.PERIPHERAL -> R.drawable.ic_gamepad
        else -> R.drawable.ic_bluetooth
    }

    private fun draw() {
        val a = adapter
        val rows = mutableListOf<Row>()
        when {
            a == null -> rows += Row("status", getString(R.string.bt_none), null, R.drawable.ic_bluetooth, dim = true) {}
            !hasPermission() -> rows += Row("status", getString(R.string.bt_allow), getString(R.string.bt_allow_note), R.drawable.ic_bluetooth) {
                requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN), 1) }
            !a.isEnabled -> rows += Row("status", getString(R.string.bt_off), getString(R.string.bt_turn_on), R.drawable.ic_bluetooth) {
                // Android asks you to confirm (a small dialog, not the Settings menu)
                runCatching { startActivity(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE)) } }
            else -> {
                rows += heading(getString(R.string.bt_paired))
                val bonded = runCatching { a.bondedDevices.toList() }.getOrDefault(emptyList())
                    .sortedWith(compareBy({ it.address !in connected }, { name(it).lowercase() }))
                if (bonded.isEmpty()) rows += Row("none", getString(R.string.bt_no_paired), null, R.drawable.ic_bluetooth, dim = true) {}
                bonded.forEach { d ->
                    val on = d.address in connected
                    rows += Row("dev:${d.address}", name(d), getString(if (on) R.string.bt_connected else R.string.bt_not_connected),
                        kind(d), dim = !on, highlight = on) {
                        if (!on) Toast.makeText(this, R.string.bt_reconnect_toast, Toast.LENGTH_LONG).show()
                    }
                }
                rows += heading(getString(R.string.bt_new))
                rows += Row("search", getString(if (searching) R.string.bt_searching else R.string.bt_search),
                    getString(R.string.bt_search_note), R.drawable.ic_refresh) {
                    focusKey = "search"
                    found.clear()
                    runCatching { a.cancelDiscovery(); a.startDiscovery() }
                    searching = true; draw()
                }
                found.values.filter { runCatching { it.name }.getOrNull() != null }.forEach { d ->
                    val busy = d.address in pairing
                    rows += Row("new:${d.address}", name(d), getString(if (busy) R.string.bt_pairing else R.string.bt_tap_to_pair), kind(d)) {
                        focusKey = "new:${d.address}"
                        runCatching { a.cancelDiscovery() }
                        if (d.createBond()) { pairing += d.address; draw() }
                        else Toast.makeText(this, R.string.bt_pair_failed, Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
        showPanel(getString(R.string.qs_bluetooth), getString(R.string.panel_hint), rows, focusKey = focusKey, animate = !shown)
        shown = true
    }
}
