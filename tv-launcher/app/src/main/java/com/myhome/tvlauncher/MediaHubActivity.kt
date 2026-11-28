package com.myhome.tvlauncher

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout

/**
 * Kamen Rider Hub, full screen. The page itself comes from the laptop (see [MediaHubConfig]),
 * so the list, settings and watch progress are the same as on the laptop.
 *
 * The page talks back through the "MediaHubTV" object below:
 *  - openService(): opens Netflix / Disney+ / YouTube... as the real TV app
 *  - setPlaying(): keeps the screen on while a video plays
 *  - retry(): tries to reach the laptop again from the "can't connect" screen
 *  - showKeyboard() / hideKeyboard(): text boxes only open the keyboard after you press OK on them
 * Back steps back inside Kamen Rider Hub (player, details, pages) before leaving it.
 */
class MediaHubActivity : Activity() {

    private lateinit var web: WebView
    private var addressIndex = 0
    private var showingError = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this).apply {
            setBackgroundColor(0xFF0F1115.toInt())
            isFocusable = true
            isFocusableInTouchMode = true
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.useWideViewPort = true          // the page lays itself out at 1280 px...
            settings.loadWithOverviewMode = true     // ...and is scaled to fill the TV
            settings.setSupportZoom(false)
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (!request.isForMainFrame) return
                    // Try the next address for the laptop, then show the "can't connect" screen
                    if (addressIndex < MediaHubConfig.ADDRESSES.size - 1) {
                        addressIndex++
                        load()
                    } else {
                        showError()
                    }
                }

                // Links to other websites open outside Kamen Rider Hub
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val url = request.url
                    val ours = url.host == currentHost() && url.port == MediaHubConfig.PORT
                    if (ours || url.scheme == "data") return false
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, url)) }
                    return true
                }
            }
            addJavascriptInterface(Bridge(), "MediaHubTV")
        }
        setContentView(FrameLayout(this).apply { addView(web) })
        load()
        web.requestFocus()
    }

    private fun currentHost() = MediaHubConfig.ADDRESSES[addressIndex]

    private fun load() {
        showingError = false
        web.loadUrl("http://${currentHost()}:${MediaHubConfig.PORT}/?token=${MediaHubConfig.TOKEN}")
    }

    private fun showError() {
        showingError = true
        val html = """
            <html><body style="background:#0f1115;color:#e8eaf0;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">
            <div style="max-width:640px;text-align:center">
              <h1 style="font-size:34px">Can't reach Kamen Rider Hub</h1>
              <p style="font-size:20px;color:#9aa1b0;line-height:1.5">Kamen Rider Hub runs on your laptop. Make sure the laptop is on, awake
              and on the same Wi-Fi as the TV.</p>
              <p style="font-size:16px;color:#6b7280">Tried: ${MediaHubConfig.ADDRESSES.joinToString(", ")}</p>
              <button autofocus onclick="MediaHubTV.retry()" style="font-size:22px;padding:14px 34px;border-radius:10px;border:0;background:#6c8cff;color:#fff">Try again</button>
            </div></body></html>
        """.trimIndent()
        web.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
    }

    // Game controller: B is Back, every other button goes to the page (gamepad.js)
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val pad = GamepadKeys.name(event)
        if (pad == null || showingError) return super.dispatchKeyEvent(event)
        if (GamepadKeys.fires(event, pad)) {
            if (pad == "b" || pad == "select") onBackPressed()
            else web.evaluateJavascript("window.mhPad && mhPad('$pad')", null)
        }
        return true
    }

    // Back: let Kamen Rider Hub step back first (it says whether it handled it)
    @Suppress("OVERRIDE_DEPRECATION")
    override fun onBackPressed() {
        if (showingError) { finish(); return }
        web.evaluateJavascript("(window.mhBack ? window.mhBack() : false)") { handled ->
            if (handled != "true") finish()
        }
    }

    override fun onPause() {
        super.onPause()
        // Leaving Kamen Rider Hub (Home button, another app): pause any video so you don't lose your place
        web.evaluateJavascript("(function(){var v=document.getElementById('video'); if (v && !v.paused) v.pause();})()", null)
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
            val pm = packageManager
            val pkg = MediaHubConfig.SERVICE_APPS[serviceId].orEmpty().firstOrNull { p ->
                pm.getLeanbackLaunchIntentForPackage(p) != null || pm.getLaunchIntentForPackage(p) != null
            } ?: return false
            // First try to open the exact page (search / title) in the app; else just open the app
            val view = Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val launch = pm.getLeanbackLaunchIntentForPackage(pkg) ?: pm.getLaunchIntentForPackage(pkg)
            runOnUiThread {
                val opened = runCatching { if (view.resolveActivity(pm) != null) { startActivity(view); true } else false }.getOrDefault(false)
                if (!opened && launch != null) runCatching { startActivity(launch) }
            }
            return true
        }

        @JavascriptInterface
        fun setPlaying(playing: Boolean) = runOnUiThread {
            if (playing) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }

        @JavascriptInterface
        fun retry() = runOnUiThread { addressIndex = 0; load() }

        @JavascriptInterface
        fun showKeyboard() = runOnUiThread {
            web.requestFocus()
            (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).showSoftInput(web, InputMethodManager.SHOW_IMPLICIT)
        }

        @JavascriptInterface
        fun hideKeyboard() = runOnUiThread {
            (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(web.windowToken, 0)
        }

        @JavascriptInterface
        fun exit() = runOnUiThread { finish() }
    }
}
