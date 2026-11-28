package com.myhome.krhub

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Kamen Rider Hub on your phone. The page itself comes from the laptop (tv_server.py, the same
 * one the TV uses), so your list, watch progress, settings and Jellyfin are all shared.
 *
 * Where the laptop is ([ADDRESSES], tried at the same time, first one that answers wins):
 *  - at home: its address on your Wi-Fi
 *  - anywhere else: its Tailscale address (the Tailscale app must be on and signed in on the phone)
 *
 * The page talks back through the "MediaHubPhone" object below:
 *  - openService(): opens Netflix / Disney+ / YouTube... in their phone apps (or the browser)
 *  - setPlaying(): keeps the screen on while a video plays
 *  - setFullscreen(): hides the status and navigation bars while a player is open
 *  - retry(): tries to reach the laptop again from the "can't connect" screen
 * Back steps back inside Kamen Rider Hub (player, details, pages) before leaving it.
 */
class MainActivity : Activity() {

    companion object {
        const val PORT = 8097
        val ADDRESSES = BuildConfig.MEDIAHUB_ADDRESSES.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        // Must match ~/.config/mediahub/tv-token on the laptop (the same key the TV uses)
        const val ASSETS = "file:///android_asset/"   // (the logo for the connecting / can't-reach screens)
        val TOKEN = BuildConfig.MEDIAHUB_TOKEN
        const val BG = 0xFF08090A.toInt()      // the Kamen Rider theme's black
    }

    private lateinit var web: WebView
    private var host: String? = null
    private var showingError = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = BG
        window.navigationBarColor = BG
        web = WebView(this).apply {
            setBackgroundColor(BG)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.setSupportZoom(false)
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (request.isForMainFrame && !showingError) connect()   // lost the laptop: look again
                }

                // Links to other websites open in their apps / the browser, not inside Kamen Rider Hub
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val url = request.url
                    if (url.scheme == "data" || (url.host == host && url.port == PORT)) return false
                    openExternal(url)
                    return true
                }
            }
            addJavascriptInterface(Bridge(), "MediaHubPhone")
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true)   // (YouTube's player needs them)
        setContentView(web)
        connect()
    }

    /** Find the laptop (home Wi-Fi or Tailscale) and load Kamen Rider Hub from it. */
    private fun connect() {
        showingError = false
        web.loadDataWithBaseURL(ASSETS, page("Connecting to your laptop…", "", false), "text/html", "utf-8", null)
        Thread {
            val ok = BooleanArray(ADDRESSES.size)
            val done = CountDownLatch(ADDRESSES.size)
            ADDRESSES.forEachIndexed { i, a ->
                Thread { ok[i] = reachable(a); done.countDown() }.start()
            }
            done.await(4, TimeUnit.SECONDS)
            val found = ADDRESSES.indices.firstOrNull { ok[it] }?.let { ADDRESSES[it] }
            runOnUiThread {
                if (found == null) showError()
                else { host = found; web.loadUrl("http://$found:$PORT/?token=$TOKEN") }
            }
        }.start()
    }

    private fun reachable(address: String): Boolean = runCatching {
        val c = URL("http://$address:$PORT/api/ping?token=$TOKEN").openConnection() as HttpURLConnection
        c.connectTimeout = 3000
        c.readTimeout = 3000
        try { c.responseCode == 200 } finally { c.disconnect() }
    }.getOrDefault(false)

    private fun showError() {
        showingError = true
        web.loadDataWithBaseURL(ASSETS, page(
            "Can't reach Kamen Rider Hub",
            "It runs on your laptop. Make sure the laptop is on and awake. At home, be on your Wi-Fi; " +
                "anywhere else, turn on Tailscale on this phone.",
            true), "text/html", "utf-8", null)
    }

    // The "Connecting…" / "Can't reach" screens, in the Kamen Rider look (black, dark green glow, rider red)
    private fun page(title: String, text: String, button: Boolean) = """
        <html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          @keyframes pulse { 0%,100% { opacity: .55; transform: scale(.97) } 50% { opacity: 1; transform: scale(1) } }
          body { margin: 0; height: 100vh; display: flex; align-items: center; justify-content: center; font-family: sans-serif;
                 color: #f3f3f5; background: radial-gradient(120% 70% at 50% 0%, rgba(29,77,46,.55), #08090a 65%); }
          img { width: 112px; height: 112px; ${if (button) "" else "animation: pulse 1.6s ease-in-out infinite;"} }
          h2 { font-size: 21px; margin: 22px 0 8px; } p { font-size: 15px; color: #a3aba6; line-height: 1.5; margin: 0 0 22px; }
          .name { font-size: 13px; letter-spacing: 3px; color: #9fb5a6; margin-top: 12px; }
          button { font-size: 17px; padding: 12px 34px; border-radius: 999px; border: 0; background: #e50914; color: #fff; font-weight: 600; }
        </style></head>
        <body><div style="max-width:340px;padding:24px;text-align:center">
          <img src="logo.svg" alt="">
          <div class="name">KAMEN RIDER HUB</div>
          <h2>$title</h2>
          ${if (text.isNotEmpty()) "<p>$text</p>" else ""}
          ${if (button) """<button onclick="MediaHubPhone.retry()">Try again</button>""" else ""}
        </div></body></html>
    """.trimIndent()

    private fun openExternal(url: Uri): Boolean = runCatching {
        startActivity(Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
    }.getOrDefault(false)

    private fun fullscreen(on: Boolean) {
        // Watching: turn sideways (either way round) like Netflix; back to normal after
        requestedOrientation = if (on) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                               else ActivityInfo.SCREEN_ORIENTATION_FULL_USER
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(!on)      // let the picture use the whole screen
            window.insetsController?.let {
                if (on) {
                    it.hide(WindowInsets.Type.systemBars())
                    it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                } else it.show(WindowInsets.Type.systemBars())
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = if (on)
                View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            else 0
        }
        window.attributes = window.attributes.apply {
            layoutInDisplayCutoutMode = if (on) WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            else WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
        }
    }

    // Game controller: B is Back, every other button goes to the page (gamepad.js)
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val pad = GamepadKeys.name(event)
        if (pad == null || showingError || host == null) return super.dispatchKeyEvent(event)
        if (GamepadKeys.fires(event, pad)) {
            if (pad == "b" || pad == "select") onBackPressed()
            else web.evaluateJavascript("window.mhPad && mhPad('$pad')", null)
        }
        return true
    }

    // Back: let Kamen Rider Hub step back first (it says whether it handled it)
    @Suppress("OVERRIDE_DEPRECATION")
    override fun onBackPressed() {
        if (showingError || host == null) { finish(); return }
        web.evaluateJavascript("(window.mhBack ? window.mhBack() : false)") { handled ->
            if (handled != "true") finish()
        }
    }

    override fun onPause() {
        super.onPause()
        // Leaving the app: pause any video so you don't lose your place
        web.evaluateJavascript(
            "(function(){var v=document.getElementById('video'); if (v && !v.paused) v.pause();" +
                " if (window.ytCmd) ytCmd('pause');})()", null)
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        web.onPause()
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    /** Called from the Kamen Rider Hub page. */
    inner class Bridge {
        @JavascriptInterface
        fun openService(serviceId: String, url: String, title: String): Boolean {
            val uri = Uri.parse(url)
            if (uri.scheme != "http" && uri.scheme != "https") return false
            var ok = false
            val latch = CountDownLatch(1)
            runOnUiThread { ok = openExternal(uri); latch.countDown() }
            latch.await(2, TimeUnit.SECONDS)
            return ok
        }

        @JavascriptInterface
        fun setPlaying(playing: Boolean) = runOnUiThread {
            if (playing) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }

        @JavascriptInterface
        fun setFullscreen(on: Boolean) = runOnUiThread { fullscreen(on) }

        @JavascriptInterface
        fun retry() = runOnUiThread { connect() }
    }
}
