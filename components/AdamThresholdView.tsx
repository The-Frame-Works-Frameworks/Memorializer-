import React, { useState, useMemo, useRef, useEffect } from 'react';
import type { A2uiUserAction, Archive, ExoskeletonManifestTarget, WorkItem } from '../types';
import {
  SpacetimeRiftAvatar,
  computeRiftDynamics,
} from './SpacetimeRiftAvatar';
import { MasterPromptModal } from './MasterPromptModal';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import { ThreeHalosMark } from './ThreeHalosMark';
import { A2uiSurfaceRenderer } from './A2uiSurfaceRenderer';
import { AnticipatoryActionStrip } from './AnticipatoryActionStrip';
import {
  enqueueTermuxCommand,
  generateTermuxDockerUi,
  triggerTermuxInstantA2ui,
} from '../services/termuxService';
import { buildCapabilitiesSummaryA2uiMessages } from '../services/a2uiEngine';
import { UPGRADE_CATALOG, getEnabledUpgradeSet } from '../services/upgradeNexusEngine';
import { applyExpandableUpgrade } from '../services/selfControlService';
import {
  applyModernTaskCompletionToArchive,
  executeModernTaskCompletion,
} from '../services/karmaAgentService';
import {
  morphTaskCardIslandToSkill,
  recordEtherObservation,
} from '../services/exoskeletonService';
import {
  SparklesIcon,
  EyeIcon,
  RocketIcon,
} from './Icons';

interface AdamThresholdViewProps {
  archive: Archive | null;
  onUpdateArchive?: (updated: Archive) => void;
  onJumpManifest?: (
    manifestId: ExoskeletonManifestTarget,
    opts?: { entityId?: string; docName?: string }
  ) => void;
  onEnterWorkspace: (
    targetTab?:
      | 'dynamic'
      | 'lattice'
      | 'dashboard'
      | 'axiomatic'
      | 'deliverables'
      | 'agents'
      | 'documents'
      | 'upload'
  ) => void;
}

export const AdamThresholdView: React.FC<AdamThresholdViewProps> = ({
  archive,
  onUpdateArchive,
  onJumpManifest,
  onEnterWorkspace,
}) => {
  const {
    messages,
    latestAdamMessage,
    isThinking,
    isSpeaking,
    speechEnergy,
    speechBands,
    voiceEnabled,
    setVoiceEnabled,
    ttsEngine,
    setTtsEngine,
    ttsVolume,
    setTtsVolume,
    activeSentiment,
    availableVoices,
    selectedVoiceKey,
    setSelectedVoiceKey,
    getVoiceKey,
    spokenPreviewWord,
    errorMsg,
    cameraState,
    aura,
    ensureAudioUnlocked,
    stopSpeechPlayback,
    speakResponse,
    sendThresholdTurn,
    awakenGreeting,
    handleEnableCamera,
    a2uiSurfaces,
    isGeneratingA2ui,
    dispatchA2uiMessages,
    updateA2uiLocalData,
    dismissA2uiSurface,
    manifestA2uiFromPrompt,
    pendingGates,
    resolveExecutionGate,
    pauseExecution,
    resumeExecution,
    fftBinsRef,
    micEnergy,
    micBands,
    isListening,
    micPermission,
    awakenVoiceAndRift,
  } = useAdamRiftSession();

  const [inputText, setInputText] = useState('');
  const [a2uiPrompt, setA2uiPrompt] = useState('');
  const [showMasterPrompt, setShowMasterPrompt] = useState(false);
  const [showTelemetryDrawer, setShowTelemetryDrawer] = useState(false);
  const [busyParallel, setBusyParallel] = useState(false);
  const hasAttemptedAutoGreetRef = useRef(false);

  const handleRunParallelFromThreshold = async (taskTitle: string) => {
    if (!archive || !onUpdateArchive || busyParallel) return;
    setBusyParallel(true);
    ensureAudioUnlocked();
    try {
      const existingWork = (archive.workItems || []).find(
        (w) =>
          w.status !== 'Done' &&
          w.title.toLowerCase().includes(taskTitle.toLowerCase().slice(0, 16))
      );
      const targetWork: WorkItem = existingWork || {
        id: `work-exo-${Date.now()}`,
        entityId: archive.entities?.[0]?.id || 'exo-thread',
        entityName: archive.entities?.[0]?.name || 'Exoskeleton',
        title: taskTitle,
        nextAction: taskTitle,
        suggestedAgent: 'A.D.A.M. — Sovereign Meta-Orchestrator',
        status: 'Ready',
        taskState: 'PENDING',
        priority: 95,
        moneyScore: 90,
        recency: 100,
        blocked: false,
        completionPct: 10,
        marketFit: 0.9,
        readiness: 0.9,
        effort: 2,
        leverage: 0.9,
        updatedAt: new Date().toISOString(),
      };
      const baseArch = existingWork
        ? archive
        : { ...archive, workItems: [targetWork, ...(archive.workItems || [])] };
      const proof = await executeModernTaskCompletion({
        workItem: targetWork,
        entity: (baseArch.entities || []).find((e) => e.id === targetWork.entityId) || null,
        archive: baseArch,
        preferPaidTier: true,
        enableBestOf3TieBreaker: true,
        runId: `exo-thr-${Date.now().toString(36)}`,
      });
      let updated = applyModernTaskCompletionToArchive(
        baseArch,
        targetWork.id,
        proof,
        targetWork.suggestedAgent
      );
      const activeIsland = (updated.taskCards || []).find(
        (c) => c.islandStatus === 'active'
      );
      if (activeIsland) {
        updated = morphTaskCardIslandToSkill(updated, activeIsland.cardId, [
          `Parallel Threshold Proof: ${proof.confidenceScore}%`,
        ]).archive;
      }
      updated = recordEtherObservation(updated, {
        source: 'agent_tick',
        title: `Parallel Completed: ${taskTitle}`,
        summary: `Executed parallel handoff "${taskTitle}" (${proof.confidenceScore}% confidence) and updated Task Card Island.`,
        manifestId: 'exoskeleton',
        createTaskCardIsland: false,
      });
      onUpdateArchive(updated);
      speakResponse(
        `Parallel worker finished ${taskTitle} at ${proof.confidenceScore}% confidence.`,
        activeSentiment
      ).catch(() => {});
    } catch {
      // Non-blocking error handling
    } finally {
      setBusyParallel(false);
    }
  };

  useEffect(() => {
    if (hasAttemptedAutoGreetRef.current) return;
    hasAttemptedAutoGreetRef.current = true;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((perm) => {
          if (perm.state === 'granted' && cameraState === 'idle') {
            handleEnableCamera();
          }
        })
        .catch(() => {});
    }
  }, [cameraState, handleEnableCamera]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isThinking) return;
    ensureAudioUnlocked();
    const msg = inputText;
    setInputText('');
    sendThresholdTurn({ userMessage: msg, reason: 'chat' });
  };

  const liveDynamics = useMemo(
    () =>
      computeRiftDynamics({
        speechEnergy,
        ttsVolume,
        isSpeaking,
        isThinking,
        sentiment: activeSentiment,
      }),
    [speechEnergy, ttsVolume, isSpeaking, isThinking, activeSentiment]
  );

  const valencePct = Math.round(((aura.userAura.valence + 1) / 2) * 100);
  const arousalPct = Math.round(aura.userAura.arousal * 100);
  const crackPct = Math.min(
    100,
    Math.round((liveDynamics.crackBrightness / 1.8) * 100)
  );

  const orderedSurfaces = useMemo(() => {
    const rank = { critical: 3, high: 2, normal: 1 };
    return Object.values(a2uiSurfaces)
      .filter((s) => s.ready)
      .sort((a, b) => rank[b.priority] - rank[a.priority]);
  }, [a2uiSurfaces]);

  const handleRiftA2uiAction = async (action: A2uiUserAction) => {
    const name = action.actionName;
    if (name === 'dismiss_surface') {
      dismissA2uiSurface(action.surfaceId);
      return;
    }
    if (name === 'approve_gate') {
      const gid = String(action.context?.gateId || pendingGates[0]?.gateId || '');
      if (gid) await resolveExecutionGate(gid, 'approve');
      return;
    }
    if (name === 'reject_gate') {
      const gid = String(action.context?.gateId || pendingGates[0]?.gateId || '');
      if (gid) await resolveExecutionGate(gid, 'reject');
      return;
    }
    if (name === 'pause_execution') {
      await pauseExecution('active');
      return;
    }
    if (name === 'resume_execution') {
      await resumeExecution('active');
      return;
    }
    if (name === 'run_termux_command') {
      const command = String(action.context?.command || 'ps -A -o pid,comm,%cpu,%mem');
      const label = String(action.context?.label || command);
      const category = (action.context?.category || 'termux_api') as any;
      try {
        await enqueueTermuxCommand({ command, label, category });
        ensureAudioUnlocked();
        speakResponse(`Queued Termux command ${label}.`, activeSentiment).catch(() => {});
      } catch {}
      return;
    }
    if (name === 'spawn_termux_docker_ui') {
      try {
        const res = await generateTermuxDockerUi({
          intent: String(
            action.context?.intent ||
              'Create an intuitive Archive & Compression Studio UI for Termux (tar, zstd, zip) with level slider and live command preview'
          ),
        });
        if (res.messages.length > 0) dispatchA2uiMessages(res.messages);
      } catch {}
      return;
    }
    if (name === 'activate_upgrade' || name === 'expand_upgrade') {
      const upgradeId = String(action.context?.upgradeId || 'ALL');
      if (archive && onUpdateArchive) {
        const res = applyExpandableUpgrade(archive, upgradeId);
        onUpdateArchive(res.archive);
        ensureAudioUnlocked();
        speakResponse(res.receipt, activeSentiment).catch(() => {});
      }
      return;
    }
    if (name === 'speak_surface') {
      const txt = String(action.context?.text || '');
      if (txt) {
        ensureAudioUnlocked();
        await speakResponse(txt, activeSentiment);
      }
      return;
    }
    if (name === 'summon_manifest' || name === 'open_chat' || name === 'run_gap_orchestration') {
      onEnterWorkspace('dynamic');
    }
  };

  return (
    <div className="relative w-full min-h-[calc(100vh-32px)] flex flex-col items-center justify-between px-4 py-5 sm:py-7">
      {/* Minimal Top Threshold Bar */}
      <div className="relative z-10 w-full max-w-5xl flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-3 flex-wrap">
          <ThreeHalosMark className="w-5 h-5" tone="warm" />
          <span className="text-xs font-mono font-semibold tracking-wider text-parchment uppercase whitespace-nowrap">
            A.D.A.M. Rift
          </span>
          <div className="flex items-center gap-3 text-xs font-sans text-slate-400">
            <button
              type="button"
              onClick={() => onEnterWorkspace('dynamic')}
              className="hover:text-white cursor-pointer whitespace-nowrap"
            >
              Projects
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('documents')}
              className="hover:text-white cursor-pointer whitespace-nowrap"
            >
              Documents
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('upload')}
              className="hover:text-white cursor-pointer whitespace-nowrap"
            >
              Input
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('agents')}
              className="hover:text-white cursor-pointer whitespace-nowrap"
            >
              Agents
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          <button
            type="button"
            onClick={() => setShowTelemetryDrawer((v) => !v)}
            className={`px-3 py-1.5 text-xs font-sans border rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              showTelemetryDrawer
                ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                : 'bg-charcoal border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            {showTelemetryDrawer ? 'Hide Voice & Aura' : 'Voice & Aura'}
          </button>
          <button
            type="button"
            onClick={() => {
              ensureAudioUnlocked();
              setVoiceEnabled((v) => {
                if (v) stopSpeechPlayback();
                return !v;
              });
            }}
            className={`px-3 py-1.5 text-xs font-sans border rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              voiceEnabled
                ? 'bg-charcoal border-amber-400/40 text-amber-200'
                : 'bg-charcoal border-white/15 text-slate-400 hover:text-white'
            }`}
          >
            {voiceEnabled ? 'Voice On' : 'Voice Muted'}
          </button>
          <button
            type="button"
            onClick={() => setShowMasterPrompt(true)}
            className="px-3 py-1.5 text-xs font-sans bg-charcoal border border-white/15 text-slate-300 hover:text-white rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Prompt
          </button>
          <button
            type="button"
            onClick={() => onEnterWorkspace('dynamic')}
            className="px-3.5 py-1.5 text-xs font-sans font-medium bg-amber-400/15 border border-amber-400/50 text-amber-100 hover:bg-amber-400/25 rounded-md flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <RocketIcon className="w-3.5 h-3.5" />
            Projects Home
          </button>
        </div>
      </div>

      {/* CENTERPIECE: BREATHING RIFT + 3 STACKED HALOS */}
      <div className="relative z-10 flex flex-col items-center justify-center flex-1 w-full max-w-2xl my-4 space-y-5">
        <SpacetimeRiftAvatar
          fftBinsRef={fftBinsRef}
          speechEnergy={speechEnergy}
          micEnergy={micEnergy}
          ttsVolume={ttsVolume}
          ttsSentiment={activeSentiment}
          speechBands={speechBands}
          micBands={micBands}
          isSpeaking={isSpeaking}
          isListening={isListening}
          isThinking={isThinking}
          cameraActive={cameraState === 'active'}
          aura={aura}
          minimal
          onClick={() => {
            ensureAudioUnlocked();
            if (micPermission !== 'granted') {
              awakenVoiceAndRift({ triggerGreeting: true }).catch(() => {});
              return;
            }
            if (latestAdamMessage && !isSpeaking && !isThinking) {
              speakResponse(
                latestAdamMessage.text,
                latestAdamMessage.ttsSentiment || activeSentiment
              );
            } else if (isSpeaking) {
              stopSpeechPlayback();
            } else if (!isThinking) {
              awakenGreeting();
            }
          }}
        />

        {showTelemetryDrawer && (
          <div className="w-full max-w-xl bg-charcoal border border-white/15 rounded-lg px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="inline-block w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: aura.userAura.dominantColorHex }}
                  aria-hidden="true"
                />
                <span className="text-parchment font-medium truncate">
                  Aura: {aura.userAura.label}
                </span>
                <span className="text-slate-500">·</span>
                <span className="truncate" style={{ color: liveDynamics.midHex }}>
                  {activeSentiment.label}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  ensureAudioUnlocked();
                  sendThresholdTurn({
                    isFirstContact: messages.length === 0,
                    reason: 'calibrate_aura',
                  });
                }}
                disabled={isThinking}
                className="px-2.5 py-1 text-[11px] font-sans border border-amber-400/40 text-amber-200 hover:bg-amber-400/10 rounded-md cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                Calibrate
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] font-mono tabular-nums">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Valence</span>
                  <span className="text-parchment">
                    {aura.userAura.valence >= 0 ? '+' : ''}
                    {aura.userAura.valence.toFixed(2)}
                  </span>
                </div>
                <div className="h-1 bg-void border border-white/10 rounded-sm overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${valencePct}%`,
                      backgroundColor: aura.userAura.dominantColorHex,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Arousal</span>
                  <span className="text-parchment">{arousalPct}%</span>
                </div>
                <div className="h-1 bg-void border border-white/10 rounded-sm overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${arousalPct}%`,
                      backgroundColor: aura.userAura.secondaryColorHex,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Breath Freq</span>
                  <span className="text-amber-300">
                    {liveDynamics.breathingHz.toFixed(2)} Hz
                  </span>
                </div>
                <div className="h-1 bg-void border border-white/10 rounded-sm overflow-hidden">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${Math.min(100, Math.round((liveDynamics.breathingHz / 4.2) * 100))}%`,
                      backgroundColor: liveDynamics.midHex,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Halo Pulse</span>
                  <span className="text-amber-200">{crackPct}%</span>
                </div>
                <div className="h-1 bg-void border border-white/10 rounded-sm overflow-hidden">
                  <div
                    className="h-full transition-all duration-75"
                    style={{
                      width: `${crackPct}%`,
                      background: `linear-gradient(90deg, ${liveDynamics.coreHex}, ${liveDynamics.midHex}, ${liveDynamics.emberHex})`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTtsEngine('web-speech')}
                  className={`px-2 py-0.5 rounded border cursor-pointer whitespace-nowrap ${
                    ttsEngine === 'web-speech'
                      ? 'bg-amber-400/15 border-amber-400/60 text-amber-200'
                      : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
                  }`}
                >
                  Web Speech
                </button>
                <button
                  type="button"
                  onClick={() => setTtsEngine('gemini-tts')}
                  className={`px-2 py-0.5 rounded border cursor-pointer whitespace-nowrap ${
                    ttsEngine === 'gemini-tts'
                      ? 'bg-amber-400/15 border-amber-400/60 text-amber-200'
                      : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
                  }`}
                >
                  Gemini Audio
                </button>
              </div>

              <label className="flex items-center gap-2 text-slate-400 tabular-nums">
                <span>Vol {Math.round(ttsVolume * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={ttsVolume}
                  onChange={(e) => setTtsVolume(parseFloat(e.target.value))}
                  className="w-20 accent-amber-400 cursor-pointer"
                  aria-label="TTS Volume"
                />
              </label>

              {ttsEngine === 'web-speech' && availableVoices.length > 0 && (
                <select
                  value={selectedVoiceKey}
                  onChange={(e) => setSelectedVoiceKey(e.target.value)}
                  aria-label="Web Speech Voice"
                  className="bg-void border border-white/15 rounded px-2 py-0.5 text-[10px] text-slate-300 max-w-[165px] truncate focus:outline-none focus:border-amber-400"
                >
                  {availableVoices.map((v, idx) => {
                    const key = getVoiceKey(v, idx);
                    return (
                      <option key={key} value={key}>
                        {v.name} ({v.lang})
                      </option>
                    );
                  })}
                </select>
              )}
            </div>

            {(spokenPreviewWord || aura.visualCueSummary) && (
              <div className="text-[11px] font-mono text-slate-400 truncate">
                {isSpeaking && spokenPreviewWord
                  ? `Token: "${spokenPreviewWord}"`
                  : aura.visualCueSummary}
              </div>
            )}
          </div>
        )}

        <div className="w-full max-w-xl min-h-[76px] flex flex-col items-center justify-center text-center px-2">
          {isThinking && !latestAdamMessage ? (
            <p className="text-sm font-mono text-amber-300">
              Tuning across the rift...
            </p>
          ) : latestAdamMessage ? (
            <div className="space-y-3">
              <p className="text-base sm:text-lg font-display text-parchment leading-relaxed">
                &ldquo;{latestAdamMessage.text}&rdquo;
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    ensureAudioUnlocked();
                    if (isSpeaking) stopSpeechPlayback();
                    else
                      speakResponse(
                        latestAdamMessage.text,
                        latestAdamMessage.ttsSentiment || activeSentiment
                      );
                  }}
                  className="px-3 py-1 text-[11px] font-mono bg-void border border-amber-400/40 text-amber-200 hover:bg-amber-400/10 rounded-md cursor-pointer transition-colors"
                >
                  {isSpeaking ? 'Stop Voice' : 'Replay Voice'}
                </button>
              </div>
              {latestAdamMessage.anticipatory && (
                <AnticipatoryActionStrip
                  compact
                  anticipatory={latestAdamMessage.anticipatory}
                  busyParallel={busyParallel}
                  onJumpManifest={(manifestId, opts) => {
                    if (onJumpManifest) {
                      onJumpManifest(manifestId, opts);
                    } else {
                      onEnterWorkspace('dynamic');
                    }
                  }}
                  onSelectOption={(opt) => {
                    ensureAudioUnlocked();
                    sendThresholdTurn({
                      userMessage: opt.actionPrompt,
                      reason: 'chat',
                    });
                  }}
                  onRunParallelHandoff={handleRunParallelFromThreshold}
                />
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-300 leading-relaxed">
                Awaken A.D.A.M. or enable Camera Aura to breathe live across the rift.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {cameraState !== 'active' && (
                  <button
                    type="button"
                    onClick={handleEnableCamera}
                    disabled={cameraState === 'requesting'}
                    className="px-4 py-2 text-xs font-mono bg-charcoal border border-white/15 text-slate-200 hover:border-amber-400/50 rounded-md inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <EyeIcon className="w-4 h-4" />
                    {cameraState === 'requesting'
                      ? 'Requesting Camera...'
                      : 'Enable Camera Aura'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={awakenGreeting}
                  className="px-4 py-2 text-xs font-mono bg-amber-400/15 border border-amber-400/50 text-amber-200 hover:bg-amber-400/25 rounded-md inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <SparklesIcon className="w-4 h-4" />
                  Awaken Rift Voice
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="mt-2 text-xs font-mono text-rose-400">{errorMsg}</p>
          )}
        </div>

        {/* Directly Visible A2UI Control & Telemetry Surfaces on the Full Rift */}
        <div className="w-full max-w-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const { messages: msgs } = await triggerTermuxInstantA2ui();
                  if (msgs.length > 0) dispatchA2uiMessages(msgs);
                } catch {}
              }}
              className="px-3 py-1 bg-charcoal border border-sky-400/40 hover:border-sky-400 text-[11px] font-mono text-sky-200 rounded-md cursor-pointer"
            >
              Bloom Termux Charts &amp; API
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await generateTermuxDockerUi({
                    intent:
                      'Create an intuitive Archive & Compression Studio UI for Termux (tar, zstd, zip) with level slider, paths, ratio chart, and ready-to-run commands',
                  });
                  if (res.messages.length > 0) dispatchA2uiMessages(res.messages);
                  if (archive && onUpdateArchive) {
                    onUpdateArchive({
                      ...archive,
                      termuxContainers: [
                        res.container,
                        ...(archive.termuxContainers || []).filter(
                          (c) => c.id !== res.container.id
                        ),
                      ].slice(0, 30),
                    });
                  }
                } catch {}
              }}
              className="px-3 py-1 bg-charcoal border border-amber-400/45 hover:border-amber-400 text-[11px] font-mono text-amber-200 rounded-md cursor-pointer"
            >
              Bloom Process UI Studio
            </button>
            <button
              type="button"
              onClick={() => {
                const enabledCount = archive ? getEnabledUpgradeSet(archive).size : 3;
                const readyCount = (archive?.workItems || []).filter((w) => w.status !== 'Done').length;
                dispatchA2uiMessages(
                  buildCapabilitiesSummaryA2uiMessages({
                    enabledUpgradeCount: enabledCount,
                    totalUpgradeCount: UPGRADE_CATALOG.length,
                    entityCount: (archive?.entities || []).length,
                    docCount: (archive?.sourceDocuments || []).length,
                    workReadyCount: readyCount,
                  })
                );
              }}
              className="px-3 py-1 bg-charcoal border border-emerald-400/40 hover:border-emerald-400 text-[11px] font-mono text-emerald-200 rounded-md cursor-pointer"
            >
              Bloom Capabilities &amp; Upgrades
            </button>
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                if (!a2uiPrompt.trim() || isGeneratingA2ui) return;
                const p = a2uiPrompt.trim();
                setA2uiPrompt('');
                manifestA2uiFromPrompt(p);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={a2uiPrompt}
                onChange={(ev) => setA2uiPrompt(ev.target.value)}
                placeholder="Spawn A2UI chart/controls..."
                className="bg-void border border-white/15 focus:border-amber-400/55 rounded px-2.5 py-1 text-[11px] font-mono text-parchment focus:outline-none w-48"
              />
              <button
                type="submit"
                disabled={!a2uiPrompt.trim() || isGeneratingA2ui}
                className="px-2.5 py-1 bg-amber-400/15 border border-amber-400/45 text-[11px] font-mono text-amber-100 rounded disabled:opacity-40 cursor-pointer"
              >
                {isGeneratingA2ui ? '...' : 'Bloom UI'}
              </button>
            </form>
          </div>

          {orderedSurfaces.length > 0 && (
            <div className="space-y-2.5 text-left">
              {orderedSurfaces.slice(0, 4).map((surface) => (
                <A2uiSurfaceRenderer
                  key={surface.surfaceId}
                  surface={surface}
                  onAction={handleRiftA2uiAction}
                  onUpdateLocalData={updateA2uiLocalData}
                  onDismiss={dismissA2uiSurface}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM CLEAN PROMPT BAR */}
      <div className="relative z-10 w-full max-w-xl space-y-2.5">
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 bg-charcoal border border-white/15 focus-within:border-amber-400/60 rounded-lg p-1.5 transition-colors"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Speak into the rift..."
            className="flex-1 bg-transparent px-3 py-2 text-sm text-parchment placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isThinking || !inputText.trim()}
            className="px-4 py-2 bg-amber-400/15 border border-amber-400/50 text-amber-200 hover:bg-amber-400/25 disabled:opacity-40 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <SparklesIcon
              className={`w-3.5 h-3.5 ${isThinking ? 'animate-spin' : ''}`}
            />
            {isThinking ? 'Thinking' : 'Send'}
          </button>
        </form>
      </div>

      {showMasterPrompt && (
        <MasterPromptModal onClose={() => setShowMasterPrompt(false)} />
      )}
    </div>
  );
};
