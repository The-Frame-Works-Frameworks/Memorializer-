export interface AdamAndroidBridgeApi {
  isSelfContainedApk?: () => boolean;
  getLocalServerUrl?: () => string;
  isBatteryOptimizationIgnored?: () => boolean;
  requestBatteryExemption?: () => void;
  setAutoStartOnBoot?: (enabled: boolean) => void;
  setWakeLockEnabled?: (enabled: boolean) => void;
}

declare global {
  interface Window {
    AdamAndroidBridge?: AdamAndroidBridgeApi;
  }
}

export interface ApkConfiguredKeysStatus {
  gemini: boolean;
  groq: boolean;
  openrouter: boolean;
  cerebras: boolean;
}

export interface ApkRuntimeStatus {
  ok: boolean;
  runningInsideApk: boolean;
  serverPort: number;
  embeddedApkPort?: number;
  embeddedDistReady: boolean;
  androidProjectReady?: boolean;
  autoStartOnBoot: boolean;
  keepWakeLock: boolean;
  configuredKeys: ApkConfiguredKeysStatus;
}

export interface ApkConfigUpdatePayload {
  geminiApiKey?: string;
  groqApiKey?: string;
  openrouterApiKey?: string;
  cerebrasApiKey?: string;
  autoStartOnBoot?: boolean;
  keepWakeLock?: boolean;
}

export function getAndroidBridge(): AdamAndroidBridgeApi | null {
  if (typeof window === 'undefined') return null;
  return window.AdamAndroidBridge ?? null;
}

export function isRunningInsideSelfContainedApk(): boolean {
  const bridge = getAndroidBridge();
  if (bridge && typeof bridge.isSelfContainedApk === 'function') {
    try {
      return Boolean(bridge.isSelfContainedApk());
    } catch {
      return false;
    }
  }
  return false;
}

export async function fetchApkRuntimeStatus(): Promise<ApkRuntimeStatus> {
  const res = await fetch('/api/apk/status');
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

export async function saveApkRuntimeConfig(
  payload: ApkConfigUpdatePayload
): Promise<ApkRuntimeStatus> {
  const bridge = getAndroidBridge();
  if (bridge) {
    if (typeof payload.autoStartOnBoot === 'boolean' && bridge.setAutoStartOnBoot) {
      try {
        bridge.setAutoStartOnBoot(payload.autoStartOnBoot);
      } catch {}
    }
    if (typeof payload.keepWakeLock === 'boolean' && bridge.setWakeLockEnabled) {
      try {
        bridge.setWakeLockEnabled(payload.keepWakeLock);
      } catch {}
    }
  }

  const res = await fetch('/api/apk/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

export async function exportSelfContainedApkZip(includeKeys: boolean): Promise<void> {
  const res = await fetch('/api/apk/export-zip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ includeKeys }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error || `Failed to export APK bundle (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'adams-brain-self-contained-apk.zip';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
