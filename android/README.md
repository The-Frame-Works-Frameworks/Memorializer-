# A.D.A.M.S BRAIN — Self-Contained 24/7 Android APK

This Android project packages the **entire A.D.A.M.S BRAIN web UI** (`app/src/main/assets/www/`) and an **embedded localhost HTTP + SSE + Autonomy server (`AdamServerForegroundService.kt` on `127.0.0.1:3847`)** inside a single Android APK.

## What runs inside the APK with zero outside wiring
- **24/7 Embedded Server (`START_STICKY` ForegroundService)**: Starts immediately when the APK opens and automatically on phone boot (`BootReceiver`).
- **Offline Bundled Frontend**: `MainActivity` loads `http://127.0.0.1:3847/` straight from the APK's own bundled server.
- **Direct On-Device Hardware Telemetry**: Reads Android `BatteryManager`, `ActivityManager`, and `StatFs` directly without any external Termux script or laptop server.
- **Built-In Free Coding Router Failover**: Enter your Gemini, Groq, OpenRouter, or Cerebras API keys directly inside the app's **Self-Contained APK** panel (stored privately on device) — no `.env` files needed.

## Build the APK
1. **GitHub Actions (Zero Local Tools)**: Push the exported ZIP to any GitHub repo and run **Build Self-Contained Android APK** under the Actions tab to download `app-debug.apk`.
2. **Android Studio**: Open the `android/` folder in Android Studio and click **Build -> Build APK(s)**.
3. **Command Line (with Gradle 8.11+ & Android SDK)**: `gradle assembleDebug` inside `android/`.
