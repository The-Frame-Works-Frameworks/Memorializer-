import type {
  A2uiEnvelopeMessage,
  TermuxCommandRecord,
  TermuxContainerSpec,
  TermuxProcessInfo,
  TermuxTelemetrySample,
} from '../types';

export interface TermuxPresetAction {
  id: string;
  label: string;
  description: string;
  command: string;
  category: TermuxCommandRecord['category'];
  tone: 'sky' | 'emerald' | 'amber';
}

export const TERMUX_PRESETS: TermuxPresetAction[] = [
  {
    id: 'ps',
    label: 'Processes (ps)',
    description: 'Snapshot active PIDs, CPU %, and memory usage',
    command: 'ps -A -o pid,comm,%cpu,%mem',
    category: 'process',
    tone: 'sky',
  },
  {
    id: 'top',
    label: 'Top Snapshot',
    description: 'Batch top reading of highest CPU consumers',
    command: 'top -bn1 | head -n 20',
    category: 'process',
    tone: 'sky',
  },
  {
    id: 'battery',
    label: 'Battery Status',
    description: 'termux-battery-status JSON charge & temperature',
    command: 'termux-battery-status',
    category: 'termux_api',
    tone: 'emerald',
  },
  {
    id: 'wifi',
    label: 'Wi-Fi Info',
    description: 'termux-wifi-connectioninfo SSID, IP & link speed',
    command: 'termux-wifi-connectioninfo',
    category: 'termux_api',
    tone: 'emerald',
  },
  {
    id: 'toast',
    label: 'Phone Toast',
    description: 'Show a native Android toast notification via Termux:API',
    command: 'termux-toast "A.D.A.M.S BRAIN Connected"',
    category: 'termux_api',
    tone: 'amber',
  },
  {
    id: 'notify',
    label: 'Push Notification',
    description: 'Post a persistent Android status notification',
    command: 'termux-notification --title "A.D.A.M." --content "Rift telemetry online"',
    category: 'termux_api',
    tone: 'amber',
  },
  {
    id: 'tts',
    label: 'Device TTS Speak',
    description: 'Speak aloud on phone hardware using termux-tts-speak',
    command: 'termux-tts-speak "A.D.A.M. Termux link is synchronized."',
    category: 'termux_api',
    tone: 'amber',
  },
  {
    id: 'clipboard',
    label: 'Clipboard Get',
    description: 'Read current Android clipboard text securely',
    command: 'termux-clipboard-get',
    category: 'termux_api',
    tone: 'sky',
  },
  {
    id: 'storage',
    label: 'Storage (df -h)',
    description: 'Check Android filesystem usage and free space',
    command: 'df -h',
    category: 'telemetry',
    tone: 'sky',
  },
  {
    id: 'ram',
    label: 'Memory (free -m)',
    description: 'Inspect available RAM, buffers, and swap usage',
    command: 'free -m',
    category: 'telemetry',
    tone: 'emerald',
  },
  {
    id: 'vibrate',
    label: 'Haptic Ping',
    description: 'Trigger short haptic vibration via termux-vibrate',
    command: 'termux-vibrate -d 180',
    category: 'termux_api',
    tone: 'amber',
  },
  {
    id: 'torch',
    label: 'Torch On',
    description: 'Enable device camera flashlight via termux-torch',
    command: 'termux-torch on',
    category: 'termux_api',
    tone: 'amber',
  },
  {
    id: 'sensors',
    label: 'Sensor List',
    description: 'Enumerate available Android hardware sensors',
    command: 'termux-sensor -l',
    category: 'termux_api',
    tone: 'sky',
  },
];

export const PROCESS_UI_PRESETS: {
  id: string;
  label: string;
  description: string;
  intent: string;
}[] = [
  {
    id: 'compression-studio',
    label: 'Archive Compression Studio',
    description: 'Interactive tar, zstd, and zip tool with level slider, paths, savings chart, and live CLI preview',
    intent: 'Create a helpful, intuitive Archive & Compression Studio UI for Termux supporting zstd, tar.gz, zip, and xz with a compression level slider (1-19), source and output paths, a compression ratio vs speed chart, live command preview, and proactive mobile tips',
  },
  {
    id: 'media-shrinker',
    label: 'FFmpeg Media Studio',
    description: 'Transcode, resize resolution, trim audio bitrate, and shrink phone videos cleanly',
    intent: 'Create an intuitive FFmpeg Media Transcoding Studio UI for Termux with preset quality slider (CRF 18-32), codec selector (H.264, H.265, Opus Audio), input/output paths, bitrate savings chart, and live ffmpeg command preview',
  },
  {
    id: 'rsync-backup',
    label: 'Smart Folder Backup (rsync)',
    description: 'Incremental folder sync & dry-run inspector over local storage or SSH',
    intent: 'Create a proactive Smart Folder Sync & Backup UI powered by rsync for Termux with dry-run toggle, bandwidth limit slider, exclude filter presets, transfer estimate chart, and one-click preview',
  },
  {
    id: 'ssh-tunnel',
    label: 'SSH Tunnel & Keys Console',
    description: 'Manage port forwarding, local ports, and Android Termux remote access safely',
    intent: 'Create a clear, helpful SSH Tunnel & Remote Shell Studio for Termux opensshd on port 8022 with port selector, local forward input, keepalive toggle, live ssh command preview, and connection check buttons',
  },
];

export const DOCKER_STACK_PRESETS = PROCESS_UI_PRESETS;

export async function fetchTermuxTelemetry(): Promise<{
  latest: TermuxTelemetrySample | null;
  history: TermuxTelemetrySample[];
  commands: TermuxCommandRecord[];
  containers: TermuxContainerSpec[];
  pairedDevices: { deviceId: string; deviceName: string; pairedAt: string }[];
}> {
  const res = await fetch('/api/termux/telemetry');
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to fetch Termux telemetry.');
  }
  return {
    latest: data.latest || null,
    history: Array.isArray(data.history) ? data.history : [],
    commands: Array.isArray(data.commands) ? data.commands : [],
    containers: Array.isArray(data.containers) ? data.containers : [],
    pairedDevices: Array.isArray(data.pairedDevices) ? data.pairedDevices : [],
  };
}

export async function pushTermuxTelemetrySample(
  sample: Partial<TermuxTelemetrySample>
): Promise<{ sample: TermuxTelemetrySample; containers: TermuxContainerSpec[] }> {
  const res = await fetch('/api/termux/telemetry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sample),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to push Termux telemetry sample.');
  }
  return {
    sample: data.sample as TermuxTelemetrySample,
    containers: Array.isArray(data.containers) ? data.containers : [],
  };
}

export async function enqueueTermuxCommand(params: {
  deviceId?: string;
  command: string;
  label?: string;
  category?: TermuxCommandRecord['category'];
  confirmed?: boolean;
}): Promise<TermuxCommandRecord> {
  const res = await fetch('/api/termux/commands', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to enqueue Termux command.');
  }
  return data.command as TermuxCommandRecord;
}

export async function approveOrCompleteTermuxCommand(
  id: string,
  payload: {
    status?: 'COMPLETED' | 'FAILED';
    output?: string;
    exitCode?: number;
    approved?: boolean;
  }
): Promise<TermuxCommandRecord> {
  const res = await fetch(`/api/termux/commands/${encodeURIComponent(id)}/result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to update Termux command.');
  }
  return data.command as TermuxCommandRecord;
}

export async function triggerTermuxInstantA2ui(params?: {
  title?: string;
  subtitle?: string;
}): Promise<{ surfaceId: string; messages: A2uiEnvelopeMessage[] }> {
  const res = await fetch('/api/termux/instant-a2ui', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params || {}),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to instantiate Termux A2UI surface.');
  }
  return {
    surfaceId: data.surfaceId,
    messages: Array.isArray(data.messages) ? data.messages : [],
  };
}

export async function generateTermuxProcessUi(params: {
  intent?: string;
  process?: TermuxProcessInfo;
  container?: Partial<TermuxContainerSpec>;
}): Promise<{
  surfaceId: string;
  container: TermuxContainerSpec;
  messages: A2uiEnvelopeMessage[];
  spokenSummary: string;
}> {
  const res = await fetch('/api/termux/generate-process-ui', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to synthesize Termux Process UI.');
  }
  return {
    surfaceId: data.surfaceId,
    container: data.container as TermuxContainerSpec,
    messages: Array.isArray(data.messages) ? data.messages : [],
    spokenSummary: String(data.spokenSummary || ''),
  };
}

export const generateTermuxDockerUi = generateTermuxProcessUi;

export function generateUnifiedTermuxBridgeScript(appUrl: string): string {
  const baseUrl = (appUrl || 'http://localhost:3000').replace(/\/+$/, '');
  return `#!/usr/bin/env python3
"""
A.D.A.M.S BRAIN — Unified Termux, Termux:API & Generative Pseudo-Container Companion Daemon
Runs natively inside Android Termux (with Termux:API + optional proot-distro).

Note: Non-rooted Android Termux runs processes in userland (or proot-distro) rather than kernel cgroup Docker.
This bridge treats managed background services + live PIDs as container units with per-unit logs & signals.

Setup inside Termux:
  pkg update && pkg install -y python termux-api procps coreutils
  python3 adam_termux_full_bridge.py
"""
import json
import os
import shlex
import socket
import subprocess
import time
import urllib.error
import urllib.request

BASE_URL = os.environ.get("ADAM_BASE_URL", "${baseUrl}")
DEVICE_ID = os.environ.get("ADAM_DEVICE_ID", f"termux-{socket.gethostname()}")
DEVICE_NAME = os.environ.get("ADAM_DEVICE_NAME", f"Android Termux ({socket.gethostname()})")
POLL_SECONDS = float(os.environ.get("ADAM_POLL_SECONDS", "3.0"))
CONTAINER_LOG_DIR = os.path.expanduser("~/.adam_containers/logs")
os.makedirs(CONTAINER_LOG_DIR, exist_ok=True)

SAFE_ALLOWED_BINARIES = {
    "termux-battery-status",
    "termux-toast",
    "termux-notification",
    "termux-tts-speak",
    "termux-clipboard-get",
    "termux-clipboard-set",
    "termux-wifi-connectioninfo",
    "termux-volume",
    "termux-vibrate",
    "termux-torch",
    "termux-sensor",
    "termux-location",
    "termux-telephony-deviceinfo",
    "termux-camera-info",
    "ps",
    "top",
    "df",
    "free",
    "uname",
    "uptime",
    "whoami",
    "pgrep",
    "ss",
    "lsof",
    "ls",
    "du",
    "stat",
    "file",
    "ffprobe",
    "tail",
    "head",
    "proot-distro",
}


def http_json(method: str, path: str, payload=None, timeout: int = 12):
    url = f"{BASE_URL}{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8") or "{}")


def run_cmd_capture(args, timeout: int = 8) -> str:
    proc = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
    return (proc.stdout or proc.stderr or "").strip()


def read_mem_info():
    total_mb = 4096
    used_mb = 1800
    try:
        mem = {}
        with open("/proc/meminfo", "r", encoding="utf-8") as fh:
            for line in fh:
                parts = line.split()
                if len(parts) >= 2:
                    mem[parts[0].rstrip(":")] = int(parts[1]) // 1024
        total_mb = mem.get("MemTotal", 4096)
        avail_mb = mem.get("MemAvailable", total_mb // 2)
        used_mb = max(0, total_mb - avail_mb)
    except Exception:
        pass
    return used_mb, total_mb


def read_cpu_pct():
    try:
        with open("/proc/loadavg", "r", encoding="utf-8") as fh:
            load1 = float(fh.read().split()[0])
        cores = max(1, os.cpu_count() or 4)
        return round(min(100.0, (load1 / cores) * 100.0), 1)
    except Exception:
        return 18.0


def infer_image_for_proc(name: str, cmdline: str) -> str:
    joined = f"{name} {cmdline}".lower()
    if "python" in joined:
        return "python:3.11-termux"
    if "node" in joined:
        return "node:20-termux"
    if "sshd" in joined:
        return "openssh:termux"
    if "termux" in joined:
        return "termux-api:ipc"
    if "proot" in joined:
        return "proot-distro:linux"
    if "redis" in joined:
        return "redis:termux"
    return f"termux/{os.path.basename(name or 'proc')}:live"


def read_processes():
    procs = []
    try:
        out = run_cmd_capture(["ps", "-A", "-o", "pid,stat,%cpu,%mem,comm,args"], timeout=5)
        for line in out.splitlines()[1:24]:
            parts = line.split(None, 5)
            if len(parts) >= 5:
                try:
                    pid = int(parts[0])
                    stat = parts[1][:1] or "S"
                    cpu = float(parts[2])
                    mem_pct = float(parts[3])
                    comm = parts[4]
                    cmdline = parts[5] if len(parts) > 5 else comm
                    procs.append({
                        "pid": pid,
                        "name": comm,
                        "cpuPct": cpu,
                        "memMb": round(mem_pct * 40.0, 1),
                        "state": stat,
                        "image": infer_image_for_proc(comm, cmdline),
                        "containerName": f"tmx-{os.path.basename(comm)}-{pid}",
                        "commandLine": cmdline[:140],
                    })
                except ValueError:
                    continue
    except Exception:
        pass
    return procs


def collect_telemetry():
    bat_pct = 85
    bat_temp = None
    is_charging = False
    api_ready = False
    wifi_ssid = None

    try:
        bat_raw = run_cmd_capture(["termux-battery-status"], timeout=4)
        if bat_raw.startswith("{"):
            bat = json.loads(bat_raw)
            bat_pct = int(bat.get("percentage", bat_pct))
            bat_temp = bat.get("temperature")
            is_charging = str(bat.get("status", "")).upper() in ("CHARGING", "FULL")
            api_ready = True
    except Exception:
        pass

    try:
        wifi_raw = run_cmd_capture(["termux-wifi-connectioninfo"], timeout=4)
        if wifi_raw.startswith("{"):
            wifi = json.loads(wifi_raw)
            wifi_ssid = wifi.get("ssid") or None
    except Exception:
        pass

    ram_used, ram_total = read_mem_info()
    return {
        "deviceId": DEVICE_ID,
        "deviceName": DEVICE_NAME,
        "batteryPct": bat_pct,
        "batteryTempC": bat_temp,
        "isCharging": is_charging,
        "cpuLoadPct": read_cpu_pct(),
        "ramUsedMb": ram_used,
        "ramTotalMb": ram_total,
        "wifiSsid": wifi_ssid,
        "termuxApiReady": api_ready,
        "processes": read_processes(),
    }


def execute_queued_command(cmd_rec: dict):
    cmd_id = cmd_rec["id"]
    raw_cmd = str(cmd_rec.get("command", "")).strip()
    is_confirmed_shell = not cmd_rec.get("requiresApproval", False)

    try:
        # Managed container launch macro (only when explicitly approved!)
        if raw_cmd.startswith("ADAM_CONTAINER_START:") and is_confirmed_shell:
            _, rest = raw_cmd.split(":", 1)
            cname, spawn_cmd = rest.split(":", 1)
            safe_name = "".join(c for c in cname if c.isalnum() or c in "-_") or "service"
            log_path = os.path.join(CONTAINER_LOG_DIR, f"{safe_name}.log")
            with open(log_path, "ab") as lf:
                child = subprocess.Popen(
                    ["sh", "-c", spawn_cmd],
                    stdout=lf,
                    stderr=subprocess.STDOUT,
                    start_new_session=True,
                )
            http_json("POST", f"/api/termux/commands/{cmd_id}/result", {
                "status": "COMPLETED",
                "output": f"Started Termux managed container '{safe_name}' (PID {child.pid}) -> log {log_path}",
                "exitCode": 0,
            })
            return

        if raw_cmd.startswith("ADAM_CONTAINER_LOGS:"):
            _, cname = raw_cmd.split(":", 1)
            safe_name = "".join(c for c in cname if c.isalnum() or c in "-_") or "service"
            log_path = os.path.join(CONTAINER_LOG_DIR, f"{safe_name}.log")
            if not os.path.exists(log_path):
                out = f"No managed log file at {log_path} yet."
            else:
                out = run_cmd_capture(["tail", "-n", "40", log_path], timeout=5)
            http_json("POST", f"/api/termux/commands/{cmd_id}/result", {
                "status": "COMPLETED",
                "output": out or "(empty log)",
                "exitCode": 0,
            })
            return

        tokens = shlex.split(raw_cmd)
        if not tokens:
            raise ValueError("Empty command")
        binary = os.path.basename(tokens[0])

        if binary not in SAFE_ALLOWED_BINARIES and not is_confirmed_shell:
            raise PermissionError(f"Blocked unapproved binary: {binary}")

        if ("|" in raw_cmd and binary in ("top", "ps")) or not (binary in SAFE_ALLOWED_BINARIES):
            proc = subprocess.run(["sh", "-c", raw_cmd], capture_output=True, text=True, timeout=15)
        else:
            proc = subprocess.run(tokens, capture_output=True, text=True, timeout=15)

        output = (proc.stdout or "") + (("\\n" + proc.stderr) if proc.stderr else "")
        http_json("POST", f"/api/termux/commands/{cmd_id}/result", {
            "status": "COMPLETED" if proc.returncode == 0 else "FAILED",
            "output": output.strip() or "(no output)",
            "exitCode": proc.returncode,
        })
    except Exception as exc:
        http_json("POST", f"/api/termux/commands/{cmd_id}/result", {
            "status": "FAILED",
            "output": f"Bridge error: {exc}",
            "exitCode": 1,
        })


def main():
    print(f"[A.D.A.M. Termux Container Bridge] Connecting {DEVICE_NAME} -> {BASE_URL}")
    tick = 0
    while True:
        try:
            if tick % 2 == 0:
                sample = collect_telemetry()
                http_json("POST", "/api/termux/telemetry", sample)
            pending = http_json("GET", "/api/termux/commands?status=QUEUED")
            for cmd_rec in pending.get("commands", []):
                dev = cmd_rec.get("deviceId", "*")
                if dev in ("*", DEVICE_ID):
                    print(f"[Exec] {cmd_rec.get('command')}")
                    execute_queued_command(cmd_rec)
        except urllib.error.URLError as err:
            print(f"[Network] Waiting for A.D.A.M. server: {err}")
        except Exception as exc:
            print(f"[Warn] Loop tick error: {exc}")
        tick += 1
        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
`;
}
