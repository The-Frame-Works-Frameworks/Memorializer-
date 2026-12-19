import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Terminal,
  Activity,
  BatteryCharging,
  Cpu,
  HardDrive,
  Send,
  Sparkles,
  Copy,
  Check,
  Download,
  RefreshCw,
  ShieldCheck,
  Play,
  Pause,
  Square,
  Box,
  FileText,
  Layers,
} from 'lucide-react';
import type {
  A2uiUserAction,
  Archive,
  TermuxCommandRecord,
  TermuxContainerSpec,
  TermuxProcessInfo,
  TermuxTelemetrySample,
} from '../types';
import {
  PROCESS_UI_PRESETS,
  TERMUX_PRESETS,
  approveOrCompleteTermuxCommand,
  enqueueTermuxCommand,
  fetchTermuxTelemetry,
  generateTermuxProcessUi,
  generateUnifiedTermuxBridgeScript,
  pushTermuxTelemetrySample,
  triggerTermuxInstantA2ui,
} from '../services/termuxService';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import { A2uiSurfaceRenderer } from './A2uiSurfaceRenderer';
import { SelfContainedApkPanel } from './SelfContainedApkPanel';

interface TermuxControlViewProps {
  archive: Archive;
  onUpdateArchive: (updated: Archive) => void;
}

export const TermuxControlView: React.FC<TermuxControlViewProps> = ({
  archive,
  onUpdateArchive,
}) => {
  const {
    a2uiSurfaces,
    dispatchA2uiMessages,
    updateA2uiLocalData,
    dismissA2uiSurface,
    speakResponse,
    ensureAudioUnlocked,
  } = useAdamRiftSession();

  const [telemetryHistory, setTelemetryHistory] = useState<
    TermuxTelemetrySample[]
  >(() => archive.termuxTelemetry || []);
  const [commands, setCommands] = useState<TermuxCommandRecord[]>(
    () => archive.termuxCommands || []
  );
  const [containers, setContainers] = useState<TermuxContainerSpec[]>(
    () => archive.termuxContainers || []
  );
  const [dockerPrompt, setDockerPrompt] = useState('');
  const [generatingKey, setGeneratingKey] = useState<string | null>(null);
  const [expandedContainerId, setExpandedContainerId] = useState<string | null>(
    null
  );
  const [customCmd, setCustomCmd] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [confirmShellNow, setConfirmShellNow] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isBlooming, setIsBlooming] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedBridge, setCopiedBridge] = useState(false);
  const [showBridgeCode, setShowBridgeCode] = useState(false);

  const appOrigin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'http://localhost:3000';
  const bridgeScript = useMemo(
    () => generateUnifiedTermuxBridgeScript(appOrigin),
    [appOrigin]
  );

  const persistSnapshotToArchive = useCallback(
    (
      nextHist: TermuxTelemetrySample[],
      nextCmds: TermuxCommandRecord[],
      nextCtrs: TermuxContainerSpec[]
    ) => {
      onUpdateArchive({
        ...archive,
        termuxTelemetry: nextHist.slice(0, 30),
        termuxCommands: nextCmds.slice(0, 40),
        termuxContainers: nextCtrs.slice(0, 30),
      });
    },
    [archive, onUpdateArchive]
  );

  const syncFromServer = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchTermuxTelemetry();
      if (data.history.length > 0) setTelemetryHistory(data.history);
      if (data.commands.length > 0) setCommands(data.commands);
      if (data.containers.length > 0) setContainers(data.containers);
    } catch {
      // Offline or un-paired state handled gracefully
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    syncFromServer();
    const es = new EventSource('/api/pager/events');
    es.addEventListener('termux_telemetry', (ev: any) => {
      try {
        const sample = JSON.parse(ev.data || '{}') as TermuxTelemetrySample;
        if (!sample?.id) return;
        setTelemetryHistory((prev) => [sample, ...prev].slice(0, 40));
      } catch {}
    });
    es.addEventListener('termux_containers', (ev: any) => {
      try {
        const ctrs = JSON.parse(ev.data || '[]') as TermuxContainerSpec[];
        if (Array.isArray(ctrs)) {
          setContainers(ctrs);
        }
      } catch {}
    });
    es.addEventListener('termux_command', (ev: any) => {
      try {
        const rec = JSON.parse(ev.data || '{}') as TermuxCommandRecord;
        if (!rec?.id) return;
        setCommands((prev) => {
          const filtered = prev.filter((c) => c.id !== rec.id);
          return [rec, ...filtered].slice(0, 40);
        });
      } catch {}
    });
    return () => {
      es.close();
    };
  }, [syncFromServer]);

  const latest = telemetryHistory[0] || null;

  const dockerA2uiSurfaces = useMemo(() => {
    return Object.values(a2uiSurfaces).filter(
      (s) =>
        s.ready &&
        (s.surfaceId.startsWith('tmx-docker-') ||
          s.surfaceId.startsWith('termux-a2ui-'))
    );
  }, [a2uiSurfaces]);

  const handleRunCommand = async (params: {
    command: string;
    label: string;
    category: TermuxCommandRecord['category'];
    confirmed?: boolean;
  }) => {
    setFeedback(null);
    try {
      const rec = await enqueueTermuxCommand(params);
      const nextCmds = [rec, ...commands.filter((c) => c.id !== rec.id)].slice(
        0,
        40
      );
      setCommands(nextCmds);
      persistSnapshotToArchive(telemetryHistory, nextCmds, containers);
      setFeedback(
        rec.status === 'AWAITING_APPROVAL'
          ? `Staged "${rec.label}" below for explicit confirmation before Android shell execution.`
          : `Queued "${rec.label}" for connected Termux bridge.`
      );
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to enqueue Termux command.');
    }
  };

  const handleApprovePending = async (cmd: TermuxCommandRecord) => {
    try {
      const updated = await approveOrCompleteTermuxCommand(cmd.id, {
        approved: true,
      });
      const nextCmds = commands.map((c) =>
        c.id === updated.id ? updated : c
      );
      setCommands(nextCmds);
      persistSnapshotToArchive(telemetryHistory, nextCmds, containers);
      setFeedback(`Approved and queued "${cmd.label}".`);
    } catch (err: any) {
      setFeedback(err?.message || 'Approval failed.');
    }
  };

  const handleGenerateDockerUi = async (params: {
    key: string;
    intent?: string;
    process?: TermuxProcessInfo;
    container?: TermuxContainerSpec;
  }) => {
    setGeneratingKey(params.key);
    setFeedback(null);
    try {
      const res = await generateTermuxProcessUi({
        intent: params.intent,
        process: params.process,
        container: params.container,
      });
      if (res.messages.length > 0) {
        dispatchA2uiMessages(res.messages);
      }
      const nextCtrs = [
        res.container,
        ...containers.filter(
          (c) => c.id !== res.container.id && c.name !== res.container.name
        ),
      ].slice(0, 30);
      setContainers(nextCtrs);
      setExpandedContainerId(res.container.id);
      persistSnapshotToArchive(telemetryHistory, commands, nextCtrs);
      ensureAudioUnlocked();
      if (res.spokenSummary) {
        speakResponse(res.spokenSummary).catch(() => {});
      }
      setFeedback(
        `Built interactive UI "${res.container.name}" — adjust controls live below or on the Rift.`
      );
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to synthesize Termux Process UI.');
    } finally {
      setGeneratingKey(null);
    }
  };

  const handleInlineA2uiAction = async (action: A2uiUserAction) => {
    if (action.actionName === 'dismiss_surface') {
      dismissA2uiSurface(action.surfaceId);
      return;
    }
    if (action.actionName === 'run_termux_command') {
      await handleRunCommand({
        command: String(
          action.context?.command || 'ps -A -o pid,comm,%cpu,%mem'
        ),
        label: String(
          action.context?.label || action.context?.command || 'Termux'
        ),
        category: (action.context?.category || 'process') as any,
      });
      return;
    }
    if (action.actionName === 'speak_surface' && action.context?.text) {
      ensureAudioUnlocked();
      speakResponse(String(action.context.text)).catch(() => {});
    }
  };

  const handlePushSampleTelemetry = async () => {
    setFeedback(null);
    try {
      const res = await pushTermuxTelemetrySample({
        deviceId: 'termux-preview-node',
        deviceName: 'Android Termux Node',
        batteryPct: Math.round(72 + Math.random() * 24),
        batteryTempC: Number((31.2 + Math.random() * 4.5).toFixed(1)),
        isCharging: true,
        cpuLoadPct: Number((18 + Math.random() * 42).toFixed(1)),
        ramUsedMb: Math.round(2400 + Math.random() * 1800),
        ramTotalMb: 8192,
        storageFreeGb: 46.4,
        wifiSsid: 'Local-Mesh-5G',
        termuxApiReady: true,
        processes: [
          {
            pid: 2018,
            name: 'tar + zstd backup',
            image: 'zstd + tar (Termux)',
            containerName: 'archive-compression-studio',
            ports: [],
            uptime: '12m',
            commandLine: 'tar --zstd -cvf ~/backups/docs.tar.zst ~/storage/shared/Documents',
            cpuPct: Number((18 + Math.random() * 14).toFixed(1)),
            memMb: 92,
            state: 'R',
          },
          {
            pid: 2092,
            name: 'ffmpeg transcoder',
            image: 'ffmpeg 7.x (Termux)',
            containerName: 'ffmpeg-media-studio',
            ports: [],
            uptime: '6m',
            commandLine: 'ffmpeg -i ~/Movies/clip.mp4 -vcodec libx265 -crf 24 ~/Movies/clip_small.mp4',
            cpuPct: Number((26 + Math.random() * 18).toFixed(1)),
            memMb: 284,
            state: 'R',
          },
          {
            pid: 2014,
            name: 'python adam_bridge.py',
            image: 'python:3.11-termux',
            containerName: 'tmx-adam-bridge',
            ports: ['3000:ipc'],
            uptime: '42m',
            commandLine: 'python3 adam_termux_full_bridge.py',
            cpuPct: Number((3 + Math.random() * 4).toFixed(1)),
            memMb: 64,
            state: 'R',
          },
          {
            pid: 2311,
            name: 'sshd',
            image: 'openssh:termux',
            containerName: 'tmx-sshd-tunnel',
            ports: ['8022:8022'],
            uptime: '5h 12m',
            commandLine: 'sshd -D -p 8022',
            cpuPct: 0.9,
            memMb: 14,
            state: 'S',
          },
        ],
      });
      const nextHist = [res.sample, ...telemetryHistory].slice(0, 40);
      const nextCtrs =
        res.containers.length > 0 ? res.containers : containers;
      setTelemetryHistory(nextHist);
      setContainers(nextCtrs);
      persistSnapshotToArchive(nextHist, commands, nextCtrs);
      setFeedback(
        `Synced sample telemetry & loaded ${nextCtrs.length} interactive Termux processes (try "Build Helpful UI" on tar+zstd or ffmpeg).`
      );
    } catch (err: any) {
      setFeedback(err?.message || 'Sample push failed.');
    }
  };

  const handleBloomRiftA2ui = async () => {
    setIsBlooming(true);
    try {
      const { messages } = await triggerTermuxInstantA2ui({
        title: 'Termux Process & API Control',
        subtitle: latest
          ? `${latest.deviceName} · Battery ${latest.batteryPct}% · CPU ${latest.cpuLoadPct}%`
          : 'Live Android telemetry chart & clickable Termux:API actions',
      });
      if (messages.length > 0) {
        dispatchA2uiMessages(messages);
        ensureAudioUnlocked();
        speakResponse(
          'Instantiated live Termux telemetry chart and interactive device controls directly on the Rift.'
        ).catch(() => {});
      }
      setFeedback(
        'Bloomed interactive Termux chart + button deck onto the Living Rift.'
      );
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to instantiate Termux A2UI.');
    } finally {
      setIsBlooming(false);
    }
  };

  const chartSeriesData = useMemo(() => {
    return [...telemetryHistory]
      .slice(0, 14)
      .reverse()
      .map((s) => ({
        time: s.timestamp.slice(11, 19) || 'tick',
        cpu: Number(s.cpuLoadPct || 0),
        ramPct: Math.round(
          (Number(s.ramUsedMb || 0) /
            Math.max(1, Number(s.ramTotalMb || 1))) *
            100
        ),
        battery: Number(s.batteryPct || 0),
      }));
  }, [telemetryHistory]);

  const procChartData = useMemo(() => {
    return (latest?.processes || []).slice(0, 8).map((p) => ({
      name: (p.containerName || p.name).slice(0, 16),
      cpu: p.cpuPct,
      mem: p.memMb,
    }));
  }, [latest]);

  const handleCopyBridge = async () => {
    try {
      await navigator.clipboard.writeText(bridgeScript);
      setCopiedBridge(true);
      setTimeout(() => setCopiedBridge(false), 2000);
    } catch {}
  };

  const handleDownloadBridge = () => {
    const blob = new Blob([bridgeScript], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'adam_termux_full_bridge.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header & Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <Terminal className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-semibold text-parchment">
              Termux Process UI Studio &amp; Companion
            </h3>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-sky-300">
              {latest ? latest.deviceName : 'Awaiting companion'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Turns any Termux process or CLI task (compression, video transcoding, backups, SSH, Python tools) into a helpful, ready-to-use interactive UI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={syncFromServer}
            disabled={isLoading}
            className="px-2.5 py-1.5 bg-void border border-white/15 hover:border-white/30 text-xs text-slate-200 rounded-md inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={handlePushSampleTelemetry}
            className="px-2.5 py-1.5 bg-void border border-white/15 hover:border-emerald-400/45 text-xs text-emerald-200 rounded-md inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Activity className="w-3.5 h-3.5" />
            Load Sample Processes
          </button>
          <button
            type="button"
            onClick={handleBloomRiftA2ui}
            disabled={isBlooming}
            className="px-3 py-1.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-xs font-medium text-amber-100 rounded-md inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isBlooming ? 'Blooming...' : 'Bloom Rift Telemetry'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-3 py-2 bg-void border border-sky-400/40 rounded-md text-xs font-mono text-sky-200 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-white cursor-pointer text-[10px] shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <SelfContainedApkPanel compact />

      {/* Proactive Process UI Builder & Domain App Presets */}
      <div className="p-4 bg-void border border-white/15 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="text-xs font-semibold text-parchment">
              Proactive Termux Micro-App Builder
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Builds sliders, selectors, smart tips, charts &amp; live CLI commands for any task
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!dockerPrompt.trim() || generatingKey) return;
            const p = dockerPrompt.trim();
            setDockerPrompt('');
            handleGenerateDockerUi({ key: 'prompt', intent: p });
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={dockerPrompt}
            onChange={(e) => setDockerPrompt(e.target.value)}
            placeholder="Describe what you want to control (e.g. Compression studio for tar & zstd, FFmpeg clip compressor, SQLite browser)..."
            className="flex-1 min-w-[240px] bg-charcoal border border-white/15 focus:border-amber-400/60 rounded px-3 py-2 text-xs font-mono text-parchment focus:outline-none"
          />
          <button
            type="submit"
            disabled={!dockerPrompt.trim() || Boolean(generatingKey)}
            className="px-3.5 py-2 bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/55 text-xs font-medium text-amber-100 rounded inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" />
            {generatingKey === 'prompt' ? 'Building UI...' : 'Create Helpful UI'}
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {PROCESS_UI_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={Boolean(generatingKey)}
              title={preset.description}
              onClick={() =>
                handleGenerateDockerUi({
                  key: preset.id,
                  intent: preset.intent,
                })
              }
              className="px-2.5 py-1.5 bg-charcoal hover:bg-white/5 border border-white/15 hover:border-amber-400/45 rounded text-xs text-slate-200 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40"
            >
              <Sparkles className="w-3 h-3 text-amber-300" />
              <span>
                {generatingKey === preset.id ? 'Building...' : preset.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Interactive Generated Process UIs (Center Stage · Synced with Rift) */}
      {dockerA2uiSurfaces.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs font-mono text-amber-200">
            <span>
              Active Interactive Process UIs ({dockerA2uiSurfaces.length}) · Controls update live commands below &amp; on the Rift
            </span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {dockerA2uiSurfaces.slice(0, 4).map((surface) => (
              <A2uiSurfaceRenderer
                key={surface.surfaceId}
                surface={surface}
                onAction={handleInlineA2uiAction}
                onUpdateLocalData={updateA2uiLocalData}
                onDismiss={dismissA2uiSurface}
              />
            ))}
          </div>
        </div>
      )}

      {/* Discovered Termux Processes (1-Click Helpful UI Synthesis) */}
      <div className="p-4 bg-void border border-white/10 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-parchment">
            <Box className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Discovered Termux Processes ({containers.length})</span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Click "Build Helpful UI" on any process to instantiate custom domain controls
          </span>
        </div>

        {containers.length === 0 ? (
          <div className="py-5 text-center space-y-2 border border-dashed border-white/10 rounded-md">
            <p className="text-xs font-mono text-slate-400">
              No Termux processes reported yet. Try a preset above (like Archive Compression Studio), load sample processes, or pair your phone below.
            </p>
            <button
              type="button"
              onClick={handlePushSampleTelemetry}
              className="px-3 py-1.5 bg-charcoal border border-emerald-400/45 text-xs font-mono text-emerald-200 rounded cursor-pointer"
            >
              Load Sample Processes
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {containers.map((ctr) => {
              const ramPct = Math.min(
                100,
                Math.round(
                  (ctr.memMb / Math.max(1, ctr.memLimitMb || 512)) * 100
                )
              );
              const isExpanded = expandedContainerId === ctr.id;
              const isGeneratingThis = generatingKey === ctr.id;
              return (
                <div
                  key={ctr.id}
                  className="p-3 bg-charcoal border border-white/15 rounded-lg space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-semibold text-parchment truncate">
                        {ctr.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5 tabular-nums">
                        {ctr.image} · {ctr.status}
                        {ctr.pid ? ` · PID ${ctr.pid}` : ''}
                        {ctr.ports.length > 0 ? ` · ${ctr.ports.join(', ')}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Resource Bars (tabular numerals) */}
                  <div className="grid grid-cols-2 gap-2.5 text-[10px] font-mono tabular-nums">
                    <div>
                      <div className="flex justify-between text-slate-400 mb-0.5">
                        <span>CPU</span>
                        <span className="text-sky-200">{ctr.cpuPct}%</span>
                      </div>
                      <div className="h-1.5 bg-void border border-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-sky-400"
                          style={{
                            width: `${Math.min(100, Math.max(3, ctr.cpuPct))}%`,
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-400 mb-0.5">
                        <span>MEM</span>
                        <span className="text-amber-200">{ctr.memMb} MB</span>
                      </div>
                      <div className="h-1.5 bg-void border border-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${Math.max(3, ramPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="text-[10px] font-mono text-slate-400 truncate bg-void border border-white/10 rounded px-2 py-1">
                    $ {ctr.command}
                  </div>

                  {/* Process Interactive UI & Lifecycle Bar */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      disabled={Boolean(generatingKey)}
                      onClick={() =>
                        handleGenerateDockerUi({
                          key: ctr.id,
                          container: ctr,
                          intent: `Create a helpful, intuitive, domain-specific interactive micro-app UI tailored specifically to "${ctr.name}" (${ctr.image}) running command "${ctr.command}" with practical sliders, selectors, proactive tips, benchmark chart, and ready-to-run actions.`,
                        })
                      }
                      className="px-2.5 py-1 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-100 rounded text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3 h-3" />
                      {isGeneratingThis ? 'Building...' : 'Build Helpful UI'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setExpandedContainerId(isExpanded ? null : ctr.id);
                        handleRunCommand({
                          command: `ADAM_CONTAINER_LOGS:${ctr.name}`,
                          label: `Tail Logs · ${ctr.name}`,
                          category: 'process',
                        });
                      }}
                      className="px-2 py-1 bg-void hover:bg-white/5 border border-white/15 text-slate-200 rounded text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-3 h-3 text-sky-400" />
                      Logs
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleRunCommand({
                          command: `ADAM_CONTAINER_START:${ctr.name}:${ctr.command}`,
                          label: `Run Task · ${ctr.name}`,
                          category: 'custom_shell',
                        })
                      }
                      className="px-2 py-1 bg-void hover:bg-white/5 border border-white/15 text-emerald-200 rounded text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" />
                      Start
                    </button>

                    {ctr.pid && (
                      <button
                        type="button"
                        onClick={() =>
                          handleRunCommand({
                            command:
                              ctr.status === 'paused'
                                ? `kill -CONT ${ctr.pid}`
                                : `kill -STOP ${ctr.pid}`,
                            label:
                              ctr.status === 'paused'
                                ? `Resume PID ${ctr.pid}`
                                : `Pause PID ${ctr.pid}`,
                            category: 'custom_shell',
                          })
                        }
                        className="px-2 py-1 bg-void hover:bg-white/5 border border-white/15 text-amber-200 rounded text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Pause className="w-3 h-3" />
                        {ctr.status === 'paused' ? 'Resume' : 'Pause'}
                      </button>
                    )}

                    {ctr.pid && (
                      <button
                        type="button"
                        onClick={() =>
                          handleRunCommand({
                            command: `kill -TERM ${ctr.pid}`,
                            label: `Stop ${ctr.name} (PID ${ctr.pid})`,
                            category: 'custom_shell',
                          })
                        }
                        className="px-2 py-1 bg-void hover:bg-rose-950/40 border border-white/15 hover:border-rose-400/50 text-rose-200 rounded text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Square className="w-3 h-3" />
                        Stop
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 mb-1">
                          Process Details &amp; Output
                        </div>
                        <pre className="p-2 bg-void border border-white/10 rounded text-[10px] font-mono text-emerald-200/90 max-h-28 overflow-auto whitespace-pre-wrap">
                          {(ctr.logs || []).join('\n')}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Telemetry Summary KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
        <div className="p-3 bg-void border border-white/10 rounded-lg">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
            <Cpu className="w-3.5 h-3.5 text-sky-400" /> CPU Load
          </div>
          <div className="text-lg font-semibold text-parchment mt-1">
            {latest ? `${latest.cpuLoadPct}%` : '—'}
          </div>
          <div className="text-[10px] text-slate-500">
            {latest
              ? `${latest.processes.length} tracked PIDs`
              : 'No sample yet'}
          </div>
        </div>

        <div className="p-3 bg-void border border-white/10 rounded-lg">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
            <HardDrive className="w-3.5 h-3.5 text-amber-400" /> Memory Usage
          </div>
          <div className="text-lg font-semibold text-parchment mt-1">
            {latest ? `${latest.ramUsedMb} MB` : '—'}
          </div>
          <div className="text-[10px] text-slate-500">
            {latest ? `of ${latest.ramTotalMb} MB total` : 'RAM telemetry'}
          </div>
        </div>

        <div className="p-3 bg-void border border-white/10 rounded-lg">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" /> Battery
          </div>
          <div className="text-lg font-semibold text-parchment mt-1">
            {latest ? `${latest.batteryPct}%` : '—'}
          </div>
          <div className="text-[10px] text-slate-500">
            {latest
              ? `${latest.isCharging ? 'Charging' : 'On Battery'}${
                  latest.batteryTempC ? ` · ${latest.batteryTempC}°C` : ''
                }`
              : 'termux-battery-status'}
          </div>
        </div>

        <div className="p-3 bg-void border border-white/10 rounded-lg">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" /> Termux:API
          </div>
          <div className="text-lg font-semibold text-parchment mt-1">
            {latest?.termuxApiReady ? 'READY' : 'STANDBY'}
          </div>
          <div className="text-[10px] text-slate-500 truncate">
            {latest?.wifiSsid
              ? `Wi-Fi: ${latest.wifiSsid}`
              : 'Run Python bridge on phone'}
          </div>
        </div>
      </div>

      {/* Live Recharts Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-3.5 bg-void border border-white/10 rounded-lg space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 tabular-nums">
            <span>CPU %, RAM %, &amp; Battery History</span>
            <span className="text-slate-500">
              {chartSeriesData.length} ticks
            </span>
          </div>
          <div className="h-48 w-full">
            {chartSeriesData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500">
                Click "Sync Sample Containers" or start the Termux companion to plot live telemetry.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartSeriesData}
                  margin={{ top: 8, right: 10, left: -18, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="time"
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                  />
                  <YAxis
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    domain={[0, 100]}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b0e14',
                      borderColor: 'rgba(255,255,255,0.18)',
                      fontSize: '11px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cpu"
                    name="CPU %"
                    stroke="#38bdf8"
                    fill="#38bdf8"
                    fillOpacity={0.2}
                  />
                  <Area
                    type="monotone"
                    dataKey="ramPct"
                    name="RAM %"
                    stroke="#f59e0b"
                    fill="#f59e0b"
                    fillOpacity={0.15}
                  />
                  <Area
                    type="monotone"
                    dataKey="battery"
                    name="Battery %"
                    stroke="#10b981"
                    fill="#10b981"
                    fillOpacity={0.1}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="p-3.5 bg-void border border-white/10 rounded-lg space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 tabular-nums">
            <span>Per-Container CPU &amp; Memory Footprint</span>
            <span className="text-slate-500">
              {procChartData.length} units
            </span>
          </div>
          <div className="h-48 w-full">
            {procChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500">
                Container resource bars appear once Termux reports PIDs.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={procChartData}
                  margin={{ top: 8, right: 10, left: -18, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                  />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b0e14',
                      borderColor: 'rgba(255,255,255,0.18)',
                      fontSize: '11px',
                    }}
                  />
                  <Bar
                    dataKey="cpu"
                    name="CPU %"
                    fill="#38bdf8"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="mem"
                    name="RAM MB"
                    fill="#f59e0b"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Termux:API & Process Quick Button Grid */}
      <div className="p-3.5 bg-void border border-white/10 rounded-lg space-y-3">
        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
          One-Click Termux &amp; Termux:API Triggers
        </div>
        <div className="flex flex-wrap gap-2">
          {TERMUX_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={`${preset.description} (${preset.command})`}
              onClick={() =>
                handleRunCommand({
                  command: preset.command,
                  label: preset.label,
                  category: preset.category,
                })
              }
              className="px-2.5 py-1.5 bg-charcoal hover:bg-white/5 border border-white/15 hover:border-sky-400/50 rounded-md text-xs text-parchment cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Play className="w-3 h-3 text-sky-400" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        {/* Custom Command Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!customCmd.trim()) return;
            handleRunCommand({
              command: customCmd.trim(),
              label: customLabel.trim() || customCmd.trim().slice(0, 38),
              category: 'custom_shell',
              confirmed: confirmShellNow,
            });
            setCustomCmd('');
            setCustomLabel('');
          }}
          className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={customCmd}
            onChange={(e) => setCustomCmd(e.target.value)}
            placeholder="Custom Termux command (e.g. termux-location -p network or proot-distro list)..."
            className="flex-1 min-w-[220px] bg-charcoal border border-white/15 focus:border-amber-400/60 rounded px-3 py-1.5 text-xs font-mono text-parchment focus:outline-none"
          />
          <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmShellNow}
              onChange={(e) => setConfirmShellNow(e.target.checked)}
              className="accent-amber-400"
            />
            Pre-approve custom shell
          </label>
          <button
            type="submit"
            disabled={!customCmd.trim()}
            className="px-3 py-1.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-xs text-amber-100 rounded inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            Queue Command
          </button>
        </form>
      </div>

      {/* Live Command Receipts */}
      <div className="p-3.5 bg-void border border-white/10 rounded-lg space-y-2.5">
        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
          Termux Command Queue &amp; Receipts
        </div>
        {commands.length === 0 ? (
          <div className="text-xs font-mono text-slate-500 py-3">
            Trigger any container lifecycle action, preset above, or instruct Brain Chat to orchestrate Termux.
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {commands.map((cmd) => (
              <div
                key={cmd.id}
                className="p-2.5 bg-charcoal border border-white/10 rounded space-y-1.5 text-xs font-mono"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-parchment font-medium truncate">
                    {cmd.label}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] ${
                      cmd.status === 'COMPLETED'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/40'
                        : cmd.status === 'FAILED'
                        ? 'bg-rose-500/15 text-rose-300 border border-rose-400/40'
                        : cmd.status === 'AWAITING_APPROVAL'
                        ? 'bg-amber-500/15 text-amber-200 border border-amber-400/45'
                        : 'bg-sky-500/15 text-sky-200 border border-sky-400/40'
                    }`}
                  >
                    {cmd.status}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  $ {cmd.command}
                </div>
                {cmd.status === 'AWAITING_APPROVAL' && (
                  <button
                    type="button"
                    onClick={() => handleApprovePending(cmd)}
                    className="px-2.5 py-1 bg-amber-400/20 border border-amber-400/50 text-amber-100 rounded text-[10px] cursor-pointer"
                  >
                    Approve &amp; Queue Command
                  </button>
                )}
                {cmd.output && (
                  <pre className="text-[10px] text-slate-300 bg-void border border-white/10 rounded p-2 max-h-24 overflow-auto whitespace-pre-wrap">
                    {cmd.output}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Unified Python Termux Companion Setup */}
      <div className="p-3.5 bg-void border border-white/10 rounded-lg space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-parchment">
              Pair Android Termux + Termux:API Container Bridge
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              Honest boundary: Standard non-rooted Android runs processes without Linux cgroup Docker unless using proot-distro — run this Python daemon inside Termux to manage background container logs, PIDs, and hardware APIs safely.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyBridge}
              className="px-2.5 py-1.5 bg-charcoal border border-white/15 hover:border-amber-400/45 text-xs font-mono text-parchment rounded inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedBridge ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedBridge ? 'Copied Script' : 'Copy Bridge .py'}
            </button>
            <button
              type="button"
              onClick={handleDownloadBridge}
              className="px-2.5 py-1.5 bg-amber-400/15 border border-amber-400/45 text-xs font-mono text-amber-100 rounded inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download adam_termux_full_bridge.py
            </button>
            <button
              type="button"
              onClick={() => setShowBridgeCode((v) => !v)}
              className="px-2.5 py-1.5 bg-void border border-white/15 text-xs font-mono text-slate-300 rounded cursor-pointer whitespace-nowrap"
            >
              {showBridgeCode ? 'Hide Code' : 'View Script'}
            </button>
          </div>
        </div>

        <div className="text-[11px] font-mono text-sky-200 bg-charcoal border border-white/10 rounded px-3 py-2">
          pkg update &amp;&amp; pkg install -y python termux-api procps coreutils &amp;&amp; python3 adam_termux_full_bridge.py
        </div>

        {showBridgeCode && (
          <pre className="text-[10px] font-mono text-slate-300 bg-charcoal border border-white/10 rounded p-3 max-h-60 overflow-auto whitespace-pre-wrap">
            {bridgeScript}
          </pre>
        )}
      </div>
    </div>
  );
};
