import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  A2uiEnvelopeMessage,
  A2uiSurfaceState,
  AdamThresholdMessage,
  Archive,
  AuraTelemetry,
  AutonomousEvolutionCycle,
  DaemonFunctionConfig,
  DaemonFunctionId,
  DaemonSnapshotPayload,
  ExecutionGatePrompt,
  FreeCodingRouterEntry,
  LiveExecutionTick,
  LiveSpeculativeRaceEvent,
  RiftMotionMode,
  TtsSentimentTelemetry,
} from '../types';
import type { SpeechSpectralBands } from '../components/SpacetimeRiftAvatar';
import {
  converseWithAdamThreshold,
  deriveSpeechSentimentFromText,
  queryArchive,
  synthesizeAdamSpeech,
} from '../services/geminiService';
import { buildDeterministicUploadSummary } from '../services/intakeExtractionService';
import { getFeatureFlags, syncAdamTurnState } from '../services/hopfManifoldService';
import { retrieveHybridHopfContext } from '../services/hybridRetrievalService';
import {
  applyA2uiBatch,
  applyA2uiMessage,
  buildExecutionGateA2uiMessages,
  generateA2uiSurfaceFromIntent,
} from '../services/a2uiEngine';
import {
  fetchDaemonState,
  mergeAutonomousCycleIntoArchive,
  syncDaemonWorkspaceContext,
  toggleDaemonKillSwitch,
  triggerDaemonFunction,
  updateDaemonFunctionConfig,
} from '../services/daemonClientService';
import {
  buildDeterministicAnticipatoryFallback,
  buildExoskeletonContextForAdam,
  recordEtherObservation,
} from '../services/exoskeletonService';

export const DEFAULT_RIFT_SENTIMENT: TtsSentimentTelemetry = {
  label: 'Warm Attunement',
  tone: 'warm',
  sentimentScore: 0.35,
  breathingHz: 1.0,
  speechRate: 1.02,
  speechPitch: 1.03,
};

export const DEFAULT_RIFT_AURA: AuraTelemetry = {
  updatedAt: new Date().toISOString(),
  visualCueSummary: 'Rift attuned — Web Speech & Cognitive Aura standing by',
  userAura: {
    label: 'Focused Presence',
    cognitiveState: 'Baseline Attunement',
    valence: 0.38,
    arousal: 0.42,
    dominantColorHex: '#F59E0B',
    secondaryColorHex: '#38BDF8',
  },
  adamAura: {
    state: 'observing',
    resonanceIntensity: 0.48,
    dominantColorHex: '#F59E0B',
    harmonicNote: 'Breathing across the rift',
    ttsSentiment: DEFAULT_RIFT_SENTIMENT,
  },
};

export interface IntakeTelemetryState {
  state: 'idle' | 'reading' | 'drive-auth' | 'organizing' | 'ready' | 'error';
  message: string;
  lastUploadedNames: string[];
  lastUploadedAt?: string;
}

export interface SystemEventSnapshot {
  kind: 'upload' | 'agent' | 'task' | 'deliverable' | 'chat';
  summary: string;
  timestamp: string;
}

export interface CorpusSynthesisProgress {
  active: boolean;
  phase:
    | 'idle'
    | 'ingesting'
    | 'indexing'
    | 'synthesizing'
    | 'transmuting'
    | 'complete'
    | 'error';
  progressPct: number;
  statusText: string;
  fileNames: string[];
  taskLabels: string[];
  branchLabels: string[];
  filesProcessed: number;
  totalFiles: number;
  entitiesDiscovered: number;
  tasksDiscovered: number;
  branchesGrown: number;
  errorMessage?: string;
  startedAt?: number;
  completedAt?: number;
}

export const INITIAL_CORPUS_SYNTHESIS_STATE: CorpusSynthesisProgress = {
  active: false,
  phase: 'idle',
  progressPct: 0,
  statusText: 'Synthesis loom standing by',
  fileNames: [],
  taskLabels: [],
  branchLabels: [],
  filesProcessed: 0,
  totalFiles: 0,
  entitiesDiscovered: 0,
  tasksDiscovered: 0,
  branchesGrown: 0,
};

interface AdamRiftContextValue {
  messages: AdamThresholdMessage[];
  latestAdamMessage: AdamThresholdMessage | null;
  isThinking: boolean;
  isSpeaking: boolean;
  isGeneratingTldr: boolean;
  speechEnergy: number;
  speechBands: SpeechSpectralBands;
  voiceEnabled: boolean;
  setVoiceEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  ttsEngine: 'web-speech' | 'gemini-tts';
  setTtsEngine: React.Dispatch<React.SetStateAction<'web-speech' | 'gemini-tts'>>;
  ttsVolume: number;
  setTtsVolume: React.Dispatch<React.SetStateAction<number>>;
  activeSentiment: TtsSentimentTelemetry;
  availableVoices: SpeechSynthesisVoice[];
  selectedVoiceKey: string;
  setSelectedVoiceKey: React.Dispatch<React.SetStateAction<string>>;
  getVoiceKey: (v: SpeechSynthesisVoice, idx: number) => string;
  spokenPreviewWord: string;
  errorMsg: string | null;
  cameraState: 'idle' | 'requesting' | 'active' | 'denied';
  aura: AuraTelemetry;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  intakeStatus: IntakeTelemetryState;
  setIntakeStatus: React.Dispatch<React.SetStateAction<IntakeTelemetryState>>;
  lastSystemEvent: SystemEventSnapshot | null;
  recordSystemEvent: (
    kind: SystemEventSnapshot['kind'],
    summary: string
  ) => void;
  // Live Agent / Scout Execution Ticker & 1-Click Pause/Approve Gate
  executionTicks: LiveExecutionTick[];
  executionPaused: boolean;
  pendingGates: ExecutionGatePrompt[];
  emitExecutionTick: (
    tick: Omit<LiveExecutionTick, 'id' | 'timestamp'>
  ) => LiveExecutionTick;
  raiseExecutionGate: (
    gate: Omit<ExecutionGatePrompt, 'status' | 'createdAt'>
  ) => ExecutionGatePrompt;
  pauseExecution: (runId?: string, actorName?: string) => Promise<void>;
  resumeExecution: (runId?: string, actorName?: string) => Promise<void>;
  resolveExecutionGate: (
    gateId: string,
    decision: 'approve' | 'reject'
  ) => Promise<void>;
  // A2UI Protocol Surface Bus & Non-Stationary Rift Motion
  a2uiSurfaces: Record<string, A2uiSurfaceState>;
  isGeneratingA2ui: boolean;
  dispatchA2uiMessages: (
    msgs: A2uiEnvelopeMessage | A2uiEnvelopeMessage[]
  ) => void;
  updateA2uiLocalData: (surfaceId: string, path: string, value: any) => void;
  dismissA2uiSurface: (surfaceId: string) => void;
  manifestA2uiFromPrompt: (intent: string) => Promise<void>;
  riftMode: RiftMotionMode;
  setRiftMode: React.Dispatch<React.SetStateAction<RiftMotionMode>>;
  ensureAudioUnlocked: () => AudioContext | null;
  stopSpeechPlayback: () => void;
  speakResponse: (text: string, sentimentHint?: TtsSentimentTelemetry | null) => Promise<void>;
  speakAndRecord: (text: string) => Promise<void>;
  triggerAuditoryTldr: (
    scope: 'uploaded' | 'last-event' | 'agent-task',
    targetDocNames?: string[]
  ) => Promise<string>;
  sendThresholdTurn: (opts: {
    userMessage?: string;
    isFirstContact?: boolean;
    forcedFrame?: string;
    reason?: 'chat' | 'calibrate_aura' | 'first_contact';
  }) => Promise<void>;
  awakenGreeting: () => void;
  handleEnableCamera: () => Promise<void>;
  handleDisableCamera: () => void;
  // Live 64-bin Audio FFT + Continuous Voice-In Mic Engine
  fftBinsRef: React.MutableRefObject<Float32Array>;
  micPermission: 'unknown' | 'prompt' | 'granted' | 'denied';
  isListening: boolean;
  micEnergy: number;
  micBands: SpeechSpectralBands;
  liveUserTranscript: string;
  voiceInEnabled: boolean;
  awakenVoiceAndRift: (opts?: { triggerGreeting?: boolean }) => Promise<boolean>;
  stopVoiceListening: () => void;
  toggleVoiceListening: () => Promise<void>;
  // Egg-Rift Genesis Flash Welcome & First-Run Guided Tutorial
  welcomeStage: 'genesis' | 'ready';
  completeGenesisWelcome: () => void;
  replayGenesisWelcome: () => void;
  tutorialActive: boolean;
  tutorialStep: number;
  setTutorialStep: React.Dispatch<React.SetStateAction<number>>;
  dismissTutorial: () => void;
  restartTutorial: () => void;
  // Always-On Autonomy Daemon & Free Coding Router Pool
  daemonState: DaemonSnapshotPayload | null;
  refreshDaemonState: () => Promise<void>;
  updateDaemonLaneConfig: (
    functionId: DaemonFunctionId,
    patch: Partial<
      Pick<
        DaemonFunctionConfig,
        'enabled' | 'apexInstructionsEnabled' | 'autoSpawnEnabled' | 'maxParallelWorkers' | 'cadenceMs'
      >
    >
  ) => Promise<void>;
  triggerDaemonLane: (functionId: DaemonFunctionId) => Promise<void>;
  toggleDaemonKill: (active: boolean) => Promise<void>;
  // Real-Time Corpus Transmutation & Living Tree Growth State
  corpusSynthesisState: CorpusSynthesisProgress;
  setCorpusSynthesisState: React.Dispatch<
    React.SetStateAction<CorpusSynthesisProgress>
  >;
  dismissCorpusSynthesis: () => void;
  replayCorpusTransmutation: () => void;
  // Live Speculative Candidate Race Stream & Hands-Free Workspace Command Bridge
  liveSpeculativeRaces: Record<string, LiveSpeculativeRaceEvent[]>;
  registerWorkspaceCommandHandler: (
    handler: ((utterance: string) => Promise<boolean> | boolean) | null
  ) => void;
}

const AdamRiftContext = createContext<AdamRiftContextValue | null>(null);

interface AdamRiftProviderProps {
  archive: Archive | null;
  onUpdateArchive?: (updated: Archive) => void;
  children: React.ReactNode;
}

export const AdamRiftProvider: React.FC<AdamRiftProviderProps> = ({
  archive,
  onUpdateArchive,
  children,
}) => {
  const [messages, setMessages] = useState<AdamThresholdMessage[]>(
    () => archive?.thresholdHistory || []
  );
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechEnergy, setSpeechEnergy] = useState(0);
  const [speechBands, setSpeechBands] = useState<SpeechSpectralBands>({
    low: 0,
    mid: 0,
    high: 0,
  });
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [ttsEngine, setTtsEngine] = useState<'web-speech' | 'gemini-tts'>(
    'web-speech'
  );
  const [ttsVolume, setTtsVolume] = useState(0.9);
  const [activeSentiment, setActiveSentiment] = useState<TtsSentimentTelemetry>(
    () => archive?.auraTelemetry?.adamAura?.ttsSentiment || DEFAULT_RIFT_SENTIMENT
  );
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>(
    []
  );
  const [selectedVoiceKey, setSelectedVoiceKey] = useState<string>('');
  const [spokenPreviewWord, setSpokenPreviewWord] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [cameraState, setCameraState] = useState<
    'idle' | 'requesting' | 'active' | 'denied'
  >('idle');
  const [aura, setAura] = useState<AuraTelemetry>(
    () => archive?.auraTelemetry || DEFAULT_RIFT_AURA
  );
  const [isGeneratingTldr, setIsGeneratingTldr] = useState(false);
  const [intakeStatus, setIntakeStatus] = useState<IntakeTelemetryState>({
    state: 'idle',
    message: 'Intake standing by',
    lastUploadedNames: [],
  });
  const [lastSystemEvent, setLastSystemEvent] = useState<SystemEventSnapshot | null>(
    null
  );
  const [executionTicks, setExecutionTicks] = useState<LiveExecutionTick[]>([]);
  const [executionPaused, setExecutionPaused] = useState(false);
  const [pendingGates, setPendingGates] = useState<ExecutionGatePrompt[]>([]);
  const [a2uiSurfaces, setA2uiSurfaces] = useState<Record<string, A2uiSurfaceState>>({});
  const [isGeneratingA2ui, setIsGeneratingA2ui] = useState(false);
  const [riftMode, setRiftMode] = useState<RiftMotionMode>('orbit');
  const [daemonState, setDaemonState] = useState<DaemonSnapshotPayload | null>(null);
  const [corpusSynthesisState, setCorpusSynthesisState] =
    useState<CorpusSynthesisProgress>(INITIAL_CORPUS_SYNTHESIS_STATE);
  const [liveSpeculativeRaces, setLiveSpeculativeRaces] = useState<
    Record<string, LiveSpeculativeRaceEvent[]>
  >({});
  const commandHandlerRef = useRef<
    ((utterance: string) => Promise<boolean> | boolean) | null
  >(null);
  const replayTimerRef = useRef<number | null>(null);

  // Voice-In, 64-Bin FFT Bus & Onboarding States
  const fftBinsRef = useRef<Float32Array>(new Float32Array(64));
  const [micPermission, setMicPermission] = useState<
    'unknown' | 'prompt' | 'granted' | 'denied'
  >('unknown');
  const [isListening, setIsListening] = useState(false);
  const [micEnergy, setMicEnergy] = useState(0);
  const [micBands, setMicBands] = useState<SpeechSpectralBands>({
    low: 0,
    mid: 0,
    high: 0,
  });
  const [liveUserTranscript, setLiveUserTranscript] = useState('');
  const [voiceInEnabled, setVoiceInEnabled] = useState(true);

  const [welcomeStage, setWelcomeStage] = useState<'genesis' | 'ready'>(() => {
    if (typeof window === 'undefined') return 'genesis';
    const reduceMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (reduceMotion) return 'ready';
    return window.sessionStorage.getItem('adam_genesis_played') === '1'
      ? 'ready'
      : 'genesis';
  });

  const [tutorialActive, setTutorialActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.sessionStorage.getItem('adam_procedure_v2_hidden') !== '1';
  });
  const [tutorialStep, setTutorialStep] = useState(0);

  const archiveRef = useRef<Archive | null>(archive);
  archiveRef.current = archive;
  const onUpdateArchiveRef = useRef(onUpdateArchive);
  onUpdateArchiveRef.current = onUpdateArchive;

  // Sync persisted threshold history when archive finishes loading asynchronously
  const syncedHistoryRef = useRef(false);
  useEffect(() => {
    if (!syncedHistoryRef.current && archive?.thresholdHistory?.length) {
      syncedHistoryRef.current = true;
      setMessages(archive.thresholdHistory);
    }
    if (archive?.auraTelemetry) {
      setAura(archive.auraTelemetry);
    }
  }, [archive?.thresholdHistory, archive?.auraTelemetry]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const speechTimeoutRef = useRef<number | null>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsVolumeRef = useRef(ttsVolume);

  // Live Microphone & Continuous Recognition Refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micRafRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const voiceInDesiredRef = useRef(true);
  const isSpeakingRef = useRef(false);
  const lastSpokeEndedAtRef = useRef(0);
  const sendTurnRef = useRef<((opts: any) => Promise<void>) | null>(null);

  isSpeakingRef.current = isSpeaking;
  ttsVolumeRef.current = ttsVolume;
  if (gainNodeRef.current) {
    gainNodeRef.current.gain.value = ttsVolume;
  }

  const getVoiceKey = useCallback(
    (v: SpeechSynthesisVoice, idx: number) =>
      `${v.voiceURI || 'voice'}::${v.name}::${v.lang}::${idx}`,
    []
  );

  const latestAdamMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'adam') return messages[i];
    }
    return null;
  }, [messages]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const rawVoices = window.speechSynthesis.getVoices() || [];
      if (rawVoices.length > 0) {
        const seen = new Set<string>();
        const uniqueVoices = rawVoices.filter((v) => {
          const sig = `${v.voiceURI}::${v.name}::${v.lang}`;
          if (seen.has(sig)) return false;
          seen.add(sig);
          return true;
        });
        setAvailableVoices(uniqueVoices);
        setSelectedVoiceKey((prev) => {
          if (prev && uniqueVoices.some((v, idx) => getVoiceKey(v, idx) === prev)) {
            return prev;
          }
          const prefIdx = uniqueVoices.findIndex(
            (v) =>
              v.lang.startsWith('en') &&
              /natural|google|daniel|samantha|alex|aria/i.test(v.name)
          );
          const fallbackIdx =
            prefIdx >= 0
              ? prefIdx
              : uniqueVoices.findIndex((v) => v.lang.startsWith('en'));
          const chosenIdx = fallbackIdx >= 0 ? fallbackIdx : 0;
          return uniqueVoices[chosenIdx]
            ? getVoiceKey(uniqueVoices[chosenIdx], chosenIdx)
            : '';
        });
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [getVoiceKey]);

  const ensureAudioUnlocked = useCallback((): AudioContext | null => {
    try {
      const AudioCtx =
        window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const stopSpeechPlayback = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (speechTimeoutRef.current) {
      clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }
    if (currentAudioRef.current) {
      try {
        currentAudioRef.current.pause();
        currentAudioRef.current.src = '';
      } catch {}
      currentAudioRef.current = null;
    }
    gainNodeRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    lastSpokeEndedAtRef.current = Date.now();
    setIsSpeaking(false);
    setSpeechEnergy(0);
    setSpeechBands({ low: 0, mid: 0, high: 0 });
    setSpokenPreviewWord('');
    if (!micStreamRef.current) {
      fftBinsRef.current.fill(0);
    }
  }, []);

  useEffect(() => {
    return () => {
      voiceInDesiredRef.current = false;
      stopSpeechPlayback();
      if (micRafRef.current) {
        cancelAnimationFrame(micRafRef.current);
        micRafRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        try {
          audioCtxRef.current.close();
        } catch {}
      }
    };
  }, [stopSpeechPlayback]);

  const captureCameraFrame = useCallback((): string | undefined => {
    const video = videoRef.current;
    if (!video || cameraState !== 'active' || video.readyState < 2)
      return undefined;
    const canvas = canvasRef.current || document.createElement('canvas');
    canvas.width = 480;
    canvas.height = Math.max(
      270,
      Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * 480)
    );
    canvasRef.current = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.74);
  }, [cameraState]);

  const speakResponse = useCallback(
    async (text: string, sentimentHint?: TtsSentimentTelemetry | null) => {
      stopSpeechPlayback();
      const cleanText = text.trim();
      if (!voiceEnabled || !cleanText) return;

      const resolvedSentiment =
        sentimentHint || deriveSpeechSentimentFromText(cleanText);
      setActiveSentiment(resolvedSentiment);

      const ctx = ensureAudioUnlocked();

      if (ttsEngine === 'gemini-tts') {
        try {
          const tts = await synthesizeAdamSpeech({
            text: cleanText,
            style: `${resolvedSentiment.label} (${resolvedSentiment.tone})`,
          });
          if (tts.audioBase64 && !tts.fallbackSpeech && ctx) {
            const audio = new Audio(
              `data:${tts.mimeType || 'audio/wav'};base64,${tts.audioBase64}`
            );
            currentAudioRef.current = audio;

            if (ctx.state === 'suspended') {
              await ctx.resume();
            }
            const source = ctx.createMediaElementSource(audio);
            const gainNode = ctx.createGain();
            gainNode.gain.value = ttsVolumeRef.current;
            gainNodeRef.current = gainNode;

            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.72;

            source.connect(gainNode);
            gainNode.connect(analyser);
            analyser.connect(ctx.destination);

            const timeArray = new Uint8Array(analyser.frequencyBinCount);
            const freqArray = new Uint8Array(analyser.frequencyBinCount);
            setIsSpeaking(true);

            const tick = () => {
              if (
                !currentAudioRef.current ||
                currentAudioRef.current.paused ||
                currentAudioRef.current.ended
              ) {
                stopSpeechPlayback();
                return;
              }
              analyser.getByteTimeDomainData(timeArray);
              analyser.getByteFrequencyData(freqArray);

              let sumSquares = 0;
              for (let i = 0; i < timeArray.length; i++) {
                const normalized = (timeArray[i] - 128) / 128;
                sumSquares += normalized * normalized;
              }
              const rms = Math.sqrt(sumSquares / timeArray.length);
              const totalEnergy = Math.min(1, rms * 4.4);

              const binCount = freqArray.length;
              let lowSum = 0;
              let midSum = 0;
              let highSum = 0;
              const lowEnd = Math.max(2, Math.floor(binCount * 0.14));
              const midEnd = Math.max(lowEnd + 2, Math.floor(binCount * 0.48));
              for (let i = 0; i < 64; i++) {
                const srcIdx = Math.min(binCount - 1, Math.floor((i / 64) * binCount));
                fftBinsRef.current[i] = Math.min(1, (freqArray[srcIdx] || 0) / 255);
              }
              for (let i = 0; i < binCount; i++) {
                const v = freqArray[i] / 255;
                if (i < lowEnd) lowSum += v;
                else if (i < midEnd) midSum += v;
                else highSum += v;
              }

              setSpeechEnergy(totalEnergy);
              setSpeechBands({
                low: Math.min(1, (lowSum / lowEnd) * 1.45),
                mid: Math.min(
                  1,
                  (midSum / Math.max(1, midEnd - lowEnd)) * 1.65
                ),
                high: Math.min(
                  1,
                  (highSum / Math.max(1, binCount - midEnd)) * 2.1
                ),
              });
              rafRef.current = requestAnimationFrame(tick);
            };

            audio.onended = () => stopSpeechPlayback();
            audio.onerror = () => stopSpeechPlayback();

            await audio.play();
            rafRef.current = requestAnimationFrame(tick);
            return;
          }
        } catch {
          // Graceful fallback to Web Speech API
        }
      }

      setIsSpeaking(true);
      let syllableImpulse = 0.78;
      let phase = 0;
      const words = cleanText.split(/\s+/).filter(Boolean);
      const rateScalar = Math.max(
        0.82,
        Math.min(1.3, resolvedSentiment.speechRate)
      );
      const estimatedDurationMs = Math.min(
        22000,
        Math.max(2400, (words.length * 380) / rateScalar)
      );

      const finishVisualSpeech = () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        if (speechTimeoutRef.current) clearTimeout(speechTimeoutRef.current);
        speechTimeoutRef.current = null;
        lastSpokeEndedAtRef.current = Date.now();
        setIsSpeaking(false);
        setSpeechEnergy(0);
        setSpeechBands({ low: 0, mid: 0, high: 0 });
        setSpokenPreviewWord('');
        if (!micStreamRef.current) {
          fftBinsRef.current.fill(0);
        }
      };

      const cadenceHzScale = Math.max(0.7, resolvedSentiment.breathingHz * 0.16);
      const animateCadence = () => {
        phase += 0.19 * cadenceHzScale;
        syllableImpulse = Math.max(0.14, syllableImpulse * 0.9);
        const volBias = Math.max(0.05, ttsVolumeRef.current);
        const envelope =
          (0.26 +
            0.32 * Math.abs(Math.sin(phase) * Math.cos(phase * 0.47)) +
            syllableImpulse * 0.5) *
          (0.35 + volBias * 0.65);
        const clamped = Math.min(1, envelope);

        const lowVal = Math.min(1, clamped * (0.72 + 0.28 * Math.sin(phase * 0.7)));
        const highVal = Math.min(
          1,
          clamped * (0.62 + 0.38 * Math.abs(Math.cos(phase * 1.3)))
        );

        // Drive rich 64-bin spectral contour from live speech formants
        for (let b = 0; b < 64; b++) {
          const norm = b / 63;
          const formant1 = Math.exp(-Math.pow((norm - 0.18) / 0.14, 2)) * lowVal;
          const formant2 = Math.exp(-Math.pow((norm - 0.45) / 0.18, 2)) * clamped;
          const formant3 = Math.exp(-Math.pow((norm - 0.78) / 0.16, 2)) * highVal;
          const ripple = 0.8 + 0.2 * Math.sin(phase * 2.1 + b * 0.42);
          fftBinsRef.current[b] = Math.min(
            1,
            (formant1 * 0.95 + formant2 + formant3 * 0.9) * ripple
          );
        }

        setSpeechEnergy(clamped);
        setSpeechBands({
          low: lowVal,
          mid: clamped,
          high: highVal,
        });
        rafRef.current = requestAnimationFrame(animateCadence);
      };
      rafRef.current = requestAnimationFrame(animateCadence);

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(cleanText);
          utterance.volume = Math.max(0, Math.min(1, ttsVolumeRef.current));
          utterance.rate = rateScalar;
          utterance.pitch = Math.max(
            0.8,
            Math.min(1.3, resolvedSentiment.speechPitch)
          );

          const chosenVoice = availableVoices.find(
            (v, idx) => getVoiceKey(v, idx) === selectedVoiceKey
          );
          if (chosenVoice) {
            utterance.voice = chosenVoice;
          }

          utterance.onboundary = (ev) => {
            const idx = ev.charIndex ?? 0;
            const len = ev.charLength ?? 10;
            const chunk = cleanText.slice(idx, idx + len).trim();
            if (chunk) setSpokenPreviewWord(chunk);

            const hasExclaim = /[!A-Z]{2,}|!/.test(chunk);
            const hasQuestion = /\?/.test(chunk);
            const stressBoost = hasExclaim ? 1.0 : hasQuestion ? 0.88 : 0.72;
            const lenFactor = Math.min(0.28, chunk.length * 0.03);
            syllableImpulse = Math.min(1, stressBoost + lenFactor);
          };

          utterance.onstart = () => {
            syllableImpulse = 0.9;
          };
          utterance.onend = finishVisualSpeech;
          utterance.onerror = finishVisualSpeech;

          window.speechSynthesis.speak(utterance);
        } catch {
          // Continue visual cadence gracefully
        }
      }

      speechTimeoutRef.current = window.setTimeout(
        finishVisualSpeech,
        estimatedDurationMs + 1000
      );
    },
    [
      voiceEnabled,
      ttsEngine,
      availableVoices,
      selectedVoiceKey,
      getVoiceKey,
      ensureAudioUnlocked,
      stopSpeechPlayback,
    ]
  );

  const buildArchiveContextSummary = useCallback(() => {
    if (!archive) return 'New session (archive not yet ingested).';
    const projects = (archive.entities || []).filter((e) => !e.readOnly);
    const projectNames = projects
      .slice(0, 12)
      .map((e) => e.name)
      .join(', ');
    const docNames = (archive.sourceDocuments || [])
      .slice(0, 8)
      .map((d) => d.name)
      .join(', ');
    return `Active Projects (${projects.length}): ${projectNames || 'None yet'}. Documents (${archive.sourceDocuments?.length || 0}): ${docNames}.`;
  }, [archive]);

  const sendThresholdTurn = useCallback(
    async (opts: {
      userMessage?: string;
      isFirstContact?: boolean;
      forcedFrame?: string;
      reason?: 'chat' | 'calibrate_aura' | 'first_contact';
    }) => {
      ensureAudioUnlocked();
      setIsThinking(true);
      setErrorMsg(null);
      const userMsgText = opts.userMessage?.trim();

      let nextHistory = messages;
      if (userMsgText) {
        const userEntry: AdamThresholdMessage = {
          id: `thr-u-${Date.now()}`,
          role: 'user',
          text: userMsgText,
          timestamp: new Date().toISOString(),
        };
        nextHistory = [...messages, userEntry];
        setMessages(nextHistory);
      }

      try {
        if (userMsgText && !opts.isFirstContact && commandHandlerRef.current) {
          const handled = await commandHandlerRef.current(userMsgText);
          if (handled) {
            setIsThinking(false);
            return;
          }
        }

        const frame = opts.forcedFrame || captureCameraFrame();
        const promptForApi =
          userMsgText ||
          (opts.reason === 'calibrate_aura'
            ? 'Read my live cues and summarize my next highest-leverage move clearly and briefly.'
            : '');

        let archiveContext = buildArchiveContextSummary();
        if (
          archive &&
          promptForApi &&
          getFeatureFlags(archive).enableHopfRetrieval
        ) {
          try {
            const retrieved = await retrieveHybridHopfContext(
              archive,
              promptForApi,
              {
                topK: 5,
                maxGraphHops: 2,
              }
            );
            if (retrieved.hits.length > 0) {
              archiveContext = `${archiveContext}\n\n${retrieved.promptContext}`;
            }
          } catch {
            // Non-blocking fallback
          }
        }

        const res = await converseWithAdamThreshold({
          message: promptForApi,
          isFirstContact: Boolean(opts.isFirstContact),
          imageBase64: frame,
          history: nextHistory,
          archiveSummary: archiveContext,
          exoskeletonContext: archive ? buildExoskeletonContextForAdam(archive) : '',
          currentUserAura: aura?.userAura || null,
        });

        const msgSentiment =
          res.adamAura.ttsSentiment || deriveSpeechSentimentFromText(res.reply);

        const updatedAura: AuraTelemetry = {
          updatedAt: new Date().toISOString(),
          visualCueSummary: res.visualCueSummary,
          userAura: res.userAura,
          adamAura: {
            ...res.adamAura,
            ttsSentiment: msgSentiment,
          },
        };
        setAura(updatedAura);
        setActiveSentiment(msgSentiment);

        const anticipatoryPayload =
          res.anticipatory ||
          (archive
            ? buildDeterministicAnticipatoryFallback(
                archive,
                promptForApi || res.reply
              )
            : undefined);

        const adamEntry: AdamThresholdMessage = {
          id: `thr-a-${Date.now()}`,
          role: 'adam',
          text: res.reply,
          timestamp: new Date().toISOString(),
          visualCueSummary: res.visualCueSummary,
          ttsSentiment: msgSentiment,
          suggestedAction: res.suggestedAction,
          anticipatory: anticipatoryPayload,
        };
        const fullHistory = [...nextHistory, adamEntry];
        setMessages(fullHistory);

        if (archive && onUpdateArchive) {
          const observedArchive = recordEtherObservation(
            {
              ...archive,
              auraTelemetry: updatedAura,
              thresholdHistory: fullHistory.slice(-24),
              adamTurnState: syncAdamTurnState(
                archive,
                'threshold',
                promptForApi || res.reply
              ),
            },
            {
              source: 'adam_turn',
              title: (promptForApi || 'A.D.A.M. Rift Turn').slice(0, 56),
              summary: `User: ${promptForApi || '[Aura check]'} | A.D.A.M.: ${res.reply}`,
              createTaskCardIsland: Boolean(
                anticipatoryPayload?.handoffSuggestion?.defaultArmed
              ),
            }
          );
          onUpdateArchive(observedArchive);
        }

        speakResponse(res.reply, msgSentiment);
      } catch (err: any) {
        setErrorMsg(
          err?.message || 'Unable to connect to A.D.A.M. across the rift.'
        );
      } finally {
        setIsThinking(false);
      }
    },
    [
      ensureAudioUnlocked,
      messages,
      captureCameraFrame,
      buildArchiveContextSummary,
      aura,
      archive,
      onUpdateArchive,
      speakResponse,
    ]
  );

  const recordSystemEvent = useCallback(
    (kind: SystemEventSnapshot['kind'], summary: string) => {
      setLastSystemEvent({
        kind,
        summary,
        timestamp: new Date().toISOString(),
      });
    },
    []
  );

  const speakAndRecord = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      ensureAudioUnlocked();
      const sent = deriveSpeechSentimentFromText(clean);
      setActiveSentiment(sent);
      const entry: AdamThresholdMessage = {
        id: `thr-a-${Date.now()}`,
        role: 'adam',
        text: clean,
        timestamp: new Date().toISOString(),
        ttsSentiment: sent,
      };
      setMessages((prev) => [...prev, entry]);
      await speakResponse(clean, sent);
    },
    [ensureAudioUnlocked, speakResponse]
  );

  const triggerAuditoryTldr = useCallback(
    async (
      scope: 'uploaded' | 'last-event' | 'agent-task',
      targetDocNames?: string[]
    ): Promise<string> => {
      ensureAudioUnlocked();
      setIsGeneratingTldr(true);
      setErrorMsg(null);

      try {
        const docs = archive?.sourceDocuments || [];
        const docNames =
          targetDocNames && targetDocNames.length > 0
            ? targetDocNames
            : intakeStatus.lastUploadedNames.length > 0
            ? intakeStatus.lastUploadedNames
            : docs.slice(0, 2).map((d) => d.name);

        const latestRun = (archive?.runs || []).slice(-1)[0];
        const latestActivity = (archive?.hiveActivity || []).slice(-1)[0];
        const latestDoneWork = (archive?.workItems || []).find(
          (w) => w.status === 'Done'
        );
        const recentEventText =
          lastSystemEvent?.summary ||
          latestActivity?.message ||
          (latestRun
            ? `Agent ${latestRun.agentName} ran "${latestRun.workItemTitle}" (${latestRun.state}).`
            : '') ||
          (latestDoneWork ? `Completed task "${latestDoneWork.title}".` : '');

        let fallbackText = '';
        let prompt = '';

        if (scope === 'uploaded') {
          fallbackText = archive
            ? buildDeterministicUploadSummary(archive, docNames)
            : 'No documents uploaded yet.';
          prompt = `Give a crisp 2-3 sentence spoken TL;DR explaining what was uploaded in these recent document(s): ${docNames.join(', ') || 'latest upload'}, what entities or insights were extracted, and the best immediate next move.`;
        } else if (scope === 'agent-task') {
          const runningCount = (archive?.agents || []).filter(
            (a) => a.status === 'RUNNING'
          ).length;
          const doneCount = (archive?.workItems || []).filter(
            (w) => w.status === 'Done'
          ).length;
          const totalCount = (archive?.workItems || []).length;
          fallbackText = recentEventText
            ? `Agent & Task TL;DR: ${recentEventText} Currently ${doneCount} of ${totalCount} tasks are done, and ${runningCount} agents are active.`
            : `Currently ${doneCount} of ${totalCount} tasks are done with ${runningCount} agents active. Open deliverables or prompt an agent from the right panel.`;
          prompt = `Give a crisp 2-3 sentence spoken TL;DR of agent and task completion progress right now. Highlight this latest activity: "${recentEventText || 'workspace standing by'}", completed deliverables, and the highest-priority pending work item.`;
        } else {
          const uploadFallback = archive
            ? buildDeterministicUploadSummary(archive, docNames)
            : '';
          fallbackText =
            recentEventText ||
            uploadFallback ||
            'Workspace initialized and ready for uploads or prompting.';
          prompt = `Give a super clear 2-sentence spoken auditory TL;DR of the very last thing that happened in this workspace. Recent event: "${recentEventText || 'No external event recorded'}". Recent uploaded docs: ${docNames.join(', ') || 'None'}. Speak naturally without markdown bullets.`;
        }

        let finalSpeech = fallbackText;
        if (archive) {
          try {
            const aiReply = await queryArchive(archive, prompt);
            const cleaned = aiReply
              .replace(/[#*`>_~]/g, '')
              .replace(/\s+/g, ' ')
              .trim();
            if (cleaned && cleaned.length > 20) {
              finalSpeech = cleaned.slice(0, 620);
            }
          } catch {
            // Keep clean deterministic fallback
          }
        }

        await speakAndRecord(finalSpeech);
        return finalSpeech;
      } finally {
        setIsGeneratingTldr(false);
      }
    },
    [
      archive,
      ensureAudioUnlocked,
      intakeStatus.lastUploadedNames,
      lastSystemEvent,
      speakAndRecord,
    ]
  );

  const awakenGreeting = useCallback(() => {
    ensureAudioUnlocked();
    const greeting =
      "Hey! I'm A.D.A.M. Drop a project, paste your chaos, or ask me what we're building next.";
    const greetSentiment = deriveSpeechSentimentFromText(greeting);
    setActiveSentiment(greetSentiment);
    const introMsg: AdamThresholdMessage = {
      id: `thr-a-${Date.now()}`,
      role: 'adam',
      text: greeting,
      timestamp: new Date().toISOString(),
      ttsSentiment: greetSentiment,
    };
    setMessages((prev) => [...prev, introMsg]);
    speakResponse(greeting, greetSentiment);
  }, [ensureAudioUnlocked, speakResponse]);

  sendTurnRef.current = sendThresholdTurn;

  const stopVoiceListening = useCallback(() => {
    voiceInDesiredRef.current = false;
    setVoiceInEnabled(false);
    setIsListening(false);
    setMicEnergy(0);
    setMicBands({ low: 0, mid: 0, high: 0 });
    setLiveUserTranscript('');
    if (micRafRef.current) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    micAnalyserRef.current = null;
  }, []);

  const awakenVoiceAndRift = useCallback(
    async (opts?: { triggerGreeting?: boolean }): Promise<boolean> => {
      voiceInDesiredRef.current = true;
      setVoiceInEnabled(true);
      setVoiceEnabled(true);
      const ctx = ensureAudioUnlocked();

      // 1. Acquire Microphone Stream for real-time 64-bin FFT input telemetry
      let micGranted = Boolean(micStreamRef.current);
      if (!micStreamRef.current && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          micStreamRef.current = stream;
          micGranted = true;
          setMicPermission('granted');
          if (ctx) {
            if (ctx.state === 'suspended') {
              await ctx.resume().catch(() => {});
            }
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.72;
            source.connect(analyser);
            micAnalyserRef.current = analyser;

            const freqBuf = new Uint8Array(analyser.frequencyBinCount);
            let lastUiUpdate = 0;
            const pumpMicFft = (now: number) => {
              if (!micStreamRef.current || !micAnalyserRef.current) return;
              micAnalyserRef.current.getByteFrequencyData(freqBuf);
              const binCount = freqBuf.length;
              let lowSum = 0;
              let midSum = 0;
              let highSum = 0;
              let peak = 0;
              const lowEnd = Math.max(2, Math.floor(binCount * 0.14));
              const midEnd = Math.max(lowEnd + 2, Math.floor(binCount * 0.48));

              for (let i = 0; i < 64; i++) {
                const srcIdx = Math.min(binCount - 1, Math.floor((i / 64) * binCount));
                const val = Math.min(1, (freqBuf[srcIdx] || 0) / 220);
                // Only overwrite shared FFT array from mic when A.D.A.M. isn't actively outputting
                if (!isSpeakingRef.current) {
                  fftBinsRef.current[i] = val;
                }
                if (val > peak) peak = val;
              }
              for (let i = 0; i < binCount; i++) {
                const v = (freqBuf[i] || 0) / 235;
                if (i < lowEnd) lowSum += v;
                else if (i < midEnd) midSum += v;
                else highSum += v;
              }

              if (now - lastUiUpdate > 65) {
                lastUiUpdate = now;
                const e = Math.min(1, peak * 1.15);
                setMicEnergy(isSpeakingRef.current ? 0 : e);
                setMicBands({
                  low: isSpeakingRef.current ? 0 : Math.min(1, (lowSum / lowEnd) * 1.4),
                  mid: isSpeakingRef.current
                    ? 0
                    : Math.min(1, (midSum / Math.max(1, midEnd - lowEnd)) * 1.55),
                  high: isSpeakingRef.current
                    ? 0
                    : Math.min(1, (highSum / Math.max(1, binCount - midEnd)) * 1.85),
                });
              }
              micRafRef.current = requestAnimationFrame(pumpMicFft);
            };
            if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
            micRafRef.current = requestAnimationFrame(pumpMicFft);
          }
        } catch {
          setMicPermission('denied');
          micGranted = false;
        }
      }

      // 2. Start continuous SpeechRecognition with echo-suppression ducking
      const SpeechRec =
        typeof window !== 'undefined' &&
        ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
      if (SpeechRec && !recognitionRef.current && micGranted) {
        const startRecInstance = () => {
          if (!voiceInDesiredRef.current) return;
          try {
            const rec = new SpeechRec();
            rec.continuous = true;
            rec.interimResults = true;
            rec.lang = 'en-US';
            rec.onstart = () => setIsListening(true);
            rec.onerror = (ev: any) => {
              if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
                setMicPermission('denied');
                setIsListening(false);
                voiceInDesiredRef.current = false;
              }
            };
            rec.onresult = (event: any) => {
              // Suppress self-capture while A.D.A.M. is speaking + 450ms echo tail
              if (
                isSpeakingRef.current ||
                Date.now() - lastSpokeEndedAtRef.current < 450
              ) {
                return;
              }
              let interim = '';
              let finalChunk = '';
              for (let i = event.resultIndex; i < event.results.length; i++) {
                const res = event.results[i];
                if (res.isFinal) {
                  finalChunk += res[0].transcript + ' ';
                } else {
                  interim += res[0].transcript;
                }
              }
              if (interim.trim()) {
                setLiveUserTranscript(interim.trim());
              }
              const cleanFinal = finalChunk.trim();
              if (cleanFinal && cleanFinal.length >= 2) {
                setLiveUserTranscript('');
                sendTurnRef.current?.({
                  userMessage: cleanFinal,
                  reason: 'chat',
                });
              }
            };
            rec.onend = () => {
              recognitionRef.current = null;
              if (voiceInDesiredRef.current) {
                window.setTimeout(() => startRecInstance(), 320);
              } else {
                setIsListening(false);
              }
            };
            recognitionRef.current = rec;
            rec.start();
          } catch {
            setIsListening(micGranted);
          }
        };
        startRecInstance();
      } else if (micGranted) {
        setIsListening(true);
      }

      if (opts?.triggerGreeting) {
        awakenGreeting();
      }
      return micGranted;
    },
    [awakenGreeting, ensureAudioUnlocked]
  );

  const toggleVoiceListening = useCallback(async () => {
    if (isListening || micStreamRef.current) {
      stopVoiceListening();
    } else {
      await awakenVoiceAndRift({ triggerGreeting: false });
    }
  }, [isListening, stopVoiceListening, awakenVoiceAndRift]);

  // Probe microphone permission cleanly on startup; auto-start voice-in immediately if already granted!
  const didProbeMicRef = useRef(false);
  useEffect(() => {
    if (didProbeMicRef.current) return;
    didProbeMicRef.current = true;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((perm) => {
          const syncState = () => {
            if (perm.state === 'granted') {
              setMicPermission('granted');
              if (voiceInDesiredRef.current) {
                awakenVoiceAndRift({ triggerGreeting: false }).catch(() => {});
              }
            } else if (perm.state === 'denied') {
              setMicPermission('denied');
            } else {
              setMicPermission('prompt');
            }
          };
          syncState();
          perm.onchange = syncState;
        })
        .catch(() => setMicPermission('prompt'));
    } else {
      setMicPermission('prompt');
    }
  }, [awakenVoiceAndRift]);

  const completeGenesisWelcome = useCallback(() => {
    setWelcomeStage('ready');
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('adam_genesis_played', '1');
    }
  }, []);

  const replayGenesisWelcome = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('adam_genesis_played');
    }
    setWelcomeStage('genesis');
  }, []);

  const dismissTutorial = useCallback(() => {
    setTutorialActive(false);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('adam_procedure_v2_hidden', '1');
    }
  }, []);

  const restartTutorial = useCallback(() => {
    setTutorialStep(0);
    setTutorialActive(true);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('adam_procedure_v2_hidden');
    }
  }, []);

  const handleEnableCamera = useCallback(async () => {
    ensureAudioUnlocked();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('denied');
      setErrorMsg('Camera API unavailable in this browser context.');
      return;
    }
    setCameraState('requesting');
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraState('active');

      setTimeout(() => {
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.play().catch(() => {});
          const grabFirstFrame = () => {
            if (video.readyState >= 2) {
              const canvas =
                canvasRef.current || document.createElement('canvas');
              canvasRef.current = canvas;
              canvas.width = 480;
              canvas.height = Math.max(
                270,
                Math.round(
                  (video.videoHeight / Math.max(1, video.videoWidth)) * 480
                )
              );
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
                sendThresholdTurn({
                  isFirstContact: true,
                  forcedFrame: dataUrl,
                  reason: 'first_contact',
                });
                return true;
              }
            }
            return false;
          };
          if (!grabFirstFrame()) {
            video.onloadeddata = () => {
              grabFirstFrame();
            };
          }
        }
      }, 180);
    } catch {
      setCameraState('denied');
      if (messages.length === 0) {
        sendThresholdTurn({ isFirstContact: true, reason: 'first_contact' });
      }
    }
  }, [ensureAudioUnlocked, messages.length, sendThresholdTurn]);

  const handleDisableCamera = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setCameraState('idle');
  }, []);

  const dispatchA2uiMessages = useCallback(
    (msgs: A2uiEnvelopeMessage | A2uiEnvelopeMessage[]) => {
      const list = Array.isArray(msgs) ? msgs : [msgs];
      setA2uiSurfaces((prev) => applyA2uiBatch(prev, list));
    },
    []
  );

  const updateA2uiLocalData = useCallback(
    (surfaceId: string, path: string, value: any) => {
      const cleanParts = path
        .replace(/^\/+/, '')
        .split(/[./]+/)
        .filter(Boolean);
      if (cleanParts.length === 0) return;
      const leafKey = cleanParts[cleanParts.length - 1];
      const parentPath =
        cleanParts.length > 1 ? cleanParts.slice(0, -1).join('/') : '';
      setA2uiSurfaces((prev) =>
        applyA2uiMessage(prev, {
          dataModelUpdate: {
            surfaceId,
            path: parentPath || undefined,
            contents: { [leafKey]: value },
          },
        })
      );
    },
    []
  );

  const dismissA2uiSurface = useCallback((surfaceId: string) => {
    setA2uiSurfaces((prev) =>
      applyA2uiMessage(prev, { deleteSurface: { surfaceId } })
    );
  }, []);

  const emitExecutionTick = useCallback(
    (tick: Omit<LiveExecutionTick, 'id' | 'timestamp'>): LiveExecutionTick => {
      const fullTick: LiveExecutionTick = {
        ...tick,
        id: `tick-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setExecutionTicks((prev) => [fullTick, ...prev].slice(0, 45));
      setLastSystemEvent({
        kind: tick.kind === 'scout' ? 'agent' : tick.kind === 'gate' ? 'task' : 'agent',
        summary: `${tick.actorName}: ${tick.stepLabel}`,
        timestamp: fullTick.timestamp,
      });
      return fullTick;
    },
    []
  );

  const raiseExecutionGate = useCallback(
    (
      gate: Omit<ExecutionGatePrompt, 'status' | 'createdAt'>
    ): ExecutionGatePrompt => {
      const fullGate: ExecutionGatePrompt = {
        ...gate,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };
      setPendingGates((prev) => [
        fullGate,
        ...prev.filter((g) => g.gateId !== fullGate.gateId),
      ]);
      setExecutionPaused(true);
      dispatchA2uiMessages(buildExecutionGateA2uiMessages(fullGate));
      emitExecutionTick({
        runId: fullGate.runId,
        kind: 'gate',
        actorName: fullGate.actorName,
        stepLabel: `Gate waiting: ${fullGate.title}`,
        detail: fullGate.detail,
        state: 'waiting_approval',
        gateId: fullGate.gateId,
        challengeId: fullGate.challengeId,
        severity: fullGate.severity,
      });
      return fullGate;
    },
    [dispatchA2uiMessages, emitExecutionTick]
  );

  const pauseExecution = useCallback(
    async (runId = 'active', actorName = 'Operator') => {
      setExecutionPaused(true);
      emitExecutionTick({
        runId,
        kind: 'gate',
        actorName,
        stepLabel: 'Paused by 1-click control',
        state: 'paused',
      });
      try {
        await fetch('/api/execution/control', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ runId, command: 'pause', actorName }),
        });
      } catch {
        // Local pause already active
      }
    },
    [emitExecutionTick]
  );

  const resumeExecution = useCallback(
    async (runId = 'active', actorName = 'Operator') => {
      setExecutionPaused(false);
      emitExecutionTick({
        runId,
        kind: 'agent',
        actorName,
        stepLabel: 'Resumed live execution',
        state: 'running',
      });
      try {
        await fetch('/api/execution/control', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ runId, command: 'resume', actorName }),
        });
      } catch {
        // Local resume already active
      }
    },
    [emitExecutionTick]
  );

  const resolveExecutionGate = useCallback(
    async (gateId: string, decision: 'approve' | 'reject') => {
      const targetGate = pendingGates.find((g) => g.gateId === gateId);
      setPendingGates((prev) => prev.filter((g) => g.gateId !== gateId));
      setExecutionPaused(false);
      dismissA2uiSurface(`gate-${gateId}`);
      emitExecutionTick({
        runId: targetGate?.runId || 'active',
        kind: 'gate',
        actorName: targetGate?.actorName || 'Gate Control',
        stepLabel:
          decision === 'approve'
            ? `Approved gate: ${targetGate?.title || gateId}`
            : `Rejected gate: ${targetGate?.title || gateId}`,
        state: decision === 'approve' ? 'completed' : 'rejected',
        gateId,
      });

      try {
        await fetch('/api/execution/control', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gateId,
            runId: targetGate?.runId || gateId,
            command: decision,
            actorName: targetGate?.actorName || 'Operator',
          }),
        });
      } catch {
        // Server sync fallback if offline
      }
    },
    [dismissA2uiSurface, emitExecutionTick, pendingGates]
  );

  const manifestA2uiFromPrompt = useCallback(
    async (intent: string) => {
      const clean = intent.trim();
      if (!clean) return;
      setIsGeneratingA2ui(true);
      try {
        const archiveSummary = buildArchiveContextSummary();
        const res = await generateA2uiSurfaceFromIntent({
          intent: clean,
          archiveSummary,
        });
        if (res.messages.length > 0) {
          dispatchA2uiMessages(res.messages);
        }
        if (res.spokenSummary) {
          const sent = deriveSpeechSentimentFromText(res.spokenSummary);
          setMessages((prev) => [
            ...prev,
            {
              id: `thr-a2ui-${Date.now()}`,
              role: 'adam',
              text: res.spokenSummary!,
              timestamp: new Date().toISOString(),
              ttsSentiment: sent,
            },
          ]);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Unable to manifest A2UI surface.');
      } finally {
        setIsGeneratingA2ui(false);
      }
    },
    [buildArchiveContextSummary, dispatchA2uiMessages]
  );

  const applyIncomingDaemonCycles = useCallback(
    (cycles: AutonomousEvolutionCycle[]) => {
      if (!cycles || cycles.length === 0) return;
      const curArchive = archiveRef.current;
      const updateFn = onUpdateArchiveRef.current;
      if (!curArchive || !updateFn) return;
      let updated = curArchive;
      let changed = false;
      for (const cy of [...cycles].reverse()) {
        const merged = mergeAutonomousCycleIntoArchive(updated, cy);
        if (merged !== updated) {
          updated = merged;
          changed = true;
        }
      }
      if (changed) {
        archiveRef.current = updated;
        updateFn(updated);
      }
    },
    []
  );

  const refreshDaemonState = useCallback(async () => {
    try {
      const st = await fetchDaemonState();
      setDaemonState(st);
      if (st.recentCycles?.length) {
        applyIncomingDaemonCycles(st.recentCycles);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [applyIncomingDaemonCycles]);

  const updateDaemonLaneConfig = useCallback(
    async (
      functionId: DaemonFunctionId,
      patch: Partial<
        Pick<
          DaemonFunctionConfig,
          'enabled' | 'apexInstructionsEnabled' | 'autoSpawnEnabled' | 'maxParallelWorkers' | 'cadenceMs'
        >
      >
    ) => {
      const st = await updateDaemonFunctionConfig(functionId, patch);
      setDaemonState(st);
    },
    []
  );

  const triggerDaemonLane = useCallback(async (functionId: DaemonFunctionId) => {
    const st = await triggerDaemonFunction(functionId);
    setDaemonState(st);
  }, []);

  const toggleDaemonKill = useCallback(async (active: boolean) => {
    const st = await toggleDaemonKillSwitch(active);
    setDaemonState(st);
  }, []);

  const registerWorkspaceCommandHandler = useCallback(
    (handler: ((utterance: string) => Promise<boolean> | boolean) | null) => {
      commandHandlerRef.current = handler;
    },
    []
  );

  const dismissCorpusSynthesis = useCallback(() => {
    if (replayTimerRef.current !== null) {
      window.clearInterval(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    setCorpusSynthesisState((prev) => ({
      ...prev,
      active: false,
    }));
  }, []);

  const replayCorpusTransmutation = useCallback(() => {
    if (replayTimerRef.current !== null) {
      window.clearInterval(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    const cur = archiveRef.current;
    const docs = (cur?.sourceDocuments || []).map((d) => d.name).slice(0, 16);
    const entLabels = (cur?.entities || []).map((e) => e.name).slice(0, 18);
    const taskLabels = (cur?.workItems || []).map((w) => w.title).slice(0, 18);
    const totalFiles = Math.max(1, docs.length || 6);
    const totalEntities = Math.max(4, cur?.entities?.length || 8);
    const totalTasks = Math.max(4, cur?.workItems?.length || 10);
    const startedAt = Date.now();

    setCorpusSynthesisState({
      active: true,
      phase: 'ingesting',
      progressPct: 8,
      statusText: 'Spinning mechanical-digital loom & parsing corpus tokens...',
      fileNames:
        docs.length > 0
          ? docs
          : ['corpus_notes.md', 'drive_exports.json', 'project_spec.docx'],
      taskLabels:
        taskLabels.length > 0
          ? taskLabels
          : ['Resolve core invariant', 'Grow project branch', 'Link timeline'],
      branchLabels:
        entLabels.length > 0
          ? entLabels
          : ['Living Tree Core', 'Autonomous Swarm', 'Knowledge Lattice'],
      filesProcessed: 1,
      totalFiles,
      entitiesDiscovered: 1,
      tasksDiscovered: 1,
      branchesGrown: 1,
      startedAt,
    });

    replayTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, Math.round(8 + (elapsed / 7800) * 92));
      const phase: CorpusSynthesisProgress['phase'] =
        pct < 28
          ? 'ingesting'
          : pct < 56
          ? 'indexing'
          : pct < 82
          ? 'synthesizing'
          : pct < 100
          ? 'transmuting'
          : 'complete';

      const statusText =
        phase === 'ingesting'
          ? 'Decoding files into mechanical cipher gears & token streams...'
          : phase === 'indexing'
          ? 'Extracting structural variables & chrysalis payloads...'
          : phase === 'synthesizing'
          ? 'Metamorphosing task items & project branches into butterflies...'
          : phase === 'transmuting'
          ? 'Butterflies pollinating Living Tree canopy & blooming leaves...'
          : 'Living Tree growth complete — all tasks & branches woven into the canopy.';

      setCorpusSynthesisState((prev) => ({
        ...prev,
        active: true,
        phase,
        progressPct: pct,
        statusText,
        filesProcessed: Math.max(1, Math.round((pct / 100) * totalFiles)),
        entitiesDiscovered: Math.max(1, Math.round((pct / 100) * totalEntities)),
        tasksDiscovered: Math.max(1, Math.round((pct / 100) * totalTasks)),
        branchesGrown: Math.max(
          1,
          Math.round((pct / 100) * Math.max(3, Math.min(16, totalEntities)))
        ),
        completedAt: pct >= 100 ? Date.now() : undefined,
      }));

      if (pct >= 100 && replayTimerRef.current !== null) {
        window.clearInterval(replayTimerRef.current);
        replayTimerRef.current = null;
      }
    }, 120);
  }, []);

  // Debounced workspace context sync -> Server Always-On Autonomy Kernel
  useEffect(() => {
    if (!archive) return;
    const timer = window.setTimeout(() => {
      syncDaemonWorkspaceContext(archive)
        .then((st) => {
          if (st) setDaemonState(st);
        })
        .catch(() => {});
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    archive?.entities?.length,
    archive?.workItems?.length,
    archive?.sourceDocuments?.length,
    archive?.learnedLessons?.length,
    archive?.agents?.length,
    archive?.enabledUpgrades?.length,
  ]);

  // Subscribe to Server Live Execution, A2UI & Always-On Daemon SSE Bus
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/execution/events');

    es.addEventListener('snapshot', (ev: any) => {
      try {
        const data = JSON.parse(ev.data);
        if (Array.isArray(data?.ticks) && data.ticks.length > 0) {
          setExecutionTicks((prev) => {
            const seen = new Set(prev.map((t) => t.id));
            const merged = [
              ...data.ticks.filter((t: LiveExecutionTick) => !seen.has(t.id)),
              ...prev,
            ];
            return merged.slice(0, 45);
          });
        }
        if (Array.isArray(data?.gates)) {
          setPendingGates(data.gates.filter((g: ExecutionGatePrompt) => g.status === 'PENDING'));
        }
        if (Array.isArray(data?.pausedRunIds) && data.pausedRunIds.length > 0) {
          setExecutionPaused(true);
        }
        if (data?.daemon) {
          const dState = data.daemon as DaemonSnapshotPayload;
          setDaemonState(dState);
          if (dState.recentCycles?.length) {
            applyIncomingDaemonCycles(dState.recentCycles);
          }
        }
      } catch {
        // Ignore malformed snapshot
      }
    });

    es.addEventListener('daemon_state', (ev: any) => {
      try {
        const dState: DaemonSnapshotPayload = JSON.parse(ev.data);
        setDaemonState(dState);
      } catch {
        // Ignore malformed daemon_state
      }
    });

    es.addEventListener('router_status', (ev: any) => {
      try {
        const routers: FreeCodingRouterEntry[] = JSON.parse(ev.data);
        setDaemonState((prev) => (prev ? { ...prev, routers } : prev));
      } catch {
        // Ignore malformed router_status
      }
    });

    es.addEventListener('daemon_cycle_result', (ev: any) => {
      try {
        const cycle: AutonomousEvolutionCycle = JSON.parse(ev.data);
        applyIncomingDaemonCycles([cycle]);
        setLastSystemEvent({
          kind: cycle.deliverable ? 'deliverable' : 'agent',
          summary: `${cycle.mode}: ${cycle.executionSummary.slice(0, 72)}`,
          timestamp: cycle.completedAt,
        });
      } catch {
        // Ignore malformed cycle payload
      }
    });

    es.addEventListener('execution_tick', (ev: any) => {
      try {
        const tick: LiveExecutionTick = JSON.parse(ev.data);
        setExecutionTicks((prev) =>
          [tick, ...prev.filter((t) => t.id !== tick.id)].slice(0, 45)
        );
        setLastSystemEvent({
          kind: tick.kind === 'scout' ? 'agent' : tick.kind === 'gate' ? 'task' : 'agent',
          summary: `${tick.actorName}: ${tick.stepLabel}`,
          timestamp: tick.timestamp,
        });
        if (tick.state === 'paused') setExecutionPaused(true);
        else if (tick.state === 'running' || tick.state === 'completed') {
          setExecutionPaused(false);
        }
      } catch {
        // Ignore malformed tick
      }
    });

    es.addEventListener('execution_gate', (ev: any) => {
      try {
        const gate: ExecutionGatePrompt = JSON.parse(ev.data);
        if (gate.status === 'PENDING') {
          setPendingGates((prev) => [
            gate,
            ...prev.filter((g) => g.gateId !== gate.gateId),
          ]);
          setExecutionPaused(true);
        } else {
          setPendingGates((prev) =>
            prev.filter((g) => g.gateId !== gate.gateId)
          );
          setExecutionPaused(false);
        }
      } catch {
        // Ignore malformed gate
      }
    });

    es.addEventListener('a2ui', (ev: any) => {
      try {
        const msg: A2uiEnvelopeMessage = JSON.parse(ev.data);
        setA2uiSurfaces((prev) => applyA2uiMessage(prev, msg));
      } catch {
        // Ignore malformed A2UI packet
      }
    });

    es.addEventListener('speculative_race', (ev: any) => {
      try {
        const raceEvt: LiveSpeculativeRaceEvent = JSON.parse(ev.data);
        if (!raceEvt?.runId) return;
        setLiveSpeculativeRaces((prev) => {
          const existing = prev[raceEvt.runId] || [];
          const idx = existing.findIndex((e) => e.candidateId === raceEvt.candidateId);
          const nextList =
            idx >= 0
              ? existing.map((e, i) => (i === idx ? raceEvt : e))
              : [...existing, raceEvt];
          const entries = Object.entries({ ...prev, [raceEvt.runId]: nextList });
          return Object.fromEntries(entries.slice(-8));
        });
      } catch {
        // Ignore malformed speculative_race packet
      }
    });

    return () => es.close();
  }, [applyIncomingDaemonCycles]);

  const value: AdamRiftContextValue = {
    messages,
    latestAdamMessage,
    isThinking,
    isSpeaking,
    isGeneratingTldr,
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
    videoRef,
    intakeStatus,
    setIntakeStatus,
    lastSystemEvent,
    recordSystemEvent,
    executionTicks,
    executionPaused,
    pendingGates,
    emitExecutionTick,
    raiseExecutionGate,
    pauseExecution,
    resumeExecution,
    resolveExecutionGate,
    a2uiSurfaces,
    isGeneratingA2ui,
    dispatchA2uiMessages,
    updateA2uiLocalData,
    dismissA2uiSurface,
    manifestA2uiFromPrompt,
    riftMode,
    setRiftMode,
    ensureAudioUnlocked,
    stopSpeechPlayback,
    speakResponse,
    speakAndRecord,
    triggerAuditoryTldr,
    sendThresholdTurn,
    awakenGreeting,
    handleEnableCamera,
    handleDisableCamera,
    daemonState,
    refreshDaemonState,
    updateDaemonLaneConfig,
    triggerDaemonLane,
    toggleDaemonKill,
    fftBinsRef,
    micPermission,
    isListening,
    micEnergy,
    micBands,
    liveUserTranscript,
    voiceInEnabled,
    awakenVoiceAndRift,
    stopVoiceListening,
    toggleVoiceListening,
    welcomeStage,
    completeGenesisWelcome,
    replayGenesisWelcome,
    tutorialActive,
    tutorialStep,
    setTutorialStep,
    dismissTutorial,
    restartTutorial,
    corpusSynthesisState,
    setCorpusSynthesisState,
    dismissCorpusSynthesis,
    replayCorpusTransmutation,
    liveSpeculativeRaces,
    registerWorkspaceCommandHandler,
  };

  return (
    <AdamRiftContext.Provider value={value}>
      {children}
      {cameraState === 'active' && (
        <div className="fixed top-16 right-4 z-30 bg-void border border-amber-400/40 rounded-lg overflow-hidden shadow-xl w-28">
          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            className="w-full h-16 object-cover scale-x-[-1]"
          />
          <div className="px-2 py-0.5 bg-charcoal border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-amber-200">
            <span>● CAM</span>
            <button
              type="button"
              onClick={handleDisableCamera}
              aria-label="Turn off camera"
              className="text-slate-400 hover:text-rose-400 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </AdamRiftContext.Provider>
  );
};

export function useAdamRiftSession(): AdamRiftContextValue {
  const ctx = useContext(AdamRiftContext);
  if (!ctx) {
    throw new Error('useAdamRiftSession must be used inside AdamRiftProvider');
  }
  return ctx;
}
