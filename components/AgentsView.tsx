import React, { useState, useEffect, useRef, useMemo } from 'react';
import type {
  Archive,
  ThinkingAgent,
  ThinkingRole,
  AIProviderId,
  SupportedModelId,
  AgentAutonomy,
  AgentRunRecord,
  AgentPlaybook,
  ApprovalRequestItem,
  ModelLayerStatus,
  LLMRetrievalProviderId,
  HiveActivityEvent,
  HolonNode,
  HolonCharter,
  HolonOrgans,
  HolonSeverityTier,
  WorkspaceMutationProposal,
} from '../types';
import {
  getAccessToken,
  googleSignIn,
  subscribeToAccessToken,
} from '../lib/firebase';
import {
  appendSpreadsheetRows,
  createGoogleCalendarEvent,
} from '../services/agentWebCapabilitiesService';
import {
  THINKING_ROLES,
  ROLE_DESCRIPTIONS,
  DEFAULT_LLM_RETRIEVAL_AGENTS,
  TOWER_ULTIMATE_PRIME_ENTITY_ID,
  TOWER_ULTIMATE_PRIME_RUN_ID,
  TOWER_ULTIMATE_PRIME_WORK_ID,
  ALL_HARNESS_TOOL_NAMES,
  runAgentHarnessLoop,
  updateModelBudgetSettings,
  prepareHiveStartingPointOnFirstStart,
  selectNextHiveDispatches,
  isPinnedTowerStarterResolved,
  executeHiveSingleTask,
  readUploadedExportFiles,
  importLLMExportWithRetrievalAgent,
  ensureHolonTreeAndHistory,
  computeHolonSeverityTier,
  getSeverityTierDetails,
  getActiveChildrenOfHolon,
  selectCrossSectionAuditor,
  resolveHolonIdentityForAgent,
  moveOrNestHolonNode,
  updateHolonNodeCharter,
  swapHolonNodeOrgans,
  rotateOrOverrideHolonLead,
  archiveHolonNodeSoft,
  restoreArchivedHolonNode,
  restoreHolonSnapshot,
  appendHolonSnapshot,
} from '../services/agentHarnessService';
import {
  saveSingleAgentToFirestore,
  syncAgentRosterToFirestore,
} from '../services/firebaseService';
import { openDrivePickerAndImport } from '../services/driveService';
import { useInfiniteScrollList } from '../hooks/useInfiniteScrollList';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import { ApiKeyScoutPanel } from './ApiKeyScoutPanel';

interface AgentsViewProps {
  archive: Archive;
  userId?: string | null;
  modelStatus: ModelLayerStatus | null;
  onRefreshModelStatus: () => void;
  onUpdateArchive: (archive: Archive) => void;
  initialWorkItemId?: string | null;
  initialSubTab?: 'roster' | 'api-scout' | 'scaffolds' | 'approvals' | 'history';
  onOpenVault?: () => void;
  onOpenGapOrchestrator?: () => void;
}

export const AgentsView: React.FC<AgentsViewProps> = ({
  archive,
  userId,
  modelStatus,
  onRefreshModelStatus,
  onUpdateArchive,
  initialWorkItemId,
  initialSubTab = 'roster',
  onOpenVault,
  onOpenGapOrchestrator,
}) => {
  const { emitExecutionTick, raiseExecutionGate, daemonState, updateDaemonLaneConfig } =
    useAdamRiftSession();

  const [subTab, setSubTab] = useState<'roster' | 'api-scout' | 'scaffolds' | 'approvals' | 'history'>(
    initialSubTab
  );
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    archive.agents?.[0]?.id || 'agent-orchestrator'
  );
  const [selectedWorkItemId, setSelectedWorkItemId] = useState<string>(
    initialWorkItemId || ''
  );
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<AgentRunRecord | null>(
    archive.runs?.[0] || null
  );
  const [isRunningNow, setIsRunningNow] = useState(false);
  const [autoRunEnabled, setAutoRunEnabled] = useState(false);
  const [hiveActive, setHiveActive] = useState(false);
  const [activeHiveTasks, setActiveHiveTasks] = useState<
    { agentId: string; agentName: string; workItemId: string; workItemTitle: string }[]
  >([]);
  const [importingProviderId, setImportingProviderId] =
    useState<LLMRetrievalProviderId | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  // Budget settings state
  const [dailyCapInput, setDailyCapInput] = useState<number>(
    modelStatus?.dailyTokenCap || archive.appConfig?.dailyTokenCap || 200000
  );

  // Scaffolds / Playbook state
  const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>(
    archive.playbooks?.[0]?.id || 'playbook-tower-7'
  );
  const [newPlaybookName, setNewPlaybookName] = useState('');
  const [isImportingDrivePlaybook, setIsImportingDrivePlaybook] = useState(false);

  // New Agent modal state
  const [showAddAgent, setShowAddAgent] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentRole, setNewAgentRole] = useState<ThinkingRole>('Builder');
  const [newAgentSkills, setNewAgentSkills] = useState('Product, Build, Plan');

  // Holons v2 collapsible tree & two-face inspector state (collapsed by default for calm at first glance)
  const [holonsTreeExpanded, setHolonsTreeExpanded] = useState(false);
  const [expandedCompositeHolons, setExpandedCompositeHolons] = useState<Record<string, boolean>>({});
  const [inspectedHolonId, setInspectedHolonId] = useState<string | null>(null);
  const [showHolonHistoryDrawer, setShowHolonHistoryDrawer] = useState(false);
  const [showArchivedHolons, setShowArchivedHolons] = useState(false);
  const [reorgReasonInput, setReorgReasonInput] = useState('');
  const [spawnChildName, setSpawnChildName] = useState('');

  const archiveRef = useRef(archive);
  archiveRef.current = archive;
  const hiveActiveRef = useRef(hiveActive);
  hiveActiveRef.current = hiveActive;
  const inFlightWorkIdsRef = useRef<Set<string>>(new Set());
  const inFlightAgentIdsRef = useRef<Set<string>>(new Set());
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  useEffect(() => {
    if (initialWorkItemId) {
      setSelectedWorkItemId(initialWorkItemId);
    }
  }, [initialWorkItemId]);

  useEffect(() => {
    if (modelStatus?.dailyTokenCap) {
      setDailyCapInput(modelStatus.dailyTokenCap);
    }
  }, [modelStatus?.dailyTokenCap]);

  // Sync initial roster to Firestore users/{uid}/agents once when signed in
  useEffect(() => {
    if (userId && archive.agents && archive.agents.length > 0) {
      syncAgentRosterToFirestore(userId, archive.agents);
    }
  }, [userId]);

  // In-memory Google Workspace OAuth token status + staged agent Workspace mutation modal
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [confirmingMutation, setConfirmingMutation] =
    useState<WorkspaceMutationProposal | null>(null);
  const [mutationBusyId, setMutationBusyId] = useState<string | null>(null);
  const [mutationStatusMsg, setMutationStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    getAccessToken().then((tk) => setGoogleToken(tk)).catch(() => {});
    return subscribeToAccessToken((tk) => setGoogleToken(tk));
  }, []);

  const [agentSearch, setAgentSearch] = useState('');
  const [runHistorySearch, setRunHistorySearch] = useState('');
  const hiveActivityScrollRef = useRef<HTMLDivElement | null>(null);
  const rosterScrollRef = useRef<HTMLDivElement | null>(null);
  const stepTraceScrollRef = useRef<HTMLDivElement | null>(null);

  const agents = archive.agents || [];
  const retrievalAgents = archive.retrievalAgents || DEFAULT_LLM_RETRIEVAL_AGENTS;
  const hiveActivity = archive.hiveActivity || [];
  const playbooks = archive.playbooks || [];
  const approvals = archive.approvals || [];
  const runs = archive.runs || [];
  const readyWorkItems = (archive.workItems || [])
    .filter((w) => w.status !== 'Done' && !w.blocked)
    .sort((a, b) => {
      if (a.pinnedToTop && !b.pinnedToTop) return -1;
      if (!a.pinnedToTop && b.pinnedToTop) return 1;
      return b.priority - a.priority;
    });

  const filteredAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        (a.description || '').toLowerCase().includes(q) ||
        a.model.toLowerCase().includes(q) ||
        a.skills.some((s) => s.toLowerCase().includes(q))
    );
  }, [agents, agentSearch]);

  const filteredRuns = useMemo(() => {
    const q = runHistorySearch.trim().toLowerCase();
    if (!q) return runs;
    return runs.filter(
      (r) =>
        r.agentName.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q) ||
        r.workItemTitle.toLowerCase().includes(q) ||
        r.model.toLowerCase().includes(q) ||
        r.state.toLowerCase().includes(q)
    );
  }, [runs, runHistorySearch]);

  const hiveActivityPagination = useInfiniteScrollList({
    items: hiveActivity,
    initialCount: 25,
    step: 25,
    resetKey: hiveActivity.length > 0 ? hiveActivity[0]?.id : 'empty',
    rootRef: hiveActivityScrollRef,
    rootMargin: '100px',
    enabled: hiveActive || hiveActivity.length > 0,
  });

  const rosterPagination = useInfiniteScrollList({
    items: filteredAgents,
    initialCount: 16,
    step: 16,
    resetKey: `${agentSearch}|${subTab}`,
    rootRef: rosterScrollRef,
    rootMargin: '140px',
    enabled: subTab === 'roster',
  });

  const runEventsPagination = useInfiniteScrollList({
    items: activeRun?.events || [],
    initialCount: 20,
    step: 20,
    resetKey: activeRun?.id || 'none',
    rootRef: stepTraceScrollRef,
    rootMargin: '140px',
    enabled: subTab === 'roster' && Boolean(activeRun),
  });

  const playbooksPagination = useInfiniteScrollList({
    items: playbooks,
    initialCount: 24,
    step: 24,
    resetKey: subTab,
    enabled: subTab === 'scaffolds',
  });

  const approvalsPagination = useInfiniteScrollList({
    items: approvals,
    initialCount: 16,
    step: 16,
    resetKey: subTab,
    enabled: subTab === 'approvals',
  });

  const runsPagination = useInfiniteScrollList({
    items: filteredRuns,
    initialCount: 20,
    step: 20,
    resetKey: `${runHistorySearch}|${subTab}`,
    enabled: subTab === 'history',
  });

  const deepseekAvailable = Boolean(modelStatus?.deepseekLive);
  const killSwitchActive = Boolean(modelStatus?.killSwitchActive);
  const hiveUrlConfigured = Boolean(
    modelStatus?.hiveUrlConfigured || modelStatus?.hiveMode === 'cloud-run'
  );
  const hiveBackendLabel = hiveUrlConfigured ? 'Hive: Cloud Run' : 'Hive: in-app';

  const appendHiveActivity = (
    baseArchive: Archive,
    event: Omit<HiveActivityEvent, 'id' | 'timestamp'>
  ): Archive => {
    const newEvt: HiveActivityEvent = {
      ...event,
      id: `hive-evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    return {
      ...baseArchive,
      hiveActivity: [newEvt, ...(baseArchive.hiveActivity || [])].slice(0, 200),
    };
  };

  const handleRunOnce = async (overrideAgentId?: string, overrideWorkItemId?: string) => {
    if (isRunningNow) return;
    if (killSwitchActive) {
      setRunError('Kill switch is active. Disable the kill switch to run agents.');
      return;
    }

    const targetAgentId = overrideAgentId || selectedAgentId;
    const targetWorkId = overrideWorkItemId ?? (selectedWorkItemId || undefined);

    setIsRunningNow(true);
    setRunError(null);

    try {
      const streamRunProgress = (liveRun: AgentRunRecord, final = false) => {
        const latestEv = liveRun.events[liveRun.events.length - 1];
        const stageState =
          liveRun.state === 'DONE'
            ? 'completed'
            : liveRun.state === 'APPROVAL_REQUIRED'
            ? 'waiting_approval'
            : liveRun.state === 'BLOCKED' || liveRun.state === 'FAILED'
            ? 'failed'
            : 'running';
        emitExecutionTick({
          runId: liveRun.id,
          kind: 'agent',
          actorName: liveRun.agentName,
          stepNumber: liveRun.checkpointStep || liveRun.events.length || 1,
          totalSteps: liveRun.totalSteps || undefined,
          stepLabel: latestEv
            ? `${latestEv.phase}: ${latestEv.thoughtSummary || latestEv.tool || liveRun.workItemTitle}`
            : `${liveRun.workItemTitle} (${liveRun.state})`,
          state: final && stageState === 'running' ? 'completed' : stageState,
          progressPct: liveRun.state === 'DONE' ? 100 : Math.min(92, (liveRun.events.length || 1) * 20),
        });
        if (liveRun.state === 'APPROVAL_REQUIRED') {
          raiseExecutionGate({
            gateId: `run-gate-${liveRun.id}`,
            runId: liveRun.id,
            actorName: liveRun.agentName,
            title: `Approve: ${liveRun.workItemTitle}`,
            detail: liveRun.blockedReason || 'Agent requested human gate confirmation.',
            severity: 'CRITICAL',
            requiresHumanLock: true,
          });
        }
      };

      const { finalArchive, runRecord } = await runAgentHarnessLoop({
        archive: archiveRef.current,
        agentId: targetAgentId,
        targetWorkItemId: targetWorkId,
        userId,
        onProgress: (liveArchive, liveRun) => {
          archiveRef.current = liveArchive;
          setActiveRun({ ...liveRun });
          onUpdateArchive(liveArchive);
          streamRunProgress(liveRun);
        },
      });
      archiveRef.current = finalArchive;
      setActiveRun({ ...runRecord });
      streamRunProgress(runRecord, true);
      onUpdateArchive(finalArchive);
      onRefreshModelStatus();
    } catch (err: any) {
      setRunError(err?.message || 'Agent run encountered an error.');
      setAutoRunEnabled(false);
    } finally {
      setIsRunningNow(false);
    }
  };

  // Start Hive Toggle Handler (Requirement 2, 3, 5)
  const handleToggleHive = () => {
    if (hiveActive) {
      setHiveActive(false);
      hiveActiveRef.current = false;
      const stoppedArchive = appendHiveActivity(archiveRef.current, {
        agentId: 'agent-orchestrator',
        agentName: 'Tower Orchestrator',
        workItemId: '',
        workItemTitle: 'Hive Coordinator',
        stage: 'INFO',
        backend: hiveUrlConfigured ? 'cloud-run' : 'in-app',
        message: 'Hive mode paused by owner.',
      });
      archiveRef.current = stoppedArchive;
      onUpdateArchive(stoppedArchive);
      return;
    }

    if (killSwitchActive) {
      setRunError('Kill switch is active. Disable the kill switch before starting Hive mode.');
      return;
    }

    setRunError(null);

    // Requirement 5: First time Start Hive turns on, resume Tower Orchestrator's BLOCKED item from run-1792653696192-e4ao on ent-tower-ultimate-prime
    const { updatedArchive, resumedWorkItem, didTriggerFirstTimeResume } =
      prepareHiveStartingPointOnFirstStart(archiveRef.current);

    let nextArchive = updatedArchive;
    if (!didTriggerFirstTimeResume) {
      nextArchive = appendHiveActivity(updatedArchive, {
        agentId: 'agent-orchestrator',
        agentName: 'Tower Orchestrator',
        workItemId: resumedWorkItem.id,
        workItemTitle: resumedWorkItem.title,
        stage: 'INFO',
        backend: hiveUrlConfigured ? 'cloud-run' : 'in-app',
        message: `Hive mode engaged (${hiveBackendLabel}, max 3 concurrent agents).`,
      });
    }

    archiveRef.current = nextArchive;
    onUpdateArchive(nextArchive);
    setSelectedWorkItemId(resumedWorkItem.id);
    setHiveActive(true);
    hiveActiveRef.current = true;
  };

  // Hive Coordinator Loop: dispatches up to 3 concurrent Ready items across idle thinking agents
  useEffect(() => {
    if (!hiveActive || killSwitchActive) return;

    let cancelled = false;

    const pumpHiveQueue = async () => {
      if (cancelled || !hiveActiveRef.current || killSwitchActive) return;

      const tokensUsed = modelStatus?.tokensUsedToday || 0;
      const tokenCap =
        modelStatus?.dailyTokenCap ||
        archiveRef.current.appConfig?.dailyTokenCap ||
        200000;
      if (tokensUsed >= tokenCap) {
        setRunError(
          `Daily token budget (${tokenCap.toLocaleString()} tokens) reached. Hive paused.`
        );
        setHiveActive(false);
        hiveActiveRef.current = false;
        return;
      }

      const dispatches = selectNextHiveDispatches({
        archive: archiveRef.current,
        activeWorkItemIds: inFlightWorkIdsRef.current,
        activeAgentIds: inFlightAgentIdsRef.current,
        maxConcurrency: 3,
      });

      if (dispatches.length === 0) return;

      for (const { agent, workItem } of dispatches) {
        if (inFlightWorkIdsRef.current.size >= 3) break;
        inFlightWorkIdsRef.current.add(workItem.id);
        inFlightAgentIdsRef.current.add(agent.id);

        setActiveHiveTasks((prev) => [
          ...prev.filter((t) => t.workItemId !== workItem.id),
          {
            agentId: agent.id,
            agentName: agent.name,
            workItemId: workItem.id,
            workItemTitle: workItem.title,
          },
        ]);

        const backendType: 'cloud-run' | 'in-app' = hiveUrlConfigured
          ? 'cloud-run'
          : 'in-app';

        const claimedArchive = appendHiveActivity(archiveRef.current, {
          agentId: agent.id,
          agentName: agent.name,
          workItemId: workItem.id,
          workItemTitle: workItem.title,
          stage: 'CLAIMED',
          backend: backendType,
          message: `${agent.name} claimed "${workItem.title}" via 4h Firestore transaction (${
            workItem.pinnedToTop ? 'Pinned starter from run-1792653696192-e4ao' : `Priority ${workItem.priority.toFixed(1)}`
          }).`,
        });
        archiveRef.current = claimedArchive;
        onUpdateArchive(claimedArchive);

        // Run asynchronously (up to 3 in parallel)
        (async () => {
          try {
            const { finalArchive, runRecord } = await executeHiveSingleTask({
              archive: archiveRef.current,
              agentId: agent.id,
              workItemId: workItem.id,
              userId,
              hiveUrlConfigured,
              dailyTokenCap: tokenCap,
              onProgress: (liveArchive, liveRun) => {
                archiveRef.current = {
                  ...liveArchive,
                  hiveActivity: archiveRef.current.hiveActivity,
                };
                setActiveRun({ ...liveRun });
                onUpdateArchive(archiveRef.current);
                const latestEv = liveRun.events[liveRun.events.length - 1];
                emitExecutionTick({
                  runId: liveRun.id,
                  kind: 'agent',
                  actorName: liveRun.agentName,
                  stepNumber: liveRun.checkpointStep || liveRun.events.length || 1,
                  totalSteps: liveRun.totalSteps || undefined,
                  stepLabel: latestEv
                    ? `${latestEv.phase}: ${latestEv.thoughtSummary || latestEv.tool || liveRun.workItemTitle}`
                    : liveRun.workItemTitle,
                  state: liveRun.state === 'DONE' ? 'completed' : 'running',
                });
              },
            });

            const lastHash =
              runRecord.events[runRecord.events.length - 1]?.eventHash || '';
            const finishedStage: HiveActivityEvent['stage'] =
              runRecord.state === 'DONE'
                ? 'DONE'
                : runRecord.state === 'APPROVAL_REQUIRED'
                ? 'APPROVALS'
                : 'BLOCKED';

            const withDoneLog = appendHiveActivity(finalArchive, {
              agentId: agent.id,
              agentName: agent.name,
              workItemId: workItem.id,
              workItemTitle: workItem.title,
              stage: finishedStage,
              backend: backendType,
              ledgerHash: lastHash,
              tokensUsed: runRecord.totalTokens,
              message:
                runRecord.state === 'DONE'
                  ? `Auditor ACCEPTED "${workItem.title}" (${runRecord.totalSteps} steps, ${runRecord.totalTokens} tok, hash #${lastHash.slice(0, 8)}).`
                  : runRecord.state === 'APPROVAL_REQUIRED'
                  ? `"${workItem.title}" moved to Approvals Inbox after Auditor review.`
                  : `"${workItem.title}" blocked: ${runRecord.blockedReason || 'See ledger'}.`,
            });

            archiveRef.current = withDoneLog;
            setActiveRun({ ...runRecord });
            onUpdateArchive(withDoneLog);
            onRefreshModelStatus();
          } catch (err: any) {
            const errMsg = err?.message || 'Hive task execution error.';
            setRunError(errMsg);
            if (errMsg.includes('KILL_SWITCH') || errMsg.includes('DAILY_BUDGET')) {
              setHiveActive(false);
              hiveActiveRef.current = false;
            }
          } finally {
            inFlightWorkIdsRef.current.delete(workItem.id);
            inFlightAgentIdsRef.current.delete(agent.id);
            setActiveHiveTasks((prev) =>
              prev.filter((t) => t.workItemId !== workItem.id)
            );
          }
        })();
      }
    };

    pumpHiveQueue();
    const interval = window.setInterval(pumpHiveQueue, 3500);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [hiveActive, killSwitchActive, hiveUrlConfigured, userId]);

  // Auto-run timer: picks the next Ready item every 90 seconds while tab is open & within budget
  useEffect(() => {
    if (!autoRunEnabled || killSwitchActive) return;

    const timer = window.setInterval(() => {
      if (!isRunningNow && !killSwitchActive) {
        const autoAgent =
          (archiveRef.current.agents || []).find((a) => a.autonomy === 'auto') ||
          (archiveRef.current.agents || []).find((a) => a.id === selectedAgentId);
        if (autoAgent) {
          handleRunOnce(autoAgent.id, undefined);
        }
      }
    }, 90000);

    return () => window.clearInterval(timer);
  }, [autoRunEnabled, killSwitchActive, isRunningNow, selectedAgentId]);

  const handleToggleKillSwitch = async () => {
    const nextKill = !killSwitchActive;
    if (nextKill) {
      setAutoRunEnabled(false);
      setHiveActive(false);
      hiveActiveRef.current = false;
    }
    await updateModelBudgetSettings({ killSwitchActive: nextKill });
    onRefreshModelStatus();
  };

  // LLM Retrieval Agent Import Handlers (Upload ZIP/JSON or Pick from Google Drive)
  const handleRetrievalUploadFiles = async (
    providerId: LLMRetrievalProviderId,
    fileList: FileList | null
  ) => {
    if (!fileList || fileList.length === 0) return;
    setImportingProviderId(providerId);
    setRunError(null);
    try {
      const parsedFiles = await readUploadedExportFiles(fileList);
      const { updatedArchive } = await importLLMExportWithRetrievalAgent({
        archive: archiveRef.current,
        providerId,
        files: parsedFiles,
      });
      archiveRef.current = updatedArchive;
      onUpdateArchive(updatedArchive);
      onRefreshModelStatus();
    } catch (err: any) {
      setRunError(
        err?.message || `Failed to import ${providerId.toUpperCase()} export.`
      );
    } finally {
      setImportingProviderId(null);
    }
  };

  const handleRetrievalDrivePick = async (providerId: LLMRetrievalProviderId) => {
    setImportingProviderId(providerId);
    setRunError(null);
    try {
      const driveFiles = await openDrivePickerAndImport();
      if (!driveFiles || driveFiles.length === 0) {
        setImportingProviderId(null);
        return;
      }
      const { updatedArchive } = await importLLMExportWithRetrievalAgent({
        archive: archiveRef.current,
        providerId,
        files: driveFiles.map((f) => ({ name: f.name, content: f.content })),
      });
      archiveRef.current = updatedArchive;
      onUpdateArchive(updatedArchive);
      onRefreshModelStatus();
    } catch (err: any) {
      setRunError(
        err?.message || `Google Drive import for ${providerId.toUpperCase()} failed.`
      );
    } finally {
      setImportingProviderId(null);
    }
  };

  const handleSaveDailyCap = async () => {
    await updateModelBudgetSettings({ dailyTokenCap: dailyCapInput });
    onUpdateArchive({
      ...archive,
      appConfig: {
        ...(archive.appConfig || {
          appTitle: 'A.D.A.M.S BRAIN',
          appSubtitle: 'Living A.D.A.M.S BRAIN Knowledge System',
          accentColor: '#d4af37',
          voidColor: '#050507',
          customEntityTypes: [],
          customCategories: [],
          customSystemInstruction: '',
          customCss: '',
          customModules: [],
        }),
        dailyTokenCap: dailyCapInput,
      },
    });
    onRefreshModelStatus();
  };

  const handleUpdateAgent = async (updated: ThinkingAgent) => {
    const nextAgents = agents.map((a) => (a.id === updated.id ? updated : a));
    onUpdateArchive({
      ...archive,
      agents: nextAgents,
    });
    if (userId) {
      await saveSingleAgentToFirestore(userId, updated);
    }
  };

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgentName.trim()) return;
    const newAgent: ThinkingAgent = {
      id: `bot-custom-${Date.now()}`,
      name: newAgentName.trim(),
      role: newAgentRole,
      skills: newAgentSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      provider: modelStatus?.vertexGeminiLive ? 'vertex-gemini' : 'gemini-api',
      model: 'gemini-3.1-flash-lite',
      thinking: true,
      autonomy: 'suggest',
      status: 'IDLE',
      currentClaimId: null,
      currentClaimTitle: null,
      tokensToday: 0,
      description: ROLE_DESCRIPTIONS[newAgentRole],
    };

    const nextAgents = [...agents, newAgent];
    onUpdateArchive({
      ...archive,
      agents: nextAgents,
    });
    if (userId) {
      await saveSingleAgentToFirestore(userId, newAgent);
    }
    setNewAgentName('');
    setShowAddAgent(false);
  };

  const handleResolveApproval = (
    approval: ApprovalRequestItem,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    const nowIso = new Date().toISOString();
    const nextApprovals = approvals.map((a) =>
      a.id === approval.id
        ? { ...a, status: decision, resolvedAt: nowIso }
        : a
    );

    const nextWorkItems = (archive.workItems || []).map((w) => {
      if (w.id !== approval.workItemId) return w;
      return {
        ...w,
        status:
          decision === 'APPROVED' ? ('Done' as const) : ('Ready' as const),
        taskState:
          decision === 'APPROVED' ? ('DONE' as const) : ('BLOCKED' as const),
        blocked: decision === 'REJECTED',
        blockedReason:
          decision === 'REJECTED'
            ? `Approval rejected for: ${approval.action}`
            : w.blockedReason,
      };
    });

    onUpdateArchive({
      ...archive,
      approvals: nextApprovals,
      workItems: nextWorkItems,
    });
  };

  const selectedPlaybook =
    playbooks.find((p) => p.id === selectedPlaybookId) || playbooks[0];

  const handleUpdatePlaybook = (updated: AgentPlaybook) => {
    const nextPlaybooks = playbooks.map((p) =>
      p.id === updated.id ? updated : p
    );
    onUpdateArchive({
      ...archive,
      playbooks: nextPlaybooks,
    });
  };

  const handleCreatePlaybook = () => {
    if (!newPlaybookName.trim()) return;
    const created: AgentPlaybook = {
      id: `playbook-${Date.now()}`,
      name: newPlaybookName.trim(),
      roles: ['Orchestrator', 'Builder'],
      markdown: `# ${newPlaybookName.trim()}\n\nPaste or import your scaffold instructions here.`,
      updatedAt: new Date().toISOString().slice(0, 10),
      source: 'paste',
    };
    onUpdateArchive({
      ...archive,
      playbooks: [...playbooks, created],
    });
    setSelectedPlaybookId(created.id);
    setNewPlaybookName('');
  };

  const handleImportPlaybookFromDrive = async () => {
    if (!selectedPlaybook) return;
    setIsImportingDrivePlaybook(true);
    try {
      const files = await openDrivePickerAndImport();
      if (files && files.length > 0) {
        const combinedMarkdown = files
          .map((f) => `## Imported from Drive: ${f.name}\n\n${f.content}`)
          .join('\n\n---\n\n');
        handleUpdatePlaybook({
          ...selectedPlaybook,
          markdown: selectedPlaybook.markdown
            ? `${selectedPlaybook.markdown}\n\n${combinedMarkdown}`
            : combinedMarkdown,
          updatedAt: new Date().toISOString().slice(0, 10),
          source: 'drive',
        });
      }
    } catch (err) {
      console.error('Drive playbook import failed:', err);
    } finally {
      setIsImportingDrivePlaybook(false);
    }
  };

  const pendingApprovalsCount = approvals.filter(
    (a) => a.status === 'PENDING'
  ).length;
  const workspaceMutations = archive.pendingWorkspaceMutations || [];
  const pendingMutationsCount = workspaceMutations.filter(
    (m) => m.status === 'PENDING_CONFIRMATION'
  ).length;
  const accessibleVaultCount = (archive.vaultSecrets || []).filter((s) => {
    const tier = s.accessTier || 'T1_SCOPED_PROXY';
    return tier !== 'T3_HUMAN_LOCK';
  }).length;

  const handleConfirmExecuteMutation = async (proposal: WorkspaceMutationProposal) => {
    const token = await getAccessToken();
    if (!token) {
      setMutationStatusMsg(
        'Connect Google Workspace OAuth first before executing this staged write.'
      );
      setConfirmingMutation(null);
      return;
    }
    setMutationBusyId(proposal.id);
    setMutationStatusMsg(null);
    try {
      let resultSummary = '';
      if (proposal.service === 'calendar') {
        const p = proposal.payload || {};
        const created = await createGoogleCalendarEvent(token, {
          summary: String(p.summary || p.targetId || 'A.D.A.M.S Scheduled Event'),
          startIso: String(p.startIso || new Date(Date.now() + 3600000).toISOString()),
          endIso: String(p.endIso || new Date(Date.now() + 7200000).toISOString()),
          description: String(p.description || ''),
        });
        resultSummary = `Created Calendar event "${created.summary}" (${created.id})`;
      } else {
        const p = proposal.payload || {};
        const rows = Array.isArray(p.values)
          ? p.values.map((r: any) => (Array.isArray(r) ? r.map(String) : [String(r)]))
          : [];
        const appended = await appendSpreadsheetRows(
          token,
          String(p.spreadsheetId || p.targetId || ''),
          String(p.range || p.rangeOrQuery || 'Sheet1!A1'),
          rows
        );
        resultSummary = `Appended rows to ${appended.updatedRange}`;
      }
      const nextMutations = workspaceMutations.map((m) =>
        m.id === proposal.id
          ? {
              ...m,
              status: 'EXECUTED' as const,
              resultSummary,
            }
          : m
      );
      onUpdateArchive({
        ...archive,
        pendingWorkspaceMutations: nextMutations,
      });
      setMutationStatusMsg(resultSummary);
      setConfirmingMutation(null);
    } catch (err: any) {
      setMutationStatusMsg(err?.message || 'Failed to execute Workspace write.');
      setConfirmingMutation(null);
    } finally {
      setMutationBusyId(null);
    }
  };

  const handleCancelMutation = (proposalId: string) => {
    const nextMutations = workspaceMutations.map((m) =>
      m.id === proposalId ? { ...m, status: 'CANCELLED' as const } : m
    );
    onUpdateArchive({
      ...archive,
      pendingWorkspaceMutations: nextMutations,
    });
  };

  // =========================================================================
  // HOLON SYSTEM V2 (Adam's Halon/Holon Paper — Tree + Runtime)
  // 1) One node, two faces: every node is both a holon (whole/macro face:
  //    children, capacity, results) and a halon (part/micro face: single
  //    parent, contract, charter, internal triumvirate organs).
  // 2) Smallest unit = 1 agent = triumvirate of organs (Proposer, Checker,
  //    Verifier). LLMs/models are organs only, never tree nodes.
  // 3) Layers & cross-section audit: layers may be skipped; a node may NEVER
  //    audit or govern its own lower function from inside the same section.
  // 4) No ruling class: rotating lead in every composite holon (including Root)
  //    every N completed tasks (default 5) or 24h.
  // 5) Self-rule within Charter; retroactive receipts; S0-S3 severity tiers;
  //    numbered snapshots with History drawer & soft-Archive group.
  // =========================================================================
  const HOLON_TOOLTIP_ONE_LINER =
    'Every node has two faces: as a Holon (whole: its children, capacity, results, rotating lead) and as a Halon (part: its single parent, contract, self-rule charter, and 3 internal LLM organs Proposer/Checker/Verifier)—with cross-section retroactive audits and no ruling class.';

  const syncedHolonData = ensureHolonTreeAndHistory(
    archive.holonNodes,
    archive.holonHistory,
    agents,
    retrievalAgents,
    runs
  );
  const holonNodes = syncedHolonData.holonNodes;
  const holonHistory = syncedHolonData.holonHistory;
  const holonReceipts = archive.holonReceipts || [];

  const rootHolon =
    holonNodes.find((n) => n.id === 'holon-root') || holonNodes[0];
  const archivedHolons = holonNodes.filter((n) => n.archived);
  const activeCompositeHolons = holonNodes.filter(
    (n) => !n.archived && (n.kind === 'composite' || n.charter.canSpawnOrExpandChildren)
  );

  const inspectedNode: HolonNode | null = inspectedHolonId
    ? holonNodes.find((n) => n.id === inspectedHolonId) || null
    : null;

  const getNodeSeverityInfo = (node: HolonNode) => {
    const childrenCount = getActiveChildrenOfHolon(holonNodes, node.id).length;
    const tier = computeHolonSeverityTier(node.charter, childrenCount);
    return getSeverityTierDetails(tier);
  };

  const getParentVisibleSurface = (node: HolonNode) => {
    const children = getActiveChildrenOfHolon(holonNodes, node.id);
    if (node.agentId) {
      const ag = agents.find((a) => a.id === node.agentId);
      const latestRun = runs.find((r) => r.agentId === node.agentId);
      const taskContract = ag?.currentClaimTitle
        ? `Active Claim: ${ag.currentClaimTitle}`
        : node.contract;
      const budget = `$${node.charter.maxSpendUsdPerTask.toFixed(2)}/task • $${node.charter.maxSpendUsdPerDay.toFixed(2)}/day • ${(node.charter.maxTokensPerTask / 1000).toFixed(0)}k tok/task (${(ag?.tokensToday || 0).toLocaleString()} used today)`;
      const result = latestRun
        ? `${latestRun.state} • ${latestRun.workItemTitle}${
            latestRun.auditorHolonName
              ? ` (Cross-Audited by ${latestRun.auditorHolonName})`
              : ''
          }`
        : node.lastResultSummary || 'Idle — ready for contract';
      return { taskContract, budget, result, status: ag?.status || 'IDLE' };
    }
    if (node.retrievalProviderId) {
      const card = retrievalAgents.find((c) => c.id === node.retrievalProviderId);
      const taskContract = node.contract;
      const budget = `$${node.charter.maxSpendUsdPerTask.toFixed(2)}/import • ${(node.charter.maxTokensPerTask / 1000).toFixed(0)}k tok cap`;
      const result = card?.lastImportAt
        ? `${card.conversationCount} convs (+${card.entitiesExtracted} ent, +${card.invariantsExtracted} inv)`
        : `${card?.conversationCount || 0} convs • Ready for export ingest`;
      return {
        taskContract,
        budget,
        result,
        status: importingProviderId === node.retrievalProviderId ? 'RUNNING' : 'IDLE',
      };
    }
    return {
      taskContract: node.contract,
      budget: `${children.length} direct children • $${node.charter.maxSpendUsdPerTask.toFixed(2)}/task • $${node.charter.maxSpendUsdPerDay.toFixed(2)}/day`,
      result: node.lastResultSummary || `${children.length} member holons active`,
      status: 'ACTIVE',
    };
  };

  const toggleCompositeHolon = (id: string) => {
    setExpandedCompositeHolons((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleMoveHolonNode = (nodeId: string, newParentId: string) => {
    const updated = moveOrNestHolonNode({
      archive,
      nodeId,
      newParentId,
      actor: 'Owner',
      reason:
        reorgReasonInput.trim() ||
        `Reorganized ${nodeId} under single parent ${newParentId}.`,
    });
    setReorgReasonInput('');
    onUpdateArchive(updated);
  };

  const handleUpdateCharterField = (
    node: HolonNode,
    partialCharter: Partial<HolonCharter>,
    newContract?: string
  ) => {
    const mergedCharter: HolonCharter = {
      ...node.charter,
      ...partialCharter,
    };
    const updated = updateHolonNodeCharter({
      archive,
      nodeId: node.id,
      charter: mergedCharter,
      contract: newContract !== undefined ? newContract : node.contract,
      actor: 'Owner',
      reason:
        reorgReasonInput.trim() ||
        `Edited self-rule Charter on "${node.name}".`,
    });
    onUpdateArchive(updated);
  };

  const handleSwapOrganModel = (
    node: HolonNode,
    organKey: keyof HolonOrgans,
    newModel: SupportedModelId
  ) => {
    const nextOrgans: HolonOrgans = {
      ...node.organs,
      [organKey]: newModel,
    };
    const updated = swapHolonNodeOrgans({
      archive,
      nodeId: node.id,
      organs: nextOrgans,
      actor: 'Owner',
      reason: `Swapped ${organKey.toUpperCase()} organ on "${node.name}" to ${newModel}.`,
    });
    onUpdateArchive(updated);
  };

  const handleRotateLeadNow = (compositeId: string, overrideLeadId?: string) => {
    const updated = rotateOrOverrideHolonLead({
      archive,
      compositeHolonId: compositeId,
      newLeadMemberId: overrideLeadId,
      actor: 'Owner',
      reason:
        reorgReasonInput.trim() ||
        `Rotated lead seat inside ${compositeId}.`,
    });
    onUpdateArchive(updated);
  };

  const handleSoftArchiveNode = (nodeId: string) => {
    const updated = archiveHolonNodeSoft({
      archive,
      nodeId,
      actor: 'Owner',
      reason:
        reorgReasonInput.trim() ||
        `Soft-archived ${nodeId} to Archived group (never hard-deleted).`,
    });
    setReorgReasonInput('');
    onUpdateArchive(updated);
  };

  const handleRestoreArchivedNode = (nodeId: string) => {
    const updated = restoreArchivedHolonNode({
      archive,
      nodeId,
      actor: 'Owner',
      reason:
        reorgReasonInput.trim() ||
        `Restored ${nodeId} from Archived group.`,
    });
    setReorgReasonInput('');
    onUpdateArchive(updated);
  };

  const handleRestoreTreeToSnapshot = (snapshotNumber: number) => {
    const updated = restoreHolonSnapshot({
      archive,
      snapshotNumber,
      actor: 'Owner',
    });
    onUpdateArchive(updated);
  };

  const handleSpawnChildHolon = (parentNode: HolonNode) => {
    if (!spawnChildName.trim()) return;
    if (!parentNode.charter.canSpawnOrExpandChildren) {
      // Outside charter -> send to Approvals Inbox
      const approvalItem: ApprovalRequestItem = {
        id: `appr-spawn-${Date.now()}`,
        runId: 'charter-gate',
        workItemId: '',
        agentId: parentNode.agentId || parentNode.id,
        agentName: parentNode.name,
        action: `[CHARTER EXPANSION GATE] Spawn child holon "${spawnChildName.trim()}" under ${parentNode.name}`,
        details: `Node "${parentNode.name}" (${parentNode.id}) has canSpawnOrExpandChildren=false in its Charter. Actions outside the Charter require owner approval.`,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };
      onUpdateArchive({
        ...archive,
        approvals: [approvalItem, ...(archive.approvals || [])],
      });
      setSpawnChildName('');
      setRunError(
        `Charter Gate: "${parentNode.name}" does not have permission to expand children. Sent request to Approvals Inbox.`
      );
      return;
    }

    const newChildId = `holon-sub-${Date.now().toString().slice(-5)}`;
    const newChild: HolonNode = {
      id: newChildId,
      name: spawnChildName.trim(),
      kind: 'composite',
      parentId: parentNode.id,
      roleLabel: 'Expanded Sub-Holon',
      contract: `Execute sub-domain tasks delegated under ${parentNode.name}.`,
      charter: {
        ...parentNode.charter,
        maxSpendUsdPerTask: Math.min(0.4, parentNode.charter.maxSpendUsdPerTask),
        maxSpendUsdPerDay: Math.min(1.5, parentNode.charter.maxSpendUsdPerDay),
        canDelete: false,
        canTouchExternal: false,
      },
      organs: { ...parentNode.organs },
      leadMemberId: null,
      nextLeadMemberId: null,
      rotationEveryTasks: 5,
      tasksSinceRotation: 0,
      rotationIntervalHours: 24,
      lastRotatedAt: new Date().toISOString(),
    };
    const nextNodes = [...holonNodes, newChild];
    const updated = appendHolonSnapshot(
      archive,
      nextNodes,
      parentNode.name,
      'NEST',
      `Expanded child holon "${newChild.name}" under "${parentNode.name}" (permitted by Charter).`
    );
    setSpawnChildName('');
    setExpandedCompositeHolons((prev) => ({ ...prev, [parentNode.id]: true }));
    onUpdateArchive(updated);
  };

  // Recursive single-parent tree node renderer
  const renderHolonTreeBranch = (node: HolonNode, depth: number): React.ReactNode => {
    const children = getActiveChildrenOfHolon(holonNodes, node.id);
    const hasChildren = children.length > 0 || node.kind === 'composite';
    const isExpanded = Boolean(expandedCompositeHolons[node.id]);
    const isInspected = inspectedHolonId === node.id;
    const tierInfo = getNodeSeverityInfo(node);
    const surface = getParentVisibleSurface(node);

    const leadNode = node.leadMemberId
      ? children.find((c) => c.id === node.leadMemberId)
      : children[0];
    const nextLeadNode = node.nextLeadMemberId
      ? children.find((c) => c.id === node.nextLeadMemberId)
      : children[1] || children[0];

    return (
      <div
        key={node.id}
        className={`${depth > 0 ? 'ml-3 pl-3 border-l border-white/15' : ''} space-y-1.5`}
      >
        <div
          className={`p-2.5 rounded-sm border transition-all ${
            isInspected
              ? 'bg-gold/15 border-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
              : 'bg-void/85 border-white/10 hover:border-gold/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggleCompositeHolon(node.id)}
                  className="text-xs font-mono text-gold cursor-pointer px-1"
                  title="Expand/collapse child holons"
                >
                  {isExpanded ? '▼' : '▶'}
                </button>
              ) : (
                <span className="text-[10px] font-mono text-slate-500 px-1">●</span>
              )}

              <button
                type="button"
                onClick={() => {
                  setInspectedHolonId(isInspected ? null : node.id);
                  if (node.agentId) {
                    setSelectedAgentId(node.agentId);
                  }
                }}
                className="text-xs font-display uppercase tracking-wider text-parchment hover:text-gold cursor-pointer text-left"
              >
                {node.name}
              </button>

              {/* Small Severity Tier Badge (S0, S1, S2, S3) */}
              <span
                className={`text-[9px] font-mono px-1.5 py-0.5 rounded-sm border ${tierInfo.badgeClass}`}
                title={`Capacity Tier ${tierInfo.tier}: ${tierInfo.ruleSummary}`}
              >
                {tierInfo.tier}
              </span>

              <span className="text-[9px] font-mono px-1.5 py-0.5 bg-charcoal border border-white/10 text-slate-300 rounded-sm">
                {node.roleLabel}
              </span>

              {/* If attached directly to Root as an agent, highlight skipped layer */}
              {node.parentId === 'holon-root' && node.kind !== 'composite' && (
                <span className="text-[9px] font-mono px-1.5 py-0.5 bg-purple-950/60 border border-purple-400/40 text-purple-200 rounded-sm">
                  Layer-Skip → Direct to Root
                </span>
              )}

              {/* Rotating Lead indicator for composite holons */}
              {children.length > 0 && leadNode && (
                <span
                  className="text-[9px] font-mono px-2 py-0.5 bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 rounded-sm"
                  title="No ruling class: lead seat rotates every N completed tasks (default 5) or 24h"
                >
                  ⟳ Lead: {leadNode.name}
                  {nextLeadNode && nextLeadNode.id !== leadNode.id
                    ? ` • Next: ${nextLeadNode.name}`
                    : ''}{' '}
                  ({node.tasksSinceRotation || 0}/{node.rotationEveryTasks || 5} tasks)
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {children.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleRotateLeadNow(node.id)}
                  className="text-[9px] font-mono px-2 py-0.5 bg-charcoal hover:bg-gold/20 border border-white/15 hover:border-gold/40 text-slate-300 hover:text-gold rounded-sm cursor-pointer"
                  title="Rotate the lead seat to the next member now"
                >
                  ⟳ Rotate Lead
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectedHolonId(isInspected ? null : node.id)}
                className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded-sm border cursor-pointer ${
                  isInspected
                    ? 'bg-gold text-black border-gold font-bold'
                    : 'bg-charcoal border-gold/30 text-gold hover:bg-gold/15'
                }`}
              >
                {isInspected ? 'Close 2-Face Panel' : '⇄ Inspect Holon / Halon'}
              </button>
            </div>
          </div>

          {/* Parent-Visible Surface (Only Contract, Budget, Result — never internals) */}
          {depth > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[10px] font-mono mt-2 pt-1.5 border-t border-white/5">
              <div className="px-2 py-1 bg-charcoal/60 rounded-sm">
                <span className="text-[8px] uppercase text-slate-500 block">
                  Task Contract (Parent-Visible)
                </span>
                <span className="text-slate-200 line-clamp-1">{surface.taskContract}</span>
              </div>
              <div className="px-2 py-1 bg-charcoal/60 rounded-sm">
                <span className="text-[8px] uppercase text-slate-500 block">
                  Budget (Parent-Visible)
                </span>
                <span className="text-gold">{surface.budget}</span>
              </div>
              <div className="px-2 py-1 bg-charcoal/60 rounded-sm">
                <span className="text-[8px] uppercase text-slate-500 block">
                  Result (Parent-Visible)
                </span>
                <span className="text-emerald-300 line-clamp-1">{surface.result}</span>
              </div>
            </div>
          )}
        </div>

        {hasChildren && isExpanded && (
          <div className="space-y-1.5 pt-1">
            {children.map((child) => renderHolonTreeBranch(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Budget Guard, Kill Switch & Sub-Navigation Bar */}
      <div className="bg-charcoal/80 border border-gold/30 rounded-sm p-4 flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSubTab('roster')}
            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest border cursor-pointer ${
              subTab === 'roster'
                ? 'bg-gold/20 border-gold text-gold'
                : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            Thinking Roster & Harness ({agents.length})
          </button>
          <button
            onClick={() => setSubTab('api-scout')}
            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest border cursor-pointer ${
              subTab === 'api-scout'
                ? 'bg-cyan-950/60 border-cyan-400 text-cyan-300'
                : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            API &amp; Key Scout ({(archive.vaultSecrets || []).length})
          </button>
          <button
            onClick={() => setSubTab('scaffolds')}
            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest border cursor-pointer ${
              subTab === 'scaffolds'
                ? 'bg-gold/20 border-gold text-gold'
                : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            Scaffolds / Playbooks ({playbooks.length})
          </button>
          <button
            onClick={() => setSubTab('approvals')}
            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest border cursor-pointer flex items-center gap-2 ${
              subTab === 'approvals'
                ? 'bg-amber-900/30 border-amber-400 text-amber-300'
                : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            <span>Approvals Inbox</span>
            {(pendingApprovalsCount + pendingMutationsCount) > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] bg-amber-500 text-black font-bold rounded-sm tabular-nums">
                {pendingApprovalsCount + pendingMutationsCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setSubTab('history')}
            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest border cursor-pointer ${
              subTab === 'history'
                ? 'bg-gold/20 border-gold text-gold'
                : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            Run History & Ledger ({runs.length})
          </button>
        </div>

        {/* Hive Toggle + Backend Badge + Budget Guard & Kill Switch */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          {/* Start Hive Toggle & Hive Backend Badge */}
          <div className="flex items-center gap-2 bg-void border border-gold/40 px-2.5 py-1.5 rounded-sm">
            <button
              onClick={handleToggleHive}
              disabled={killSwitchActive}
              className={`px-3 py-1 rounded-sm text-[10px] font-mono uppercase tracking-widest font-bold border cursor-pointer transition-all ${
                hiveActive
                  ? 'bg-emerald-600 border-emerald-300 text-white shadow-[0_0_15px_rgba(16,185,129,0.5)] animate-pulse'
                  : 'bg-gold/20 border-gold text-gold hover:bg-gold/30'
              } disabled:opacity-50`}
            >
              {hiveActive
                ? `🐝 Stop Hive (${activeHiveTasks.length}/3 Active)`
                : '🐝 Start Hive'}
            </button>
            <span
              className={`px-2 py-0.5 rounded-sm text-[10px] font-mono border ${
                hiveUrlConfigured
                  ? 'bg-sky-950/60 border-sky-400/50 text-sky-300'
                  : 'bg-charcoal border-white/15 text-gold'
              }`}
              title={
                hiveUrlConfigured
                  ? 'External Cloud Run Hive backend configured via HIVE_URL (Google ID Token auth)'
                  : 'Using in-app PLAN -> ACT -> CHECK -> WRITE agent harness'
              }
            >
              {hiveBackendLabel}
            </span>
          </div>

          {onOpenGapOrchestrator && (
            <button
              type="button"
              onClick={onOpenGapOrchestrator}
              className="px-3 py-1.5 rounded-sm bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[10px] font-mono uppercase tracking-widest cursor-pointer whitespace-nowrap"
            >
              Gap-Fill Swarm
            </button>
          )}

          {daemonState && (
            <div className="px-3 py-1.5 bg-void border border-white/10 rounded-sm flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-parchment">
                <input
                  type="checkbox"
                  checked={Boolean(
                    daemonState.functions.find((f) => f.functionId === 'hive-queue')?.enabled
                  )}
                  onChange={(e) =>
                    updateDaemonLaneConfig('hive-queue', { enabled: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-emerald-400 cursor-pointer"
                />
                <span>Always-On Queue</span>
              </label>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">
                {daemonState.functions.filter((f) => f.enabled).length}/
                {daemonState.functions.length} lanes
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-sky-300">
                Slots {daemonState.activeServerSlots}/{daemonState.maxConcurrentServerWorkers}
              </span>
            </div>
          )}

          <div className="px-3 py-1.5 bg-void border border-white/10 rounded-sm flex items-center gap-2">
            <span className="text-slate-400 text-[10px] uppercase">
              Daily Budget:
            </span>
            <span className="text-gold font-semibold">
              {(modelStatus?.tokensUsedToday || 0).toLocaleString()}
            </span>
            <span className="text-slate-500">/</span>
            <input
              type="number"
              value={dailyCapInput}
              onChange={(e) =>
                setDailyCapInput(Math.max(1000, parseInt(e.target.value, 10) || 200000))
              }
              onBlur={handleSaveDailyCap}
              className="w-24 bg-charcoal border border-white/15 px-2 py-0.5 rounded-sm text-parchment text-xs"
            />
            <span className="text-[10px] text-slate-500">tok (Max 12 steps/run)</span>
          </div>

          <button
            onClick={handleToggleKillSwitch}
            className={`px-3.5 py-1.5 rounded-sm text-[10px] font-mono uppercase tracking-widest border font-bold cursor-pointer ${
              killSwitchActive
                ? 'bg-red-600 border-red-400 text-white shadow-[0_0_20px_rgba(239,68,68,0.5)]'
                : 'bg-red-950/40 border-red-500/40 text-red-300 hover:bg-red-900/50'
            }`}
          >
            {killSwitchActive ? '🛑 KILL SWITCH ENGAGED (Click to Resume)' : '🛑 Kill Switch (Stop All Agents)'}
          </button>
        </div>
      </div>

      {runError && (
        <div className="p-3 bg-red-950/50 border border-red-500/50 rounded-sm flex items-center justify-between text-xs font-mono text-red-200">
          <span>{runError}</span>
          <button
            onClick={() => setRunError(null)}
            className="text-[10px] uppercase tracking-widest text-red-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Agent Capability Perimeter & In-Memory OAuth Readiness */}
      <div className="bg-void/90 border border-white/10 rounded-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 uppercase tracking-widest text-[10px]">
              Google Workspace OAuth:
            </span>
            <span
              className={
                googleToken ? 'text-emerald-400 font-semibold' : 'text-amber-300'
              }
            >
              {googleToken
                ? 'Active In-Memory Session (Drive, Docs, Gmail, Calendar, Sheets)'
                : 'Not Connected'}
            </span>
          </div>
          <div className="text-slate-400">
            Vault Proxy Secrets:{' '}
            <span className="text-cyan-300 tabular-nums font-semibold">
              {accessibleVaultCount}
            </span>{' '}
            /{' '}
            <span className="tabular-nums">
              {(archive.vaultSecrets || []).length}
            </span>
          </div>
          <div className="text-slate-400">
            Phone Pager Pairings:{' '}
            <span className="text-emerald-300 tabular-nums font-semibold">
              {(archive.phonePairings || []).length}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!googleToken && (
            <button
              type="button"
              onClick={() => googleSignIn()}
              className="px-2.5 py-1 rounded-sm bg-gold/15 border border-gold/40 text-gold hover:bg-gold/25 text-[10px] uppercase tracking-widest cursor-pointer"
            >
              Connect Google Workspace
            </button>
          )}
          {pendingMutationsCount > 0 && (
            <button
              type="button"
              onClick={() => setSubTab('approvals')}
              className="px-2.5 py-1 rounded-sm bg-cyan-950/50 border border-cyan-400/50 text-cyan-300 hover:bg-cyan-900/50 text-[10px] uppercase tracking-widest cursor-pointer tabular-nums"
            >
              Review {pendingMutationsCount} Workspace Write
              {pendingMutationsCount > 1 ? 's' : ''}
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
          HOLON SYSTEM V2 (Adam's Halon/Holon Paper — Calm by Default)
         ===================================================================== */}
      <div
        className="bg-charcoal/70 border border-gold/25 rounded-sm px-4 py-3"
        title={HOLON_TOOLTIP_ONE_LINER}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setHolonsTreeExpanded((prev) => !prev)}
              className="flex items-center gap-2 text-left cursor-pointer group"
              title={HOLON_TOOLTIP_ONE_LINER}
            >
              <span className="text-xs font-mono text-gold">
                {holonsTreeExpanded ? '▼' : '▶'}
              </span>
              <span className="text-xs font-display uppercase tracking-wider text-parchment group-hover:text-gold transition-colors">
                Holon System v2 (Holon / Halon Tree)
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 bg-void border border-white/10 text-slate-300 rounded-sm">
                Root → CLERIC Triad • Retrieval • Workers ({holonNodes.filter((n) => !n.archived).length} active nodes)
              </span>
            </button>

            {/* Root rotating lead summary pill */}
            {rootHolon && (() => {
              const rootChildren = getActiveChildrenOfHolon(holonNodes, rootHolon.id);
              const rootLead = rootChildren.find((c) => c.id === rootHolon.leadMemberId) || rootChildren[0];
              const rootNext = rootChildren.find((c) => c.id === rootHolon.nextLeadMemberId) || rootChildren[1];
              return rootLead ? (
                <span className="text-[10px] font-mono px-2 py-0.5 bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 rounded-sm">
                  Root Lead: {rootLead.name} {rootNext ? `→ Next: ${rootNext.name}` : ''}
                </span>
              ) : null;
            })()}

            {/* One-line tooltip badge explaining what a holon/halon is */}
            <div className="relative group inline-flex items-center">
              <span
                className="text-[10px] font-mono px-2 py-0.5 bg-gold/10 border border-gold/30 text-gold rounded-sm cursor-help"
                title={HOLON_TOOLTIP_ONE_LINER}
              >
                ? Halon / Holon Paper Rules
              </span>
              <div className="hidden group-hover:block absolute left-0 top-full mt-1.5 z-30 w-[560px] max-w-[90vw] p-2.5 bg-void border border-gold/50 rounded-sm shadow-xl text-[10px] font-mono text-parchment leading-relaxed pointer-events-none">
                {HOLON_TOOLTIP_ONE_LINER}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono text-slate-400">
              {holonReceipts.length} retroactive receipts
            </span>
            <button
              type="button"
              onClick={() => setShowHolonHistoryDrawer((prev) => !prev)}
              className={`px-2.5 py-1 rounded-sm text-[10px] font-mono uppercase tracking-wider border cursor-pointer ${
                showHolonHistoryDrawer
                  ? 'bg-gold/20 border-gold text-gold'
                  : 'bg-void border-white/15 text-slate-300 hover:border-gold/40 hover:text-gold'
              }`}
            >
              📜 History Drawer ({holonHistory.length} Snapshots)
            </button>
          </div>
        </div>

        {/* Collapsible History Drawer (Reversible, Transparent Composition) */}
        {showHolonHistoryDrawer && (
          <div className="mt-3 pt-3 border-t border-gold/30 bg-void/95 p-3 rounded-sm space-y-2.5 text-xs font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-gold font-bold">
                  Reversible Tree Composition History • Numbered Snapshots
                </span>
                <p className="text-[10px] text-slate-400">
                  Every move, nest, unnest, charter edit, organ swap, lead rotation, or archive creates a numbered snapshot. Nothing is ever hard-deleted.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHolonHistoryDrawer(false)}
                className="text-[10px] uppercase px-2 py-0.5 bg-charcoal border border-white/15 text-slate-300 rounded-sm cursor-pointer"
              >
                Close History
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {holonHistory.map((snap) => (
                <div
                  key={snap.id}
                  className="p-2 bg-charcoal/80 border border-white/10 rounded-sm flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-1.5 py-0.5 bg-gold/20 border border-gold/40 text-gold font-bold text-[10px] rounded-sm">
                        Snapshot #{snap.snapshotNumber}
                      </span>
                      <span className="px-1.5 py-0.5 bg-void border border-white/10 text-sky-300 text-[9px] uppercase rounded-sm">
                        {snap.actionType}
                      </span>
                      <span className="text-parchment font-semibold">
                        by {snap.actor}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {new Date(snap.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-slate-300 text-[10px]">
                      Why: {snap.reason}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreTreeToSnapshot(snap.snapshotNumber)}
                    className="px-2.5 py-1 bg-emerald-950/50 hover:bg-emerald-900/70 border border-emerald-500/40 text-emerald-300 rounded-sm text-[10px] uppercase tracking-wider cursor-pointer shrink-0"
                  >
                    ↺ Restore to this point
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Expanded Holon System v2 Tree + Two-Face Inspector Panel */}
        {holonsTreeExpanded && (
          <div className="mt-3 pt-3 border-t border-white/10 space-y-3 text-xs font-mono">
            {/* Severity Tier Legend Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-void/60 px-3 py-1.5 rounded-sm border border-white/5 text-[10px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-400 uppercase">Capacity Tiers:</span>
                {(['S0', 'S1', 'S2', 'S3'] as HolonSeverityTier[]).map((t) => {
                  const d = getSeverityTierDetails(t);
                  return (
                    <span
                      key={t}
                      className={`px-1.5 py-0.5 rounded-sm border ${d.badgeClass}`}
                      title={d.ruleSummary}
                    >
                      {d.shortLabel}: {d.ruleSummary}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Recursive Single-Parent Tree starting at Root */}
            {rootHolon && renderHolonTreeBranch(rootHolon, 0)}

            {/* Soft-Archived Group (Nothing is ever hard-deleted) */}
            <div className="pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowArchivedHolons((prev) => !prev)}
                className="flex items-center gap-2 text-[11px] text-slate-400 hover:text-parchment cursor-pointer"
              >
                <span>{showArchivedHolons ? '▼' : '▶'}</span>
                <span className="uppercase tracking-wider">
                  Archived Group ({archivedHolons.length} removed nodes • never hard-deleted)
                </span>
              </button>
              {showArchivedHolons && (
                <div className="mt-2 space-y-1.5 pl-4 border-l border-white/10">
                  {archivedHolons.length === 0 ? (
                    <div className="text-[10px] text-slate-500">
                      No archived nodes. Removing a node moves it here so it can always be restored.
                    </div>
                  ) : (
                    archivedHolons.map((arch) => (
                      <div
                        key={arch.id}
                        className="p-2 bg-void/70 border border-white/10 rounded-sm flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div>
                          <span className="text-parchment font-bold">{arch.name}</span>
                          <span className="text-slate-500 ml-2">
                            (from {arch.archivedFromParentId || 'holon-workers'})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRestoreArchivedNode(arch.id)}
                          className="px-2 py-0.5 bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 rounded-sm text-[10px] uppercase cursor-pointer"
                        >
                          Restore Node
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================================================================
            TWO-FACE NODE PANEL (Shown on demand when a node is inspected)
            - Face 1: "As a whole (Holon): its children, capacity, results"
            - Face 2: "As a part (Halon): its parent, its contract, charter & organs"
           =================================================================== */}
        {inspectedNode && (() => {
          const nodeChildren = getActiveChildrenOfHolon(holonNodes, inspectedNode.id);
          const parentNode = inspectedNode.parentId
            ? holonNodes.find((n) => n.id === inspectedNode.parentId)
            : null;
          const tierInfo = getNodeSeverityInfo(inspectedNode);
          const crossAuditor = selectCrossSectionAuditor({
            nodes: holonNodes,
            agents,
            targetHolonId: inspectedNode.id,
            severityTier: tierInfo.tier,
            targetModel: inspectedNode.organs.proposer,
          });
          const leadChild =
            nodeChildren.find((c) => c.id === inspectedNode.leadMemberId) ||
            nodeChildren[0];
          const nextLeadChild =
            nodeChildren.find((c) => c.id === inspectedNode.nextLeadMemberId) ||
            nodeChildren[1];

          return (
            <div className="mt-3 pt-3 border-t border-gold/40 bg-void/95 p-4 rounded-sm space-y-4 text-xs font-mono">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] uppercase tracking-widest text-gold font-bold">
                    One Node, Two Faces Inspector:
                  </span>
                  <span className="text-sm font-display uppercase text-parchment">
                    {inspectedNode.name}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 bg-charcoal border border-white/10 text-slate-300 rounded-sm">
                    holon_id: {inspectedNode.id}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 bg-charcoal border border-white/10 text-slate-300 rounded-sm">
                    parent_id: {inspectedNode.parentId || 'null (Root)'}
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-sm border font-bold ${tierInfo.badgeClass}`}
                  >
                    {tierInfo.shortLabel} ({tierInfo.ruleSummary})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedHolonId(null)}
                  className="px-2.5 py-1 bg-charcoal border border-white/15 text-slate-300 hover:text-white rounded-sm text-[10px] uppercase cursor-pointer"
                >
                  ✕ Close Panel
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* FACE 1: MACRO FACE — AS A WHOLE (HOLON) */}
                <div className="p-3.5 bg-charcoal/80 border border-gold/30 rounded-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-gold font-bold block">
                        Macro Face • Holon
                      </span>
                      <h4 className="text-xs font-display uppercase text-parchment">
                        As a whole: its children, capacity, results
                      </h4>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {nodeChildren.length} direct children
                    </span>
                  </div>

                  {/* Capacity & Rotating Lead */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
                    <div className="p-2 bg-void border border-white/10 rounded-sm">
                      <span className="text-slate-500 uppercase block text-[9px]">
                        Aggregate Capacity & Audit Tier
                      </span>
                      <div className="text-gold font-bold mt-0.5">
                        {tierInfo.shortLabel} • Max ${inspectedNode.charter.maxSpendUsdPerTask.toFixed(2)}/task (${inspectedNode.charter.maxSpendUsdPerDay.toFixed(2)}/day)
                      </div>
                      <div className="text-slate-400 text-[9px] mt-0.5">
                        Max {inspectedNode.charter.maxTokensPerTask.toLocaleString()} tok/task • Expand children:{' '}
                        {inspectedNode.charter.canSpawnOrExpandChildren ? 'YES' : 'NO'}
                      </div>
                    </div>

                    <div className="p-2 bg-void border border-white/10 rounded-sm">
                      <span className="text-slate-500 uppercase block text-[9px]">
                        Rotating Lead (No Ruling Class)
                      </span>
                      {nodeChildren.length > 0 && leadChild ? (
                        <div className="space-y-1 mt-0.5">
                          <div className="text-emerald-300 font-bold">
                            Current Lead: {leadChild.name}
                          </div>
                          <div className="text-slate-400 text-[9px]">
                            Next Up: {nextLeadChild?.name || leadChild.name} • Rotates every{' '}
                            {inspectedNode.rotationEveryTasks || 5} tasks ({inspectedNode.tasksSinceRotation || 0}/
                            {inspectedNode.rotationEveryTasks || 5}) or {inspectedNode.rotationIntervalHours || 24}h
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRotateLeadNow(inspectedNode.id)}
                            className="px-2 py-0.5 bg-gold/15 border border-gold/40 text-gold rounded-sm text-[9px] uppercase cursor-pointer"
                          >
                            ⟳ Rotate Lead Seat Now
                          </button>
                        </div>
                      ) : (
                        <div className="text-slate-400 mt-0.5">
                          Atomic leaf holon (no child members; internal organs are not members).
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Direct Children List: Parent sees ONLY Task Contract, Budget, and Result */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase text-slate-400">
                      Direct Children (Parent sees ONLY Task Contract, Budget & Result — never child internals):
                    </div>
                    {nodeChildren.length === 0 ? (
                      <div className="p-2 bg-void/60 border border-white/5 rounded-sm text-[10px] text-slate-500">
                        No child holons nested under {inspectedNode.name}.
                      </div>
                    ) : (
                      <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                        {nodeChildren.map((child) => {
                          const cSurf = getParentVisibleSurface(child);
                          const cTier = getNodeSeverityInfo(child);
                          return (
                            <div
                              key={child.id}
                              className="p-2 bg-void border border-white/10 rounded-sm space-y-1 text-[10px]"
                            >
                              <div className="flex items-center justify-between">
                                <span
                                  onClick={() => setInspectedHolonId(child.id)}
                                  className="text-parchment font-bold hover:text-gold cursor-pointer"
                                >
                                  {child.name}
                                </span>
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded-sm border ${cTier.badgeClass}`}
                                >
                                  {cTier.tier}
                                </span>
                              </div>
                              <div className="text-slate-300">
                                <span className="text-slate-500">Contract:</span> {cSurf.taskContract}
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[9px]">
                                <span className="text-gold">Budget: {cSurf.budget}</span>
                                <span className="text-emerald-300">Result: {cSurf.result}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Spawn / Expand Child Holon (Self-rule check against Charter) */}
                  <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={spawnChildName}
                      onChange={(e) => setSpawnChildName(e.target.value)}
                      placeholder="Expand/spawn child sub-holon name..."
                      className="flex-1 px-2.5 py-1 bg-void border border-white/15 rounded-sm text-[11px] text-parchment"
                    />
                    <button
                      type="button"
                      onClick={() => handleSpawnChildHolon(inspectedNode)}
                      className="px-2.5 py-1 bg-gold/15 border border-gold/40 text-gold rounded-sm text-[10px] uppercase cursor-pointer"
                    >
                      + Expand Child ({inspectedNode.charter.canSpawnOrExpandChildren ? 'Charter Permitted' : 'Requires Approval'})
                    </button>
                  </div>
                </div>

                {/* FACE 2: MICRO FACE — AS A PART (HALON) */}
                <div className="p-3.5 bg-charcoal/80 border border-sky-400/30 rounded-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-sky-300 font-bold block">
                        Micro Face • Halon
                      </span>
                      <h4 className="text-xs font-display uppercase text-parchment">
                        As a part: its parent, its contract, charter & organs
                      </h4>
                    </div>
                    <span className="text-[10px] text-emerald-300">
                      Cross-Auditor: {crossAuditor.auditorHolonName} ({crossAuditor.auditorSectionId})
                    </span>
                  </div>

                  {/* Single Parent & Reorganization Controls (Move / Nest / Unnest / Layer-Skip / Archive) */}
                  <div className="p-2 bg-void border border-white/10 rounded-sm space-y-2 text-[10px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-slate-500 uppercase text-[9px] block">
                          Single Parent Position (Never in Two Systems • Layers May Skip)
                        </span>
                        <span className="text-parchment font-bold">
                          Parent: {parentNode ? `${parentNode.name} (${parentNode.id})` : 'None (Top-Level Root)'}
                        </span>
                      </div>
                      {inspectedNode.id !== 'holon-root' && (
                        <button
                          type="button"
                          onClick={() => handleSoftArchiveNode(inspectedNode.id)}
                          className="px-2 py-0.5 bg-red-950/50 border border-red-500/40 text-red-300 rounded-sm text-[9px] uppercase cursor-pointer"
                          title="Soft-archive to Archived group (nothing is ever hard-deleted)"
                        >
                          Archive Node
                        </button>
                      )}
                    </div>

                    {inspectedNode.id !== 'holon-root' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <div>
                          <label className="block text-[9px] uppercase text-slate-400 mb-0.5">
                            Move / Nest / Unnest (or Skip Layer to Root):
                          </label>
                          <select
                            value={inspectedNode.parentId || 'holon-root'}
                            onChange={(e) =>
                              handleMoveHolonNode(inspectedNode.id, e.target.value)
                            }
                            className="w-full px-2 py-1 bg-charcoal border border-white/15 rounded-sm text-parchment text-[10px]"
                          >
                            {activeCompositeHolons
                              .filter((c) => c.id !== inspectedNode.id)
                              .map((comp) => (
                                <option key={comp.id} value={comp.id}>
                                  {comp.name} ({comp.id})
                                  {comp.id === 'holon-root' ? ' [Skip Layer → Root]' : ''}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[9px] uppercase text-slate-400 mb-0.5">
                            Snapshot Reason (Logged in History Drawer):
                          </label>
                          <input
                            type="text"
                            value={reorgReasonInput}
                            onChange={(e) => setReorgReasonInput(e.target.value)}
                            placeholder="Why is this node being reorganized?"
                            className="w-full px-2 py-1 bg-charcoal border border-white/15 rounded-sm text-parchment text-[10px]"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Contract & Self-Rule Charter Editor */}
                  <div className="p-2 bg-void border border-white/10 rounded-sm space-y-2 text-[10px]">
                    <div className="text-[9px] uppercase text-gold font-bold">
                      Self-Rule Charter (Actions inside run immediately; outside block & go to Approvals)
                    </div>
                    <div>
                      <label className="block text-[9px] text-slate-400">
                        Halon Task Contract (Upward Function to Parent):
                      </label>
                      <input
                        type="text"
                        value={inspectedNode.contract}
                        onChange={(e) =>
                          handleUpdateCharterField(inspectedNode, {}, e.target.value)
                        }
                        className="w-full px-2 py-1 bg-charcoal border border-white/15 rounded-sm text-parchment mt-0.5"
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[8px] uppercase text-slate-400">
                          Max $/Task
                        </label>
                        <input
                          type="number"
                          step="0.05"
                          value={inspectedNode.charter.maxSpendUsdPerTask}
                          onChange={(e) =>
                            handleUpdateCharterField(inspectedNode, {
                              maxSpendUsdPerTask: Math.max(0.01, parseFloat(e.target.value) || 0.25),
                            })
                          }
                          className="w-full px-1.5 py-0.5 bg-charcoal border border-white/15 rounded-sm text-gold"
                        />
                      </div>
                      <div>
                        <label className="block text-[8px] uppercase text-slate-400">
                          Max $/Day
                        </label>
                        <input
                          type="number"
                          step="0.25"
                          value={inspectedNode.charter.maxSpendUsdPerDay}
                          onChange={(e) =>
                            handleUpdateCharterField(inspectedNode, {
                              maxSpendUsdPerDay: Math.max(0.1, parseFloat(e.target.value) || 1.0),
                            })
                          }
                          className="w-full px-1.5 py-0.5 bg-charcoal border border-white/15 rounded-sm text-gold"
                        />
                      </div>
                      <div>
                        <label className="block text-[8px] uppercase text-slate-400">
                          Max Tok/Task
                        </label>
                        <input
                          type="number"
                          step="2000"
                          value={inspectedNode.charter.maxTokensPerTask}
                          onChange={(e) =>
                            handleUpdateCharterField(inspectedNode, {
                              maxTokensPerTask: Math.max(1000, parseInt(e.target.value, 10) || 16000),
                            })
                          }
                          className="w-full px-1.5 py-0.5 bg-charcoal border border-white/15 rounded-sm text-parchment"
                        />
                      </div>
                      <div>
                        <label className="block text-[8px] uppercase text-slate-400">
                          Max Tok/Day
                        </label>
                        <input
                          type="number"
                          step="10000"
                          value={inspectedNode.charter.maxTokensPerDay}
                          onChange={(e) =>
                            handleUpdateCharterField(inspectedNode, {
                              maxTokensPerDay: Math.max(5000, parseInt(e.target.value, 10) || 80000),
                            })
                          }
                          className="w-full px-1.5 py-0.5 bg-charcoal border border-white/15 rounded-sm text-parchment"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <label className="flex items-center gap-1 cursor-pointer text-slate-300">
                        <input
                          type="checkbox"
                          checked={inspectedNode.charter.canSpawnOrExpandChildren}
                          onChange={(e) =>
                            handleUpdateCharterField(inspectedNode, {
                              canSpawnOrExpandChildren: e.target.checked,
                            })
                          }
                        />
                        <span>May Expand Children</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer text-amber-300">
                        <input
                          type="checkbox"
                          checked={inspectedNode.charter.canTouchExternal}
                          onChange={(e) =>
                            handleUpdateCharterField(inspectedNode, {
                              canTouchExternal: e.target.checked,
                            })
                          }
                        />
                        <span>Touch External (Elevates to S3)</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer text-red-300">
                        <input
                          type="checkbox"
                          checked={inspectedNode.charter.canDelete}
                          onChange={(e) =>
                            handleUpdateCharterField(inspectedNode, {
                              canDelete: e.target.checked,
                            })
                          }
                        />
                        <span>May Delete (Always S3 + Human Yes)</span>
                      </label>
                    </div>

                    {/* Allowed Tools Pills */}
                    <div className="pt-1">
                      <span className="text-[8px] uppercase text-slate-500 block mb-1">
                        Charter Allowed Tools (Click to toggle self-rule permission):
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {ALL_HARNESS_TOOL_NAMES.map((toolName) => {
                          const allowed = inspectedNode.charter.allowedTools.includes(toolName);
                          return (
                            <button
                              key={toolName}
                              type="button"
                              onClick={() => {
                                const nextTools = allowed
                                  ? inspectedNode.charter.allowedTools.filter((t) => t !== toolName)
                                  : [...inspectedNode.charter.allowedTools, toolName];
                                handleUpdateCharterField(inspectedNode, {
                                  allowedTools: nextTools,
                                });
                              }}
                              className={`px-1.5 py-0.5 rounded-sm text-[9px] border cursor-pointer ${
                                allowed
                                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                                  : 'bg-charcoal border-white/10 text-slate-500 line-through'
                              }`}
                            >
                              {toolName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Triumvirate of Internal Organs: Proposer, Checker, Verifier (Organs only, never tree nodes) */}
                  <div className="p-2 bg-void border border-gold/30 rounded-sm space-y-1.5 text-[10px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] uppercase text-gold font-bold">
                        Internal Triumvirate of Organs (Models = Swappable Organ Settings • Never Tree Nodes)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { key: 'proposer', label: '1. Proposer Organ' },
                          { key: 'checker', label: '2. Checker Organ' },
                          { key: 'verifier', label: '3. Verifier Organ' },
                        ] as { key: keyof HolonOrgans; label: string }[]
                      ).map((org) => (
                        <div
                          key={org.key}
                          className="p-1.5 bg-charcoal border border-white/10 rounded-sm"
                        >
                          <label className="block text-[9px] text-gold font-bold mb-1">
                            {org.label}
                          </label>
                          <select
                            value={inspectedNode.organs[org.key]}
                            onChange={(e) =>
                              handleSwapOrganModel(
                                inspectedNode,
                                org.key,
                                e.target.value as SupportedModelId
                              )
                            }
                            className="w-full px-1.5 py-1 bg-void border border-white/15 rounded-sm text-[9px] text-parchment"
                          >
                            <option value="gemini-3.1-flash-lite">
                              gemini-3.1-flash-lite
                            </option>
                            <option value="gemini-3.1-pro-preview">
                              gemini-3.1-pro-preview
                            </option>
                            {deepseekAvailable && (
                              <>
                                <option value="deepseek-ai/deepseek-v3.2-maas">
                                  deepseek-v3.2-maas
                                </option>
                                <option value="deepseek-ai/deepseek-r1-0528-maas">
                                  deepseek-r1-0528-maas
                                </option>
                              </>
                            )}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* =====================================================================
          5 LLM RETRIEVAL AGENT CARDS (Gemini, ChatGPT, Claude, Grok, DeepSeek)
         ===================================================================== */}
      <div className="bg-charcoal/75 border border-gold/25 rounded-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-gold">
              Retrieval Holon • Multi-LLM Archive Harvesters • Deduplicated A.D.A.M.S BRAIN Ingestion
            </span>
            <h3 className="text-sm font-display uppercase tracking-wider text-parchment">
              5 LLM Retrieval Agents (Gemini • ChatGPT • Claude • Grok • DeepSeek)
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Upload `.zip` / `.json` exports or pick from Google Drive → parses conversations into Entities, Components, Invariants & Timeline Events.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {retrievalAgents.map((card) => {
            const isImporting = importingProviderId === card.id;
            return (
              <div
                key={card.id}
                className={`p-3.5 bg-void/90 border rounded-sm flex flex-col justify-between gap-3 ${card.accentClass}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-display uppercase tracking-wider text-parchment">
                      {card.providerLabel}
                    </span>
                    <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-charcoal border border-white/10 rounded-sm text-gold">
                      {isImporting ? 'IMPORTING...' : `${card.conversationCount} convs`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="text-[9px] font-mono px-1.5 py-0.5 bg-sky-950/50 border border-sky-400/30 text-sky-300 rounded-sm">
                      Holon: Retrieval
                    </span>
                    <span
                      className="text-[9px] font-mono px-1.5 py-0.5 bg-charcoal border border-white/10 text-slate-400 rounded-sm"
                      title="Internal LLM organs (not members): proposer ⇄ checker ⇄ verifier"
                    >
                      Organs: P⇄C⇄V
                    </span>
                  </div>
                  <p className="text-[10px] font-mono text-slate-400 mt-1 leading-relaxed">
                    {card.description}
                  </p>

                  <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1 text-[10px] font-mono">
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="text-slate-500">Conversations:</span>
                      <span className="text-gold font-bold">
                        {card.conversationCount.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="text-slate-500">Last Import:</span>
                      <span className="text-slate-300">
                        {card.lastImportAt
                          ? new Date(card.lastImportAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Never'}
                      </span>
                    </div>
                    {(card.entitiesExtracted > 0 ||
                      card.componentsExtracted > 0 ||
                      card.invariantsExtracted > 0) && (
                      <div className="text-[9px] text-emerald-300/90 pt-0.5">
                        +{card.entitiesExtracted} ent • +{card.componentsExtracted} comp • +
                        {card.invariantsExtracted} inv • +{card.timelineEventsExtracted} timeline
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <input
                    type="file"
                    accept=".zip,.json,.md,.txt,.html,.csv"
                    multiple
                    ref={(el) => {
                      fileInputRefs.current[card.id] = el;
                    }}
                    onChange={(e) => {
                      handleRetrievalUploadFiles(card.id, e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRefs.current[card.id]?.click()}
                    disabled={isImporting}
                    className="w-full px-2.5 py-1.5 bg-gold/15 hover:bg-gold/25 border border-gold/40 text-gold rounded-sm text-[10px] font-mono uppercase tracking-wider cursor-pointer disabled:opacity-50"
                  >
                    {isImporting ? 'Parsing Export...' : '⬆ Upload ZIP / JSON'}
                  </button>
                  <button
                    onClick={() => handleRetrievalDrivePick(card.id)}
                    disabled={isImporting}
                    className="w-full px-2.5 py-1.5 bg-charcoal hover:bg-white/10 border border-white/15 text-slate-300 rounded-sm text-[10px] font-mono uppercase tracking-wider cursor-pointer disabled:opacity-50"
                  >
                    ☁ Pick from Drive
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          LIVE HIVE ACTIVITY FEED & PINNED STARTER STATUS BANNER
         ===================================================================== */}
      {(hiveActive || hiveActivity.length > 0) && (
        <div className="bg-charcoal/85 border border-emerald-500/40 rounded-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-display uppercase tracking-wider text-emerald-300">
                🐝 Live Hive Activity Feed
              </span>
              <span className="px-2 py-0.5 text-[10px] font-mono bg-void border border-gold/40 text-gold rounded-sm">
                {hiveBackendLabel}
              </span>
              <span className="px-2 py-0.5 text-[10px] font-mono bg-void border border-white/15 text-slate-300 rounded-sm">
                Concurrency: {activeHiveTasks.length} / 3 Agents Running
              </span>
              {!isPinnedTowerStarterResolved(archive) ? (
                <span className="px-2 py-0.5 text-[10px] font-mono bg-amber-950/70 border border-amber-400/50 text-amber-200 rounded-sm">
                  📌 Gate Active: Finishing Pinned {TOWER_ULTIMATE_PRIME_ENTITY_ID} ({TOWER_ULTIMATE_PRIME_RUN_ID}) 3-of-3-Floors First
                </span>
              ) : (
                <span className="px-2 py-0.5 text-[10px] font-mono bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 rounded-sm">
                  ✓ Pinned Starter Resolved — Fresh Ready Queue Open
                </span>
              )}
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              {hiveActivity.length} events logged
            </span>
          </div>

          {activeHiveTasks.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {activeHiveTasks.map((task) => (
                <div
                  key={task.workItemId}
                  className="p-2.5 bg-emerald-950/30 border border-emerald-500/40 rounded-sm text-xs font-mono flex items-center justify-between gap-2"
                >
                  <div className="truncate">
                    <span className="text-gold font-bold">{task.agentName}</span>
                    <span className="text-slate-400"> → </span>
                    <span className="text-parchment">{task.workItemTitle}</span>
                  </div>
                  <span className="text-[9px] uppercase px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 rounded-sm shrink-0 animate-pulse">
                    RUNNING
                  </span>
                </div>
              ))}
            </div>
          )}

          <div
            ref={hiveActivityScrollRef}
            className="max-h-44 overflow-y-auto space-y-1.5 pr-1 text-[11px] font-mono"
          >
            {hiveActivityPagination.visibleItems.map((evt) => (
              <div
                key={evt.id}
                className="px-3 py-1.5 bg-void/90 border border-white/10 rounded-sm flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`px-1.5 py-0.5 text-[9px] uppercase font-bold rounded-sm ${
                      evt.stage === 'DONE'
                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40'
                        : evt.stage === 'RESUMED'
                        ? 'bg-amber-950/80 text-gold border border-gold/50'
                        : evt.stage === 'APPROVALS'
                        ? 'bg-amber-950/80 text-amber-300 border border-amber-500/40'
                        : evt.stage === 'BLOCKED'
                        ? 'bg-red-950/80 text-red-300 border border-red-500/40'
                        : 'bg-sky-950/80 text-sky-300 border border-sky-500/40'
                    }`}
                  >
                    {evt.stage}
                  </span>
                  <span className="text-gold font-semibold">{evt.agentName}:</span>
                  <span className="text-slate-200">{evt.message}</span>
                </div>
                <span className="text-[10px] text-slate-500">
                  {new Date(evt.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
            {hiveActivityPagination.hasMore && (
              <div
                ref={hiveActivityPagination.sentinelRef}
                className="py-1.5 flex justify-center"
              >
                <button
                  type="button"
                  onClick={hiveActivityPagination.loadMore}
                  className="px-2.5 py-1 bg-void border border-white/15 hover:border-emerald-400/50 text-[10px] text-slate-300 rounded-sm cursor-pointer"
                >
                  Load older events ({hiveActivityPagination.remainingCount} remaining)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 1: ROSTER & LIVE HARNESS TRACE
         ===================================================================== */}
      {subTab === 'roster' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left 7 Cols: Editable Agent Roster Cards */}
          <div className="xl:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-charcoal/60 border border-white/10 p-3.5 rounded-sm">
              <div>
                <h3 className="text-sm font-display uppercase tracking-wider text-parchment">
                  Thinking Agent Roster ({rosterPagination.visibleItems.length}/{filteredAgents.length})
                </h3>
                <p className="text-[11px] font-mono text-slate-400">
                  Stored in Firestore `users/&#123;uid&#125;/agents`. Click any card to select it for the harness loop or edit its model & autonomy.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={agentSearch}
                  onChange={(e) => setAgentSearch(e.target.value)}
                  placeholder="Filter agents..."
                  className="px-2.5 py-1.5 bg-void border border-white/15 rounded-sm text-[11px] font-mono text-parchment focus:outline-none focus:border-gold w-40 sm:w-48"
                />
                <button
                  onClick={() => setShowAddAgent(!showAddAgent)}
                  className="px-3 py-1.5 bg-gold/15 border border-gold/40 text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer shrink-0"
                >
                  + Add Bot / Agent
                </button>
              </div>
            </div>

            {showAddAgent && (
              <form
                onSubmit={handleCreateAgent}
                className="bg-charcoal border border-gold/40 p-4 rounded-sm grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    Agent Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newAgentName}
                    onChange={(e) => setNewAgentName(e.target.value)}
                    placeholder="e.g. Quantum Verifier"
                    className="w-full px-2.5 py-1.5 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    Thinking Role
                  </label>
                  <select
                    value={newAgentRole}
                    onChange={(e) => setNewAgentRole(e.target.value as ThinkingRole)}
                    className="w-full px-2.5 py-1.5 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment"
                  >
                    {THINKING_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-gold/20 border border-gold text-gold text-xs font-mono uppercase rounded-sm cursor-pointer"
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddAgent(false)}
                    className="px-3 py-1.5 bg-void border border-white/10 text-slate-400 text-xs font-mono uppercase rounded-sm cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div
              ref={rosterScrollRef}
              className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[720px] overflow-y-auto pr-1"
            >
              {rosterPagination.visibleItems.map((agent) => {
                const isSelected = selectedAgentId === agent.id;
                const isEditing = editingAgentId === agent.id;
                const agentHolonIdentity = resolveHolonIdentityForAgent(
                  holonNodes,
                  agent.id
                );
                const agentTierInfo = getSeverityTierDetails(
                  agentHolonIdentity.severityTier
                );

                return (
                  <div
                    key={agent.id}
                    onClick={() => setSelectedAgentId(agent.id)}
                    className={`p-4 rounded-sm border transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-gold/10 border-gold shadow-[0_0_20px_rgba(212,175,55,0.12)]'
                        : 'bg-charcoal/70 border-white/10 hover:border-gold/30'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-display text-parchment flex flex-wrap items-center gap-1.5">
                            <span>{agent.name}</span>
                            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-gold/15 border border-gold/40 text-gold rounded-sm">
                              {agent.role}
                            </span>
                            <span
                              className={`text-[9px] font-mono px-1.5 py-0.5 rounded-sm border ${agentTierInfo.badgeClass}`}
                              title={agentTierInfo.ruleSummary}
                            >
                              {agentTierInfo.tier}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedHolonId(agentHolonIdentity.holonId);
                              }}
                              className="text-[9px] font-mono px-1.5 py-0.5 rounded-sm border bg-charcoal border-gold/30 text-gold hover:bg-gold/15 cursor-pointer"
                              title="Click to inspect Two-Face Holon/Halon Panel, Charter & Organs"
                            >
                              ↑ {agentHolonIdentity.parentNode?.name || agentHolonIdentity.parentId || 'Root'}
                            </button>
                          </div>
                          <p className="text-[11px] font-mono text-slate-400 mt-1">
                            {agent.description || ROLE_DESCRIPTIONS[agent.role]}
                          </p>
                        </div>
                        <span
                          className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded-sm border shrink-0 ${
                            agent.status === 'RUNNING'
                              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300 animate-pulse'
                              : agent.status === 'BLOCKED'
                              ? 'bg-red-950/60 border-red-500/50 text-red-300'
                              : 'bg-void border-white/10 text-slate-400'
                          }`}
                        >
                          {agent.status}
                        </span>
                      </div>

                      {/* Skills */}
                      <div className="flex flex-wrap gap-1 mt-2.5">
                        {agent.skills.map((skill, idx) => (
                          <span
                            key={idx}
                            className="text-[9px] font-mono px-1.5 py-0.5 bg-void border border-white/10 text-slate-300 rounded-sm"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>

                      {/* Inline Editable Configuration */}
                      {isEditing ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-3 pt-3 border-t border-white/10 space-y-2 text-[11px] font-mono"
                        >
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[9px] uppercase text-slate-400">
                                Name
                              </label>
                              <input
                                type="text"
                                value={agent.name}
                                onChange={(e) =>
                                  handleUpdateAgent({ ...agent, name: e.target.value })
                                }
                                className="w-full px-2 py-1 bg-void border border-white/15 rounded-sm text-parchment"
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] uppercase text-slate-400">
                                Role
                              </label>
                              <select
                                value={agent.role}
                                onChange={(e) =>
                                  handleUpdateAgent({
                                    ...agent,
                                    role: e.target.value as ThinkingRole,
                                  })
                                }
                                className="w-full px-2 py-1 bg-void border border-white/15 rounded-sm text-parchment"
                              >
                                {THINKING_ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[9px] uppercase text-slate-400">
                                Provider + Model
                              </label>
                              <select
                                value={agent.model}
                                onChange={(e) => {
                                  const nextModel = e.target.value as SupportedModelId;
                                  const nextProvider: AIProviderId = nextModel.startsWith(
                                    'deepseek-ai/'
                                  )
                                    ? 'vertex-deepseek'
                                    : modelStatus?.vertexGeminiLive
                                    ? 'vertex-gemini'
                                    : 'gemini-api';
                                  handleUpdateAgent({
                                    ...agent,
                                    model: nextModel,
                                    provider: nextProvider,
                                  });
                                }}
                                className="w-full px-2 py-1 bg-void border border-white/15 rounded-sm text-parchment"
                              >
                                <option value="gemini-3.1-flash-lite">
                                  gemini-3.1-flash-lite (Vertex global • Default)
                                </option>
                                <option value="gemini-3.1-pro-preview">
                                  gemini-3.1-pro-preview (Vertex global)
                                </option>
                                {deepseekAvailable && (
                                  <>
                                    <option value="deepseek-ai/deepseek-v3.2-maas">
                                      DeepSeek v3.2 MaaS (Vertex global)
                                    </option>
                                    <option value="deepseek-ai/deepseek-r1-0528-maas">
                                      DeepSeek R1 0528 MaaS (Vertex us-central1)
                                    </option>
                                  </>
                                )}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[9px] uppercase text-slate-400">
                                Autonomy
                              </label>
                              <select
                                value={agent.autonomy}
                                onChange={(e) =>
                                  handleUpdateAgent({
                                    ...agent,
                                    autonomy: e.target.value as AgentAutonomy,
                                  })
                                }
                                className="w-full px-2 py-1 bg-void border border-white/15 rounded-sm text-parchment"
                              >
                                <option value="manual">manual</option>
                                <option value="suggest">suggest</option>
                                <option value="auto">auto</option>
                              </select>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <label className="flex items-center gap-1.5 cursor-pointer text-gold">
                              <input
                                type="checkbox"
                                checked={agent.thinking}
                                onChange={(e) =>
                                  handleUpdateAgent({
                                    ...agent,
                                    thinking: e.target.checked,
                                  })
                                }
                              />
                              <span>Thinking Mode ON (includeThoughts / reasoning_content)</span>
                            </label>
                            <button
                              onClick={() => setEditingAgentId(null)}
                              className="px-2 py-0.5 bg-gold/20 border border-gold text-gold text-[10px] uppercase rounded-sm cursor-pointer"
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 pt-2.5 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                          <div className="text-slate-300">
                            <span className="text-gold">{agent.model}</span>
                            <span className="text-slate-500">
                              {' '}
                              • {agent.thinking ? '🧠 Thinking ON' : 'Thinking OFF'} •{' '}
                              {agent.autonomy}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-400">
                              {(agent.tokensToday || 0).toLocaleString()} tok today
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingAgentId(agent.id);
                              }}
                              className="px-2 py-0.5 bg-void border border-white/15 text-slate-300 hover:border-gold/40 hover:text-gold rounded-sm uppercase cursor-pointer"
                            >
                              Configure
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {agent.currentClaimTitle && (
                      <div className="mt-2 px-2 py-1 bg-sky-950/30 border border-sky-500/30 rounded-sm text-[10px] font-mono text-sky-300 truncate">
                        Active Claim: {agent.currentClaimTitle}
                      </div>
                    )}
                  </div>
                );
              })}
              {rosterPagination.hasMore && (
                <div
                  ref={rosterPagination.sentinelRef}
                  className="md:col-span-2 py-3 flex justify-center"
                >
                  <button
                    type="button"
                    onClick={rosterPagination.loadMore}
                    className="px-3.5 py-1.5 bg-void border border-gold/35 hover:border-gold text-[11px] font-mono uppercase tracking-wider text-gold rounded-sm cursor-pointer"
                  >
                    Load more agents ({rosterPagination.remainingCount} remaining)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right 5 Cols: Harness Controls + Live Plan -> Act -> Check -> Write Step Trace */}
          <div className="xl:col-span-5 flex flex-col gap-4">
            {/* Harness Runner Box */}
            <div className="bg-charcoal border border-gold/40 rounded-sm p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-gold">
                    Minimal "pi" Harness Loop
                  </span>
                  <h4 className="text-base font-display uppercase text-parchment">
                    PLAN → ACT → CHECK (Auditor) → WRITE
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleRunOnce()}
                    disabled={isRunningNow || killSwitchActive}
                    className="px-4 py-2 bg-gold/20 border border-gold text-gold hover:bg-gold/30 rounded-sm text-xs font-mono uppercase tracking-widest font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isRunningNow ? 'Running Harness...' : '▶ Run Once'}
                  </button>

                  <button
                    onClick={() => setAutoRunEnabled(!autoRunEnabled)}
                    disabled={killSwitchActive}
                    className={`px-3 py-2 rounded-sm text-xs font-mono uppercase tracking-widest border cursor-pointer ${
                      autoRunEnabled
                        ? 'bg-emerald-900/40 border-emerald-400 text-emerald-300'
                        : 'bg-void border-white/15 text-slate-400 hover:text-parchment'
                    }`}
                  >
                    {autoRunEnabled ? '⟳ Auto-Run: ON' : 'Auto-Run: OFF'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                <div>
                  <label className="block text-[9px] uppercase text-slate-400 mb-1">
                    Selected Agent
                  </label>
                  <select
                    value={selectedAgentId}
                    onChange={(e) => setSelectedAgentId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-void border border-white/15 rounded-sm text-parchment"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[9px] uppercase text-slate-400 mb-1">
                    Target Work Item (or Auto-Pick Top Ready)
                  </label>
                  <select
                    value={selectedWorkItemId}
                    onChange={(e) => setSelectedWorkItemId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-void border border-white/15 rounded-sm text-parchment"
                  >
                    <option value="">
                      Auto-pick highest priority matching agent skills
                    </option>
                    {readyWorkItems.map((w) => (
                      <option key={w.id} value={w.id}>
                        [P:{w.priority.toFixed(0)}] {w.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Live Step Trace Viewer */}
            <div className="bg-charcoal/80 border border-white/10 rounded-sm p-4 flex-1 flex flex-col min-h-[480px]">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-gold">
                    Append-Only Hash-Chained Step Ledger
                  </span>
                  {activeRun ? (
                    <div className="text-xs font-mono text-parchment mt-0.5">
                      {activeRun.agentName} ({activeRun.role}) →{' '}
                      <span className="text-gold">{activeRun.workItemTitle}</span>
                    </div>
                  ) : (
                    <div className="text-xs font-mono text-slate-500 mt-0.5">
                      Click "Run Once" to execute a PLAN → ACT → CHECK → WRITE run.
                    </div>
                  )}
                </div>
                {activeRun && (
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-sm border ${
                      activeRun.state === 'DONE'
                        ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                        : activeRun.state === 'RUNNING'
                        ? 'bg-sky-950/60 border-sky-500/50 text-sky-300 animate-pulse'
                        : activeRun.state === 'APPROVAL_REQUIRED'
                        ? 'bg-amber-950/60 border-amber-500/50 text-amber-300'
                        : 'bg-red-950/60 border-red-500/50 text-red-300'
                    }`}
                  >
                    {activeRun.state} • {activeRun.totalSteps} steps •{' '}
                    {activeRun.totalTokens} tok
                  </span>
                )}
              </div>

              {activeRun && (
                <div className="mb-3 p-2.5 bg-void/80 border border-gold/20 rounded-sm text-[11px] font-mono space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[9px] uppercase tracking-widest text-gold">
                      Holon Identity & Cross-Section Audit:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="px-1.5 py-0.5 bg-charcoal border border-white/10 text-parchment rounded-sm">
                        holon_id: {activeRun.holon_id || activeRun.agentId}
                      </span>
                      <span className="px-1.5 py-0.5 bg-charcoal border border-white/10 text-slate-300 rounded-sm">
                        parent_id: {activeRun.parent_id || 'holon-workers'}
                      </span>
                      {activeRun.severityTier && (
                        <span
                          className={`px-1.5 py-0.5 rounded-sm border ${
                            getSeverityTierDetails(activeRun.severityTier).badgeClass
                          }`}
                        >
                          {activeRun.severityTier}
                        </span>
                      )}
                      {activeRun.auditorHolonName && (
                        <span className="px-1.5 py-0.5 bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 rounded-sm">
                          Cross-Auditor: {activeRun.auditorHolonName} ({activeRun.auditorSectionId})
                        </span>
                      )}
                    </div>
                  </div>
                  {activeRun.successConditions.length > 0 && (
                    <>
                      <div className="text-[9px] uppercase tracking-widest text-gold pt-1">
                        Run Success Conditions:
                      </div>
                      <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                        {activeRun.successConditions.map((cond, i) => (
                          <li key={i}>{cond}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}

              <div
                ref={stepTraceScrollRef}
                className="space-y-3 overflow-y-auto max-h-[520px] pr-1"
              >
                {runEventsPagination.visibleItems.map((evt) => (
                  <div
                    key={evt.id}
                    className="p-3 bg-void/90 border border-white/10 rounded-sm space-y-2 text-xs font-mono"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 text-[9px] uppercase font-bold rounded-sm border ${
                            evt.phase === 'PLAN'
                              ? 'bg-sky-950/60 border-sky-500/40 text-sky-300'
                            : evt.phase === 'ACT'
                              ? 'bg-gold/15 border-gold/40 text-gold'
                            : evt.phase === 'CHECK'
                              ? 'bg-purple-950/60 border-purple-500/40 text-purple-300'
                              : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                          }`}
                        >
                          Step {evt.step} • {evt.phase}
                        </span>
                        <span className="text-parchment">{evt.role}</span>
                        <span className="text-[10px] text-slate-500">
                          ({evt.model})
                        </span>
                      </div>
                      <span className="text-[9px] text-slate-500">
                        #{evt.eventHash.slice(0, 8)} (prev:{evt.prevHash.slice(0, 6)})
                      </span>
                    </div>

                    {/* Tool Call & Arguments */}
                    {evt.tool && (
                      <div className="px-2 py-1 bg-charcoal border border-white/10 rounded-sm text-[11px] text-gold">
                        🔧 Tool: <span className="font-bold">{evt.tool}</span>
                        {evt.args && evt.tool !== 'run_python' && (
                          <span className="text-slate-400 ml-1">
                            ({JSON.stringify(evt.args).slice(0, 120)})
                          </span>
                        )}
                      </div>
                    )}

                    {/* Python Code Execution Block (run_python / Gemini built-in codeExecution) */}
                    {(evt.codeExecution || (evt.tool === 'run_python' && evt.args?.code)) && (
                      <div className="bg-[#090d16] border border-emerald-500/30 rounded-sm p-2.5 space-y-2 text-[11px] font-mono">
                        <div className="flex items-center justify-between">
                          <span className="text-[9px] uppercase tracking-widest text-emerald-300 font-bold">
                            🐍 Python Code Execution (Gemini Built-In Sandbox)
                          </span>
                          <span className="text-[9px] uppercase px-1.5 py-0.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 rounded-sm">
                            {evt.codeExecution?.outcome || 'OUTCOME_OK'}
                          </span>
                        </div>
                        <div>
                          <div className="text-[9px] uppercase text-slate-400 mb-1">
                            Code (`run_python`):
                          </div>
                          <pre className="p-2 bg-void border border-white/10 rounded-sm text-amber-200 overflow-x-auto whitespace-pre-wrap">
                            <code>{evt.codeExecution?.code || String(evt.args?.code || '')}</code>
                          </pre>
                        </div>
                        {evt.codeExecution?.output !== undefined && (
                          <div>
                            <div className="text-[9px] uppercase text-slate-400 mb-1">
                              Execution Output (stdout / stderr):
                            </div>
                            <pre className="p-2 bg-black/70 border border-emerald-500/20 rounded-sm text-emerald-200 overflow-x-auto whitespace-pre-wrap">
                              {evt.codeExecution.output || '(No output)'}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Collapsible Thinking / Reasoning Content */}
                    {evt.thoughtSummary && (
                      <details className="bg-[#0b0f19] border border-sky-500/20 rounded-sm px-2.5 py-1.5">
                        <summary className="text-[10px] uppercase tracking-widest text-sky-300 cursor-pointer">
                          🧠 Collapsible Thinking Summary (Click to expand)
                        </summary>
                        <p className="mt-1.5 text-[11px] text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {evt.thoughtSummary}
                        </p>
                      </details>
                    )}

                    {/* Result Summary */}
                    <p className="text-slate-200 leading-relaxed">
                      {evt.resultSummary}
                    </p>

                    {/* Retroactive Accountability Receipt */}
                    {evt.receipt && (
                      <div className="px-2.5 py-1.5 bg-charcoal/90 border border-gold/20 rounded-sm text-[10px] font-mono flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-gold font-bold uppercase">
                            🧾 Receipt:
                          </span>
                          <span className="text-slate-300">
                            {evt.receipt.charterClauseUsed}
                          </span>
                          <span className="text-emerald-300">
                            ${evt.receipt.costUsd.toFixed(5)} ({evt.receipt.tokens} tok)
                          </span>
                        </div>
                        <span className="text-slate-400 text-[9px]">
                          {evt.receipt.spotChecked
                            ? `✓ Audited by ${evt.receipt.auditedByHolonName || evt.receipt.auditedByHolonId} (${evt.receipt.auditedBySectionId})`
                            : `Spot-check tier ${evt.receipt.severityTier}`}
                        </span>
                      </div>
                    )}

                    {/* Green or Red Auditor Verdict Chips */}
                    {evt.verdicts && evt.verdicts.length > 0 && (
                      <div className="space-y-1.5 pt-1.5 border-t border-white/10">
                        {evt.verdicts.map((v, idx) => (
                          <div
                            key={idx}
                            className={`p-2 rounded-sm border text-[11px] ${
                              v.accepted
                                ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                                : 'bg-red-950/40 border-red-500/50 text-red-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">
                                {v.accepted ? '✓ ACCEPTED:' : '✗ REJECTED:'}{' '}
                                {v.condition}
                              </span>
                              <span className="text-[9px] uppercase px-1.5 py-0.5 bg-black/40 rounded-sm">
                                {v.invariantCheck}
                              </span>
                            </div>
                            <p className="text-[10px] opacity-85 mt-0.5">
                              {v.reason}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {runEventsPagination.hasMore && (
                  <div
                    ref={runEventsPagination.sentinelRef}
                    className="py-2 flex justify-center"
                  >
                    <button
                      type="button"
                      onClick={runEventsPagination.loadMore}
                      className="px-3 py-1 bg-void border border-gold/30 text-[10px] font-mono uppercase text-gold rounded-sm cursor-pointer"
                    >
                      Load more step events ({runEventsPagination.remainingCount} remaining)
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'api-scout' && (
        <ApiKeyScoutPanel
          archive={archive}
          onUpdateArchive={onUpdateArchive}
          onOpenVault={onOpenVault}
        />
      )}

      {/* =====================================================================
          SUB-TAB 2: SCAFFOLDS / PLAYBOOKS (Tower, CLERIC, GATEKEEPER, Hive)
         ===================================================================== */}
      {subTab === 'scaffolds' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-charcoal/70 border border-white/10 rounded-sm p-4 space-y-4">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-gold">
                Owner Scaffolds & Role Playbooks
              </span>
              <p className="text-xs font-mono text-slate-400 mt-1">
                Playbooks tagged to a role are automatically injected into that role's system prompt during agent harness runs.
              </p>
            </div>

            <div className="space-y-2">
              {playbooksPagination.visibleItems.map((pb) => (
                <button
                  key={pb.id}
                  onClick={() => setSelectedPlaybookId(pb.id)}
                  className={`w-full text-left p-3 rounded-sm border transition-all cursor-pointer ${
                    selectedPlaybook?.id === pb.id
                      ? 'bg-gold/15 border-gold text-parchment'
                      : 'bg-void/70 border-white/10 text-slate-300 hover:border-gold/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-display uppercase">
                      {pb.name}
                    </span>
                    <span className="text-[9px] font-mono text-slate-400">
                      {pb.markdown.trim()
                        ? `${pb.markdown.length} chars`
                        : 'Empty scaffold'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {pb.roles.map((r) => (
                      <span
                        key={r}
                        className="text-[9px] font-mono px-1.5 py-0.5 bg-charcoal border border-gold/30 text-gold rounded-sm"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
              {playbooksPagination.hasMore && (
                <div ref={playbooksPagination.sentinelRef} className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={playbooksPagination.loadMore}
                    className="px-3 py-1 bg-void border border-gold/30 text-[10px] font-mono uppercase text-gold rounded-sm cursor-pointer"
                  >
                    Load more playbooks ({playbooksPagination.remainingCount} remaining)
                  </button>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-white/10 flex gap-2">
              <input
                type="text"
                value={newPlaybookName}
                onChange={(e) => setNewPlaybookName(e.target.value)}
                placeholder="New playbook name..."
                className="flex-1 px-2.5 py-1.5 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment"
              />
              <button
                onClick={handleCreatePlaybook}
                className="px-3 py-1.5 bg-gold/20 border border-gold text-gold text-xs font-mono uppercase rounded-sm cursor-pointer"
              >
                + Add
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 bg-charcoal/70 border border-white/10 rounded-sm p-5 space-y-4">
            {selectedPlaybook && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                  <div>
                    <h3 className="text-lg font-display uppercase text-parchment">
                      {selectedPlaybook.name}
                    </h3>
                    <span className="text-[10px] font-mono text-slate-400">
                      Last updated: {selectedPlaybook.updatedAt}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleImportPlaybookFromDrive}
                      disabled={isImportingDrivePlaybook}
                      className="px-3 py-1.5 bg-sky-950/50 border border-sky-500/40 text-sky-300 hover:bg-sky-900/60 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
                    >
                      {isImportingDrivePlaybook
                        ? 'Importing from Drive...'
                        : '☁ Import Markdown from Google Drive'}
                    </button>
                  </div>
                </div>

                {/* Role Tags Selector */}
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-gold mb-2">
                    Tagged Thinking Roles (Injects this playbook into selected roles' system prompts):
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {THINKING_ROLES.map((role) => {
                      const active = selectedPlaybook.roles.includes(role);
                      return (
                        <button
                          key={role}
                          onClick={() => {
                            const nextRoles = active
                              ? selectedPlaybook.roles.filter((r) => r !== role)
                              : [...selectedPlaybook.roles, role];
                            handleUpdatePlaybook({
                              ...selectedPlaybook,
                              roles: nextRoles,
                              updatedAt: new Date().toISOString().slice(0, 10),
                            });
                          }}
                          className={`px-3 py-1 rounded-sm text-xs font-mono uppercase border cursor-pointer ${
                            active
                              ? 'bg-gold/20 border-gold text-gold'
                              : 'bg-void border-white/10 text-slate-400'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {role}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Markdown Editor */}
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-2">
                    Playbook Markdown Content
                  </label>
                  <textarea
                    rows={14}
                    value={selectedPlaybook.markdown}
                    onChange={(e) =>
                      handleUpdatePlaybook({
                        ...selectedPlaybook,
                        markdown: e.target.value,
                        updatedAt: new Date().toISOString().slice(0, 10),
                      })
                    }
                    placeholder={`Paste or import your "${selectedPlaybook.name}" scaffold document here. Everything written here is added to the system prompt of: ${selectedPlaybook.roles.join(', ')}`}
                    className="w-full p-3 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment focus:outline-none focus:border-gold leading-relaxed"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 3: APPROVALS INBOX
         ===================================================================== */}
      {subTab === 'approvals' && (
        <div className="bg-charcoal/70 border border-white/10 rounded-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                Safety Gate & External Action Inbox
              </span>
              <h3 className="text-lg font-display uppercase text-parchment">
                Agent Approvals Inbox
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-400">
              No tool may send, publish, spend, or delete. Approve only marks the item approved; nothing goes out automatically.
            </span>
          </div>

          {/* Staged Google Workspace Mutations (Calendar & Sheets Write Proposals) */}
          <div className="pt-2 space-y-3 border-b border-white/10 pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-cyan-300">
                  Workspace OAuth Action Queue
                </span>
                <h4 className="text-sm font-display uppercase text-parchment">
                  Staged Google Calendar &amp; Sheets Writes ({workspaceMutations.length})
                </h4>
              </div>
              {!googleToken && (
                <button
                  type="button"
                  onClick={() => googleSignIn()}
                  className="px-3 py-1.5 rounded-sm bg-gold/15 border border-gold/40 text-gold hover:bg-gold/25 text-[10px] font-mono uppercase tracking-widest cursor-pointer"
                >
                  Connect Google Workspace Token
                </button>
              )}
            </div>

            {mutationStatusMsg && (
              <div className="p-2.5 bg-void border border-cyan-400/40 text-xs font-mono text-cyan-200 rounded-sm flex items-center justify-between">
                <span>{mutationStatusMsg}</span>
                <button
                  type="button"
                  onClick={() => setMutationStatusMsg(null)}
                  className="text-[10px] uppercase text-slate-400 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {workspaceMutations.length === 0 ? (
              <p className="text-xs font-mono text-slate-400">
                No agent-proposed Google Calendar events or Sheets appends staged yet. When an agent invokes `workspace_tool` with `propose_calendar_event` or `propose_sheet_append`, its payload appears here for explicit confirmation.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {workspaceMutations.map((prop) => (
                  <div
                    key={prop.id}
                    className="p-3.5 bg-void border border-white/15 rounded-sm space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono font-bold text-parchment">
                          {prop.actionLabel || (prop.service === 'calendar'
                            ? 'Create Google Calendar Event'
                            : 'Append Google Sheets Rows')}
                        </span>
                        <div className="text-[10px] font-mono text-gold mt-0.5">
                          {prop.proposedByAgentName || 'Agent'} • {new Date(prop.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-sm border ${
                          prop.status === 'EXECUTED'
                            ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                            : prop.status === 'CANCELLED'
                            ? 'bg-red-950/60 border-red-500/40 text-red-300'
                            : 'bg-cyan-950/60 border-cyan-500/40 text-cyan-300'
                        }`}
                      >
                        {prop.status}
                      </span>
                    </div>

                    <p className="text-xs font-mono text-slate-300">{prop.summary}</p>
                    <pre className="p-2 bg-charcoal/80 border border-white/10 rounded-sm text-[10px] font-mono text-slate-300 overflow-x-auto max-h-28">
                      {JSON.stringify(prop.payload, null, 2)}
                    </pre>
                    {prop.resultSummary && (
                      <div className="text-[10px] font-mono text-emerald-300">
                        Result: {prop.resultSummary}
                      </div>
                    )}

                    {prop.status === 'PENDING_CONFIRMATION' && (
                      <div className="flex items-center gap-2 pt-1.5 border-t border-white/10">
                        <button
                          type="button"
                          disabled={mutationBusyId === prop.id}
                          onClick={() => setConfirmingMutation(prop)}
                          className="px-3 py-1.5 bg-emerald-900/40 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/60 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer disabled:opacity-50"
                        >
                          {mutationBusyId === prop.id
                            ? 'Executing...'
                            : 'Review & Execute Write'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelMutation(prop.id)}
                          className="px-3 py-1.5 bg-red-900/40 border border-red-500/50 text-red-300 hover:bg-red-900/60 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {approvals.length === 0 ? (
            <p className="text-xs font-mono text-slate-400 py-8 text-center">
              No approval requests in the inbox. When an agent calls `request_approval(action, details)`, a card appears here.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {approvalsPagination.visibleItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 bg-void border border-white/15 rounded-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono font-bold text-parchment">
                          {item.action}
                        </span>
                        <div className="text-[10px] font-mono text-gold mt-0.5">
                          Requested by {item.agentName} •{' '}
                          {new Date(item.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-sm border ${
                          item.status === 'APPROVED'
                            ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                            : item.status === 'REJECTED'
                            ? 'bg-red-950/60 border-red-500/40 text-red-300'
                            : 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <p className="text-xs font-mono text-slate-300 whitespace-pre-wrap">
                      {item.details}
                    </p>

                    {item.status === 'PENDING' && (
                      <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                        <button
                          onClick={() => handleResolveApproval(item, 'APPROVED')}
                          className="px-3 py-1.5 bg-emerald-900/40 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/60 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
                        >
                          ✓ Approve (Mark Approved Only)
                        </button>
                        <button
                          onClick={() => handleResolveApproval(item, 'REJECTED')}
                          className="px-3 py-1.5 bg-red-900/40 border border-red-500/50 text-red-300 hover:bg-red-900/60 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
                        >
                          ✗ Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {approvalsPagination.hasMore && (
                <div ref={approvalsPagination.sentinelRef} className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={approvalsPagination.loadMore}
                    className="px-4 py-1.5 bg-void border border-gold/30 hover:border-gold text-[11px] font-mono uppercase tracking-widest text-gold rounded-sm cursor-pointer"
                  >
                    Load more approvals ({approvalsPagination.remainingCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Explicit Confirmation Modal for Agent-Staged Google Workspace Writes */}
      {confirmingMutation && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-charcoal border border-cyan-400/50 rounded-sm max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h4 className="text-sm font-display uppercase tracking-wider text-parchment">
                Confirm Google Workspace Write
              </h4>
              <button
                type="button"
                onClick={() => setConfirmingMutation(null)}
                className="text-xs font-mono text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-xs font-mono text-slate-300">
              {confirmingMutation.summary}
            </p>
            <pre className="p-3 bg-void border border-white/10 rounded-sm text-[11px] font-mono text-cyan-200 overflow-x-auto max-h-56">
              {JSON.stringify(confirmingMutation.payload, null, 2)}
            </pre>
            <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setConfirmingMutation(null)}
                className="px-3.5 py-1.5 bg-void border border-white/15 text-slate-300 rounded-sm text-xs font-mono uppercase cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutationBusyId === confirmingMutation.id}
                onClick={() => handleConfirmExecuteMutation(confirmingMutation)}
                className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-sm text-xs font-mono uppercase font-bold cursor-pointer disabled:opacity-50"
              >
                Confirm &amp; Execute API Write
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 4: RUN HISTORY & CHECKPOINTS
         ===================================================================== */}
      {subTab === 'history' && (
        <div className="bg-charcoal/70 border border-white/10 rounded-sm p-5 space-y-4">
          <div className="pb-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-gold">
                Firestore `users/&#123;uid&#125;/runs/&#123;runId&#125;/events`
              </span>
              <h3 className="text-lg font-display uppercase text-parchment">
                Run History & Checkpoints ({runsPagination.visibleItems.length}/{filteredRuns.length})
              </h3>
            </div>
            <input
              type="text"
              value={runHistorySearch}
              onChange={(e) => setRunHistorySearch(e.target.value)}
              placeholder="Filter runs by agent, task, or state..."
              className="px-3 py-1.5 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment focus:outline-none focus:border-gold w-full sm:w-64"
            />
          </div>

          {filteredRuns.length === 0 ? (
            <p className="text-xs font-mono text-slate-400 py-8 text-center">
              {runs.length === 0 ? 'No agent runs recorded yet.' : 'No agent runs match that filter.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {runsPagination.visibleItems.map((r) => (
                <div
                  key={r.id}
                  onClick={() => {
                    setActiveRun(r);
                    setSubTab('roster');
                  }}
                  className="p-3.5 bg-void border border-white/10 hover:border-gold/40 rounded-sm flex flex-wrap items-center justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-mono font-bold text-parchment">
                      {r.agentName} ({r.role}) →{' '}
                      <span className="text-gold">{r.workItemTitle}</span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      Run ID: {r.id} • Model: {r.model} • holon_id: {r.holon_id || r.agentId} • parent_id: {r.parent_id || 'holon-workers'}
                      {r.auditorHolonName ? ` • Cross-Auditor: ${r.auditorHolonName} (${r.auditorSectionId})` : ''} • Started:{' '}
                      {new Date(r.startedAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono">
                    {r.severityTier && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] rounded-sm border ${
                          getSeverityTierDetails(r.severityTier).badgeClass
                        }`}
                      >
                        {r.severityTier}
                      </span>
                    )}
                    <span className="text-slate-400">
                      {r.totalSteps} steps • {r.totalTokens} tokens
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] uppercase rounded-sm border ${
                        r.state === 'DONE'
                          ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                          : r.state === 'BLOCKED' || r.state === 'FAILED'
                          ? 'bg-red-950/60 border-red-500/40 text-red-300'
                          : 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                      }`}
                    >
                      {r.state}
                    </span>
                  </div>
                </div>
              ))}
              {runsPagination.hasMore && (
                <div ref={runsPagination.sentinelRef} className="pt-3 flex justify-center">
                  <button
                    type="button"
                    onClick={runsPagination.loadMore}
                    className="px-4 py-2 bg-void border border-gold/30 hover:border-gold text-xs font-mono uppercase tracking-widest text-gold rounded-sm cursor-pointer"
                  >
                    Load more runs ({runsPagination.remainingCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
