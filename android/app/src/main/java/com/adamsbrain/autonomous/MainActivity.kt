package com.adamsbrain.autonomous

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : ComponentActivity() {
    private lateinit var rootContainer: FrameLayout
    private var webView: WebView? = null
    private var splashView: FrameLayout? = null
    private var bootJob: Job? = null
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ -> }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            fileUploadCallback?.onReceiveValue(uris)
            fileUploadCallback = null
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        requestNotificationPermissionIfNeeded()
        startEmbeddedServerService()

        rootContainer = FrameLayout(this).apply {
            setBackgroundColor(0xFF0A0D14.toInt())
        }
        setContentView(rootContainer)

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        showLoadingSplash()
        waitForServerAndMountWebView()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = webView
                if (wv != null && wv.canGoBack()) {
                    wv.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    private fun startEmbeddedServerService() {
        val intent = Intent(this, AdamServerForegroundService::class.java).apply {
            action = AdamServerForegroundService.ACTION_START_SERVER
        }
        ContextCompat.startForegroundService(this, intent)
    }

    private fun showLoadingSplash() {
        val splash = FrameLayout(this).apply {
            setBackgroundColor(0xFF0A0D14.toInt())
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        val spinner = ProgressBar(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        }
        val label = TextView(this).apply {
            text = "Starting local A.D.A.M.S 24/7 server..."
            setTextColor(0xFFE2E8F0.toInt())
            textSize = 13f
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            ).apply {
                topMargin = 140
            }
        }
        splash.addView(spinner)
        splash.addView(label)
        splashView = splash
        rootContainer.addView(splash)
    }

    private fun waitForServerAndMountWebView() {
        bootJob?.cancel()
        bootJob = CoroutineScope(Dispatchers.Main).launch {
            val ready = withContext(Dispatchers.IO) {
                var ok = false
                for (attempt in 0 until 40) {
                    try {
                        val conn = URL("http://127.0.0.1:${AdamServerForegroundService.PORT}/api/health")
                            .openConnection() as HttpURLConnection
                        conn.connectTimeout = 400
                        conn.readTimeout = 400
                        if (conn.responseCode == 200) {
                            ok = true
                            conn.disconnect()
                            break
                        }
                        conn.disconnect()
                    } catch (_: Exception) {
                    }
                    delay(120)
                }
                ok
            }
            if (ready) {
                mountWebView()
            } else {
                mountWebView()
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun mountWebView() {
        if (webView != null) return
        val wv = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(0xFF0A0D14.toInt())
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.allowFileAccess = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            addJavascriptInterface(AndroidBridge(), "AdamAndroidBridge")

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val url = request?.url?.toString() ?: return false
                    if (url.startsWith("http://127.0.0.1:") || url.startsWith("http://localhost:")) {
                        return false
                    }
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                    } catch (_: Exception) {
                    }
                    return true
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    splashView?.let {
                        rootContainer.removeView(it)
                        splashView = null
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    fileUploadCallback?.onReceiveValue(null)
                    fileUploadCallback = filePathCallback
                    return try {
                        val intent = fileChooserParams?.createIntent()
                            ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "*/*"
                            }
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (_: Exception) {
                        fileUploadCallback = null
                        false
                    }
                }

                override fun onPermissionRequest(request: PermissionRequest?) {
                    request?.grant(request.resources)
                }
            }
        }

        webView = wv
        rootContainer.addView(wv, 0)
        wv.loadUrl("http://127.0.0.1:${AdamServerForegroundService.PORT}/")
    }

    override fun onDestroy() {
        bootJob?.cancel()
        webView?.destroy()
        webView = null
        super.onDestroy()
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun isSelfContainedApk(): Boolean = true

        @JavascriptInterface
        fun getLocalServerUrl(): String = "http://127.0.0.1:${AdamServerForegroundService.PORT}"

        @JavascriptInterface
        fun isBatteryOptimizationIgnored(): Boolean {
            val pm = getSystemService(POWER_SERVICE) as PowerManager
            return pm.isIgnoringBatteryOptimizations(packageName)
        }

        @JavascriptInterface
        fun requestBatteryExemption() {
            runOnUiThread {
                try {
                    val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                    startActivity(intent)
                } catch (_: Exception) {
                    try {
                        val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                            data = Uri.parse("package:$packageName")
                        }
                        startActivity(fallback)
                    } catch (_: Exception) {
                    }
                }
            }
        }

        @JavascriptInterface
        fun setAutoStartOnBoot(enabled: Boolean) {
            val prefs = getSharedPreferences(AdamServerForegroundService.PREFS_NAME, MODE_PRIVATE)
            prefs.edit().putBoolean(AdamServerForegroundService.KEY_AUTO_START_BOOT, enabled).apply()
        }

        @JavascriptInterface
        fun setWakeLockEnabled(enabled: Boolean) {
            val intent = Intent(this@MainActivity, AdamServerForegroundService::class.java).apply {
                action = AdamServerForegroundService.ACTION_SET_WAKELOCK
                putExtra(AdamServerForegroundService.EXTRA_WAKELOCK, enabled)
            }
            ContextCompat.startForegroundService(this@MainActivity, intent)
        }
    }
}
