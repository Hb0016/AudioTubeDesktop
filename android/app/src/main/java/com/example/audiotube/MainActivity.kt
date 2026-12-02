package com.example.audiotube

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient

class MainActivity : Activity() {

    private lateinit var web: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }

        web = WebView(this)
        web.setBackgroundColor(Color.BLACK)
        setContentView(web)

        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            // Look like normal Chrome instead of an embedded WebView
            userAgentString = userAgentString.replace("; wv", "")
        }
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true)

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val host = request.url.host ?: return false
                val inside = host.endsWith("youtube.com") || host.endsWith("youtu.be") ||
                    host.endsWith("google.com") || host.endsWith("gstatic.com") ||
                    host.endsWith("googleusercontent.com")
                if (inside) return false
                startActivity(Intent(Intent.ACTION_VIEW, request.url))
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                view.evaluateJavascript(KEEP_ALIVE_JS, null)
            }

            override fun onPageFinished(view: WebView, url: String?) {
                view.evaluateJavascript(KEEP_ALIVE_JS, null)
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onReceivedTitle(view: WebView, title: String?) {
                PlayerService.start(this@MainActivity, title)
            }
        }

        PlayerService.controller = { action -> runOnUiThread { handle(action) } }
        PlayerService.start(this, null)

        web.loadUrl(HOME)
    }

    private fun handle(action: String) {
        when (action) {
            PlayerService.A_TOGGLE -> web.evaluateJavascript(TOGGLE_JS, null)
            PlayerService.A_NEXT -> web.evaluateJavascript(NEXT_JS, null)
            PlayerService.A_PREV -> web.evaluateJavascript(PREV_JS, null)
            PlayerService.A_STOP -> web.loadUrl("about:blank")
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else moveTaskToBack(true) // keep playing
    }

    // Intentionally NOT calling web.onPause() so audio keeps playing in the background.

    override fun onDestroy() {
        PlayerService.controller = null
        stopService(Intent(this, PlayerService::class.java))
        web.destroy()
        super.onDestroy()
    }

    companion object {
        const val HOME = "https://music.youtube.com"

        // Makes the page believe it is always visible so it does not pause itself.
        private const val KEEP_ALIVE_JS = """
(function(){
  try {
    Object.defineProperty(document, 'hidden', {get: function(){ return false; }, configurable: true});
    Object.defineProperty(document, 'visibilityState', {get: function(){ return 'visible'; }, configurable: true});
    document.addEventListener('visibilitychange', function(e){ e.stopImmediatePropagation(); }, true);
    window.addEventListener('blur', function(e){ e.stopImmediatePropagation(); }, true);
  } catch (e) {}
})();
"""
        private const val TOGGLE_JS =
            "(function(){var v=document.querySelector('video');if(v){if(v.paused){v.play();}else{v.pause();}}})();"
        private const val NEXT_JS =
            "(function(){var b=document.querySelector('.next-button');if(b){b.click();}})();"
        private const val PREV_JS =
            "(function(){var b=document.querySelector('.previous-button');if(b){b.click();}})();"
    }
}
