import React, { useState, useMemo } from 'react';
import type {
  Archive,
  BrainEntity,
  SandboxVerificationReport,
  WorkItem,
  WorkQueueColumnStatus,
  WorkClaimLogEntry,
  ThinkingAgent,
} from '../types';
import {
  computeWorkItemScores,
  rescoreWorkItemsWithAI,
  buildAdamicSecondBrainV1Json,
  resolveHolonIdentityForAgent,
  getSeverityTierDetails,
  computeHolonSeverityTier,
  getActiveChildrenOfHolon,
} from '../services/agentHarnessService';
import { executeWorkClaimTransaction } from '../services/firebaseService';
import {
  applyModernTaskCompletionToArchive,
  executeModernTaskCompletion,
} from '../services/karmaAgentService';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import {
  LiveSpeculativeRaceCard,
  TaskCompletionProofPanel,
} from './ModernTaskCompletionHUD';

interface WorkQueueViewProps {
  archive: Archive;
  userId?: string | null;
  onUpdateArchive: (archive: Archive) => void;
  onInspectEntity: (entity: BrainEntity) => void;
  onNavigateAgents: (selectedWorkItemId?: string) => void;
  onOpenPlainJsonApi?: () => void;
}

const KANBAN_COLUMNS: WorkQueueColumnStatus[] = [
  'Ready',
  'Claimed',
  'In progress',
  'Needs approval',
  'Done',
];

export const WorkQueueView: React.FC<WorkQueueViewProps> = ({
  archive,
  userId,
  onUpdateArchive,
  onInspectEntity,
  onNavigateAgents,
  onOpenPlainJsonApi,
}) => {
  const [displayMode, setDisplayMode] = useState<'table' | 'kanban'>('table');
  const [selectedAgentForClaim, setSelectedAgentForClaim] = useState<string>(
    archive.agents?.[0]?.id || 'agent-orchestrator'
  );
  const [isRescoring, setIsRescoring] = useState(false);
  const [rescoreThought, setRescoreThought] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [filterText, setFilterText] = useState('');
  const [showNewWorkModal, setShowNewWorkModal] = useState(false);
  const [newWorkTitle, setNewWorkTitle] = useState('');
  const [newWorkEntityId, setNewWorkEntityId] = useState(
    archive.entities?.[0]?.id || ''
  );
  const [newWorkNextAction, setNewWorkNextAction] = useState('');
  const { liveSpeculativeRaces } = useAdamRiftSession();
  const [executingWorkId, setExecutingWorkId] = useState<string | null>(null);
  const [batchSolving, setBatchSolving] = useState(false);
  const [expandedProofWorkId, setExpandedProofWorkId] = useState<string | null>(null);
  const [modernError, setModernError] = useState<string | null>(null);
  const [activeRaceRunId, setActiveRaceRunId] = useState<string | null>(null);
  const [enableBestOf3, setEnableBestOf3] = useState(true);
  const [wiringWorkId, setWiringWorkId] = useState<string | null>(null);
  const [autoChainBanner, setAutoChainBanner] = useState<string | null>(null);

  const holonNodes = archive.holonNodes || [];

  const getWorkItemHolonMeta = (item: WorkItem) => {
    if (
      item.holonId === 'holon-workers' ||
      (item.suggestedAgent || '').toLowerCase() === 'workers'
    ) {
      const explicitTier = getSeverityTierDetails(item.severityTier || 'S1');
      return {
        holonId: 'holon-workers',
        parentId: item.parentHolonId || 'holon-workers',
        parentName: 'Workers',
        tierInfo: explicitTier,
      };
    }

    const matchedAgent =
      (archive.agents || []).find(
        (a) =>
          a.id === item.claimedByAgentId ||
          a.name.toLowerCase() === (item.suggestedAgent || '').toLowerCase()
      ) || (archive.agents || [])[0];
    if (holonNodes.length > 0 && matchedAgent) {
      const resolved = resolveHolonIdentityForAgent(holonNodes, matchedAgent.id);
      const tierInfo = getSeverityTierDetails(
        item.severityTier || resolved.severityTier
      );
      return {
        holonId: item.holonId || resolved.holonId,
        parentId: item.parentHolonId ?? resolved.parentId ?? 'holon-workers',
        parentName: resolved.parentNode?.name || resolved.parentId || 'Workers',
        tierInfo,
      };
    }
    const fallbackTier = getSeverityTierDetails(item.severityTier || 'S1');
    return {
      holonId: item.holonId || matchedAgent?.id || 'agent-orchestrator',
      parentId: item.parentHolonId || 'holon-workers',
      parentName: 'Workers',
      tierInfo: fallbackTier,
    };
  };

  const workItems = useMemo(() => {
    const list = [...(archive.workItems || [])];
    list.sort((a, b) => {
      if (a.pinnedToTop && !b.pinnedToTop) return -1;
      if (!a.pinnedToTop && b.pinnedToTop) return 1;
      return b.priority - a.priority;
    });
    if (!filterText.trim()) return list;
    const q = filterText.toLowerCase();
    return list.filter(
      (w) =>
        w.title.toLowerCase().includes(q) ||
        w.entityName.toLowerCase().includes(q) ||
        w.nextAction.toLowerCase().includes(q) ||
        w.suggestedAgent.toLowerCase().includes(q)
    );
  }, [archive.workItems, filterText]);

  const agents = archive.agents || [];
  const claimLog = archive.claimLog || [];

  const handleRescoreAI = async () => {
    setIsRescoring(true);
    setRescoreThought(null);
    try {
      const { updatedArchive, thoughtSummary } = await rescoreWorkItemsWithAI(
        archive
      );
      onUpdateArchive(updatedArchive);
      if (thoughtSummary) {
        setRescoreThought(thoughtSummary);
      }
    } catch (err: any) {
      console.error('Failed to re-score work items:', err);
    } finally {
      setIsRescoring(false);
    }
  };

  const wouldCreateCycle = (
    items: WorkItem[],
    targetId: string,
    candidateDepId: string
  ): boolean => {
    if (targetId === candidateDepId) return true;
    const byId = new Map(items.map((w) => [w.id, w]));
    const visited = new Set<string>();
    const stack = [candidateDepId];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (cur === targetId) return true;
      if (visited.has(cur)) continue;
      visited.add(cur);
      const node = byId.get(cur);
      for (const dep of node?.dagDependsOn || []) {
        stack.push(dep);
      }
    }
    return false;
  };

  const getUnmetDeps = (item: WorkItem, allItems: WorkItem[]): WorkItem[] => {
    const deps = item.dagDependsOn || [];
    if (deps.length === 0) return [];
    const byId = new Map(allItems.map((w) => [w.id, w]));
    return deps
      .map((id) => byId.get(id))
      .filter((dep): dep is WorkItem => Boolean(dep) && dep.status !== 'Done');
  };

  const handleToggleDependency = (targetItem: WorkItem, depId: string) => {
    const all = archive.workItems || [];
    const existing = targetItem.dagDependsOn || [];
    const removing = existing.includes(depId);
    if (!removing && wouldCreateCycle(all, targetItem.id, depId)) {
      setModernError('Blocked dependency link: adding that prerequisite would create a cycle.');
      return;
    }
    const nextDeps = removing
      ? existing.filter((id) => id !== depId)
      : [...existing, depId];
    const nextWorkItems = all.map((w) =>
      w.id === targetItem.id
        ? {
            ...w,
            dagDependsOn: nextDeps,
            updatedAt: new Date().toISOString(),
          }
        : w
    );
    onUpdateArchive({ ...archive, workItems: nextWorkItems });
  };

  const handleToggleAutoChain = (targetItem: WorkItem) => {
    const nextWorkItems = (archive.workItems || []).map((w) =>
      w.id === targetItem.id
        ? {
            ...w,
            autoTriggerDownstream: w.autoTriggerDownstream === false ? true : false,
            updatedAt: new Date().toISOString(),
          }
        : w
    );
    onUpdateArchive({ ...archive, workItems: nextWorkItems });
  };

  const handleSaveProofSandboxReport = (
    workItemId: string,
    report: SandboxVerificationReport
  ) => {
    const nextWorkItems = (archive.workItems || []).map((w) =>
      w.id === workItemId && w.completionProof
        ? {
            ...w,
            completionProof: {
              ...w.completionProof,
              sandboxVerification: report,
            },
          }
        : w
    );
    onUpdateArchive({ ...archive, workItems: nextWorkItems });
  };

  const handleModernComplete = async (
    item: WorkItem,
    baseArchiveOverride?: Archive,
    chainDepth = 0
  ) => {
    if (!baseArchiveOverride && (executingWorkId || batchSolving)) return;
    const sourceArchive = baseArchiveOverride || archive;
    const unmet = getUnmetDeps(item, sourceArchive.workItems || []);
    if (unmet.length > 0) {
      setModernError(
        `Waiting on ${unmet.length} upstream prerequisite(s): ${unmet.map((u) => u.title).join(', ')}`
      );
      return;
    }

    const runId = `taskproof-${Date.now().toString(36)}-${item.id.slice(-4)}`;
    setExecutingWorkId(item.id);
    setActiveRaceRunId(runId);
    setModernError(null);
    if (chainDepth === 0) setAutoChainBanner(null);

    try {
      const linkedEntity =
        (sourceArchive.entities || []).find((e) => e.id === item.entityId) || null;
      const proof = await executeModernTaskCompletion({
        workItem: item,
        entity: linkedEntity,
        archive: sourceArchive,
        preferPaidTier: true,
        enableBestOf3TieBreaker: enableBestOf3,
        runId,
      });
      const updated = applyModernTaskCompletionToArchive(
        sourceArchive,
        item.id,
        proof,
        item.suggestedAgent
      );
      onUpdateArchive(updated);
      setExpandedProofWorkId(item.id);

      // Auto-trigger any downstream chained tasks whose dependencies are now 100% Done
      if (
        chainDepth < 2 &&
        proof.intermediaryVerdict?.decision === 'APPROVE_INSTANTIATE'
      ) {
        const updatedItems = updated.workItems || [];
        const newlyReady = updatedItems.find(
          (w) =>
            w.id !== item.id &&
            w.status !== 'Done' &&
            !w.blocked &&
            w.autoTriggerDownstream !== false &&
            (w.dagDependsOn || []).includes(item.id) &&
            getUnmetDeps(w, updatedItems).length === 0
        );
        if (newlyReady) {
          setAutoChainBanner(
            `Upstream "${item.title}" verified — auto-triggering chained downstream task "${newlyReady.title}"...`
          );
          await handleModernComplete(newlyReady, updated, chainDepth + 1);
          return;
        }
      }
    } catch (err: any) {
      setModernError(err?.message || 'Frontier speculative completion failed.');
    } finally {
      setExecutingWorkId(null);
    }
  };

  const handleBatchCompleteTopReady = async () => {
    if (executingWorkId || batchSolving) return;
    const allItems = archive.workItems || [];
    const candidates = workItems
      .filter(
        (w) =>
          w.status !== 'Done' &&
          !w.blocked &&
          getUnmetDeps(w, allItems).length === 0
      )
      .slice(0, 2);
    if (candidates.length === 0) {
      setModernError('No unblocked, dependency-ready tasks available to run.');
      return;
    }

    setBatchSolving(true);
    setModernError(null);
    setAutoChainBanner(null);
    try {
      const proofs = await Promise.all(
        candidates.map(async (item, idx) => {
          const linkedEntity =
            (archive.entities || []).find((e) => e.id === item.entityId) || null;
          const runId = `batch-${Date.now().toString(36)}-${idx}-${item.id.slice(-4)}`;
          if (idx === 0) setActiveRaceRunId(runId);
          const proof = await executeModernTaskCompletion({
            workItem: item,
            entity: linkedEntity,
            archive,
            preferPaidTier: true,
            enableBestOf3TieBreaker: enableBestOf3,
            runId,
          });
          return { item, proof };
        })
      );

      let runningArchive = archive;
      for (const { item, proof } of proofs) {
        runningArchive = applyModernTaskCompletionToArchive(
          runningArchive,
          item.id,
          proof,
          item.suggestedAgent
        );
      }
      onUpdateArchive(runningArchive);
      if (proofs[0]?.item.id) {
        setExpandedProofWorkId(proofs[0].item.id);
      }
    } catch (err: any) {
      setModernError(err?.message || 'Batch speculative completion failed.');
    } finally {
      setBatchSolving(false);
    }
  };

  const handleClaimAction = async (
    item: WorkItem,
    action: 'CLAIM' | 'RELEASE' | 'COMPLETE',
    overrideAgent?: ThinkingAgent
  ) => {
    const agent =
      overrideAgent ||
      agents.find((a) => a.id === selectedAgentForClaim) ||
      agents.find(
        (a) => a.name.toLowerCase() === item.suggestedAgent.toLowerCase()
      ) ||
      agents[0];

    const agentId = agent?.id || 'manual-owner';
    const agentName = agent?.name || 'Owner';

    const txResult = await executeWorkClaimTransaction({
      userId,
      workItemId: item.id,
      agentId,
      agentName,
      action,
    });

    const newLogEntry: WorkClaimLogEntry = {
      id: `claim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      workItemId: item.id,
      workItemTitle: item.title,
      agentId,
      agentName,
      action: txResult.status,
      timestamp: txResult.claimedAt,
      expiresAt: action === 'CLAIM' ? txResult.expiresAt : undefined,
    };

    const nextWorkItems = (archive.workItems || []).map((w) => {
      if (w.id !== item.id) return w;
      const isClaimed = action === 'CLAIM';
      const completionPct = action === 'COMPLETE' ? 100 : w.completionPct;
      const { moneyScore, priority } = computeWorkItemScores({
        marketFit: w.marketFit,
        readiness: w.readiness,
        effort: w.effort,
        leverage: w.leverage,
        completionPct,
        recency: w.recency,
        blocked: w.blocked,
        claimed: isClaimed,
      });

      const nextStatus: WorkQueueColumnStatus =
        action === 'CLAIM'
          ? 'Claimed'
          : action === 'COMPLETE'
          ? 'Done'
          : 'Ready';

      return {
        ...w,
        status: nextStatus,
        taskState:
          action === 'COMPLETE'
            ? ('DONE' as const)
            : action === 'CLAIM'
            ? ('RUNNING' as const)
            : ('PENDING' as const),
        completionPct,
        moneyScore,
        priority,
        claimedByAgentId: isClaimed ? agentId : null,
        claimedByAgentName: isClaimed ? agentName : null,
        claimedAt: isClaimed ? txResult.claimedAt : null,
        claimExpiresAt: isClaimed ? txResult.expiresAt : null,
        updatedAt: txResult.claimedAt,
      };
    });

    const nextAgents = (archive.agents || []).map((a) => {
      if (a.id !== agentId) return a;
      if (action === 'CLAIM') {
        return {
          ...a,
          currentClaimId: item.id,
          currentClaimTitle: item.title,
        };
      }
      if (a.currentClaimId === item.id) {
        return {
          ...a,
          currentClaimId: null,
          currentClaimTitle: null,
          status: 'IDLE' as const,
        };
      }
      return a;
    });

    onUpdateArchive({
      ...archive,
      workItems: nextWorkItems,
      agents: nextAgents,
      claimLog: [newLogEntry, ...(archive.claimLog || [])].slice(0, 500),
    });
  };

  const handleToggleBlocked = (item: WorkItem) => {
    const nextBlocked = !item.blocked;
    const nextWorkItems = (archive.workItems || []).map((w) => {
      if (w.id !== item.id) return w;
      const { moneyScore, priority } = computeWorkItemScores({
        marketFit: w.marketFit,
        readiness: w.readiness,
        effort: w.effort,
        leverage: w.leverage,
        completionPct: w.completionPct,
        recency: w.recency,
        blocked: nextBlocked,
        claimed: Boolean(w.claimedByAgentId),
      });
      return {
        ...w,
        blocked: nextBlocked,
        blockedReason: nextBlocked ? w.blockedReason || 'Flagged blocked by user' : undefined,
        taskState: nextBlocked ? ('BLOCKED' as const) : ('PENDING' as const),
        moneyScore,
        priority,
        updatedAt: new Date().toISOString(),
      };
    });

    onUpdateArchive({
      ...archive,
      workItems: nextWorkItems,
    });
  };

  const handleCompletionChange = (item: WorkItem, pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    const nextWorkItems = (archive.workItems || []).map((w) => {
      if (w.id !== item.id) return w;
      const { moneyScore, priority } = computeWorkItemScores({
        marketFit: w.marketFit,
        readiness: w.readiness,
        effort: w.effort,
        leverage: w.leverage,
        completionPct: clamped,
        recency: w.recency,
        blocked: w.blocked,
        claimed: Boolean(w.claimedByAgentId),
      });
      return {
        ...w,
        completionPct: clamped,
        status: clamped >= 100 ? ('Done' as const) : w.status,
        taskState: clamped >= 100 ? ('DONE' as const) : w.taskState,
        moneyScore,
        priority,
        updatedAt: new Date().toISOString(),
      };
    });

    onUpdateArchive({
      ...archive,
      workItems: nextWorkItems,
    });
  };

  const handleCopyJson = async () => {
    const payload = buildAdamicSecondBrainV1Json(archive);
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopyFeedback('Copied adamic-second-brain/v1 JSON!');
    setTimeout(() => setCopyFeedback(null), 2500);
  };

  const handleDownloadSecondBrainJson = () => {
    const payload = buildAdamicSecondBrainV1Json(archive);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'second-brain.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateWorkItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkTitle.trim()) return;
    const ent = (archive.entities || []).find((x) => x.id === newWorkEntityId);
    const { moneyScore, priority } = computeWorkItemScores({
      marketFit: 0.75,
      readiness: 0.7,
      effort: 3,
      leverage: 0.75,
      completionPct: 10,
      recency: 95,
      blocked: false,
      claimed: false,
    });

    const newItem: WorkItem = {
      id: `work-manual-${Date.now()}`,
      title: newWorkTitle.trim(),
      entityId: ent?.id || '',
      entityName: ent?.name || 'General A.D.A.M.S BRAIN',
      nextAction: newWorkNextAction.trim() || newWorkTitle.trim(),
      completionPct: 10,
      marketFit: 0.75,
      readiness: 0.7,
      effort: 3,
      leverage: 0.75,
      recency: 95,
      moneyScore,
      priority,
      suggestedAgent: 'Tower Orchestrator',
      holonId: 'agent-orchestrator',
      parentHolonId: 'holon-workers',
      blocked: false,
      status: 'Ready',
      taskState: 'PENDING',
      updatedAt: new Date().toISOString(),
    };

    onUpdateArchive({
      ...archive,
      workItems: [newItem, ...(archive.workItems || [])],
    });
    setNewWorkTitle('');
    setNewWorkNextAction('');
    setShowNewWorkModal(false);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Strip: Agent Cards along the top */}
      <div className="bg-charcoal/70 border border-white/10 rounded-sm p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-gold">
              Active Agent Roster • Claim & Dispatch Strip
            </span>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              Select an agent to claim work items (4-hour Firestore transactional lock) or dispatch directly into the Thinking Harness.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase text-slate-400">
              Active Claimer:
            </span>
            <select
              value={selectedAgentForClaim}
              onChange={(e) => setSelectedAgentForClaim(e.target.value)}
              className="bg-void border border-gold/40 rounded-sm px-2.5 py-1.5 text-xs font-mono text-gold focus:outline-none"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 max-h-56 overflow-y-auto pr-1">
          {agents.map((agent) => {
            const isSelected = selectedAgentForClaim === agent.id;
            const agentHolon =
              holonNodes.length > 0
                ? resolveHolonIdentityForAgent(holonNodes, agent.id)
                : null;
            const tierBadge = getSeverityTierDetails(
              agentHolon?.severityTier || 'S1'
            );
            return (
              <div
                key={agent.id}
                onClick={() => setSelectedAgentForClaim(agent.id)}
                className={`p-3 rounded-sm border transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-gold/15 border-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                    : 'bg-void/70 border-white/10 hover:border-gold/30'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-display text-parchment truncate">
                      {agent.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.5 rounded-sm border ${tierBadge.badgeClass}`}
                        title={tierBadge.ruleSummary}
                      >
                        {tierBadge.tier}
                      </span>
                      <span
                        className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-sm border ${
                          agent.status === 'RUNNING'
                            ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                            : agent.status === 'BLOCKED'
                            ? 'bg-red-950/60 border-red-500/50 text-red-300'
                            : 'bg-white/5 border-white/10 text-slate-400'
                        }`}
                      >
                        {agent.status}
                      </span>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono text-gold/80 mt-0.5 flex items-center justify-between gap-1">
                    <span className="truncate">
                      {agent.role} • {agent.model.replace('deepseek-ai/', '')}
                    </span>
                    <span className="text-[9px] text-slate-500 shrink-0">
                      ↑ {agentHolon?.parentId || 'holon-workers'}
                    </span>
                  </div>
                </div>

                <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between text-[10px] font-mono">
                  <span className="text-slate-400 truncate max-w-[130px]">
                    {agent.currentClaimTitle
                      ? `🔒 ${agent.currentClaimTitle}`
                      : 'No active claim'}
                  </span>
                  <span className="text-slate-500 shrink-0">
                    {(agent.tokensToday || 0).toLocaleString()} tok
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Controls & Formula Bar */}
      <div className="bg-charcoal/80 border border-gold/25 rounded-sm p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono uppercase tracking-widest text-gold font-semibold">
              Prioritized Work Queue
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 bg-void border border-white/10 text-slate-400 rounded-sm">
              money = 40·marketFit + 25·readiness + 20·(1/effort) + 15·leverage
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 bg-void border border-white/10 text-slate-400 rounded-sm">
              priority = 0.35·money + 0.30·nearDone + 0.20·leverage + 0.15·recency (-40 blocked, -100 claimed)
            </span>
          </div>
          {rescoreThought && (
            <details className="text-[11px] font-mono text-emerald-300/90 bg-emerald-950/20 border border-emerald-500/30 rounded-sm px-3 py-1.5 mt-2">
              <summary className="cursor-pointer uppercase tracking-widest text-[10px]">
                AI Re-Score Thought Summary (Click to expand)
              </summary>
              <p className="mt-1.5 whitespace-pre-wrap text-slate-300">
                {rescoreThought}
              </p>
            </details>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter queue..."
            className="px-3 py-1.5 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment focus:outline-none focus:border-gold"
          />

          <button
            onClick={handleRescoreAI}
            disabled={isRescoring}
            className="px-3 py-1.5 bg-gold/20 border border-gold text-gold hover:bg-gold/30 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer disabled:opacity-50"
          >
            {isRescoring ? 'AI Re-Scoring...' : '⚡ Re-score (AI)'}
          </button>

          <button
            type="button"
            onClick={() => setEnableBestOf3((v) => !v)}
            title="Automatically summon Paid-Tier Branch C arbiter whenever Branch A & Branch B consensus drops below 75%"
            className={`px-3 py-1.5 rounded-sm text-[10px] font-mono uppercase tracking-widest border cursor-pointer ${
              enableBestOf3
                ? 'bg-amber-950/60 border-amber-400/60 text-amber-200'
                : 'bg-void border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            Best-of-3 &lt;75%: {enableBestOf3 ? 'ON' : 'OFF'}
          </button>

          <button
            onClick={handleBatchCompleteTopReady}
            disabled={
              batchSolving ||
              Boolean(executingWorkId) ||
              workItems.every((w) => w.status === 'Done' || w.blocked)
            }
            className="px-3 py-1.5 bg-sky-500/20 border border-sky-400/60 text-sky-200 hover:bg-sky-500/30 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer disabled:opacity-50"
          >
            {batchSolving ? 'Speculative Solving Top 2...' : '⚡ AI Complete Top 2'}
          </button>

          <button
            onClick={() => setShowNewWorkModal(!showNewWorkModal)}
            className="px-3 py-1.5 bg-void border border-white/20 text-parchment hover:border-gold/50 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
          >
            + Add Work Item
          </button>

          <div className="flex items-center border border-white/15 rounded-sm overflow-hidden">
            <button
              onClick={() => setDisplayMode('table')}
              className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest cursor-pointer ${
                displayMode === 'table'
                  ? 'bg-gold/20 text-gold'
                  : 'bg-void text-slate-400 hover:text-parchment'
              }`}
            >
              Table
            </button>
            <button
              onClick={() => setDisplayMode('kanban')}
              className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest cursor-pointer ${
                displayMode === 'kanban'
                  ? 'bg-gold/20 text-gold'
                  : 'bg-void text-slate-400 hover:text-parchment'
              }`}
            >
              Kanban
            </button>
          </div>

          <button
            onClick={handleCopyJson}
            className="px-3 py-1.5 bg-void border border-white/15 text-slate-300 hover:border-gold/40 hover:text-gold rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
          >
            {copyFeedback || 'Copy JSON'}
          </button>

          <button
            onClick={handleDownloadSecondBrainJson}
            className="px-3 py-1.5 bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/50 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
          >
            Download second-brain.json
          </button>

          <a
            href="?view=api"
            onClick={(e) => {
              if (onOpenPlainJsonApi) {
                e.preventDefault();
                onOpenPlainJsonApi();
              }
            }}
            className="px-3 py-1.5 bg-sky-950/40 border border-sky-500/40 text-sky-300 hover:bg-sky-900/50 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
          >
            ?view=api
          </a>
        </div>
      </div>

      {activeRaceRunId && liveSpeculativeRaces[activeRaceRunId]?.length > 0 && (
        <LiveSpeculativeRaceCard events={liveSpeculativeRaces[activeRaceRunId]} />
      )}

      {autoChainBanner && (
        <div className="p-3 bg-emerald-950/35 border border-emerald-400/50 rounded-sm flex items-center justify-between gap-3 text-xs font-mono text-emerald-200">
          <span>⛓ {autoChainBanner}</span>
          <button
            type="button"
            onClick={() => setAutoChainBanner(null)}
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {(() => {
        const allItems = archive.workItems || [];
        const chainedCount = allItems.filter((w) => (w.dagDependsOn || []).length > 0).length;
        const waitingCount = allItems.filter(
          (w) => w.status !== 'Done' && getUnmetDeps(w, allItems).length > 0
        ).length;
        const readyChainCount = allItems.filter(
          (w) =>
            w.status !== 'Done' &&
            !w.blocked &&
            (w.dagDependsOn || []).length > 0 &&
            getUnmetDeps(w, allItems).length === 0
        ).length;
        return (
          <div className="px-3.5 py-2 bg-void/70 border border-white/10 rounded-sm flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex flex-wrap items-center gap-3 text-slate-300">
              <span className="text-sky-300 uppercase">⛓ Dependency Chains</span>
              <span>{chainedCount} wired</span>
              <span>·</span>
              <span className="text-amber-300">{waitingCount} waiting on upstream</span>
              <span>·</span>
              <span className="text-emerald-300">{readyChainCount} chain-ready</span>
            </div>
            {readyChainCount > 0 && (
              <button
                type="button"
                onClick={handleBatchCompleteTopReady}
                disabled={batchSolving || Boolean(executingWorkId)}
                className="px-2.5 py-1 bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-400/50 text-emerald-200 rounded-sm text-[10px] uppercase cursor-pointer disabled:opacity-50"
              >
                Run Ready Chain
              </button>
            )}
          </div>
        );
      })()}

      {modernError && (
        <div className="p-3 bg-rose-950/40 border border-rose-500/45 rounded-sm flex items-center justify-between gap-3 text-xs font-mono text-rose-200">
          <span>{modernError}</span>
          <button
            type="button"
            onClick={() => setModernError(null)}
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Add Work Item Inline Form */}
      {showNewWorkModal && (
        <form
          onSubmit={handleCreateWorkItem}
          className="bg-charcoal border border-gold/40 rounded-sm p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Work Title
            </label>
            <input
              type="text"
              required
              value={newWorkTitle}
              onChange={(e) => setNewWorkTitle(e.target.value)}
              placeholder="e.g. Formalize FiiX Engine telemetry invariants"
              className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Linked Entity
            </label>
            <select
              value={newWorkEntityId}
              onChange={(e) => setNewWorkEntityId(e.target.value)}
              className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment"
            >
              {(archive.entities || []).map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.name} ({ent.type})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Next Action
            </label>
            <input
              type="text"
              value={newWorkNextAction}
              onChange={(e) => setNewWorkNextAction(e.target.value)}
              placeholder="Concrete engineering or research action..."
              className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="px-4 py-2 bg-gold/20 border border-gold text-gold text-xs font-mono uppercase tracking-widest rounded-sm cursor-pointer"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowNewWorkModal(false)}
              className="px-3 py-2 bg-void border border-white/10 text-slate-400 text-xs font-mono uppercase rounded-sm cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* VIEW MODE 1: PRIORITY TABLE */}
      {displayMode === 'table' && (
        <div className="bg-charcoal/60 border border-white/10 rounded-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-mono uppercase tracking-widest text-slate-400 bg-void/60">
                <th className="py-3 px-3">Priority</th>
                <th className="py-3 px-3">Money</th>
                <th className="py-3 px-3">Work Item & Next Action</th>
                <th className="py-3 px-3">Entity Link</th>
                <th className="py-3 px-3">Completion %</th>
                <th className="py-3 px-3">Suggested Agent</th>
                <th className="py-3 px-3">Status / Claim</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs font-mono">
              {workItems.map((item) => {
                const linkedEntity = (archive.entities || []).find(
                  (e) => e.id === item.entityId
                );
                const isClaimed = Boolean(item.claimedByAgentId);

                return (
                  <React.Fragment key={item.id}>
                  <tr
                    className={`hover:bg-white/[0.02] transition-colors ${
                      item.blocked ? 'bg-red-950/10' : ''
                    }`}
                  >
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 rounded-sm font-bold border ${
                          item.priority >= 60
                            ? 'bg-gold/15 border-gold/50 text-gold'
                            : item.priority >= 30
                            ? 'bg-sky-950/40 border-sky-500/40 text-sky-300'
                            : 'bg-void border-white/10 text-slate-400'
                        }`}
                      >
                        {item.priority.toFixed(1)}
                      </span>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="text-emerald-400 font-semibold">
                        ${item.moneyScore.toFixed(1)}
                      </div>
                      <div className="text-[9px] text-slate-500">
                        MF:{Math.round(item.marketFit * 100)} RD:{Math.round(item.readiness * 100)} EF:{item.effort} LV:{Math.round(item.leverage * 100)}
                      </div>
                    </td>

                    <td className="py-3 px-3 max-w-md">
                      <div className="text-parchment font-semibold flex flex-wrap items-center gap-2">
                        <span>{item.title}</span>
                        {item.pinnedToTop && (
                          <span className="px-1.5 py-0.5 text-[9px] uppercase bg-amber-900/50 border border-gold text-gold rounded-sm">
                            📌 PINNED HIVE TOP
                          </span>
                        )}
                        {item.originRunId && (
                          <span className="px-1.5 py-0.5 text-[9px] font-mono bg-sky-950/50 border border-sky-500/40 text-sky-300 rounded-sm">
                            {item.originRunId}
                          </span>
                        )}
                        {item.completionProof && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedProofWorkId(
                                expandedProofWorkId === item.id ? null : item.id
                              )
                            }
                            className="px-1.5 py-0.5 text-[9px] font-mono bg-emerald-950/60 border border-emerald-400/60 text-emerald-200 hover:bg-emerald-900/60 rounded-sm cursor-pointer tabular-nums"
                          >
                            {expandedProofWorkId === item.id ? 'Hide Proof' : `Proof ${item.completionProof.confidenceScore}%`}
                          </button>
                        )}
                        {item.blocked && (
                          <span className="px-1.5 py-0.5 text-[9px] uppercase bg-red-950/70 border border-red-500/50 text-red-300 rounded-sm">
                            BLOCKED
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        → {item.nextAction}
                      </div>
                      {(() => {
                        const unmetDeps = getUnmetDeps(item, archive.workItems || []);
                        const depCount = (item.dagDependsOn || []).length;
                        if (depCount === 0 && !item.spawnedFromId) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {depCount > 0 && (
                              <span
                                className={`px-1.5 py-0.5 text-[9px] font-mono rounded-sm border ${
                                  unmetDeps.length > 0
                                    ? 'bg-amber-950/50 border-amber-400/45 text-amber-200'
                                    : 'bg-emerald-950/50 border-emerald-400/45 text-emerald-200'
                                }`}
                              >
                                {unmetDeps.length > 0
                                  ? `⛓ Waiting on ${unmetDeps.length}/${depCount} dep(s)`
                                  : `⛓ ${depCount} Deps Ready${item.autoTriggerDownstream !== false ? ' · Auto-Chain' : ''}`}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                      {item.blocked && item.blockedReason && (
                        <div className="text-[10px] text-red-400 mt-1">
                          Reason: {item.blockedReason}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {linkedEntity ? (
                        <button
                          onClick={() => onInspectEntity(linkedEntity)}
                          className="text-gold hover:underline text-left cursor-pointer"
                        >
                          {linkedEntity.name}
                          <span className="block text-[9px] text-slate-500">
                            {linkedEntity.type}
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-500">{item.entityName}</span>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={item.completionPct}
                          onChange={(e) =>
                            handleCompletionChange(
                              item,
                              parseInt(e.target.value, 10)
                            )
                          }
                          className="w-20 accent-[#d4af37] cursor-pointer"
                        />
                        <span className="text-parchment w-9">
                          {item.completionPct}%
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap text-slate-300">
                      {(() => {
                        const holonMeta = getWorkItemHolonMeta(item);
                        return (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span>{item.suggestedAgent}</span>
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded-sm border ${holonMeta.tierInfo.badgeClass}`}
                                title={holonMeta.tierInfo.ruleSummary}
                              >
                                {holonMeta.tierInfo.tier}
                              </span>
                            </div>
                            <div className="text-[9px] text-slate-500">
                              {holonMeta.holonId} ↑ {holonMeta.parentId}
                            </div>
                          </div>
                        );
                      })()}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 text-[10px] uppercase rounded-sm border ${
                          item.status === 'Done'
                            ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                            : item.status === 'Needs approval'
                            ? 'bg-amber-950/50 border-amber-500/40 text-amber-300'
                            : item.status === 'Claimed' || item.status === 'In progress'
                            ? 'bg-sky-950/50 border-sky-500/40 text-sky-300'
                            : 'bg-void border-white/15 text-slate-300'
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.claimedByAgentName && (
                        <div className="text-[9px] text-sky-400 mt-1">
                          By: {item.claimedByAgentName}
                          {item.claimExpiresAt && (
                            <span className="block text-slate-500">
                              Exp: {new Date(item.claimExpiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isClaimed && item.status !== 'Done' && (
                          <button
                            onClick={() => handleClaimAction(item, 'CLAIM')}
                            className="px-2 py-1 bg-gold/15 border border-gold/40 text-gold hover:bg-gold/25 rounded-sm text-[10px] uppercase cursor-pointer"
                          >
                            Claim
                          </button>
                        )}
                        {isClaimed && (
                          <button
                            onClick={() => handleClaimAction(item, 'RELEASE')}
                            className="px-2 py-1 bg-void border border-white/20 text-slate-300 hover:border-amber-400 rounded-sm text-[10px] uppercase cursor-pointer"
                          >
                            Release
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setWiringWorkId(wiringWorkId === item.id ? null : item.id)
                          }
                          className={`px-2 py-1 border rounded-sm text-[10px] uppercase cursor-pointer ${
                            wiringWorkId === item.id || (item.dagDependsOn || []).length > 0
                              ? 'bg-amber-950/40 border-amber-400/50 text-amber-200'
                              : 'bg-void border-white/15 text-slate-400 hover:text-parchment'
                          }`}
                        >
                          ⛓ Deps {(item.dagDependsOn || []).length > 0 ? `(${(item.dagDependsOn || []).length})` : ''}
                        </button>
                        {item.status !== 'Done' && (
                          <button
                            onClick={() => handleModernComplete(item)}
                            disabled={executingWorkId === item.id || batchSolving}
                            className="px-2 py-1 bg-sky-500/20 border border-sky-400/60 text-sky-200 hover:bg-sky-500/30 rounded-sm text-[10px] uppercase cursor-pointer disabled:opacity-50"
                          >
                            {executingWorkId === item.id ? 'Solving...' : '⚡ AI Complete'}
                          </button>
                        )}
                        {item.status !== 'Done' && (
                          <button
                            onClick={() => handleClaimAction(item, 'COMPLETE')}
                            className="px-2 py-1 bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/60 rounded-sm text-[10px] uppercase cursor-pointer"
                          >
                            Complete
                          </button>
                        )}
                        <button
                          onClick={() => handleToggleBlocked(item)}
                          className={`px-2 py-1 border rounded-sm text-[10px] uppercase cursor-pointer ${
                            item.blocked
                              ? 'bg-red-900/40 border-red-500 text-red-200'
                              : 'bg-void border-white/10 text-slate-400 hover:text-red-300'
                          }`}
                        >
                          {item.blocked ? 'Unblock' : 'Block'}
                        </button>
                        <button
                          onClick={() => onNavigateAgents(item.id)}
                          className="px-2 py-1 bg-sky-950/50 border border-sky-500/40 text-sky-300 hover:bg-sky-900/60 rounded-sm text-[10px] uppercase cursor-pointer"
                        >
                          Run Agent →
                        </button>
                      </div>
                    </td>
                  </tr>
                  {wiringWorkId === item.id && (
                    <tr key={`${item.id}-deps`} className="bg-void/75">
                      <td colSpan={8} className="p-3">
                        <div className="p-3 bg-charcoal border border-amber-400/40 rounded-sm space-y-2.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono uppercase text-[11px] text-amber-200">
                              ⛓ Prerequisite Dependency Wiring for &ldquo;{item.title}&rdquo;
                            </span>
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.autoTriggerDownstream !== false}
                                onChange={() => handleToggleAutoChain(item)}
                                className="accent-[#d4af37]"
                              />
                              Auto-trigger when upstream passes Intermediary
                            </label>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {(archive.workItems || [])
                              .filter((cand) => cand.id !== item.id)
                              .slice(0, 14)
                              .map((cand) => {
                                const selected = (item.dagDependsOn || []).includes(cand.id);
                                const cyclic = !selected && wouldCreateCycle(archive.workItems || [], item.id, cand.id);
                                return (
                                  <button
                                    key={cand.id}
                                    type="button"
                                    disabled={cyclic}
                                    onClick={() => handleToggleDependency(item, cand.id)}
                                    title={cyclic ? 'Blocked: would create cycle' : cand.nextAction}
                                    className={`px-2 py-1 rounded-sm border text-[11px] font-mono cursor-pointer disabled:opacity-35 ${
                                      selected
                                        ? 'bg-emerald-950/60 border-emerald-400/60 text-emerald-200'
                                        : 'bg-void border-white/15 text-slate-300 hover:border-amber-400/50'
                                    }`}
                                  >
                                    {selected ? '✓ ' : '+ '}
                                    {cand.title.slice(0, 34)} ({cand.status})
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  {expandedProofWorkId === item.id && item.completionProof && (
                    <tr key={`${item.id}-proof`} className="bg-void/60">
                      <td colSpan={8} className="p-3">
                        <TaskCompletionProofPanel
                          proof={item.completionProof}
                          onSandboxVerified={(report) =>
                            handleSaveProofSandboxReport(item.id, report)
                          }
                          onClose={() => setExpandedProofWorkId(null)}
                        />
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW MODE 2: KANBAN BOARD */}
      {displayMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {KANBAN_COLUMNS.map((col) => {
            const colItems = workItems.filter((w) => w.status === col);
            return (
              <div
                key={col}
                className="bg-charcoal/60 border border-white/10 rounded-sm p-3 flex flex-col min-h-[420px]"
              >
                <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-white/10">
                  <span className="text-xs font-mono uppercase tracking-widest text-gold">
                    {col}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 bg-void border border-white/10 text-slate-400 rounded-sm">
                    {colItems.length}
                  </span>
                </div>

                <div className="space-y-2.5 flex-1 overflow-y-auto">
                  {colItems.map((item) => {
                    const linkedEntity = (archive.entities || []).find(
                      (e) => e.id === item.entityId
                    );
                    return (
                      <div
                        key={item.id}
                        className={`p-3 rounded-sm border bg-void/80 space-y-2 ${
                          item.blocked
                            ? 'border-red-500/50'
                            : 'border-white/10 hover:border-gold/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-mono font-semibold text-parchment leading-snug">
                            {item.title}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {(() => {
                              const holonMeta = getWorkItemHolonMeta(item);
                              return (
                                <span
                                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded-sm border ${holonMeta.tierInfo.badgeClass}`}
                                  title={`${holonMeta.holonId} ↑ ${holonMeta.parentId} • ${holonMeta.tierInfo.ruleSummary}`}
                                >
                                  {holonMeta.tierInfo.tier}
                                </span>
                              );
                            })()}
                            <span className="text-[10px] font-mono text-gold">
                              P:{item.priority.toFixed(0)}
                            </span>
                          </div>
                        </div>

                        <p className="text-[11px] font-mono text-slate-400 line-clamp-2">
                          {item.nextAction}
                        </p>

                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                          <button
                            onClick={() =>
                              linkedEntity && onInspectEntity(linkedEntity)
                            }
                            className="text-gold hover:underline truncate max-w-[120px] cursor-pointer"
                          >
                            {item.entityName}
                          </button>
                          <span className="text-emerald-400">
                            ${item.moneyScore.toFixed(0)} • {item.completionPct}%
                          </span>
                        </div>

                        {item.claimedByAgentName && (
                          <div className="text-[9px] font-mono text-sky-300 bg-sky-950/30 border border-sky-500/30 px-2 py-0.5 rounded-sm">
                            Claimed by {item.claimedByAgentName}
                          </div>
                        )}

                        <div className="pt-2 border-t border-white/5 flex flex-wrap gap-1.5">
                          {!item.claimedByAgentId && item.status !== 'Done' && (
                            <button
                              onClick={() => handleClaimAction(item, 'CLAIM')}
                              className="px-2 py-0.5 text-[9px] font-mono uppercase bg-gold/15 border border-gold/40 text-gold rounded-sm cursor-pointer"
                            >
                              Claim
                            </button>
                          )}
                          {item.claimedByAgentId && (
                            <button
                              onClick={() => handleClaimAction(item, 'RELEASE')}
                              className="px-2 py-0.5 text-[9px] font-mono uppercase bg-void border border-white/20 text-slate-300 rounded-sm cursor-pointer"
                            >
                              Release
                            </button>
                          )}
                          {item.status !== 'Done' && (
                            <button
                              onClick={() => handleModernComplete(item)}
                              disabled={executingWorkId === item.id || batchSolving}
                              className="px-2 py-0.5 text-[9px] font-mono uppercase bg-sky-500/20 border border-sky-400/60 text-sky-200 rounded-sm cursor-pointer disabled:opacity-50"
                            >
                              {executingWorkId === item.id ? 'Solving...' : '⚡ AI Solve'}
                            </button>
                          )}
                          {item.status !== 'Done' && (
                            <button
                              onClick={() => handleClaimAction(item, 'COMPLETE')}
                              className="px-2 py-0.5 text-[9px] font-mono uppercase bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 rounded-sm cursor-pointer"
                            >
                              Done
                            </button>
                          )}
                          {item.completionProof && (
                            <button
                              onClick={() =>
                                setExpandedProofWorkId(
                                  expandedProofWorkId === item.id ? null : item.id
                                )
                              }
                              className="px-2 py-0.5 text-[9px] font-mono uppercase bg-emerald-950/60 border border-emerald-400/50 text-emerald-200 rounded-sm cursor-pointer"
                            >
                              Proof {item.completionProof.confidenceScore}%
                            </button>
                          )}
                          <button
                            onClick={() => onNavigateAgents(item.id)}
                            className="px-2 py-0.5 text-[9px] font-mono uppercase bg-sky-950/50 border border-sky-500/40 text-sky-300 rounded-sm cursor-pointer ml-auto"
                          >
                            Run →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {displayMode === 'kanban' &&
        expandedProofWorkId &&
        workItems.find((w) => w.id === expandedProofWorkId)?.completionProof && (
          <TaskCompletionProofPanel
            proof={
              workItems.find((w) => w.id === expandedProofWorkId)!.completionProof!
            }
            onSandboxVerified={(report) =>
              handleSaveProofSandboxReport(expandedProofWorkId, report)
            }
            onClose={() => setExpandedProofWorkId(null)}
          />
        )}

      {/* Transactional Claim Log (4-Hour Expiry Audit Trail) */}
      <div className="bg-charcoal/50 border border-white/10 rounded-sm p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-gold">
            Firestore Transactional Claim Log (4-Hour Auto-Expiry)
          </span>
          <span className="text-[10px] font-mono text-slate-500">
            {claimLog.length} recorded events
          </span>
        </div>
        {claimLog.length === 0 ? (
          <p className="text-xs font-mono text-slate-500">
            No claims recorded yet. Claiming a work item locks it in Firestore (`users/&#123;uid&#125;/claims/&#123;workItemId&#125;`) for 4 hours.
          </p>
        ) : (
          <div className="max-h-36 overflow-y-auto space-y-1 text-[11px] font-mono">
            {claimLog.slice(0, 20).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-white/5 text-slate-300"
              >
                <div>
                  <span
                    className={`uppercase px-1.5 py-0.5 text-[9px] rounded-sm mr-2 ${
                      entry.action === 'CLAIMED'
                        ? 'bg-sky-950/60 text-sky-300 border border-sky-500/40'
                        : entry.action === 'COMPLETED'
                        ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                        : 'bg-white/5 text-slate-400 border border-white/10'
                    }`}
                  >
                    {entry.action}
                  </span>
                  <span className="text-gold">{entry.agentName}</span>
                  <span className="text-slate-500"> → </span>
                  <span className="text-parchment">{entry.workItemTitle}</span>
                </div>
                <div className="text-[10px] text-slate-500">
                  {new Date(entry.timestamp).toLocaleString()}
                  {entry.expiresAt &&
                    ` (Expires ${new Date(entry.expiresAt).toLocaleTimeString()})`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
