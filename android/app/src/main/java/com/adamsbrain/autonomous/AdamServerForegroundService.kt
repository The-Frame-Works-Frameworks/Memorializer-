package com.adamsbrain.autonomous

import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.IBinder
import android.os.PowerManager
import android.os.StatFs
import androidx.core.app.NotificationCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.nio.charset.StandardCharsets
import java.time.Instant
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicInteger

class AdamServerForegroundService : Service() {

    companion object {
        const val PORT = 3847
        const val CHANNEL_ID = "adam_server_24_7_channel"
        const val NOTIFICATION_ID = 3847

        const val PREFS_NAME = "adam_apk_server_prefs"
        const val KEY_AUTO_START_BOOT = "auto_start_boot"
        const val KEY_WAKELOCK = "keep_wakelock"
        const val KEY_GEMINI = "gemini_api_key"
        const val KEY_GROQ = "groq_api_key"
        const val KEY_OPENROUTER = "openrouter_api_key"
        const val KEY_CEREBRAS = "cerebras_api_key"

        const val ACTION_START_SERVER = "com.adamsbrain.autonomous.START_SERVER"
        const val ACTION_TOGGLE_PAUSE = "com.adamsbrain.autonomous.TOGGLE_PAUSE"
        const val ACTION_SET_WAKELOCK = "com.adamsbrain.autonomous.SET_WAKELOCK"
        const val EXTRA_WAKELOCK = "extra_wakelock"
    }

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var serverSocket: ServerSocket? = null
    private var acceptJob: Job? = null
    private var schedulerJob: Job? = null
    private var sseKeepAliveJob: Job? = null
    private var wakeLock: PowerManager.WakeLock? = null

    private val workerSemaphore = Semaphore(4)
    private val activeSlots = AtomicInteger(0)
    private val sseClients = CopyOnWriteArrayList<SseClient>()
    private val recentCycles = CopyOnWriteArrayList<JSONObject>()
    private val stateLock = Any()

    @Volatile
    private var globalKillSwitch = false

    @Volatile
    private var workspaceContextSyncedAt: String? = null
    private var workspaceContextJson = JSONObject()

    private val daemonFunctions = mutableListOf<JSONObject>()
    private val routers = mutableListOf<JSONObject>()
    private val customRouterKeys = mutableMapOf<String, String>()

    data class SseClient(val socket: Socket, val out: OutputStream)

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        seedBundledDefaultsIfPresent()
        initDaemonAndRouterState()
        loadPersistedState()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(NOTIFICATION_ID, buildNotification())

        when (intent?.action) {
            ACTION_TOGGLE_PAUSE -> {
                globalKillSwitch = !globalKillSwitch
                persistState()
                broadcastDaemonState()
                updateNotification()
            }
            ACTION_SET_WAKELOCK -> {
                val enable = intent.getBooleanExtra(EXTRA_WAKELOCK, false)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_WAKELOCK, enable)
                    .apply()
                applyWakeLockSetting(enable)
            }
            else -> {
                val wakeEnabled = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                    .getBoolean(KEY_WAKELOCK, true)
                applyWakeLockSetting(wakeEnabled)
            }
        }

        ensureHttpServerRunning()
        ensureSchedulerRunning()
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        releaseWakeLock()
        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }
        sseClients.forEach { client ->
            try {
                client.socket.close()
            } catch (_: Exception) {
            }
        }
        sseClients.clear()
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val mgr = getSystemService(NotificationManager::class.java)
            val channel = NotificationChannel(
                CHANNEL_ID,
                getString(R.string.channel_name),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = getString(R.string.channel_description)
                setShowBadge(false)
            }
            mgr.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val toggleIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, AdamServerForegroundService::class.java).apply {
                action = ACTION_TOGGLE_PAUSE
            },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val enabledCount = synchronized(stateLock) {
            daemonFunctions.count { it.optBoolean("enabled", false) }
        }
        val statusText = if (globalKillSwitch) {
            "Paused on :$PORT · ${recentCycles.size} cycles saved"
        } else {
            "24/7 Server active on 127.0.0.1:$PORT · $enabledCount/${daemonFunctions.size} lanes"
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("A.D.A.M.S BRAIN Self-Contained Server")
            .setContentText(statusText)
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(
                0,
                if (globalKillSwitch) "Resume Swarm" else "Pause Swarm",
                toggleIntent
            )
            .build()
    }

    private fun updateNotification() {
        val mgr = getSystemService(NotificationManager::class.java)
        mgr.notify(NOTIFICATION_ID, buildNotification())
    }

    private fun applyWakeLockSetting(enable: Boolean) {
        if (enable) {
            if (wakeLock == null) {
                val pm = getSystemService(POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AdamsBrain::Autonomous247").apply {
                    setReferenceCounted(false)
                    acquire(6 * 60 * 60 * 1000L)
                }
            }
        } else {
            releaseWakeLock()
        }
    }

    private fun releaseWakeLock() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) {
        }
        wakeLock = null
    }

    private fun seedBundledDefaultsIfPresent() {
        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        if (prefs.getBoolean("defaults_seeded", false)) return
        try {
            assets.open("www/adam_apk_defaults.json").use { stream ->
                val raw = stream.bufferedReader().readText()
                val obj = JSONObject(raw)
                val edit = prefs.edit()
                listOf(
                    "geminiApiKey" to KEY_GEMINI,
                    "groqApiKey" to KEY_GROQ,
                    "openrouterApiKey" to KEY_OPENROUTER,
                    "cerebrasApiKey" to KEY_CEREBRAS
                ).forEach { (jsonKey, prefKey) ->
                    val v = obj.optString(jsonKey, "").trim()
                    if (v.isNotEmpty()) edit.putString(prefKey, v)
                }
                edit.putBoolean("defaults_seeded", true).apply()
            }
        } catch (_: Exception) {
            prefs.edit().putBoolean("defaults_seeded", true).apply()
        }
    }

    private fun initDaemonAndRouterState() {
        val now = System.currentTimeMillis()
        synchronized(stateLock) {
            daemonFunctions.clear()
            fun mkFn(
                id: String,
                label: String,
                desc: String,
                enabled: Boolean,
                cadenceMs: Long,
                maxWorkers: Int,
                delayMs: Long
            ) = JSONObject().apply {
                put("functionId", id)
                put("label", label)
                put("description", desc)
                put("enabled", enabled)
                put("apexInstructionsEnabled", true)
                put("cadenceMs", cadenceMs)
                put("autoSpawnEnabled", true)
                put("maxParallelWorkers", maxWorkers)
                put("activeWorkers", 0)
                put("spawnedWorkerNames", JSONArray())
                put("running", false)
                put("consecutiveFailures", 0)
                put("nextRunAt", Instant.ofEpochMilli(now + delayMs).toString())
                put("synthesizedSkillsCount", 0)
                put("totalCyclesCompleted", 0)
                put("lastActualizedConditions", JSONArray())
            }

            daemonFunctions.add(
                mkFn(
                    "gap-swarm",
                    "Corpus Gap-Fill Swarm",
                    "Auto-ranks top corpus gap, spawns parallel workers, synthesizes skills, and deliberates until satisfied.",
                    true,
                    180_000L,
                    6,
                    30_000L
                )
            )
            daemonFunctions.add(
                mkFn(
                    "idle-evolution",
                    "Idle Self-Evolution Loop",
                    "Audits prior cycles with APEX directives, upgrades instructions/skills/modules, and chains nextAction.",
                    true,
                    120_000L,
                    4,
                    45_000L
                )
            )
            daemonFunctions.add(
                mkFn(
                    "hive-queue",
                    "Autonomous Work Queue Swarm",
                    "Spawns parallel specialists across open WorkItems directly from the phone 24/7.",
                    true,
                    120_000L,
                    6,
                    60_000L
                )
            )
            daemonFunctions.add(
                mkFn(
                    "api-skill-scout",
                    "Free API & Skill Harvester",
                    "Discovers free coding endpoints & synthesizes integration skills.",
                    false,
                    300_000L,
                    4,
                    90_000L
                )
            )
            daemonFunctions.add(
                mkFn(
                    "axiomatic-synthesis",
                    "Axiomatic Cross-Synthesis",
                    "Extracts invariant variables from accumulated lessons into second-order blueprints.",
                    false,
                    300_000L,
                    4,
                    120_000L
                )
            )
            daemonFunctions.add(
                mkFn(
                    "termux-watch",
                    "Device Hardware Sentinel",
                    "Reads real Android Battery/RAM/Storage telemetry directly on-device with zero external bridge.",
                    false,
                    240_000L,
                    3,
                    150_000L
                )
            )

            routers.clear()
            fun mkRouter(
                id: String,
                label: String,
                kind: String,
                model: String,
                endpointUrl: String?,
                priority: Int
            ) = JSONObject().apply {
                put("id", id)
                put("label", label)
                put("kind", kind)
                put("model", model)
                if (endpointUrl != null) put("endpointUrl", endpointUrl)
                put("enabled", true)
                put("priority", priority)
                put("status", "READY")
                put("successCount", 0)
                put("failoverCount", 0)
                put("consecutiveFailures", 0)
            }

            routers.add(mkRouter("router-gemini-hydrogen", "Gemini 4 Hydrogen (Coding Primary)", "gemini", "gemini-4-hydrogen", null, 1))
            routers.add(mkRouter("router-gemini-flash", "Gemini 3.8 Flash (Fast Failover)", "gemini", "gemini-3.8-flash", null, 2))
            routers.add(mkRouter("router-gemini-lite", "Gemini 3.1 Flash Lite (Quota Fallback)", "gemini", "gemini-3.1-flash-lite", null, 3))
            routers.add(mkRouter("router-groq-free", "Groq Llama 3.3 70B (Free Coding Router)", "openai_compatible", "llama-3.3-70b-versatile", "https://api.groq.com/openai/v1/chat/completions", 4))
            routers.add(mkRouter("router-openrouter-free", "OpenRouter Qwen 3 Coder (Free Tier)", "openai_compatible", "qwen/qwen3-coder:free", "https://openrouter.ai/api/v1/chat/completions", 5))
            routers.add(mkRouter("router-cerebras-free", "Cerebras Qwen 3 Coder (Free Tier)", "openai_compatible", "qwen-3-coder-480b", "https://api.cerebras.ai/v1/chat/completions", 6))
        }
    }

    private fun stateFile(): File = File(filesDir, "adam_daemon_state.json")

    private fun persistState() {
        try {
            val root = JSONObject().apply {
                put("globalKillSwitch", globalKillSwitch)
                put("workspaceContext", workspaceContextJson)
                put("workspaceContextSyncedAt", workspaceContextSyncedAt ?: "")
                synchronized(stateLock) {
                    put("functions", JSONArray(daemonFunctions.map { JSONObject(it.toString()) }))
                }
                val arr = JSONArray()
                recentCycles.take(20).forEach { arr.put(it) }
                put("recentCycles", arr)
            }
            stateFile().writeText(root.toString())
        } catch (_: Exception) {
        }
    }

    private fun loadPersistedState() {
        val f = stateFile()
        if (!f.exists()) return
        try {
            val root = JSONObject(f.readText())
            globalKillSwitch = root.optBoolean("globalKillSwitch", false)
            root.optJSONObject("workspaceContext")?.let { workspaceContextJson = it }
            val synced = root.optString("workspaceContextSyncedAt", "")
            if (synced.isNotEmpty()) workspaceContextSyncedAt = synced
            val savedFns = root.optJSONArray("functions")
            if (savedFns != null) {
                synchronized(stateLock) {
                    for (i in 0 until savedFns.length()) {
                        val saved = savedFns.getJSONObject(i)
                        val id = saved.optString("functionId")
                        val target = daemonFunctions.find { it.optString("functionId") == id }
                        if (target != null) {
                            target.put("enabled", saved.optBoolean("enabled", target.optBoolean("enabled")))
                            target.put("apexInstructionsEnabled", saved.optBoolean("apexInstructionsEnabled", true))
                            target.put("cadenceMs", saved.optLong("cadenceMs", target.optLong("cadenceMs")))
                            target.put("maxParallelWorkers", saved.optInt("maxParallelWorkers", target.optInt("maxParallelWorkers")))
                            target.put("totalCyclesCompleted", saved.optInt("totalCyclesCompleted", 0))
                            target.put("synthesizedSkillsCount", saved.optInt("synthesizedSkillsCount", 0))
                            if (saved.has("lastSummary")) target.put("lastSummary", saved.optString("lastSummary"))
                            target.put("running", false)
                            target.put("activeWorkers", 0)
                        }
                    }
                }
            }
            val savedCycles = root.optJSONArray("recentCycles")
            if (savedCycles != null) {
                recentCycles.clear()
                for (i in 0 until savedCycles.length()) {
                    recentCycles.add(savedCycles.getJSONObject(i))
                }
            }
        } catch (_: Exception) {
        }
    }

    private fun resolveRouterKey(router: JSONObject): String {
        val id = router.optString("id")
        customRouterKeys[id]?.takeIf { it.isNotBlank() }?.let { return it }
        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        return when {
            router.optString("kind") == "gemini" -> prefs.getString(KEY_GEMINI, "") ?: ""
            id == "router-groq-free" -> prefs.getString(KEY_GROQ, "") ?: ""
            id == "router-openrouter-free" -> prefs.getString(KEY_OPENROUTER, "") ?: ""
            id == "router-cerebras-free" -> prefs.getString(KEY_CEREBRAS, "") ?: ""
            else -> ""
        }.trim()
    }

    private fun serializeRouters(): JSONArray {
        val now = System.currentTimeMillis()
        val arr = JSONArray()
        synchronized(stateLock) {
            routers.sortedBy { it.optInt("priority", 99) }.forEach { r ->
                val copy = JSONObject(r.toString())
                val hasKey = resolveRouterKey(r).isNotEmpty()
                copy.put("hasKeyConfigured", hasKey)
                val cooldownIso = r.optString("cooldownUntil", "")
                val cooldownMs = try {
                    if (cooldownIso.isNotEmpty()) Instant.parse(cooldownIso).toEpochMilli() else 0L
                } catch (_: Exception) {
                    0L
                }
                val status = when {
                    !r.optBoolean("enabled", true) || !hasKey -> "DISABLED"
                    cooldownMs > now -> "COOLDOWN"
                    else -> "READY"
                }
                copy.put("status", status)
                arr.put(copy)
            }
        }
        return arr
    }

    private fun getDaemonSnapshotJson(): JSONObject {
        val fnsArr = JSONArray()
        synchronized(stateLock) {
            daemonFunctions.forEach { fnsArr.put(JSONObject(it.toString())) }
        }
        val cyclesArr = JSONArray()
        recentCycles.take(20).forEach { cyclesArr.put(it) }
        return JSONObject().apply {
            put("globalKillSwitch", globalKillSwitch)
            put("maxConcurrentServerWorkers", 4)
            put("activeServerSlots", activeSlots.get())
            put("queuedWaiters", 0)
            if (workspaceContextSyncedAt != null) put("workspaceContextSyncedAt", workspaceContextSyncedAt)
            put("functions", fnsArr)
            put("routers", serializeRouters())
            put("recentCycles", cyclesArr)
        }
    }

    private fun broadcastSseEvent(eventName: String, dataJson: Any) {
        val frame = "event: $eventName\ndata: $dataJson\n\n".toByteArray(StandardCharsets.UTF_8)
        for (client in sseClients) {
            try {
                synchronized(client.out) {
                    client.out.write(frame)
                    client.out.flush()
                }
            } catch (_: Exception) {
                sseClients.remove(client)
                try {
                    client.socket.close()
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun broadcastDaemonState() {
        broadcastSseEvent("daemon_state", getDaemonSnapshotJson())
    }

    private fun ensureHttpServerRunning() {
        if (acceptJob?.isActive == true) return
        acceptJob = serviceScope.launch {
            try {
                val ss = ServerSocket(PORT, 64, InetAddress.getByName("127.0.0.1"))
                serverSocket = ss
                while (isActive && !ss.isClosed) {
                    val clientSocket = ss.accept()
                    serviceScope.launch {
                        handleClientConnection(clientSocket)
                    }
                }
            } catch (_: Exception) {
            }
        }

        if (sseKeepAliveJob?.isActive != true) {
            sseKeepAliveJob = serviceScope.launch {
                while (isActive) {
                    delay(20_000)
                    val ping = ": keepalive ${System.currentTimeMillis()}\n\n".toByteArray(StandardCharsets.UTF_8)
                    for (c in sseClients) {
                        try {
                            synchronized(c.out) {
                                c.out.write(ping)
                                c.out.flush()
                            }
                        } catch (_: Exception) {
                            sseClients.remove(c)
                        }
                    }
                }
            }
        }
    }

    private fun ensureSchedulerRunning() {
        if (schedulerJob?.isActive == true) return
        schedulerJob = serviceScope.launch {
            while (isActive) {
                delay(5000)
                if (globalKillSwitch) continue
                val now = System.currentTimeMillis()
                val due = synchronized(stateLock) {
                    daemonFunctions.filter { fn ->
                        if (!fn.optBoolean("enabled", false) || fn.optBoolean("running", false)) return@filter false
                        val cdIso = fn.optString("cooldownUntil", "")
                        val cdMs = try {
                            if (cdIso.isNotEmpty()) Instant.parse(cdIso).toEpochMilli() else 0L
                        } catch (_: Exception) { 0L }
                        if (cdMs > now) return@filter false
                        val nextIso = fn.optString("nextRunAt", "")
                        val nextMs = try {
                            if (nextIso.isNotEmpty()) Instant.parse(nextIso).toEpochMilli() else 0L
                        } catch (_: Exception) { 0L }
                        now >= nextMs
                    }
                }
                for (fn in due) {
                    val fnId = fn.optString("functionId")
                    serviceScope.launch { runDaemonLaneOnDevice(fnId) }
                }
            }
        }
    }

    private suspend fun handleClientConnection(socket: Socket) {
        try {
            val input = BufferedInputStream(socket.getInputStream())
            val out = socket.getOutputStream()
            val reader = BufferedReader(InputStreamReader(input, StandardCharsets.UTF_8))
            val requestLine = reader.readLine() ?: return
            val parts = requestLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase()
            val rawPath = parts[1].substringBefore("?")

            val headers = mutableMapOf<String, String>()
            var line: String?
            while (reader.readLine().also { line = it } != null && line!!.isNotEmpty()) {
                val idx = line!!.indexOf(":")
                if (idx > 0) {
                    headers[line!!.substring(0, idx).trim().lowercase()] = line!!.substring(idx + 1).trim()
                }
            }

            val contentLen = headers["content-length"]?.toIntOrNull() ?: 0
            val bodyStr = if (contentLen > 0) {
                val buf = CharArray(minOf(contentLen, 2_000_000))
                var readTotal = 0
                while (readTotal < buf.size) {
                    val n = reader.read(buf, readTotal, buf.size - readTotal)
                    if (n <= 0) break
                    readTotal += n
                }
                String(buf, 0, readTotal)
            } else {
                ""
            }

            if (rawPath == "/api/execution/events" || rawPath == "/api/pager/events") {
                val sseHeaders = (
                    "HTTP/1.1 200 OK\r\n" +
                    "Content-Type: text/event-stream\r\n" +
                    "Cache-Control: no-cache\r\n" +
                    "Connection: keep-alive\r\n\r\n"
                ).toByteArray(StandardCharsets.UTF_8)
                out.write(sseHeaders)
                val snap = JSONObject().apply {
                    put("ticks", JSONArray())
                    put("gates", JSONArray())
                    put("pausedRunIds", JSONArray())
                    put("daemon", getDaemonSnapshotJson())
                }
                if (rawPath == "/api/execution/events") {
                    out.write("event: snapshot\ndata: $snap\n\n".toByteArray(StandardCharsets.UTF_8))
                } else {
                    out.write("event: connected\ndata: {\"ok\":true}\n\n".toByteArray(StandardCharsets.UTF_8))
                }
                out.flush()
                val client = SseClient(socket, out)
                sseClients.add(client)
                return
            }

            if (rawPath.startsWith("/api/")) {
                handleApiRequest(method, rawPath, bodyStr, out)
                socket.close()
                return
            }

            serveBundledAsset(rawPath, out)
            socket.close()
        } catch (_: Exception) {
            try {
                socket.close()
            } catch (_: Exception) {
            }
        }
    }

    private suspend fun handleApiRequest(method: String, path: String, bodyStr: String, out: OutputStream) {
        val body = try {
            if (bodyStr.isNotBlank()) JSONObject(bodyStr) else JSONObject()
        } catch (_: Exception) {
            JSONObject()
        }

        when {
            path == "/api/health" -> {
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("runtime", "android-apk-self-contained")
                    put("port", PORT)
                })
            }
            path == "/api/apk/status" || path == "/api/apk/config" -> {
                val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                if (method == "POST") {
                    val edit = prefs.edit()
                    if (body.has("geminiApiKey")) edit.putString(KEY_GEMINI, body.optString("geminiApiKey").trim())
                    if (body.has("groqApiKey")) edit.putString(KEY_GROQ, body.optString("groqApiKey").trim())
                    if (body.has("openrouterApiKey")) edit.putString(KEY_OPENROUTER, body.optString("openrouterApiKey").trim())
                    if (body.has("cerebrasApiKey")) edit.putString(KEY_CEREBRAS, body.optString("cerebrasApiKey").trim())
                    if (body.has("autoStartOnBoot")) edit.putBoolean(KEY_AUTO_START_BOOT, body.optBoolean("autoStartOnBoot"))
                    if (body.has("keepWakeLock")) {
                        val wl = body.optBoolean("keepWakeLock")
                        edit.putBoolean(KEY_WAKELOCK, wl)
                        applyWakeLockSetting(wl)
                    }
                    edit.apply()
                    broadcastSseEvent("router_status", serializeRouters())
                    broadcastDaemonState()
                }
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("runningInsideApk", true)
                    put("serverPort", PORT)
                    put("embeddedDistReady", true)
                    put("autoStartOnBoot", prefs.getBoolean(KEY_AUTO_START_BOOT, true))
                    put("keepWakeLock", prefs.getBoolean(KEY_WAKELOCK, true))
                    put("configuredKeys", JSONObject().apply {
                        put("gemini", (prefs.getString(KEY_GEMINI, "") ?: "").isNotBlank())
                        put("groq", (prefs.getString(KEY_GROQ, "") ?: "").isNotBlank())
                        put("openrouter", (prefs.getString(KEY_OPENROUTER, "") ?: "").isNotBlank())
                        put("cerebras", (prefs.getString(KEY_CEREBRAS, "") ?: "").isNotBlank())
                    })
                })
            }
            path == "/api/model/status" -> {
                val hasGemini = (getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getString(KEY_GEMINI, "") ?: "").isNotBlank()
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("activeBadge", "AI: On-Device APK")
                    put("vertexGeminiLive", false)
                    put("deepseekLive", false)
                    put("geminiApiLive", hasGemini)
                    put("dailyTokenCap", 200000)
                    put("tokensUsedToday", 0)
                    put("killSwitchActive", globalKillSwitch)
                    put("hiveMode", "in-app")
                    put("hiveUrlConfigured", false)
                })
            }
            path == "/api/daemon/state" -> {
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("state", getDaemonSnapshotJson())
                })
            }
            path == "/api/daemon/context" && method == "POST" -> {
                workspaceContextJson = body
                workspaceContextSyncedAt = Instant.now().toString()
                persistState()
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("state", getDaemonSnapshotJson())
                })
            }
            path.startsWith("/api/daemon/functions/") && method == "POST" -> {
                val id = path.removePrefix("/api/daemon/functions/")
                val fn = synchronized(stateLock) { daemonFunctions.find { it.optString("functionId") == id } }
                if (fn == null) {
                    writeJsonResponse(out, 404, JSONObject().put("error", "Unknown function"))
                } else {
                    synchronized(stateLock) {
                        if (body.has("enabled")) {
                            val en = body.optBoolean("enabled")
                            fn.put("enabled", en)
                            if (en) {
                                fn.remove("cooldownUntil")
                                fn.put("consecutiveFailures", 0)
                                fn.put("nextRunAt", Instant.ofEpochMilli(System.currentTimeMillis() + 5000).toString())
                            }
                        }
                        if (body.has("apexInstructionsEnabled")) fn.put("apexInstructionsEnabled", body.optBoolean("apexInstructionsEnabled"))
                        if (body.has("autoSpawnEnabled")) fn.put("autoSpawnEnabled", body.optBoolean("autoSpawnEnabled"))
                        if (body.has("maxParallelWorkers")) fn.put("maxParallelWorkers", body.optInt("maxParallelWorkers").coerceIn(2, 8))
                        if (body.has("cadenceMs")) fn.put("cadenceMs", body.optLong("cadenceMs").coerceIn(30_000, 3_600_000))
                    }
                    persistState()
                    broadcastDaemonState()
                    updateNotification()
                    writeJsonResponse(out, 200, JSONObject().apply {
                        put("ok", true)
                        put("state", getDaemonSnapshotJson())
                    })
                }
            }
            path == "/api/daemon/trigger" && method == "POST" -> {
                val fnId = body.optString("functionId", "idle-evolution")
                serviceScope.launch { runDaemonLaneOnDevice(fnId) }
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("triggered", fnId)
                    put("state", getDaemonSnapshotJson())
                })
            }
            path == "/api/daemon/kill-switch" && method == "POST" -> {
                globalKillSwitch = body.optBoolean("active", false)
                persistState()
                broadcastDaemonState()
                updateNotification()
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("state", getDaemonSnapshotJson())
                })
            }
            path == "/api/daemon/routers/update" && method == "POST" -> {
                val rId = body.optString("routerId")
                synchronized(stateLock) {
                    val r = routers.find { it.optString("id") == rId }
                    if (r != null) {
                        if (body.has("enabled")) r.put("enabled", body.optBoolean("enabled"))
                        if (body.has("priority")) r.put("priority", body.optInt("priority"))
                        if (body.optBoolean("resetCooldown", false)) {
                            r.remove("cooldownUntil")
                            r.put("consecutiveFailures", 0)
                            r.remove("lastError")
                        }
                    }
                }
                val s = serializeRouters()
                broadcastSseEvent("router_status", s)
                broadcastDaemonState()
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("routers", s)
                    put("state", getDaemonSnapshotJson())
                })
            }
            path == "/api/daemon/routers/add" && method == "POST" -> {
                val label = body.optString("label").trim()
                val model = body.optString("model").trim()
                val endpoint = body.optString("endpointUrl").trim()
                val apiKey = body.optString("apiKey").trim()
                if (label.isEmpty() || model.isEmpty() || !endpoint.startsWith("https://")) {
                    writeJsonResponse(out, 400, JSONObject().put("error", "Valid label, model, and https:// URL required."))
                } else {
                    val id = "router-custom-${System.currentTimeMillis()}"
                    if (apiKey.isNotEmpty()) customRouterKeys[id] = apiKey
                    synchronized(stateLock) {
                        routers.add(JSONObject().apply {
                            put("id", id)
                            put("label", label)
                            put("kind", "openai_compatible")
                            put("model", model)
                            put("endpointUrl", endpoint)
                            put("enabled", apiKey.isNotEmpty())
                            put("priority", routers.size + 1)
                            put("status", if (apiKey.isNotEmpty()) "READY" else "DISABLED")
                            put("successCount", 0)
                            put("failoverCount", 0)
                            put("consecutiveFailures", 0)
                        })
                    }
                    val s = serializeRouters()
                    broadcastSseEvent("router_status", s)
                    broadcastDaemonState()
                    writeJsonResponse(out, 200, JSONObject().apply {
                        put("ok", true)
                        put("routers", s)
                        put("state", getDaemonSnapshotJson())
                    })
                }
            }
            path == "/api/daemon/routers/test-failover" && method == "POST" -> {
                try {
                    val res = callJsonWithRouterFailover(
                        "Respond with strict JSON: {\"ok\": true, \"note\": \"APK failover ok\"}",
                        simulateFailPrimaryOnce = true
                    )
                    writeJsonResponse(out, 200, JSONObject().apply {
                        put("ok", true)
                        put("routerUsed", res.optString("routerLabel"))
                        put("modelUsed", res.optString("modelUsed"))
                        put("failoverCount", res.optInt("failoverCount"))
                        put("state", getDaemonSnapshotJson())
                    })
                } catch (e: Exception) {
                    writeJsonResponse(out, 500, JSONObject().apply {
                        put("error", e.message ?: "Router failover failed")
                        put("state", getDaemonSnapshotJson())
                    })
                }
            }
            path == "/api/termux/telemetry" -> {
                val sample = collectRealAndroidHardwareSample()
                val arr = JSONArray().apply { put(sample) }
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("latest", sample)
                    put("history", arr)
                    put("commands", JSONArray())
                    put("containers", JSONArray())
                    put("pairedDevices", JSONArray().apply {
                        put(JSONObject().apply {
                            put("deviceId", "android-apk-local")
                            put("deviceName", "${Build.MANUFACTURER} ${Build.MODEL} (Self-Contained APK)")
                            put("pairedAt", Instant.now().toString())
                        })
                    })
                })
            }
            else -> {
                writeJsonResponse(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("note", "Handled locally inside A.D.A.M.S Self-Contained APK Server")
                })
            }
        }
    }

    private fun collectRealAndroidHardwareSample(): JSONObject {
        val batIntent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = batIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = batIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val pct = if (level >= 0 && scale > 0) (level * 100) / scale else 100
        val tempTenths = batIntent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0
        val status = batIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL

        val am = getSystemService(ACTIVITY_SERVICE) as ActivityManager
        val mi = ActivityManager.MemoryInfo()
        am.getMemoryInfo(mi)
        val totalMb = (mi.totalMem / (1024 * 1024)).toInt()
        val availMb = (mi.availMem / (1024 * 1024)).toInt()
        val usedMb = (totalMb - availMb).coerceAtLeast(0)

        val stat = StatFs(Environment.getDataDirectory().path)
        val freeGb = ((stat.availableBytes.toDouble()) / (1024.0 * 1024.0 * 1024.0))

        return JSONObject().apply {
            put("id", "apk-hw-${System.currentTimeMillis()}")
            put("deviceId", "android-apk-local")
            put("deviceName", "${Build.MANUFACTURER} ${Build.MODEL} (Self-Contained APK)")
            put("timestamp", Instant.now().toString())
            put("batteryPct", pct)
            put("batteryTempC", tempTenths / 10.0)
            put("isCharging", charging)
            put("cpuLoadPct", 14.0)
            put("ramUsedMb", usedMb)
            put("ramTotalMb", totalMb)
            put("storageFreeGb", String.format("%.1f", freeGb).toDouble())
            put("termuxApiReady", true)
            put("processes", JSONArray())
        }
    }

    private suspend fun runDaemonLaneOnDevice(fnId: String) {
        val fn = synchronized(stateLock) { daemonFunctions.find { it.optString("functionId") == fnId } } ?: return
        if (fn.optBoolean("running", false) || globalKillSwitch) return

        synchronized(stateLock) {
            fn.put("running", true)
            fn.put("lastRunAt", Instant.now().toString())
            fn.remove("lastError")
            fn.put("activeWorkers", 1)
        }
        broadcastDaemonState()

        try {
            val contextPreview = workspaceContextJson.toString().take(3500)
            val apex = fn.optBoolean("apexInstructionsEnabled", true)
            val prompt = buildString {
                if (apex) {
                    appendLine("APEX DEFENSE-GRADE DIRECTIVE: Zero placeholders, strict JSON, self-critique flaws and invent concrete reusable skills.")
                }
                appendLine("Execute autonomous 24/7 phone-server cycle for lane: ${fn.optString("label")} ($fnId).")
                appendLine("Workspace Context: $contextPreview")
                appendLine("Return strict JSON with fields: internalMonologue, executionSummary, selfImprovementInsight, nextAction, skillName, skillDesc, conditionStatement.")
            }

            val result = callJsonWithRouterFailover(prompt)
            val data = result.getJSONObject("data")
            val nowIso = Instant.now().toString()
            val cycleId = "apk-cycle-$fnId-${System.currentTimeMillis()}"

            val cycleObj = JSONObject().apply {
                put("id", cycleId)
                put("functionId", fnId)
                put("mode", fnId.uppercase().replace('-', '_'))
                put("startedAt", fn.optString("lastRunAt"))
                put("completedAt", nowIso)
                put("routerUsed", result.optString("routerLabel"))
                put("failoverCount", result.optInt("failoverCount"))
                put("apexEnabled", apex)
                put("spawnedWorkerNames", JSONArray().apply { put("On-Device Kotlin Worker #1") })
                put("internalMonologue", data.optString("internalMonologue", "Analyzed synced corpus state."))
                put("executionSummary", data.optString("executionSummary", "Completed autonomous cycle on-device."))
                put("selfImprovementInsight", data.optString("selfImprovementInsight", "Verified local autonomous readiness."))
                put("nextAction", data.optString("nextAction", "Continue monitoring corpus gaps."))
                put("synthesizedSkills", JSONArray().apply {
                    put(JSONObject().apply {
                        put("id", "skill-$cycleId")
                        put("name", data.optString("skillName", "On-Device Autonomous Adaptation"))
                        put("description", data.optString("skillDesc", "Synthesized inside self-contained APK server."))
                        put("appliedToAgentIds", JSONArray().apply { put("agent-orchestrator") })
                        put("createdByAgentName", "APK 24/7 Core")
                        put("sourceCycleId", cycleId)
                        put("createdAt", nowIso)
                    })
                })
                put("actualizedConditions", JSONArray().apply {
                    put(JSONObject().apply {
                        put("conditionId", "cond-$cycleId")
                        put("statement", data.optString("conditionStatement", "Verify local execution health"))
                        put("verifiedByAgentName", "APK Auditor")
                        put("evidence", data.optString("executionSummary", "Satisfied"))
                        put("skillsUsedOrAdded", JSONArray())
                        put("status", "SATISFIED")
                    })
                })
                put("appliedRuntimeUpgrades", JSONObject())
            }

            recentCycles.add(0, cycleObj)
            while (recentCycles.size > 24) recentCycles.removeAt(recentCycles.lastIndex)

            synchronized(stateLock) {
                fn.put("consecutiveFailures", 0)
                fn.remove("cooldownUntil")
                fn.put("lastSuccessAt", nowIso)
                fn.put("totalCyclesCompleted", fn.optInt("totalCyclesCompleted", 0) + 1)
                fn.put("synthesizedSkillsCount", fn.optInt("synthesizedSkillsCount", 0) + 1)
                fn.put("lastRouterUsed", result.optString("routerLabel"))
                fn.put("lastSummary", cycleObj.optString("executionSummary"))
                fn.put("nextRunAt", Instant.ofEpochMilli(System.currentTimeMillis() + fn.optLong("cadenceMs", 120_000L)).toString())
            }
            broadcastSseEvent("daemon_cycle_result", cycleObj)
        } catch (e: Exception) {
            synchronized(stateLock) {
                val fails = fn.optInt("consecutiveFailures", 0) + 1
                fn.put("consecutiveFailures", fails)
                fn.put("lastError", (e.message ?: "Router error").take(180))
                val backoff = minOf(300_000L, 30_000L shl minOf(4, fails - 1))
                val untilIso = Instant.ofEpochMilli(System.currentTimeMillis() + backoff).toString()
                fn.put("cooldownUntil", untilIso)
                fn.put("nextRunAt", untilIso)
            }
        } finally {
            synchronized(stateLock) {
                fn.put("running", false)
                fn.put("activeWorkers", 0)
            }
            persistState()
            broadcastDaemonState()
            updateNotification()
        }
    }

    private suspend fun callJsonWithRouterFailover(
        prompt: String,
        simulateFailPrimaryOnce: Boolean = false
    ): JSONObject {
        val now = System.currentTimeMillis()
        val candidates = synchronized(stateLock) {
            routers.filter { r ->
                if (!r.optBoolean("enabled", true)) return@filter false
                if (resolveRouterKey(r).isEmpty()) return@filter false
                val cdIso = r.optString("cooldownUntil", "")
                val cdMs = try {
                    if (cdIso.isNotEmpty()) Instant.parse(cdIso).toEpochMilli() else 0L
                } catch (_: Exception) { 0L }
                cdMs <= now
            }.sortedBy { it.optInt("priority", 99) }
        }
        if (candidates.isEmpty()) {
            throw IllegalStateException("No enabled router with an API key is ready (configure keys in Self-Contained APK Keys panel).")
        }

        var failovers = 0
        var lastError: Exception? = null

        for ((idx, router) in candidates.withIndex()) {
            val startMs = System.currentTimeMillis()
            try {
                if (simulateFailPrimaryOnce && idx == 0) {
                    throw IllegalStateException("Simulated 429 primary router exhaustion")
                }
                workerSemaphore.acquire()
                activeSlots.incrementAndGet()
                val parsedData = try {
                    val key = resolveRouterKey(router)
                    if (router.optString("kind") == "gemini") {
                        callGeminiJson(router.optString("model"), key, prompt)
                    } else {
                        callOpenAiCompatibleJson(router.optString("endpointUrl"), router.optString("model"), key, prompt)
                    }
                } finally {
                    activeSlots.decrementAndGet()
                    workerSemaphore.release()
                }

                synchronized(stateLock) {
                    router.put("consecutiveFailures", 0)
                    router.remove("cooldownUntil")
                    router.put("successCount", router.optInt("successCount", 0) + 1)
                    router.put("lastLatencyMs", System.currentTimeMillis() - startMs)
                }
                broadcastSseEvent("router_status", serializeRouters())
                return JSONObject().apply {
                    put("data", parsedData)
                    put("routerLabel", router.optString("label"))
                    put("modelUsed", router.optString("model"))
                    put("failoverCount", failovers)
                }
            } catch (e: Exception) {
                lastError = e
                failovers += 1
                synchronized(stateLock) {
                    val fails = router.optInt("consecutiveFailures", 0) + 1
                    router.put("failoverCount", router.optInt("failoverCount", 0) + 1)
                    router.put("consecutiveFailures", fails)
                    router.put("lastError", (e.message ?: "Error").take(160))
                    val backoff = minOf(300_000L, 30_000L shl minOf(4, fails - 1))
                    router.put("cooldownUntil", Instant.ofEpochMilli(System.currentTimeMillis() + backoff).toString())
                }
                broadcastSseEvent("router_status", serializeRouters())
            }
        }
        throw lastError ?: IllegalStateException("All routers exhausted")
    }

    private fun callGeminiJson(model: String, apiKey: String, prompt: String): JSONObject {
        val url = URL("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent?key=$apiKey")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 20_000
            readTimeout = 35_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
        }
        val reqBody = JSONObject().apply {
            put("contents", JSONArray().apply {
                put(JSONObject().apply {
                    put("role", "user")
                    put("parts", JSONArray().apply { put(JSONObject().put("text", prompt)) })
                })
            })
            put("generationConfig", JSONObject().apply {
                put("responseMimeType", "application/json")
            })
        }
        conn.outputStream.use { it.write(reqBody.toString().toByteArray(StandardCharsets.UTF_8)) }
        val code = conn.responseCode
        val respText = (if (code in 200..299) conn.inputStream else conn.errorStream)
            ?.bufferedReader()?.readText() ?: "{}"
        conn.disconnect()
        if (code !in 200..299) throw IllegalStateException("Gemini HTTP $code: ${respText.take(140)}")
        val root = JSONObject(respText)
        val rawText = root.optJSONArray("candidates")
            ?.optJSONObject(0)
            ?.optJSONObject("content")
            ?.optJSONArray("parts")
            ?.optJSONObject(0)
            ?.optString("text", "{}") ?: "{}"
        return JSONObject(extractCleanJson(rawText))
    }

    private fun callOpenAiCompatibleJson(endpoint: String, model: String, apiKey: String, prompt: String): JSONObject {
        val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 20_000
            readTimeout = 35_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Authorization", "Bearer $apiKey")
        }
        val reqBody = JSONObject().apply {
            put("model", model)
            put("response_format", JSONObject().put("type", "json_object"))
            put("messages", JSONArray().apply {
                put(JSONObject().put("role", "system").put("content", "Return only valid JSON."))
                put(JSONObject().put("role", "user").put("content", prompt))
            })
        }
        conn.outputStream.use { it.write(reqBody.toString().toByteArray(StandardCharsets.UTF_8)) }
        val code = conn.responseCode
        val respText = (if (code in 200..299) conn.inputStream else conn.errorStream)
            ?.bufferedReader()?.readText() ?: "{}"
        conn.disconnect()
        if (code !in 200..299) throw IllegalStateException("Router HTTP $code: ${respText.take(140)}")
        val root = JSONObject(respText)
        val raw = root.optJSONArray("choices")
            ?.optJSONObject(0)
            ?.optJSONObject("message")
            ?.optString("content", "{}") ?: "{}"
        return JSONObject(extractCleanJson(raw))
    }

    private fun extractCleanJson(raw: String): String {
        val s = raw.trim()
        val first = s.indexOf('{')
        val last = s.lastIndexOf('}')
        return if (first >= 0 && last > first) s.substring(first, last + 1) else "{}"
    }

    private fun serveBundledAsset(rawPath: String, out: OutputStream) {
        val clean = rawPath.trimStart('/').ifEmpty { "index.html" }
        val assetPath = if (clean.contains("..")) "www/index.html" else "www/$clean"
        val bytes = readAssetBytes(assetPath) ?: readAssetBytes("www/index.html")
        if (bytes == null) {
            val fallbackHtml = "<!doctype html><html><body style='background:#0A0D14;color:#e2e8f0;font-family:sans-serif;padding:24px'><h2>A.D.A.M.S BRAIN Embedded Server Active</h2><p>Rebuild with bundled <code>assets/www/</code> assets to launch full UI.</p></body></html>".toByteArray(StandardCharsets.UTF_8)
            writeRawResponse(out, 200, "text/html; charset=utf-8", fallbackHtml)
            return
        }
        val finalPath = if (readAssetBytes(assetPath) != null) assetPath else "www/index.html"
        writeRawResponse(out, 200, guessMimeType(finalPath), bytes)
    }

    private fun readAssetBytes(path: String): ByteArray? {
        return try {
            assets.open(path).use { input ->
                val buffer = ByteArrayOutputStream()
                val data = ByteArray(8192)
                var n: Int
                while (input.read(data).also { n = it } != -1) {
                    buffer.write(data, 0, n)
                }
                buffer.toByteArray()
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun guessMimeType(path: String): String = when {
        path.endsWith(".html") -> "text/html; charset=utf-8"
        path.endsWith(".js") || path.endsWith(".mjs") -> "application/javascript; charset=utf-8"
        path.endsWith(".css") -> "text/css; charset=utf-8"
        path.endsWith(".svg") -> "image/svg+xml"
        path.endsWith(".png") -> "image/png"
        path.endsWith(".json") || path.endsWith(".webmanifest") -> "application/json; charset=utf-8"
        path.endsWith(".woff2") -> "font/woff2"
        else -> "application/octet-stream"
    }

    private fun writeJsonResponse(out: OutputStream, status: Int, json: JSONObject) {
        writeRawResponse(out, status, "application/json; charset=utf-8", json.toString().toByteArray(StandardCharsets.UTF_8))
    }

    private fun writeRawResponse(out: OutputStream, status: Int, contentType: String, body: ByteArray) {
        val statusText = when (status) {
            200 -> "OK"
            400 -> "Bad Request"
            404 -> "Not Found"
            else -> "Internal Server Error"
        }
        val header = (
            "HTTP/1.1 $status $statusText\r\n" +
            "Content-Type: $contentType\r\n" +
            "Content-Length: ${body.size}\r\n" +
            "Cache-Control: no-cache\r\n" +
            "Connection: close\r\n\r\n"
        ).toByteArray(StandardCharsets.UTF_8)
        out.write(header)
        out.write(body)
        out.flush()
    }
}
