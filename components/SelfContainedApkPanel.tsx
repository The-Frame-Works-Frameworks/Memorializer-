import React, { useCallback, useEffect, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  KeyRound,
  Loader2,
  Power,
  RefreshCw,
  Server,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  type ApkRuntimeStatus,
  exportSelfContainedApkZip,
  fetchApkRuntimeStatus,
  getAndroidBridge,
  isRunningInsideSelfContainedApk,
  saveApkRuntimeConfig,
} from '../services/apkBundleService';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';

interface SelfContainedApkPanelProps {
  defaultExpanded?: boolean;
  compact?: boolean;
}

export const SelfContainedApkPanel: React.FC<SelfContainedApkPanelProps> = ({
  defaultExpanded = false,
  compact = false,
}) => {
  const { refreshDaemonState } = useAdamRiftSession();
  const insideApk = isRunningInsideSelfContainedApk();

  const [expanded, setExpanded] = useState(defaultExpanded || insideApk);
  const [status, setStatus] = useState<ApkRuntimeStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingKeys, setSavingKeys] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [batteryExempt, setBatteryExempt] = useState<boolean>(false);

  const [geminiKey, setGeminiKey] = useState('');
  const [groqKey, setGroqKey] = useState('');
  const [openrouterKey, setOpenrouterKey] = useState('');
  const [cerebrasKey, setCerebrasKey] = useState('');
  const [includeKeysInZip, setIncludeKeysInZip] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchApkRuntimeStatus();
      setStatus(data);
      const bridge = getAndroidBridge();
      if (bridge && typeof bridge.isBatteryOptimizationIgnored === 'function') {
        try {
          setBatteryExempt(Boolean(bridge.isBatteryOptimizationIgnored()));
        } catch {}
      }
    } catch (err: any) {
      setNotice(err?.message || 'Unable to query APK runtime server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleToggleBootStart = async () => {
    if (!status) return;
    setNotice(null);
    try {
      const next = await saveApkRuntimeConfig({
        autoStartOnBoot: !status.autoStartOnBoot,
      });
      setStatus(next);
    } catch (err: any) {
      setNotice(err?.message || 'Failed to update boot setting.');
    }
  };

  const handleToggleWakeLock = async () => {
    if (!status) return;
    setNotice(null);
    try {
      const next = await saveApkRuntimeConfig({
        keepWakeLock: !status.keepWakeLock,
      });
      setStatus(next);
    } catch (err: any) {
      setNotice(err?.message || 'Failed to update wake lock setting.');
    }
  };

  const handleSaveRouterKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingKeys) return;
    setSavingKeys(true);
    setNotice(null);
    try {
      const payload: Record<string, string> = {};
      if (geminiKey.trim()) payload.geminiApiKey = geminiKey.trim();
      if (groqKey.trim()) payload.groqApiKey = groqKey.trim();
      if (openrouterKey.trim()) payload.openrouterApiKey = openrouterKey.trim();
      if (cerebrasKey.trim()) payload.cerebrasApiKey = cerebrasKey.trim();

      if (Object.keys(payload).length === 0) {
        setNotice('Enter at least one API key before saving.');
        return;
      }

      const next = await saveApkRuntimeConfig(payload);
      setStatus(next);
      setGeminiKey('');
      setGroqKey('');
      setOpenrouterKey('');
      setCerebrasKey('');
      await refreshDaemonState();
      setNotice(
        insideApk
          ? 'Router keys stored locally in Android Private Preferences and activated.'
          : 'Router keys saved into server memory and free coding routers.'
      );
    } catch (err: any) {
      setNotice(err?.message || 'Failed to save router keys.');
    } finally {
      setSavingKeys(false);
    }
  };

  const handleExportApkZip = async () => {
    if (exportingZip) return;
    setExportingZip(true);
    setNotice(null);
    try {
      await exportSelfContainedApkZip(includeKeysInZip);
      setNotice(
        'Downloaded adams-brain-self-contained-apk.zip with pre-bundled UI & 24/7 ForegroundService.'
      );
    } catch (err: any) {
      setNotice(err?.message || 'APK bundle export failed.');
    } finally {
      setExportingZip(false);
    }
  };

  const configuredCount = status
    ? Object.values(status.configuredKeys || {}).filter(Boolean).length
    : 0;

  return (
    <section
      className={`bg-void border border-white/10 rounded-md ${
        compact ? 'p-3' : 'p-4'
      } space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2 text-left cursor-pointer"
        >
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
          <Smartphone className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="text-xs font-semibold text-parchment">
            Self-Contained 24/7 Android APK Runtime
          </span>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            · {insideApk || status?.runningInsideApk ? 'APK Embedded Server (127.0.0.1:3847)' : `Web Builder (:3000 -> :${status?.embeddedApkPort || 3847})`}
            {' · '}
            {configuredCount}/4 router keys active
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadStatus}
            disabled={loading}
            className="px-2 py-1 bg-charcoal border border-white/10 hover:border-white/25 text-[11px] text-slate-300 rounded inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {!insideApk && (
            <button
              type="button"
              onClick={handleExportApkZip}
              disabled={exportingZip}
              className="px-3 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-100 text-[11px] font-medium rounded inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {exportingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {exportingZip ? 'Packaging APK Bundle...' : 'Export Self-Contained APK (.zip)'}
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-3 py-2 bg-charcoal border border-sky-400/35 rounded text-[11px] font-mono text-sky-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {expanded && (
        <div className="space-y-4 pt-2 border-t border-white/10">
          {/* Runtime Mode & Zero-Wiring Guarantees */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
            <div className="p-2.5 bg-charcoal border border-white/10 rounded space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-parchment">
                <Server className="w-3.5 h-3.5 text-emerald-300" />
                Embedded On-Device Server
              </div>
              <p className="text-slate-400 leading-relaxed">
                Starts an isolated Kotlin HTTP/1.1 + SSE server directly inside the Android ForegroundService on 127.0.0.1:3847 with bundled web assets in assets/www/. Zero Termux scripts or PC server needed.
              </p>
            </div>

            <div className="p-2.5 bg-charcoal border border-white/10 rounded space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-parchment">
                <Power className="w-3.5 h-3.5 text-sky-300" />
                Boot &amp; Screen-Off Persistence
              </div>
              <p className="text-slate-400 leading-relaxed">
                BootReceiver auto-launches the 24/7 swarm engine on phone restart or app update. Hold-Partial-WakeLock keeps coroutine scheduler ticks running cleanly with no external wiring.
              </p>
            </div>

            <div className="p-2.5 bg-charcoal border border-white/10 rounded space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-parchment">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                On-Device Failover &amp; Telemetry
              </div>
              <p className="text-slate-400 leading-relaxed">
                Reads real Android BatteryManager, ActivityManager RAM, and StatFs disk stats natively, and automatically switches between Gemini, Groq, OpenRouter, and Cerebras on quota/errors.
              </p>
            </div>
          </div>

          {/* 24/7 Android Service Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-charcoal border border-white/10 rounded text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(status?.autoStartOnBoot ?? true)}
                  onChange={handleToggleBootStart}
                  className="accent-emerald-400"
                />
                Auto-start 24/7 daemon on Android boot
              </label>

              <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(status?.keepWakeLock ?? true)}
                  onChange={handleToggleWakeLock}
                  className="accent-emerald-400"
                />
                Hold background CPU WakeLock
              </label>
            </div>

            {insideApk && (
              <div className="flex items-center gap-2">
                {batteryExempt ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Battery Doze Unrestricted
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      getAndroidBridge()?.requestBatteryExemption?.();
                      setTimeout(loadStatus, 1200);
                    }}
                    className="px-2.5 py-1 bg-amber-400/15 border border-amber-400/45 text-amber-100 text-[11px] rounded inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <BatteryCharging className="w-3.5 h-3.5" />
                    Exempt from Android Battery Optimization
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Zero-.env Router Key Vault */}
          <form
            onSubmit={handleSaveRouterKeys}
            className="p-3 bg-charcoal border border-white/10 rounded space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-parchment">
                <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                Zero-Wiring Router API Key Vault
              </div>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                Gemini: {status?.configuredKeys.gemini ? 'Ready' : 'Not set'} · Groq:{' '}
                {status?.configuredKeys.groq ? 'Ready' : 'Not set'} · OpenRouter:{' '}
                {status?.configuredKeys.openrouter ? 'Ready' : 'Not set'} · Cerebras:{' '}
                {status?.configuredKeys.cerebras ? 'Ready' : 'Not set'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={
                  status?.configuredKeys.gemini
                    ? 'Gemini key (Configured)'
                    : 'Gemini API Key (AIza...)'
                }
                autoComplete="off"
                className="bg-void border border-white/15 focus:border-amber-400/60 rounded px-2.5 py-1.5 text-[11px] font-mono text-parchment focus:outline-none"
              />
              <input
                type="password"
                value={groqKey}
                onChange={(e) => setGroqKey(e.target.value)}
                placeholder={
                  status?.configuredKeys.groq
                    ? 'Groq key (Configured)'
                    : 'Groq Key (gsk_...)'
                }
                autoComplete="off"
                className="bg-void border border-white/15 focus:border-amber-400/60 rounded px-2.5 py-1.5 text-[11px] font-mono text-parchment focus:outline-none"
              />
              <input
                type="password"
                value={openrouterKey}
                onChange={(e) => setOpenrouterKey(e.target.value)}
                placeholder={
                  status?.configuredKeys.openrouter
                    ? 'OpenRouter key (Configured)'
                    : 'OpenRouter Key (sk-or-...)'
                }
                autoComplete="off"
                className="bg-void border border-white/15 focus:border-amber-400/60 rounded px-2.5 py-1.5 text-[11px] font-mono text-parchment focus:outline-none"
              />
              <input
                type="password"
                value={cerebrasKey}
                onChange={(e) => setCerebrasKey(e.target.value)}
                placeholder={
                  status?.configuredKeys.cerebras
                    ? 'Cerebras key (Configured)'
                    : 'Cerebras Key (csk-...)'
                }
                autoComplete="off"
                className="bg-void border border-white/15 focus:border-amber-400/60 rounded px-2.5 py-1.5 text-[11px] font-mono text-parchment focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeKeysInZip}
                  onChange={(e) => setIncludeKeysInZip(e.target.checked)}
                  className="accent-emerald-400"
                />
                Embed saved keys inside exported personal APK (adam_apk_defaults.json) — keep ZIP private if checked
              </label>

              <button
                type="submit"
                disabled={savingKeys}
                className="px-3 py-1.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-100 text-[11px] font-medium rounded cursor-pointer disabled:opacity-50"
              >
                {savingKeys ? 'Saving...' : 'Save & Activate Router Keys'}
              </button>
            </div>
          </form>

          {!insideApk && (
            <div className="p-3 bg-charcoal border border-white/10 rounded text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 max-w-2xl">
                <div className="font-semibold text-parchment">
                  Build Installable APK with Zero Local Android SDK
                </div>
                <p className="text-slate-400">
                  Export includes the complete Android project in <span className="font-mono text-slate-200">android/</span>, pre-built web UI in <span className="font-mono text-slate-200">assets/www/</span>, and <span className="font-mono text-slate-200">.github/workflows/build-android-apk.yml</span> (push to GitHub Actions for a 2-minute <span className="font-mono text-slate-200">app-debug.apk</span> download, or open in Android Studio).
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportApkZip}
                disabled={exportingZip}
                className="px-3 py-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-100 text-xs font-medium rounded inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
              >
                {exportingZip ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Download Self-Contained APK Bundle (.zip)
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
