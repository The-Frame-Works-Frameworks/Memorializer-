import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { AdamThresholdView } from './components/AdamThresholdView';
import { FileUpload } from './components/FileUpload';
import { ArchiveView } from './components/ArchiveView';
import type { DynamicManifestId } from './components/DynamicWorkspaceView';
import { FullDocumentModal } from './components/FullDocumentModal';
import { SelfModifyModal } from './components/SelfModifyModal';
import { MultimodalStudioModal } from './components/MultimodalStudioModal';
import { Loader } from './components/Loader';
import {
  AdamRiftProvider,
  useAdamRiftSession,
  type CorpusSynthesisProgress,
} from './hooks/useAdamRiftSession';
import { FloatingAdamCaptions } from './components/FloatingAdamCaptions';
import { GenesisRiftIntro } from './components/GenesisRiftIntro';
import { DriveFolderBrowserModal } from './components/DriveFolderBrowserModal';
import { ExoskeletonTopHud } from './components/ExoskeletonTopHud';
import { CorpusTransmutationCanvas } from './components/CorpusTransmutationCanvas';
import type {
  UploadedFile,
  Archive,
  ProposedDriveCategory,
  ModelLayerStatus,
  ExoskeletonManifestTarget,
  ExcursionFrame,
  ScoutNextJump,
  WorkItem,
} from './types';
import { organizeChats } from './services/geminiService';
import { ensureSecondBrainPopulated } from './services/secondBrainService';
import {
  fetchModelLayerStatus,
  buildAdamicSecondBrainV1Json,
  updateModelBudgetSettings,
} from './services/agentHarnessService';
import {
  applyModernTaskCompletionToArchive,
  executeModernTaskCompletion,
} from './services/karmaAgentService';
import { runCorpusGapOrchestration } from './services/gapOrchestratorService';
import {
  morphTaskCardIslandToSkill,
  recordEtherObservation,
  resolveExcursionFrame,
} from './services/exoskeletonService';
import { RocketIcon } from './components/Icons';
import { auth, loginWithGoogle, logout } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  getRemoteArchive,
  syncArchiveToRemote,
  checkConnection,
  loadAgentRosterFromFirestore,
} from './services/firebaseService';

const createEmptyArchive = (): Archive =>
  ensureSecondBrainPopulated({
    globalManifest:
      '# A.D.A.M.S BRAIN Initialized\nReady to ingest files, Google Drive exports, and phone records.',
    globalInventory: [],
    categories: [],
    entities: [],
    connections: [],
    sourceDocuments: [],
    generatedImages: [],
    appConfig: {
      appTitle: 'A.D.A.M.S BRAIN',
      appSubtitle: 'Living A.D.A.M.S BRAIN Knowledge System',
      accentColor: '#d4af37',
      voidColor: '#050507',
      customCss: '',
      customEntityTypes: [],
      customCategories: [],
      customSystemInstruction: '',
      customModules: [],
      dailyTokenCap: 200000,
      killSwitchActive: false,
    },
  });

const safeSaveArchiveToLocalStorage = (archiveToSave: Archive) => {
  try {
    localStorage.setItem('adamic_archive', JSON.stringify(archiveToSave));
  } catch {
    try {
      const compactArchive: Archive = {
        ...archiveToSave,
        sourceDocuments: (archiveToSave.sourceDocuments || [])
          .slice(0, 40)
          .map((d) => ({
            ...d,
            content: d.content.slice(0, 12000),
          })),
        generatedImages: (archiveToSave.generatedImages || []).slice(0, 4),
      };
      localStorage.setItem('adamic_archive', JSON.stringify(compactArchive));
    } catch {
      // Ignore storage quota errors
    }
  }
};

const CorpusSynthesisGlobalOverlay: React.FC = () => {
  const { corpusSynthesisState, replayCorpusTransmutation, dismissCorpusSynthesis } = useAdamRiftSession();
  if (!corpusSynthesisState.active) return null;
  return (
    <div className="fixed inset-0 z-50 bg-[#050507]/94 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fade-in">
      <div className="max-w-5xl w-full max-h-[94vh] overflow-y-auto">
        <CorpusTransmutationCanvas
          state={corpusSynthesisState}
          onReplay={replayCorpusTransmutation}
          onDismiss={dismissCorpusSynthesis}
        />
      </div>
    </div>
  );
};

const CorpusSynthesisBridge: React.FC<{
  setterRef: React.MutableRefObject<
    React.Dispatch<React.SetStateAction<CorpusSynthesisProgress>> | null
  >;
}> = ({ setterRef }) => {
  const { setCorpusSynthesisState } = useAdamRiftSession();
  useEffect(() => {
    setterRef.current = setCorpusSynthesisState;
    return () => {
      setterRef.current = null;
    };
  }, [setCorpusSynthesisState, setterRef]);
  return null;
};

const WorkspaceCommandBridge: React.FC<{
  archive: Archive | null;
  onUpdateArchive: (updated: Archive) => void;
  onNavigateView: (v: 'threshold' | 'upload' | 'archive') => void;
  onNavigateManifest: (id: DynamicManifestId) => void;
  onOpenDeliverables: () => void;
}> = ({
  archive,
  onUpdateArchive,
  onNavigateView,
  onNavigateManifest,
  onOpenDeliverables,
}) => {
  const {
    registerWorkspaceCommandHandler,
    speakAndRecord,
    pauseExecution,
    resumeExecution,
    dispatchA2uiMessages,
  } = useAdamRiftSession();

  const stateRef = useRef({
    archive,
    onUpdateArchive,
    onNavigateView,
    onNavigateManifest,
    onOpenDeliverables,
    speakAndRecord,
    pauseExecution,
    resumeExecution,
    dispatchA2uiMessages,
  });
  stateRef.current = {
    archive,
    onUpdateArchive,
    onNavigateView,
    onNavigateManifest,
    onOpenDeliverables,
    speakAndRecord,
    pauseExecution,
    resumeExecution,
    dispatchA2uiMessages,
  };

  useEffect(() => {
    const handler = async (utterance: string): Promise<boolean> => {
      const q = utterance.trim().toLowerCase();
      const st = stateRef.current;
      const curArchive = st.archive;

      if (/^(pause\s+(the\s+)?(swarm|execution|waves)|halt\s+swarm)\b/.test(q)) {
        await st.pauseExecution('active', 'Voice Command');
        await st.speakAndRecord('Paused active swarm execution at the wave boundary.');
        return true;
      }

      if (/^(resume\s+(the\s+)?(swarm|execution|waves)|continue\s+swarm)\b/.test(q)) {
        await st.resumeExecution('active', 'Voice Command');
        await st.speakAndRecord('Resumed autonomous swarm execution.');
        return true;
      }

      if (/\bopen\s+(the\s+)?(work\s*queue|tasks|queue)\b/.test(q)) {
        st.onNavigateView('archive');
        st.onNavigateManifest('work-queue');
        await st.speakAndRecord('Opened the Prioritized Work Queue.');
        return true;
      }

      if (/\bopen\s+(the\s+)?(skills?|karma|task\s*cards?)\b/.test(q)) {
        st.onNavigateView('archive');
        st.onNavigateManifest('gap-orchestrator');
        await st.speakAndRecord('Opened the Gap Orchestrator, Skill Roster, and Karma Help Desk.');
        return true;
      }

      if (/\bopen\s+(the\s+)?gap\s+orchestrator\b/.test(q)) {
        st.onNavigateView('archive');
        st.onNavigateManifest('gap-orchestrator');
        await st.speakAndRecord('Opened the Autonomous Gap Orchestrator studio.');
        return true;
      }

      if (/\bopen\s+(the\s+)?deliverables?\b/.test(q)) {
        st.onNavigateView('archive');
        st.onOpenDeliverables();
        await st.speakAndRecord('Opened the Verified Deliverables annex.');
        return true;
      }

      if (/\b(scan|fill|run)\s+(the\s+)?(top\s+)?(corpus\s+)?gap(\s+swarm)?\b/.test(q) && curArchive) {
        st.onNavigateView('archive');
        st.onNavigateManifest('gap-orchestrator');
        st.speakAndRecord('Launching parallel swarm to scan and close the number one corpus gap.').catch(() => {});
        try {
          const res = await runCorpusGapOrchestration({ archive: curArchive, focusPrompt: '' });
          st.onUpdateArchive(res.archive);
          if (res.messages.length > 0) st.dispatchA2uiMessages(res.messages);
          await st.speakAndRecord(
            `Completed gap swarm and delivered ${res.run.deliverable.title}.`
          );
        } catch (err: any) {
          await st.speakAndRecord(`Gap swarm hit an issue: ${err?.message || 'error'}.`);
        }
        return true;
      }

      const wantBatch2 = /\b(ai\s+)?(complete|solve)\s+(the\s+)?top\s+(two|2)(\s+tasks?)?\b/.test(q);
      const wantTop1 = /\b(ai\s+)?(complete|solve)\s+(the\s+)?top\s+task\b/.test(q);
      if ((wantBatch2 || wantTop1) && curArchive) {
        const workMap = new Map((curArchive.workItems || []).map((w) => [w.id, w]));
        const ready = [...(curArchive.workItems || [])]
          .filter((w) => {
            if (w.status === 'Done' || w.blocked) return false;
            const deps = w.dagDependsOn || [];
            return deps.every((id) => workMap.get(id)?.status === 'Done');
          })
          .sort((a, b) => b.priority - a.priority);

        const picks = ready.slice(0, wantBatch2 ? 2 : 1);
        if (picks.length === 0) {
          await st.speakAndRecord('There are no unblocked ready tasks left in the Work Queue.');
          return true;
        }
        st.onNavigateView('archive');
        st.onNavigateManifest('work-queue');
        st.speakAndRecord(
          `Running speculative dual-branch tournament on ${picks.map((p) => p.title).join(' and ')}.`
        ).catch(() => {});
        try {
          let updatedArch = curArchive;
          const results = await Promise.all(
            picks.map(async (item) => {
              const linkedEntity =
                (curArchive.entities || []).find((e) => e.id === item.entityId) || null;
              const runId = `voice-${Date.now().toString(36)}-${item.id.slice(-4)}`;
              const proof = await executeModernTaskCompletion({
                workItem: item,
                entity: linkedEntity,
                archive: curArchive,
                preferPaidTier: true,
                enableBestOf3TieBreaker: true,
                runId,
              });
              return { item, proof };
            })
          );
          for (const { item, proof } of results) {
            updatedArch = applyModernTaskCompletionToArchive(
              updatedArch,
              item.id,
              proof,
              item.suggestedAgent
            );
          }
          st.onUpdateArchive(updatedArch);
          const avgConf = Math.round(
            results.reduce((s, r) => s + r.proof.confidenceScore, 0) / results.length
          );
          await st.speakAndRecord(
            `Verified and auto-promoted ${results.length} task${results.length > 1 ? 's' : ''} at ${avgConf}% confidence.`
          );
        } catch (err: any) {
          await st.speakAndRecord(`Speculative task completion failed: ${err?.message || 'error'}.`);
        }
        return true;
      }

      return false;
    };

    registerWorkspaceCommandHandler(handler);
    return () => registerWorkspaceCommandHandler(null);
  }, [registerWorkspaceCommandHandler]);

  return null;
};

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [approvedCategories, setApprovedCategories] = useState<
    ProposedDriveCategory[]
  >([]);
  const [archive, setArchive] = useState<Archive | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'threshold' | 'upload' | 'archive'>('archive');
  const [archiveInitialTab, setArchiveInitialTab] = useState<'dynamic' | 'lattice' | 'dashboard' | 'axiomatic'>('dynamic');
  const [requestedManifestSignal, setRequestedManifestSignal] = useState<{ id: DynamicManifestId; nonce: number } | null>(null);
  const [openDeliverablesSignal, setOpenDeliverablesSignal] = useState(0);
  const [openChatSignal, setOpenChatSignal] = useState(0);
  const [justRouted, setJustRouted] = useState<boolean>(false);
  const [modelStatus, setModelStatus] = useState<ModelLayerStatus | null>(null);
  const [isPlainJsonView, setIsPlainJsonView] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('view') === 'api';
  });

  // Global modals accessible from Header & Upload view too
  const [inspectingUploadFile, setInspectingUploadFile] =
    useState<UploadedFile | null>(null);
  const [inspectingUploadTab, setInspectingUploadTab] = useState<
    'raw' | 'markdown' | 'summary' | 'deliverables'
  >('raw');
  const [isGlobalSelfModifyOpen, setIsGlobalSelfModifyOpen] = useState(false);
  const [isGlobalStudioOpen, setIsGlobalStudioOpen] = useState(false);
  const [busyHudParallel, setBusyHudParallel] = useState(false);
  const corpusSetterRef = useRef<
    React.Dispatch<React.SetStateAction<CorpusSynthesisProgress>> | null
  >(null);

  const refreshModelStatus = useCallback(async () => {
    try {
      const status = await fetchModelLayerStatus();
      setModelStatus(status);
    } catch {
      // Ignore transient status fetch issues
    }
  }, []);

  useEffect(() => {
    refreshModelStatus();
  }, [refreshModelStatus]);

  const initialAuthDoneRef = useRef(false);

  useEffect(() => {
    const bootFailsafe = window.setTimeout(() => {
      if (!initialAuthDoneRef.current) {
        const saved = localStorage.getItem('adamic_archive');
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            if (parsed && (parsed.globalInventory || parsed.entities)) {
              setArchive((prev) => prev || ensureSecondBrainPopulated(parsed));
            }
          } catch {
            // ignore
          }
        }
        initialAuthDoneRef.current = true;
        setIsLoading(false);
      }
    }, 3000);

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      window.clearTimeout(bootFailsafe);
      setUser(currentUser);
      const isInitialBoot = !initialAuthDoneRef.current;
      if (isInitialBoot) {
        setIsLoading(true);
      }
      try {
        if (currentUser) {
          await checkConnection();
          const [remoteArchive, firestoreRoster] = await Promise.all([
            getRemoteArchive(currentUser.uid),
            loadAgentRosterFromFirestore(currentUser.uid),
          ]);

          if (remoteArchive) {
            const mergedWithRoster =
              firestoreRoster.length > 0
                ? { ...remoteArchive, agents: firestoreRoster }
                : remoteArchive;
            const populated = ensureSecondBrainPopulated(mergedWithRoster);
            setArchive((prev) => {
              if (!isInitialBoot && prev && (prev.sourceDocuments?.length || 0) > (populated.sourceDocuments?.length || 0)) {
                return prev;
              }
              return populated;
            });
            if (populated.appConfig?.dailyTokenCap) {
              await updateModelBudgetSettings({
                dailyTokenCap: populated.appConfig.dailyTokenCap,
              });
              refreshModelStatus();
            }
            if (
              (!remoteArchive.entities || remoteArchive.entities.length === 0) &&
              populated.entities &&
              populated.entities.length > 0
            ) {
              await syncArchiveToRemote(currentUser.uid, populated);
            }
          } else if (isInitialBoot) {
            const saved = localStorage.getItem('adamic_archive');
            if (saved) {
              try {
                const parsed = JSON.parse(saved);
                if (parsed && (parsed.globalInventory || parsed.entities)) {
                  const populated = ensureSecondBrainPopulated(parsed);
                  setArchive(populated);
                  await syncArchiveToRemote(currentUser.uid, populated);
                }
              } catch (e) {
                console.warn('Failed to load local archive', e);
              }
            }
          }
        } else if (isInitialBoot) {
          const saved = localStorage.getItem('adamic_archive');
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (parsed && (parsed.globalInventory || parsed.entities)) {
                const populated = ensureSecondBrainPopulated(parsed);
                setArchive(populated);
              }
            } catch (e) {
              console.warn('Failed to load archive', e);
            }
          }
        }
      } finally {
        initialAuthDoneRef.current = true;
        setIsLoading(false);
      }
    });
    return () => {
      window.clearTimeout(bootFailsafe);
      unsubscribe();
    };
  }, [refreshModelStatus]);

  const handleUpdateArchive = useCallback(
    async (newArchive: Archive) => {
      setArchive(newArchive);
      safeSaveArchiveToLocalStorage(newArchive);
      if (user) {
        await syncArchiveToRemote(user.uid, newArchive);
      }
    },
    [user]
  );

  const handleJumpExoskeletonManifest = useCallback(
    (target: ExoskeletonManifestTarget) => {
      if (!archive) {
        handleUpdateArchive(createEmptyArchive());
      }
      setView('archive');
      setArchiveInitialTab('dynamic');
      if (target !== 'feed') {
        setRequestedManifestSignal({
          id: target as DynamicManifestId,
          nonce: Date.now(),
        });
      }
    },
    [archive, handleUpdateArchive]
  );

  const handleReturnFromExcursion = useCallback(
    (excursion: ExcursionFrame) => {
      const base = archive || createEmptyArchive();
      const updated = resolveExcursionFrame(base, excursion.id);
      handleUpdateArchive(updated);
      handleJumpExoskeletonManifest(excursion.originManifest);
    },
    [archive, handleJumpExoskeletonManifest, handleUpdateArchive]
  );

  const handleTriggerHudScoutJump = useCallback(
    async (jump: ScoutNextJump) => {
      if (jump.actionType !== 'parallel_handoff') {
        handleJumpExoskeletonManifest(jump.targetManifest);
        return;
      }
      if (busyHudParallel) return;
      const base = archive || createEmptyArchive();
      setBusyHudParallel(true);
      try {
        const targetWork: WorkItem = (base.workItems || []).find(
          (w) => w.id === jump.parallelTaskId || w.status !== 'Done'
        ) || {
          id: `work-hud-${Date.now()}`,
          entityId: base.entities?.[0]?.id || 'exo-hud',
          entityName: base.entities?.[0]?.name || 'Exoskeleton',
          title: jump.label.replace(/^1-Click Parallel:\s*/i, '') || 'Parallel Focus Task',
          nextAction: jump.reason,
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
        const workingBase = base.workItems?.some((w) => w.id === targetWork.id)
          ? base
          : { ...base, workItems: [targetWork, ...(base.workItems || [])] };
        const proof = await executeModernTaskCompletion({
          workItem: targetWork,
          entity:
            (workingBase.entities || []).find((e) => e.id === targetWork.entityId) ||
            null,
          archive: workingBase,
          preferPaidTier: true,
          enableBestOf3TieBreaker: true,
          runId: `hud-par-${Date.now().toString(36)}`,
        });
        let updated = applyModernTaskCompletionToArchive(
          workingBase,
          targetWork.id,
          proof,
          targetWork.suggestedAgent
        );
        const activeIsland = (updated.taskCards || []).find(
          (c) => c.islandStatus === 'active'
        );
        if (activeIsland) {
          updated = morphTaskCardIslandToSkill(updated, activeIsland.cardId, [
            `HUD 1-Click Parallel Proof: ${proof.confidenceScore}%`,
          ]).archive;
        }
        updated = recordEtherObservation(updated, {
          source: 'agent_tick',
          title: `HUD Parallel Completed: ${targetWork.title}`,
          summary: `Completed via Top HUD 1-Click Parallel Handoff (${proof.confidenceScore}% confidence).`,
          manifestId: 'exoskeleton',
          createTaskCardIsland: false,
        });
        await handleUpdateArchive(updated);
      } finally {
        setBusyHudParallel(false);
      }
    },
    [archive, busyHudParallel, handleJumpExoskeletonManifest, handleUpdateArchive]
  );

  useEffect(() => {
    if (archive) {
      safeSaveArchiveToLocalStorage(archive);
    }
  }, [archive]);

  const handleFilesChange = useCallback((newFiles: UploadedFile[]) => {
    setFiles(newFiles);
    setError(null);
  }, []);

  // API / Hash Import Integration: Listen for file payloads in the URL Hash
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#import=')) {
        try {
          const jsonStr = decodeURIComponent(hash.substring('#import='.length));
          const data = JSON.parse(jsonStr);
          if (Array.isArray(data)) {
            const validFiles: UploadedFile[] = data
              .filter((f: any) => f && f.name && f.content)
              .map((f: any) => ({
                name: String(f.name),
                content: String(f.content),
              }));

            if (validFiles.length > 0) {
              handleFilesChange(validFiles);
              setView('upload');
              window.history.replaceState(null, '', ' ');
            }
          }
        } catch (e) {
          console.error('Failed to parse import hash payload:', e);
          setError('Failed to load data from URL. Invalid JSON format.');
        }
      }
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [handleFilesChange]);

  // Mobile Capture PWA / Web Share Target ingestion (?capture=... or ?title=&text=&url=)
  const captureProcessedRef = useRef(false);
  useEffect(() => {
    if (isLoading || captureProcessedRef.current) return;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const captureText = params.get('capture')?.trim() || '';
    const sharedTitle = params.get('title')?.trim() || '';
    const sharedText = params.get('text')?.trim() || '';
    const sharedUrl = params.get('url')?.trim() || '';
    const combinedBody = [captureText, sharedText, sharedUrl]
      .filter(Boolean)
      .join('\n\n')
      .trim();

    if (!combinedBody && !sharedTitle) return;
    captureProcessedRef.current = true;

    const baseArchive = archive || createEmptyArchive();
    const docTitle =
      sharedTitle ||
      combinedBody.split('\n')[0].replace(/^[#*\-\s]+/, '').slice(0, 56) ||
      `PWA Capture ${new Date().toLocaleTimeString()}`;
    const docId = `doc-pwa-${Date.now()}`;
    const today = new Date().toISOString().slice(0, 10);

    const nowIso = new Date().toISOString();
    const newDoc = {
      id: docId,
      name: docTitle,
      content: combinedBody || sharedTitle,
      ingestedAt: nowIso,
      origin: 'phone' as const,
    };

    const nextArchive = ensureSecondBrainPopulated({
      ...baseArchive,
      sourceDocuments: [newDoc, ...(baseArchive.sourceDocuments || [])],
      entities: [
        {
          id: `ent-pwa-${Date.now()}`,
          name: docTitle,
          type: 'Insight' as const,
          status: 'idea' as const,
          summary: (combinedBody || sharedTitle).slice(0, 220),
          sourceFiles: [docTitle],
          sourceSnippetIds: [],
          components: [],
          invariants: [],
          versions: [],
          firstSeen: today,
          lastSeen: today,
          completionPct: 10,
        },
        ...(baseArchive.entities || []),
      ],
      enabledUpgrades: Array.from(
        new Set([...(baseArchive.enabledUpgrades || []), 'mobile-capture'])
      ),
    });

    setArchive(nextArchive);
    safeSaveArchiveToLocalStorage(nextArchive);
    if (user) {
      syncArchiveToRemote(user.uid, nextArchive).catch(() => {});
    }

    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('capture');
    cleanUrl.searchParams.delete('title');
    cleanUrl.searchParams.delete('text');
    cleanUrl.searchParams.delete('url');
    window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    setView('archive');
  }, [isLoading, archive, user]);

  const handleOrganize = async () => {
    if (files.length === 0) {
      setError('Please upload at least one file.');
      return;
    }

    const stagedFiles = [...files];
    const stagedCats = [...approvedCategories];
    const stagedNames = stagedFiles.map((f) => f.name);
    const activeCatTitles = stagedCats.filter((c) => c.approved).map((c) => c.title);

    setError(null);
    setJustRouted(false);

    // Move user immediately to the Living Tree page so they watch corpus processing live
    setView('archive');
    setArchiveInitialTab('dynamic');
    setRequestedManifestSignal({ id: 'graph', nonce: Date.now() });

    const startedAt = Date.now();
    corpusSetterRef.current?.({
      active: true,
      phase: 'ingesting',
      progressPct: 12,
      statusText: `Feeding ${stagedFiles.length} document(s) into mechanical-digital loom...`,
      fileNames: stagedNames,
      taskLabels:
        activeCatTitles.length > 0
          ? activeCatTitles
          : ['Parsing corpus', 'Extracting entities', 'Growing branches'],
      branchLabels:
        activeCatTitles.length > 0 ? activeCatTitles : stagedNames.slice(0, 10),
      filesProcessed: 1,
      totalFiles: stagedFiles.length,
      entitiesDiscovered: 1,
      tasksDiscovered: 1,
      branchesGrown: 1,
      startedAt,
    });

    const ticker = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(86, Math.round(12 + (elapsed / 9500) * 74));
      const phase: CorpusSynthesisProgress['phase'] =
        pct < 34 ? 'ingesting' : pct < 62 ? 'indexing' : 'synthesizing';
      const statusText =
        phase === 'ingesting'
          ? `Decoding ${stagedFiles.length} file(s) through clockwork cipher gears...`
          : phase === 'indexing'
          ? 'Extracting structural invariants & cross-document links...'
          : 'Metamorphosing tasks & project branches into butterflies for the Living Tree...';

      corpusSetterRef.current?.((prev) => ({
        ...prev,
        active: true,
        phase,
        progressPct: Math.max(prev.progressPct, pct),
        statusText,
        filesProcessed: Math.max(
          1,
          Math.min(stagedFiles.length, Math.round((pct / 100) * stagedFiles.length))
        ),
        entitiesDiscovered: Math.max(2, Math.round(pct / 8)),
        tasksDiscovered: Math.max(2, Math.round(pct / 6)),
        branchesGrown: Math.max(2, Math.round(pct / 7)),
      }));
    }, 260);

    try {
      const organizedArchive = await organizeChats(
        stagedFiles,
        archive,
        stagedCats
      );
      window.clearInterval(ticker);

      setArchive(organizedArchive);
      safeSaveArchiveToLocalStorage(organizedArchive);
      if (user) {
        await syncArchiveToRemote(user.uid, organizedArchive);
      }
      setFiles([]);
      setApprovedCategories([]);
      refreshModelStatus();

      const entNames = (organizedArchive.entities || []).map((e) => e.name).slice(0, 18);
      const taskNames = (organizedArchive.workItems || []).map((w) => w.title).slice(0, 18);

      corpusSetterRef.current?.({
        active: true,
        phase: 'transmuting',
        progressPct: 94,
        statusText: `Butterflies pollinating Living Tree with ${organizedArchive.entities?.length || 0} entities & ${organizedArchive.workItems?.length || 0} tasks...`,
        fileNames: stagedNames,
        taskLabels: taskNames.length > 0 ? taskNames : ['Task synced'],
        branchLabels: entNames.length > 0 ? entNames : stagedNames,
        filesProcessed: stagedFiles.length,
        totalFiles: stagedFiles.length,
        entitiesDiscovered: organizedArchive.entities?.length || 0,
        tasksDiscovered: organizedArchive.workItems?.length || 0,
        branchesGrown: Math.min(20, organizedArchive.entities?.length || 4),
        startedAt,
      });

      window.setTimeout(() => {
        corpusSetterRef.current?.((prev) =>
          prev.phase === 'transmuting'
            ? {
                ...prev,
                phase: 'complete',
                progressPct: 100,
                statusText: `Living Tree grown from ${stagedFiles.length} file(s): ${organizedArchive.entities?.length || 0} entities & ${organizedArchive.workItems?.length || 0} tasks woven.`,
                completedAt: Date.now(),
              }
            : prev
        );
      }, 4200);
    } catch (err) {
      window.clearInterval(ticker);
      console.error(err);
      const msg =
        err instanceof Error
          ? err.message
          : 'An unknown error occurred. Please try again.';
      setError(msg);
      corpusSetterRef.current?.((prev) => ({
        ...prev,
        active: true,
        phase: 'error',
        statusText: msg,
        errorMessage: msg,
      }));
    }
  };

  const handleReset = () => {
    setFiles([]);
    setApprovedCategories([]);
    setArchive(null);
    setError(null);
    localStorage.removeItem('adamic_archive');
    setView('upload');
  };

  // Plain JSON page at ?view=api (schema "adamic-second-brain/v1")
  if (isPlainJsonView) {
    const jsonPayload = buildAdamicSecondBrainV1Json(
      archive || createEmptyArchive()
    );
    return (
      <div className="min-h-screen bg-[#050507] text-[#e2e8f0] p-4 font-mono text-xs">
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
          <span className="text-gold">
            schema: &quot;adamic-second-brain/v1&quot; (?view=api)
          </span>
          <button
            onClick={() => {
              const url = new URL(window.location.href);
              url.searchParams.delete('view');
              window.history.pushState({}, '', url.toString());
              setIsPlainJsonView(false);
            }}
            className="px-3 py-1 bg-gold/20 border border-gold text-gold rounded-sm uppercase text-[10px] cursor-pointer"
          >
            ← Back to A.D.A.M.S BRAIN UI
          </button>
        </div>
        <pre className="whitespace-pre-wrap break-words leading-relaxed select-all">
          {JSON.stringify(jsonPayload, null, 2)}
        </pre>
      </div>
    );
  }

  const appConfig = archive?.appConfig;

  return (
    <AdamRiftProvider archive={archive} onUpdateArchive={handleUpdateArchive}>
      <CorpusSynthesisBridge setterRef={corpusSetterRef} />
      <WorkspaceCommandBridge
        archive={archive}
        onUpdateArchive={handleUpdateArchive}
        onNavigateView={(target) => setView(target)}
        onNavigateManifest={(id) => {
          setArchiveInitialTab('dynamic');
          setRequestedManifestSignal({ id, nonce: Date.now() });
        }}
        onOpenDeliverables={() => {
          setArchiveInitialTab('dynamic');
          setOpenDeliverablesSignal((s) => s + 1);
        }}
      />
      <GenesisRiftIntro />
      <div
        className="min-h-screen bg-void text-slate-300 flex flex-col items-center p-0 selection:bg-gold/30 selection:text-gold"
        style={
          appConfig?.voidColor
            ? { backgroundColor: appConfig.voidColor }
            : undefined
        }
      >
      {/* Dynamic User & AI Self-Modification CSS Injection */}
      {appConfig && (
        <style>{`
          :root {
            ${appConfig.accentColor ? `--color-gold: ${appConfig.accentColor};` : ''}
            ${appConfig.voidColor ? `--color-void: ${appConfig.voidColor};` : ''}
          }
          ${appConfig.accentColor ? `.text-gold { color: ${appConfig.accentColor} !important; } .border-gold\\/30, .border-gold\\/40, .border-gold\\/50 { border-color: ${appConfig.accentColor}66 !important; }` : ''}
          ${appConfig.customCss || ''}
        `}</style>
      )}

      <ExoskeletonTopHud
        archive={archive}
        busyParallel={busyHudParallel}
        onJumpManifest={(target) => handleJumpExoskeletonManifest(target)}
        onReturnFromExcursion={handleReturnFromExcursion}
        onTriggerScoutJump={handleTriggerHudScoutJump}
        onOpenExoskeleton={() => handleJumpExoskeletonManifest('exoskeleton')}
      />

      {view !== 'threshold' && (
        <Header
          onReset={handleReset}
          onViewChange={(targetView) => {
            setJustRouted(false);
            if (targetView === 'archive' && !archive) {
              const fallback = createEmptyArchive();
              handleUpdateArchive(fallback);
            }
            setView(targetView);
          }}
          onQuickManifest={(target) => {
            if (!archive) {
              handleUpdateArchive(createEmptyArchive());
            }
            setView('archive');
            setArchiveInitialTab('dynamic');
            if (target !== 'feed') {
              setRequestedManifestSignal({ id: target, nonce: Date.now() });
            }
          }}
          onOpenChat={() => {
            if (!archive) {
              handleUpdateArchive(createEmptyArchive());
            }
            setView('archive');
            setOpenChatSignal((c) => c + 1);
          }}
          currentView={view}
          hasArchive={Boolean(archive)}
          user={user}
          onLogin={loginWithGoogle}
          onLogout={logout}
          appTitle={appConfig?.appTitle}
          onOpenSelfModify={() => setIsGlobalSelfModifyOpen(true)}
          onOpenMultimodalStudio={() => setIsGlobalStudioOpen(true)}
          modelStatus={modelStatus}
        />
      )}
      <main className={`w-full flex-grow ${view === 'threshold' ? 'pt-7 mt-0' : 'pt-7 mt-3'}`}>
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-64">
            <Loader />
            <p className="mt-6 text-slate-300 font-mono text-xs tracking-widest uppercase">
              {archive
                ? 'Syncing Brain Workspace...'
                : 'Initializing Workspace...'}
            </p>
          </div>
        ) : (
          <div className="animate-fade-in w-full flex flex-col items-center">
            {view === 'threshold' && (
              <AdamThresholdView
                archive={archive}
                onUpdateArchive={(updated) => handleUpdateArchive(updated)}
                onJumpManifest={(manifestId) =>
                  handleJumpExoskeletonManifest(manifestId)
                }
                onEnterWorkspace={(targetTab = 'dynamic') => {
                  const activeArch = archive || createEmptyArchive();
                  if (!archive) {
                    handleUpdateArchive(activeArch);
                  }
                  if (targetTab === 'upload') {
                    setView('upload');
                    return;
                  }
                  if (targetTab === 'deliverables') {
                    setArchiveInitialTab('dynamic');
                    setOpenDeliverablesSignal((s) => s + 1);
                  } else if (targetTab === 'documents' || targetTab === 'agents') {
                    setArchiveInitialTab('dynamic');
                    setRequestedManifestSignal({ id: targetTab, nonce: Date.now() });
                  } else {
                    setArchiveInitialTab(targetTab);
                  }
                  setView('archive');
                }}
              />
            )}

            {view === 'upload' && (
              <div className="flex flex-col items-center text-center max-w-6xl w-full px-4">
                {archive && (
                  <div className="w-full max-w-4xl mb-6 p-4 bg-charcoal/70 border border-gold/30 rounded-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-left">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-gold">
                        Cumulative Knowledge Accumulation Active
                      </div>
                      <p className="text-xs font-mono text-slate-300 mt-1">
                        Your A.D.A.M.S BRAIN is active and synced with your Work Queue & Thinking Agents. New uploads will deduplicate and merge into your existing A.D.A.M.S BRAIN.
                      </p>
                    </div>
                    <button
                      onClick={() => setView('archive')}
                      className="px-4 py-2 text-[10px] font-mono uppercase tracking-widest border border-gold/40 text-gold hover:bg-gold/10 rounded-sm shrink-0 cursor-pointer"
                    >
                      Return to A.D.A.M.S BRAIN
                    </button>
                  </div>
                )}

                <FileUpload
                  onFilesChange={handleFilesChange}
                  onApprovedCategoriesChange={setApprovedCategories}
                  onProceedToTreeSynthesis={handleOrganize}
                  onInspectRawFile={(file, initialTab = 'raw') => {
                    setInspectingUploadTab(initialTab);
                    setInspectingUploadFile(file);
                  }}
                />
                {files.length > 0 && (
                  <button
                    onClick={handleOrganize}
                    disabled={isLoading}
                    className="mt-12 px-10 py-5 bg-gold/10 text-gold border border-gold/30 font-display text-2xl rounded-sm shadow-[0_0_30px_rgba(212,175,55,0.1)] hover:shadow-[0_0_50px_rgba(212,175,55,0.3)] hover:bg-gold/20 disabled:opacity-50 disabled:cursor-not-allowed transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-500 ease-out flex items-center gap-4 group cursor-pointer"
                  >
                    <RocketIcon className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                    {archive
                      ? `Extract & Merge into A.D.A.M.S BRAIN${approvedCategories.filter((c) => c.approved).length > 0 ? ` (${approvedCategories.filter((c) => c.approved).length} Approved Categories)` : ''}`
                      : `Synthesize A.D.A.M.S BRAIN${approvedCategories.filter((c) => c.approved).length > 0 ? ` (${approvedCategories.filter((c) => c.approved).length} Approved Categories)` : ''}`}
                  </button>
                )}
                {error && (
                  <p className="mt-6 text-red-400 bg-red-900/30 px-6 py-3 rounded border border-red-800/50 backdrop-blur-sm text-sm font-mono">
                    {error}
                  </p>
                )}
              </div>
            )}

            {view === 'archive' && (archive || createEmptyArchive()) && (
              <div className="max-w-[1540px] w-full px-2 sm:px-4">
                <ArchiveView
                  archive={archive || createEmptyArchive()}
                  userId={user?.uid}
                  modelStatus={modelStatus}
                  onRefreshModelStatus={refreshModelStatus}
                  onOpenPlainJsonApi={() => {
                    const url = new URL(window.location.href);
                    url.searchParams.set('view', 'api');
                    window.history.pushState({}, '', url.toString());
                    setIsPlainJsonView(true);
                  }}
                  onArchiveUpdate={handleUpdateArchive}
                  onOpenIngest={() => {
                    setJustRouted(false);
                    setView('upload');
                  }}
                  onOpenRiftThreshold={() => setView('threshold')}
                  showRoutingOnMount={justRouted}
                  initialViewMode={archiveInitialTab}
                  openDeliverablesSignal={openDeliverablesSignal}
                  openChatSignal={openChatSignal}
                  requestedManifestSignal={requestedManifestSignal}
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* Full Document & AI Log Summarizer Modal for Staged Uploads */}
      {inspectingUploadFile && (
        <FullDocumentModal
          archive={archive || createEmptyArchive()}
          directFile={inspectingUploadFile}
          initialTab={inspectingUploadTab}
          onSaveSummary={(fileName, summary) => {
            setFiles((prev) =>
              prev.map((f) => (f.name === fileName ? { ...f, summary } : f))
            );
            setInspectingUploadFile((prev) =>
              prev && prev.name === fileName ? { ...prev, summary } : prev
            );
            if (archive) {
              handleUpdateArchive({
                ...archive,
                conversationSummaries: {
                  ...(archive.conversationSummaries || {}),
                  [fileName]: summary,
                },
              });
            }
          }}
          onClose={() => {
            setInspectingUploadFile(null);
            setInspectingUploadTab('raw');
          }}
        />
      )}

      {/* Global Self-Modification Modal */}
      {isGlobalSelfModifyOpen && (
        <SelfModifyModal
          archive={archive || createEmptyArchive()}
          onUpdateArchive={(updated) => {
            handleUpdateArchive(updated);
          }}
          onClose={() => setIsGlobalSelfModifyOpen(false)}
        />
      )}

      {/* Global Multimodal Voice, Image & Audio Studio Modal */}
      {isGlobalStudioOpen && (
        <MultimodalStudioModal
          archive={archive || createEmptyArchive()}
          onUpdateArchive={(updated) => {
            handleUpdateArchive(updated);
          }}
          onClose={() => setIsGlobalStudioOpen(false)}
        />
      )}

      {view !== 'threshold' && <FloatingAdamCaptions />}
      <DriveFolderBrowserModal />

      {view !== 'threshold' && (
        <footer className="w-full text-center py-8 mt-12 border-t border-white/5">
          <p className="text-[10px] uppercase tracking-[0.3em] font-mono text-slate-600">
            {appConfig?.appTitle || 'A.D.A.M.S BRAIN'} —{' '}
            {appConfig?.appSubtitle || 'Living A.D.A.M.S BRAIN Knowledge System'}
          </p>
        </footer>
      )}
      <CorpusSynthesisGlobalOverlay />
    </div>
    </AdamRiftProvider>
  );
};

export default App;
