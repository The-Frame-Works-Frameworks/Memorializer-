import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  GripHorizontal,
  Orbit,
  Anchor,
  PanelRight,
  Loader2,
  Send,
  Pause,
  Play,
  ShieldAlert,
  X,
  Mic,
  MicOff,
  Compass,
  FolderOpen,
  Upload,
  Volume2,
  VolumeX,
  Sprout,
} from 'lucide-react';
import type { A2uiUserAction, Archive, RiftMotionMode } from '../types';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import { SpacetimeRiftAvatar } from './SpacetimeRiftAvatar';
import { LivingTreeTransmutationHUD } from './LivingTreeTransmutationHUD';
import { ensurePropagationState } from '../services/propagationService';
import { A2uiSurfaceRenderer } from './A2uiSurfaceRenderer';
import { GuidedOnboardingWalkthrough } from './GuidedOnboardingWalkthrough';
import type { DynamicManifestId } from './DynamicWorkspaceView';
import {
  enqueueTermuxCommand,
  generateTermuxDockerUi,
} from '../services/termuxService';
import { applyExpandableUpgrade } from '../services/selfControlService';

interface LivingRiftPortalProps {
  archive?: Archive;
  onUpdateArchive?: (updated: Archive) => void;
  onSummonManifest: (id: DynamicManifestId) => void;
  onOpenDriveIngest?: () => void;
  onLaunchScoutGoal: (goal: string) => void;
  onCreateProject: (params: { title: string; summary: string }) => void;
  onOpenChat: () => void;
}

export const LivingRiftPortal: React.FC<LivingRiftPortalProps> = ({
  archive,
  onUpdateArchive,
  onSummonManifest,
  onOpenDriveIngest,
  onLaunchScoutGoal,
  onCreateProject,
  onOpenChat,
}) => {
  const {
    speechEnergy,
    ttsVolume,
    activeSentiment,
    speechBands,
    isSpeaking,
    isThinking,
    voiceEnabled,
    setVoiceEnabled,
    cameraState,
    aura,
    latestAdamMessage,
    ensureAudioUnlocked,
    stopSpeechPlayback,
    speakResponse,
    awakenGreeting,
    executionTicks,
    executionPaused,
    pendingGates,
    pauseExecution,
    resumeExecution,
    resolveExecutionGate,
    a2uiSurfaces,
    isGeneratingA2ui,
    dispatchA2uiMessages,
    updateA2uiLocalData,
    dismissA2uiSurface,
    riftMode,
    setRiftMode,
    fftBinsRef,
    micPermission,
    isListening,
    micEnergy,
    micBands,
    liveUserTranscript,
    awakenVoiceAndRift,
    toggleVoiceListening,
    tutorialActive,
    restartTutorial,
    sendThresholdTurn,
  } = useAdamRiftSession();

  const [isScrolled, setIsScrolled] = useState(false);
  const [step1OutOfView, setStep1OutOfView] = useState(false);
  const [anchoredRiftHeight, setAnchoredRiftHeight] = useState(260);
  const [showLivingTree, setShowLivingTree] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(
    null
  );
  const propState = useMemo(
    () => (archive ? ensurePropagationState(archive) : null),
    [archive]
  );

  const portalRef = useRef<HTMLDivElement | null>(null);
  const step1Ref = useRef<HTMLDivElement | null>(null);
  const dragMeta = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 130);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const el = step1Ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setStep1OutOfView(!entry.isIntersecting && entry.boundingClientRect.top < 80);
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const orderedSurfaces = useMemo(() => {
    const rank = { critical: 3, high: 2, normal: 1 };
    return Object.values(a2uiSurfaces)
      .filter((s) => s.ready)
      .sort((a, b) => rank[b.priority] - rank[a.priority]);
  }, [a2uiSurfaces]);

  const latestTick = executionTicks[0] || null;
  const activeRunning =
    latestTick &&
    (latestTick.state === 'running' || latestTick.state === 'waiting_approval');

  const isFloating =
    riftMode === 'dock-right' ||
    (riftMode === 'orbit' && (isScrolled || dragOffset !== null));

  useEffect(() => {
    if (!isFloating && portalRef.current) {
      const h = portalRef.current.offsetHeight;
      if (h > 100) setAnchoredRiftHeight(h);
    }
  }, [isFloating, micPermission]);

  const clampFloatingPos = useCallback((nx: number, ny: number) => {
    if (typeof window === 'undefined') return { x: nx, y: ny };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minX = vw >= 1024 ? 176 : 12;
    const maxX = Math.max(minX, vw - (vw >= 1024 ? 250 : 185));
    const maxY = Math.max(72, vh - 190);
    return {
      x: Math.min(maxX, Math.max(minX, nx)),
      y: Math.min(maxY, Math.max(68, ny)),
    };
  }, []);

  const defaultFloatingPos = useMemo(() => {
    if (typeof window === 'undefined') return { x: 420, y: 76 };
    const vw = window.innerWidth;
    return {
      x: Math.max(16, vw - (vw >= 1024 ? 250 : 184)),
      y: 68,
    };
  }, [riftMode]);

  const effectivePos = dragOffset || defaultFloatingPos;

  const startDrag = (e: React.PointerEvent) => {
    const startPos = dragOffset || defaultFloatingPos;
    dragMeta.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: startPos.x,
      origY: startPos.y,
      moved: false,
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragMeta.current.active) return;
      const dx = ev.clientX - dragMeta.current.startX;
      const dy = ev.clientY - dragMeta.current.startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        dragMeta.current.moved = true;
      }
      if (dragMeta.current.moved) {
        setDragOffset(
          clampFloatingPos(dragMeta.current.origX + dx, dragMeta.current.origY + dy)
        );
      }
    };

    const onUp = () => {
      dragMeta.current.active = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleRiftTap = () => {
    if (dragMeta.current.moved) return;
    ensureAudioUnlocked();
    if (micPermission !== 'granted') {
      awakenVoiceAndRift({ triggerGreeting: true }).catch(() => {});
      return;
    }
    if (isSpeaking) {
      stopSpeechPlayback();
    } else if (latestAdamMessage && !isThinking) {
      speakResponse(
        latestAdamMessage.text,
        latestAdamMessage.ttsSentiment || activeSentiment
      );
    } else if (!isThinking) {
      awakenGreeting();
    }
  };

  const handleBloomTermuxDockerUi = async (customIntent?: string) => {
    try {
      const res = await generateTermuxDockerUi({
        intent:
          customIntent ||
          'Create an intuitive Archive & Compression Studio UI for Termux (tar, zstd, zip) with compression level slider, paths, chart, and live CLI actions',
      });
      if (res.messages.length > 0) dispatchA2uiMessages(res.messages);
      if (archive && onUpdateArchive) {
        onUpdateArchive({
          ...archive,
          termuxContainers: [
            res.container,
            ...(archive.termuxContainers || []).filter(
              (c) => c.id !== res.container.id && c.name !== res.container.name
            ),
          ].slice(0, 30),
        });
      }
      if (res.spokenSummary) {
        ensureAudioUnlocked();
        speakResponse(res.spokenSummary, activeSentiment).catch(() => {});
      }
    } catch {}
  };

  const handleA2uiAction = async (action: A2uiUserAction) => {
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
      await pauseExecution(latestTick?.runId || 'active', latestTick?.actorName);
      return;
    }
    if (name === 'resume_execution') {
      await resumeExecution(latestTick?.runId || 'active', latestTick?.actorName);
      return;
    }
    if (name === 'summon_manifest') {
      const mid = String(action.context?.manifestId || 'graph') as DynamicManifestId;
      onSummonManifest(mid);
      return;
    }
    if (name === 'run_gap_orchestration') {
      onSummonManifest('gap-orchestrator');
      return;
    }
    if (name === 'run_scout') {
      const goal = String(action.context?.goal || '');
      onLaunchScoutGoal(goal);
      return;
    }
    if (name === 'open_chat') {
      onOpenChat();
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
    if (name === 'run_termux_command') {
      const command = String(action.context?.command || 'ps -A -o pid,comm,%cpu,%mem');
      const label = String(action.context?.label || command);
      const category = (action.context?.category || 'termux_api') as
        | 'process'
        | 'termux_api'
        | 'telemetry'
        | 'custom_shell';
      try {
        const rec = await enqueueTermuxCommand({ command, label, category });
        ensureAudioUnlocked();
        speakResponse(
          rec.status === 'AWAITING_APPROVAL'
            ? `Staged Termux command ${label} for your confirmation.`
            : `Queued Termux command ${label}.`,
          activeSentiment
        ).catch(() => {});
      } catch {}
      return;
    }
    if (name === 'spawn_termux_docker_ui') {
      const intent = String(
        action.context?.intent ||
          'Create an intuitive Archive & Compression Studio UI for Termux (tar, zstd, zip) with level slider and live command preview'
      );
      await handleBloomTermuxDockerUi(intent);
      return;
    }
    if (name === 'activate_upgrade' || name === 'expand_upgrade') {
      const upgradeId = String(action.context?.upgradeId || 'ALL');
      if (archive && onUpdateArchive) {
        const res = applyExpandableUpgrade(archive, upgradeId);
        onUpdateArchive(res.archive);
        ensureAudioUnlocked();
        speakResponse(res.receipt, activeSentiment).catch(() => {});
      } else {
        onSummonManifest('upgrades');
      }
      return;
    }
    if (name === 'create_project') {
      const title = String(action.context?.title || 'A2UI Project');
      onCreateProject({ title, summary: `Created via A2UI surface ${action.surfaceId}` });
    }
  };

  const handleHardwiredChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean || isThinking) return;
    ensureAudioUnlocked();
    setChatInput('');
    await sendThresholdTurn({ userMessage: clean, reason: 'chat' });
  };

  const handleMicToggle = () => {
    ensureAudioUnlocked();
    if (micPermission !== 'granted') {
      awakenVoiceAndRift({ triggerGreeting: false }).catch(() => {});
      return;
    }
    toggleVoiceListening().catch(() => {});
  };

  const cycleRiftMode = () => {
    const order: RiftMotionMode[] = ['orbit', 'dock-right', 'hero'];
    const next = order[(order.indexOf(riftMode) + 1) % order.length];
    setRiftMode(next);
    if (next === 'hero') setDragOffset(null);
  };

  const modeBadgeLabel =
    riftMode === 'orbit'
      ? 'Orbit'
      : riftMode === 'dock-right'
      ? 'Docked'
      : 'Anchored';

  return (
    <>
      {/* Exact-height placeholder when Rift detaches into orbit so Step 1 NEVER jumps */}
      {isFloating && (
        <div
          style={{ height: `${anchoredRiftHeight}px` }}
          aria-hidden="true"
        />
      )}

      {/* 1. LIVING RIFT VISUALIZER — tracks smoothly and goes transparent/minimal when floating */}
      <motion.section
        ref={portalRef}
        layout
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        style={
          isFloating
            ? {
                position: 'fixed',
                left: `${effectivePos.x}px`,
                top: `${effectivePos.y}px`,
                zIndex: 35,
              }
            : undefined
        }
        className={
          isFloating
            ? 'flex flex-col items-center pointer-events-auto max-w-[min(88vw,280px)]'
            : 'w-full flex flex-col items-center justify-center pt-1 pb-2 text-center relative'
        }
      >
        <motion.div
          animate={
            !isFloating
              ? {
                  y: [0, -5, 0, 4, 0],
                  x: [0, 3, 0, -3, 0],
                }
              : { y: [0, -3, 0] }
          }
          transition={{
            duration: isSpeaking ? 3.2 : 6.4,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className={`flex flex-col items-center transition-opacity ${
            isFloating
              ? `bg-void/20 border border-white/10 rounded-2xl px-2.5 py-1.5 backdrop-blur-sm ${
                  isSpeaking || isThinking || isListening
                    ? 'opacity-95 border-amber-400/30'
                    : 'opacity-45 hover:opacity-95'
                }`
              : ''
          }`}
        >
          {/* Minimal Translucent Rift Controls (Orbit + Mute Mic + Guide toggle) */}
          <div className="flex items-center gap-1.5 mb-1 opacity-75 hover:opacity-100 transition-opacity">
            {isFloating && (
              <button
                type="button"
                onPointerDown={startDrag}
                title="Drag Rift anywhere"
                className="p-1 text-slate-400 hover:text-amber-200 cursor-grab active:cursor-grabbing touch-none"
              >
                <GripHorizontal className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={cycleRiftMode}
              title="Switch Rift Motion (Orbit / Docked / Anchored)"
              className="px-2 py-0.5 rounded-full bg-void/45 border border-white/10 hover:border-amber-400/45 text-[10px] font-mono text-slate-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer backdrop-blur-sm"
            >
              {riftMode === 'orbit' ? (
                <Orbit className="w-3 h-3 text-amber-300" />
              ) : riftMode === 'dock-right' ? (
                <PanelRight className="w-3 h-3 text-sky-300" />
              ) : (
                <Anchor className="w-3 h-3 text-slate-300" />
              )}
              <span>{modeBadgeLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleMicToggle}
              title={isListening ? 'Mute Mic' : 'Unmute Voice-In'}
              className={`px-2 py-0.5 rounded-full border text-[10px] font-mono flex items-center gap-1 cursor-pointer backdrop-blur-sm transition-colors ${
                isListening
                  ? 'bg-sky-500/15 border-sky-400/45 text-sky-200'
                  : 'bg-void/45 border-white/10 hover:border-amber-400/45 text-slate-400'
              }`}
            >
              {isListening ? (
                <Mic className="w-3 h-3 text-sky-300" />
              ) : (
                <MicOff className="w-3 h-3 text-slate-400" />
              )}
              <span>{isListening ? 'Mic On' : 'Mic Muted'}</span>
            </button>

            {!tutorialActive && (
              <button
                type="button"
                onClick={restartTutorial}
                title="Show Start Tutorial"
                className="px-2 py-0.5 rounded-full bg-void/45 border border-white/10 hover:border-amber-400/45 text-[10px] font-mono text-slate-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer backdrop-blur-sm"
              >
                <Compass className="w-3 h-3 text-amber-300" />
                <span>Tutorial</span>
              </button>
            )}

            {!isFloating && propState && (
              <button
                type="button"
                onClick={() => setShowLivingTree((v) => !v)}
                title="Switch between Spacetime Rift and Living Tree Visualizer"
                className={`px-2 py-0.5 rounded-full border text-[10px] font-mono flex items-center gap-1 cursor-pointer backdrop-blur-sm transition-colors ${
                  showLivingTree
                    ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                    : 'bg-void/45 border-white/10 hover:border-emerald-400/45 text-slate-300 hover:text-emerald-200'
                }`}
              >
                <Sprout className="w-3 h-3 text-emerald-300" />
                <span>{showLivingTree ? 'Show Rift Orb' : 'Living Tree'}</span>
              </button>
            )}

            {dragOffset && (
              <button
                type="button"
                onClick={() => setDragOffset(null)}
                title="Re-center Orbit"
                className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Core Living Tree OR 3-Halo WebGL2 Speech Visualization */}
          {showLivingTree && !isFloating && propState ? (
            <div className="w-[min(95vw,860px)] text-left my-1">
              <LivingTreeTransmutationHUD
                propState={propState}
                isBusy={isThinking || isGeneratingA2ui || Boolean(activeRunning)}
                busyMessage={
                  activeRunning && latestTick
                    ? `${latestTick.actorName}: ${latestTick.stepLabel}`
                    : isThinking
                    ? 'Processing live neural turn & updating data nodes...'
                    : undefined
                }
                activeStreamLabel={latestTick?.actorName || 'Living Portal Stream'}
              />
            </div>
          ) : (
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
              isThinking={isThinking || isGeneratingA2ui || Boolean(activeRunning)}
              cameraActive={cameraState === 'active'}
              aura={aura}
              compact={isFloating}
              minimal={!isFloating}
              onClick={handleRiftTap}
            />
          )}

          {/* Single permission tap only if browser hasn't granted Mic yet */}
          {micPermission !== 'granted' && (
            <button
              type="button"
              onClick={() => {
                awakenVoiceAndRift({ triggerGreeting: true }).catch(() => {});
              }}
              className="mt-1.5 px-3.5 py-1.5 rounded-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/55 text-xs font-medium text-amber-100 inline-flex items-center gap-2 backdrop-blur-md cursor-pointer transition-colors"
            >
              <Mic className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {micPermission === 'denied'
                  ? 'Microphone Blocked — Tap to Retry Voice-In'
                  : 'Tap to Grant Mic & Start Voice-In'}
              </span>
            </button>
          )}

          {/* Subtle Execution / Gate Alert Only When Active */}
          {(pendingGates.length > 0 || latestTick) && (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-mono">
              {pendingGates.length > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/60 text-rose-200 flex items-center gap-1 animate-pulse">
                  <ShieldAlert className="w-3 h-3" />
                  Gate Awaiting Approval ({pendingGates.length})
                </span>
              ) : (
                latestTick && (
                  <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-void/55 border border-white/10 text-slate-300 max-w-[240px] backdrop-blur-sm">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        latestTick.state === 'running'
                          ? 'bg-sky-400 animate-pulse'
                          : latestTick.state === 'paused'
                          ? 'bg-amber-400'
                          : latestTick.state === 'completed'
                          ? 'bg-emerald-400'
                          : 'bg-rose-400'
                      }`}
                    />
                    <span className="truncate">
                      {latestTick.actorName}: {latestTick.stepLabel}
                    </span>
                    {(latestTick.state === 'running' || executionPaused) && (
                      <button
                        type="button"
                        onClick={() =>
                          executionPaused
                            ? resumeExecution(latestTick.runId, latestTick.actorName)
                            : pauseExecution(latestTick.runId, latestTick.actorName)
                        }
                        title={executionPaused ? 'Resume' : 'Pause'}
                        className="ml-1 text-amber-300 hover:text-amber-100 cursor-pointer shrink-0"
                      >
                        {executionPaused ? (
                          <Play className="w-3 h-3" />
                        ) : (
                          <Pause className="w-3 h-3" />
                        )}
                      </button>
                    )}
                  </div>
                )
              )}
            </div>
          )}
        </motion.div>

        {/* Dynamic A2UI Surfaces Blooming Directly Out of the Living Rift */}
        <AnimatePresence>
          {orderedSurfaces.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className={`mt-2.5 ${
                isFloating ? 'w-[min(92vw,340px)]' : 'w-[min(94vw,640px)]'
              } space-y-2.5 text-left max-h-[55vh] overflow-y-auto pr-0.5`}
            >
              {orderedSurfaces.slice(0, 4).map((surface) => (
                <A2uiSurfaceRenderer
                  key={surface.surfaceId}
                  surface={surface}
                  onAction={handleA2uiAction}
                  onUpdateLocalData={updateA2uiLocalData}
                  onDismiss={dismissA2uiSurface}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      {/* 2. START TUTORIAL + ALWAYS-VISIBLE SCAN DRIVE & UPLOAD RIGHT UNDER / BEHIND IT */}
      <div
        ref={step1Ref}
        className="w-full max-w-2xl mx-auto mt-2 space-y-2.5 px-1"
      >
        <GuidedOnboardingWalkthrough
          onSummonManifest={onSummonManifest}
          onOpenDriveIngest={onOpenDriveIngest}
        />

        {/* Persistent Scan Google Drive & Upload Dock directly beneath the tutorial */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() =>
              onOpenDriveIngest ? onOpenDriveIngest() : onSummonManifest('input')
            }
            className="px-4 py-2.5 bg-amber-400/18 hover:bg-amber-400/28 border border-amber-400/60 text-amber-100 text-xs font-semibold rounded-xl cursor-pointer inline-flex items-center gap-2 shadow-[0_0_24px_rgba(245,158,11,0.16)] backdrop-blur-md transition-colors"
          >
            <FolderOpen className="w-4 h-4 text-amber-300" />
            <span>Scan Google Drive</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenDriveIngest ? onOpenDriveIngest() : onSummonManifest('input')
            }
            className="px-4 py-2.5 bg-void/55 hover:bg-white/10 border border-white/15 hover:border-sky-400/45 text-slate-200 text-xs font-medium rounded-xl cursor-pointer inline-flex items-center gap-2 backdrop-blur-md transition-colors"
          >
            <Upload className="w-4 h-4 text-sky-300" />
            <span>Upload Local Files</span>
          </button>
        </div>
      </div>

      {/* Sticky Step 1 Dock when scrolled far down so Step 1 NEVER disappears */}
      {step1OutOfView && (
        <div className="fixed top-16 left-3 right-[195px] sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-30 pointer-events-none flex justify-start sm:justify-center">
          <div className="pointer-events-auto inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-full bg-void/65 hover:bg-void/85 backdrop-blur-md border border-amber-400/35 shadow-lg transition-all">
            <button
              type="button"
              onClick={() => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
                restartTutorial();
              }}
              className="text-[11px] font-mono text-amber-200 hover:text-amber-100 cursor-pointer"
            >
              Step 1 · Procedure
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenDriveIngest ? onOpenDriveIngest() : onSummonManifest('input')
              }
              className="px-2.5 py-1 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/55 text-[11px] font-medium text-amber-100 inline-flex items-center gap-1 cursor-pointer"
            >
              <FolderOpen className="w-3 h-3 text-amber-300" />
              <span>Scan Drive</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. HARDWIRED TRANSPARENT SPEAK / MUTE MIC / CHAT DISPLAY (Tracks & stays on screen — zero expanding windows) */}
      <div className="fixed bottom-3 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[min(90vw,520px)] z-40 pointer-events-none flex flex-col items-center gap-1.5">
        {liveUserTranscript && (
          <div className="px-3 py-1 rounded-full bg-void/55 backdrop-blur-md border border-sky-400/35 text-[11px] font-mono text-sky-100 max-w-full truncate">
            Hearing: &ldquo;{liveUserTranscript}&rdquo;
          </div>
        )}

        <form
          onSubmit={handleHardwiredChatSubmit}
          className={`pointer-events-auto w-full flex items-center gap-1.5 rounded-full px-2.5 py-1.5 border backdrop-blur-md transition-all ${
            isListening || isThinking || chatInput.trim()
              ? 'bg-void/55 border-white/20 opacity-95'
              : 'bg-void/30 hover:bg-void/55 focus-within:bg-void/65 border-white/10 opacity-75 hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={handleMicToggle}
            title={isListening ? 'Mute Mic (Voice-In On)' : 'Unmute Mic (Enable Voice-In)'}
            aria-label={isListening ? 'Mute Mic' : 'Unmute Mic'}
            className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isListening
                ? 'bg-sky-500/20 border border-sky-400/50 text-sky-200'
                : 'bg-white/5 border border-white/10 text-slate-400 hover:text-amber-200'
            }`}
          >
            {isListening ? (
              <Mic className="w-3.5 h-3.5" />
            ) : (
              <MicOff className="w-3.5 h-3.5" />
            )}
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
            title={voiceEnabled ? 'Mute A.D.A.M. Voice' : 'Unmute A.D.A.M. Voice'}
            aria-label={voiceEnabled ? 'Mute A.D.A.M. Voice' : 'Unmute A.D.A.M. Voice'}
            className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              voiceEnabled
                ? 'text-amber-300/90 hover:bg-white/5'
                : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'
            }`}
          >
            {voiceEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>

          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={
              isListening
                ? 'Listening always-on — speak or type to A.D.A.M....'
                : 'Type to A.D.A.M. (always listening when mic on)...'
            }
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-parchment placeholder:text-slate-400/75 focus:outline-none px-1.5 py-1"
          />

          <button
            type="submit"
            disabled={!chatInput.trim() || isThinking}
            aria-label="Send message to A.D.A.M."
            className="h-8 px-3 rounded-full bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/45 text-amber-100 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer shrink-0 transition-colors"
          >
            {isThinking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
          </button>
        </form>
      </div>
    </>
  );
};
