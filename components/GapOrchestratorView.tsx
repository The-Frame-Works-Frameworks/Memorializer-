import React, { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import {
  Play,
  Loader2,
  CheckCircle2,
  RefreshCw,
  MessageSquare,
  FileCode2,
  Sparkles,
  Layers,
  AlertTriangle,
  Copy,
  Check,
  Zap,
  FlaskConical,
  RotateCcw,
  GitBranch,
} from 'lucide-react';
import type {
  Archive,
  BrainEntity,
  CodeEvolutionProposal,
  GapGranularTask,
  GapOrchestrationRun,
  SandboxVerificationReport,
  TaskCompletionProof,
  WorkItem,
} from '../types';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import { runCorpusGapOrchestration } from '../services/gapOrchestratorService';
import { executeModernTaskCompletion } from '../services/karmaAgentService';
import {
  applyCodeEvolutionPatch,
  rollbackCodeEvolutionPatch,
  runSandboxDryRunVerify,
} from '../services/selfControlService';
import { computeWorkItemScores } from '../services/agentHarnessService';
import { DeliverableMonolithModal } from './DeliverableMonolithModal';
import { AutonomousDaemonPanel } from './AutonomousDaemonPanel';
import { SelfContainedApkPanel } from './SelfContainedApkPanel';
import { SkillRosterAndKarmaHub } from './SkillRosterAndKarmaHub';
import {
  LiveSpeculativeRaceCard,
  ModernTaskCompletionHUD,
  SandboxVerificationReportPanel,
  TaskCompletionProofPanel,
} from './ModernTaskCompletionHUD';

interface GapOrchestratorViewProps {
  archive: Archive;
  onUpdateArchive: (updated: Archive) => void;
  onOpenFullDoc?: (
    fileName?: string,
    initialTab?: 'raw' | 'markdown' | 'summary' | 'deliverables'
  ) => void;
  onInspectEntity?: (entity: BrainEntity) => void;
}

export const GapOrchestratorView: React.FC<GapOrchestratorViewProps> = ({
  archive,
  onUpdateArchive,
  onOpenFullDoc,
}) => {
  const {
    dispatchA2uiMessages,
    ensureAudioUnlocked,
    speakResponse,
    activeSentiment,
    daemonState,
    executionTicks,
    executionPaused,
    pauseExecution,
    resumeExecution,
    liveSpeculativeRaces,
  } = useAdamRiftSession();

  const runs = archive.gapOrchestrations || [];
  const [selectedRunId, setSelectedRunId] = useState<string>(runs[0]?.id || '');
  const [focusPrompt, setFocusPrompt] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [solvingTaskId, setSolvingTaskId] = useState<string | null>(null);
  const [solvingRaceRunId, setSolvingRaceRunId] = useState<string | null>(null);
  const [taskProofs, setTaskProofs] = useState<Record<string, TaskCompletionProof>>({});
  const [showDeliverableModal, setShowDeliverableModal] = useState(false);
  const [patchBusy, setPatchBusy] = useState(false);
  const [dryRunBusy, setDryRunBusy] = useState(false);
  const [patchStatus, setPatchStatus] = useState<string | null>(null);
  const [chainQueuedStatus, setChainQueuedStatus] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | 'secondary' | null>(null);

  const activeRun: GapOrchestrationRun | null =
    runs.find((r) => r.id === selectedRunId) || runs[0] || null;

  useEffect(() => {
    if (!selectedRunId && runs[0]?.id) {
      setSelectedRunId(runs[0].id);
    }
  }, [runs, selectedRunId]);

  const handleSpeculativeSolveTask = async (task: GapGranularTask) => {
    if (solvingTaskId) return;
    const raceId = `gapnode-${Date.now().toString(36)}-${task.id.slice(-4)}`;
    setSolvingTaskId(task.id);
    setSolvingRaceRunId(raceId);
    setErrorMsg(null);
    try {
      const proof = await executeModernTaskCompletion({
        workItem: {
          id: task.id,
          title: task.title,
          nextAction: task.objective,
          suggestedAgent: task.assignedAgentName,
        },
        entity: null,
        archive,
        preferPaidTier: true,
        enableBestOf3TieBreaker: true,
        runId: raceId,
      });
      setTaskProofs((prev) => ({ ...prev, [task.id]: proof }));
      setExpandedTaskIds((prev) => ({ ...prev, [task.id]: true }));

      const nextRuns = (archive.gapOrchestrations || []).map((run) => {
        if (!activeRun || run.id !== activeRun.id) return run;
        return {
          ...run,
          granularTasks: run.granularTasks.map((gt) =>
            gt.id === task.id
              ? {
                  ...gt,
                  status: 'COMPLETED' as const,
                  executionStrategy: proof.strategyUsed,
                  qualityScore: proof.confidenceScore,
                  latencyMs: proof.latencyMs,
                  tokensUsed: (gt.tokensUsed || 0) + proof.tokensUsed,
                  candidatesEvaluated: proof.candidatesEvaluated,
                  criticDefectsCaught: proof.criticDefectsCaught,
                  agentOutputSummary: proof.executionSummary,
                  artifactSnippet: proof.deliverableArtifact.slice(0, 1400),
                }
              : gt
          ),
        };
      });

      const existingSkills = archive.synthesizedSkills || [];
      const nextSkills =
        proof.promotedSkill &&
        !existingSkills.some(
          (s) =>
            s.id === proof.promotedSkill!.id ||
            (proof.promotedSkill!.sourceTaskCardId &&
              s.sourceTaskCardId === proof.promotedSkill!.sourceTaskCardId)
        )
          ? [proof.promotedSkill, ...existingSkills].slice(0, 80)
          : existingSkills;

      const existingCards = archive.taskCards || [];
      const nextTaskCards =
        proof.taskCard && !existingCards.some((c) => c.cardId === proof.taskCard!.cardId)
          ? [proof.taskCard, ...existingCards].slice(0, 120)
          : existingCards;

      const existingVerdicts = archive.intermediaryVerdicts || [];
      const nextVerdicts =
        proof.intermediaryVerdict &&
        !existingVerdicts.some((v) => v.verdictId === proof.intermediaryVerdict!.verdictId)
          ? [proof.intermediaryVerdict, ...existingVerdicts].slice(0, 120)
          : existingVerdicts;

      onUpdateArchive({
        ...archive,
        gapOrchestrations: nextRuns,
        synthesizedSkills: nextSkills,
        taskCards: nextTaskCards,
        intermediaryVerdicts: nextVerdicts,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Speculative task proof failed.');
    } finally {
      setSolvingTaskId(null);
    }
  };

  const handleLaunchSwarm = async (overrideFocus?: string) => {
    if (isRunning) return;
    setIsRunning(true);
    setErrorMsg(null);
    setPatchStatus(null);

    try {
      const targetFocus = overrideFocus !== undefined ? overrideFocus : focusPrompt;
      const gapLane = daemonState?.functions.find((f) => f.functionId === 'gap-swarm');
      const result = await runCorpusGapOrchestration({
        archive,
        focusPrompt: targetFocus,
        apexEnabled: gapLane?.apexInstructionsEnabled ?? true,
        autoSpawnEnabled: gapLane?.autoSpawnEnabled ?? true,
        maxParallelWorkers: gapLane?.maxParallelWorkers ?? 6,
      });
      onUpdateArchive(result.archive);
      setSelectedRunId(result.run.id);
      if (result.messages.length > 0) {
        dispatchA2uiMessages(result.messages);
      }
      if (overrideFocus === undefined) {
        setFocusPrompt('');
      }
      ensureAudioUnlocked();
      speakResponse(
        `Delivered ${result.run.deliverable.title} and synthesized ${result.run.emergentVariable.secondarySynthesisTitle}.`,
        activeSentiment
      ).catch(() => {});
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to run autonomous gap swarm.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleApplyPatch = async (run: GapOrchestrationRun) => {
    if (!run.codePatch || patchBusy) return;
    setPatchBusy(true);
    setPatchStatus(null);
    try {
      const proposal: CodeEvolutionProposal = {
        id: `prop-gap-${run.id}`,
        title: run.codePatch.title,
        description: run.codePatch.description,
        targetPath: run.codePatch.targetPath,
        patchMode: run.codePatch.patchMode,
        searchSnippet: run.codePatch.searchSnippet,
        replacementCode: run.codePatch.replacementCode,
        status: 'PENDING_REVIEW',
        createdAt: run.startedAt,
      };
      const applied = await applyCodeEvolutionPatch(proposal);
      const exists = (archive.codeEvolutions || []).some((ev) => ev.id === proposal.id);
      const nextEvolutions = exists
        ? (archive.codeEvolutions || []).map((ev) =>
            ev.id === proposal.id
              ? { ...ev, status: 'APPLIED' as const, appliedAt: new Date().toISOString() }
              : ev
          )
        : [
            { ...proposal, status: 'APPLIED' as const, appliedAt: new Date().toISOString() },
            ...(archive.codeEvolutions || []),
          ];
      onUpdateArchive({ ...archive, codeEvolutions: nextEvolutions });
      setPatchStatus(
        applied.requiresRebuildNotice
          ? `Applied source file "${applied.appliedPath}" (production bundle updates on next build).`
          : `Applied live workspace module "${applied.appliedPath}".`
      );
    } catch (err: any) {
      setPatchStatus(`Patch failed: ${err?.message || 'Error'}`);
    } finally {
      setPatchBusy(false);
    }
  };

  const handleDryRunCodePatch = async (run: GapOrchestrationRun) => {
    if (!run.codePatch || dryRunBusy) return;
    setDryRunBusy(true);
    setPatchStatus(null);
    try {
      const report: SandboxVerificationReport = await runSandboxDryRunVerify({
        targetPath: run.codePatch.targetPath,
        patchMode: run.codePatch.patchMode,
        searchSnippet: run.codePatch.searchSnippet,
        replacementCode: run.codePatch.replacementCode,
        deliverableTitle: run.codePatch.title,
      });
      const nextRuns = (archive.gapOrchestrations || []).map((r) =>
        r.id === run.id ? { ...r, sandboxVerification: report } : r
      );
      onUpdateArchive({ ...archive, gapOrchestrations: nextRuns });
      setPatchStatus(report.summary);
    } catch (err: any) {
      setPatchStatus(`Dry-run failed: ${err?.message || 'Error'}`);
    } finally {
      setDryRunBusy(false);
    }
  };

  const handleRollbackPatch = async (run: GapOrchestrationRun) => {
    if (!run.codePatch || patchBusy) return;
    setPatchBusy(true);
    setPatchStatus(null);
    try {
      const res = await rollbackCodeEvolutionPatch(run.codePatch.targetPath);
      const nextEvolutions = (archive.codeEvolutions || []).map((ev) =>
        ev.id === `prop-gap-${run.id}`
          ? { ...ev, status: 'PENDING_REVIEW' as const, appliedAt: undefined }
          : ev
      );
      onUpdateArchive({ ...archive, codeEvolutions: nextEvolutions });
      setPatchStatus(`Rolled back patch on "${res.restoredPath}" cleanly.`);
    } catch (err: any) {
      setPatchStatus(`Rollback failed: ${err?.message || 'Error'}`);
    } finally {
      setPatchBusy(false);
    }
  };

  const handleQueueChainedSubtasks = (run: GapOrchestrationRun) => {
    const existingIds = new Set((archive.workItems || []).map((w) => w.id));
    const rootEntity = archive.entities?.[0];
    const nowIso = new Date().toISOString();
    const { moneyScore, priority } = computeWorkItemScores({
      marketFit: 0.88,
      readiness: 0.9,
      effort: 2,
      leverage: 0.92,
      completionPct: 0,
      recency: 100,
      blocked: false,
      claimed: false,
    });

    const created: WorkItem[] = [];
    const upstreamIds: string[] = [];

    (run.replanCycles || []).slice(0, 2).forEach((rc, idx) => {
      const id = `work-chain-${run.id}-rc-${rc.cycleNumber || idx + 1}`;
      if (existingIds.has(id)) {
        upstreamIds.push(id);
        return;
      }
      upstreamIds.push(id);
      created.push({
        id,
        entityId: rootEntity?.id || 'brain-root',
        entityName: rootEntity?.name || run.selectedGap.title,
        title: `Follow-up Check: ${rc.actionTaken} (${rc.toAgentName || 'Critic'})`,
        nextAction: rc.resolutionSummary || rc.triggerReason,
        suggestedAgent: rc.toAgentName || 'Gap Swarm Auditor',
        status: 'Ready',
        taskState: 'PENDING',
        priority: Math.min(99, priority + 2),
        moneyScore,
        recency: 100,
        blocked: false,
        completionPct: 0,
        marketFit: 0.88,
        readiness: 0.92,
        effort: 2,
        leverage: 0.9,
        autoTriggerDownstream: true,
        spawnedFromId: run.id,
        originRunId: run.id,
        updatedAt: nowIso,
      });
    });

    const emergentId = `work-chain-${run.id}-emergent`;
    if (!existingIds.has(emergentId)) {
      created.push({
        id: emergentId,
        entityId: rootEntity?.id || 'brain-root',
        entityName: rootEntity?.name || run.selectedGap.title,
        title: `Instantiate ${run.emergentVariable.symbol}: ${run.emergentVariable.secondarySynthesisTitle}`,
        nextAction: run.emergentVariable.secondarySynthesisSummary,
        suggestedAgent: 'Frontier Speculative Solver',
        status: 'Ready',
        taskState: 'PENDING',
        priority: Math.max(70, priority - 2),
        moneyScore,
        recency: 100,
        blocked: false,
        completionPct: 0,
        marketFit: 0.9,
        readiness: 0.9,
        effort: 2,
        leverage: 0.95,
        dagDependsOn: upstreamIds,
        autoTriggerDownstream: true,
        spawnedFromId: run.id,
        originRunId: run.id,
        updatedAt: nowIso,
      });
    }

    if (created.length === 0) {
      setChainQueuedStatus('Chained Emergent & Critic subtasks are already in the Work Queue.');
      return;
    }

    onUpdateArchive({
      ...archive,
      workItems: [...created, ...(archive.workItems || [])],
    });
    setChainQueuedStatus(
      `Queued ${created.length} dependency-chained subtask(s) into the Work Queue with auto-trigger enabled.`
    );
  };

  const handleCopyText = async (key: 'code' | 'secondary', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {}
  };

  const activePatchApplied = activeRun?.codePatch
    ? (archive.codeEvolutions || []).some(
        (ev) => ev.id === `prop-gap-${activeRun.id}` && ev.status === 'APPLIED'
      )
    : false;

  return (
    <div className="space-y-4">
      {/* Header & Launch Bar */}
      <div className="bg-void border border-white/10 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-parchment">
              Autonomous Corpus Gap-Fill &amp; Parallel Swarm Studio
            </h4>
            <p className="text-xs text-slate-400 max-w-2xl">
              Scans your corpus for the highest-priority gap, dispatches specialized agents in parallel, audits task outputs, reroutes or reworks weaknesses, runs agent-to-agent deliberation, extracts the emergent new variable from all lessons learned, and delivers both creations ready to run.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-slate-400 tabular-nums shrink-0">
            <span>{(archive.entities || []).length} entities</span>
            <span>·</span>
            <span>{(archive.workItems || []).filter((w) => w.status !== 'Done').length} open tasks</span>
            <span>·</span>
            <span>{runs.length} runs</span>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLaunchSwarm();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={focusPrompt}
            onChange={(e) => setFocusPrompt(e.target.value)}
            placeholder="Optional focus guidance (leave blank to auto-pick the #1 corpus gap)..."
            className="flex-1 bg-charcoal border border-white/15 focus:border-amber-400/60 rounded-md px-3 py-2 text-xs text-parchment focus:outline-none"
          />
          <button
            type="submit"
            disabled={isRunning}
            className="px-4 py-2 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/55 text-amber-100 text-xs font-medium rounded-md inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {isRunning ? 'Swarm Orchestrating...' : 'Scan & Fill Top Corpus Gap'}
          </button>
        </form>

        {errorMsg && (
          <div className="p-3 bg-rose-950/35 border border-rose-500/40 rounded-md flex items-center justify-between gap-3 text-xs text-rose-200">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {errorMsg}
            </span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {(isRunning || activeRun) && (
        <ModernTaskCompletionHUD
          activeRun={activeRun}
          isRunning={isRunning}
          executionTicks={executionTicks}
          executionPaused={executionPaused}
          onPause={() => pauseExecution(activeRun?.id || 'gap-swarm', 'Gap Orchestrator')}
          onResume={() => resumeExecution(activeRun?.id || 'gap-swarm', 'Gap Orchestrator')}
          onSpeculativeSolveTask={handleSpeculativeSolveTask}
          solvingTaskId={solvingTaskId}
        />
      )}

      {solvingRaceRunId && liveSpeculativeRaces[solvingRaceRunId]?.length > 0 && (
        <LiveSpeculativeRaceCard events={liveSpeculativeRaces[solvingRaceRunId]} />
      )}

      <AutonomousDaemonPanel archive={archive} onUpdateArchive={onUpdateArchive} />

      <SkillRosterAndKarmaHub
        archive={archive}
        activeRun={activeRun}
        onUpdateArchive={onUpdateArchive}
      />

      <SelfContainedApkPanel />

      {/* Run Selector Strip when multiple historical runs exist */}
      {runs.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {runs.map((r, idx) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setSelectedRunId(r.id);
                setPatchStatus(null);
              }}
              className={`px-3 py-1.5 rounded-md border text-xs font-mono whitespace-nowrap cursor-pointer ${
                activeRun?.id === r.id
                  ? 'bg-amber-400/15 border-amber-400/60 text-amber-100'
                  : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
              }`}
            >
              Run #{runs.length - idx} · {r.deliverable.title.slice(0, 34)}
            </button>
          ))}
        </div>
      )}

      {!activeRun ? (
        <div className="p-6 bg-void border border-white/10 rounded-md text-center space-y-2">
          <p className="text-sm text-parchment font-medium">
            No gap orchestration run executed yet
          </p>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Click Scan &amp; Fill Top Corpus Gap above to let the swarm discover the highest-priority gap across your corpus, coordinate agents in parallel with live rework/reroute checking, and deliver both the completed artifact and second-order emergent synthesis.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. Selected #1 Priority Gap & Runner-ups */}
          <section className="bg-void border border-white/10 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/10">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-amber-300 tabular-nums">
                  <span>#1 PRIORITY GAP SELECTED</span>
                  <span>·</span>
                  <span>Severity {activeRun.selectedGap.severityScore}/10</span>
                  <span>·</span>
                  <span>Impact {activeRun.selectedGap.impactScore}/10</span>
                  <span>·</span>
                  <span>{activeRun.totalTokensUsed.toLocaleString()} tok</span>
                </div>
                <h5 className="text-base font-semibold text-parchment">
                  {activeRun.selectedGap.title}
                </h5>
                <p className="text-xs text-slate-300">
                  {activeRun.selectedGap.targetIntention}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDeliverableModal(true)}
                className="px-3.5 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-100 text-xs font-medium rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                Open Full Deliverable
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-charcoal border border-white/10 rounded-md space-y-1.5">
                <div className="font-mono text-[11px] text-slate-400 uppercase">
                  Described Capabilities Brought Online
                </div>
                <ul className="space-y-1 text-slate-200 list-disc pl-4">
                  {activeRun.selectedGap.describedCapabilities.map((cap, i) => (
                    <li key={i}>{cap}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3 bg-charcoal border border-white/10 rounded-md space-y-1.5">
                <div className="font-mono text-[11px] text-slate-400 uppercase">
                  Missing Working Pieces Closed
                </div>
                <ul className="space-y-1 text-slate-300 list-disc pl-4">
                  {activeRun.selectedGap.missingWorkingPieces.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            </div>

            {activeRun.rankedGaps.length > 1 && (
              <div className="pt-2 border-t border-white/10 text-xs text-slate-400 space-y-1">
                <div className="font-mono text-[11px] uppercase">
                  Runner-up Gaps Discovered (Ready for Next Swarm Cycle)
                </div>
                <div className="flex flex-wrap gap-3">
                  {activeRun.rankedGaps.slice(1).map((g, i) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => handleLaunchSwarm(g.title)}
                      disabled={isRunning}
                      className="text-left text-xs text-sky-300 hover:text-sky-200 underline underline-offset-2 cursor-pointer disabled:opacity-40"
                    >
                      #{i + 2} {g.title} ({g.impactScore}/10)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 2. Parallel Granular Tasks, Elastic Spawns, Synthesized Skills & Actualized Conditions */}
          <section className="bg-void border border-white/10 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <h5 className="text-xs font-mono uppercase tracking-wider text-parchment">
                Granular Swarm Dispatch ({activeRun.granularTasks.length} Tasks)
                {activeRun.spawnedWorkerNames?.length
                  ? ` · ${activeRun.spawnedWorkerNames.length} Elastic Spawned`
                  : ''}
              </h5>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400 tabular-nums">
                {activeRun.routerUsed && (
                  <>
                    <span className="text-sky-300">{activeRun.routerUsed}</span>
                    <span>·</span>
                  </>
                )}
                <span>
                  {activeRun.replanCycles.length} Rework / Reroute Cycle{activeRun.replanCycles.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {((activeRun.actualizedConditions && activeRun.actualizedConditions.length > 0) ||
              (activeRun.synthesizedSkills && activeRun.synthesizedSkills.length > 0)) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {activeRun.actualizedConditions && activeRun.actualizedConditions.length > 0 && (
                  <div className="p-3 bg-charcoal border border-white/10 rounded-md space-y-1.5">
                    <div className="font-mono text-[11px] uppercase text-emerald-300">
                      Actualized Deliberation Conditions ({activeRun.actualizedConditions.filter((c) => c.status === 'SATISFIED').length}/{activeRun.actualizedConditions.length})
                    </div>
                    <ul className="space-y-1 text-slate-200">
                      {activeRun.actualizedConditions.map((cond) => (
                        <li key={cond.conditionId} className="flex items-start gap-1.5">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                              cond.status === 'SATISFIED' ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          />
                          <span>
                            <span className="font-medium text-parchment">{cond.statement}</span>
                            <span className="block text-[11px] text-slate-400">{cond.evidence}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {activeRun.synthesizedSkills && activeRun.synthesizedSkills.length > 0 && (
                  <div className="p-3 bg-charcoal border border-white/10 rounded-md space-y-1.5">
                    <div className="font-mono text-[11px] uppercase text-sky-300">
                      Skills Dynamically Synthesized &amp; Applied ({activeRun.synthesizedSkills.length})
                    </div>
                    <ul className="space-y-1 text-slate-200 list-disc pl-4">
                      {activeRun.synthesizedSkills.map((sk) => (
                        <li key={sk.id}>
                          <span className="font-medium text-parchment">{sk.name}</span>
                          <span className="text-slate-400"> — {sk.description}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeRun.granularTasks.map((task) => {
                const isExpanded = Boolean(expandedTaskIds[task.id]);
                const subProof = taskProofs[task.id];
                const isSolvingSub = solvingTaskId === task.id;
                return (
                  <div
                    key={task.id}
                    className={`p-3 bg-charcoal border rounded-md space-y-2 text-xs ${
                      task.criticalPath ? 'border-gold/45' : 'border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-400 tabular-nums">
                          <span className="text-sky-300">Wave {task.wave}</span>
                          {task.criticalPath && (
                            <span className="px-1 py-0.2 bg-gold/15 border border-gold/45 text-gold text-[9px] rounded-sm">
                              CRITICAL PATH
                            </span>
                          )}
                          {task.executionStrategy && (
                            <span className="px-1 py-0.2 bg-void border border-sky-400/35 text-sky-200 text-[9px] rounded-sm">
                              {task.executionStrategy}
                            </span>
                          )}
                          <span>·</span>
                          <span className="truncate">{task.assignedAgentName}</span>
                          <span>·</span>
                          <span>
                            Attempt {task.attemptCount}/{task.maxAttempts}
                            {task.latencyMs ? ` · ${task.latencyMs}ms` : ''}
                          </span>
                        </div>
                        <div className="font-semibold text-parchment">
                          {task.title}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          task.status === 'REROUTED'
                            ? 'text-amber-300'
                            : task.status === 'COMPLETED'
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }`}
                      >
                        {task.status} {task.qualityScore ? `· ${task.qualityScore}%` : ''}
                      </span>
                    </div>

                    <p className="text-slate-300 leading-relaxed">
                      {task.agentOutputSummary || task.objective}
                    </p>

                    {task.criticDefectsCaught && task.criticDefectsCaught.length > 0 && (
                      <div className="text-[11px] font-mono text-amber-200">
                        Critic Caught &amp; Resolved: {task.criticDefectsCaught.join(' · ')}
                      </div>
                    )}

                    {task.reroutedToAgentName && (
                      <div className="text-[11px] font-mono text-amber-200">
                        Rerouted → {task.reroutedToAgentName}: {task.reworkReason}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {task.artifactSnippet ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTaskIds((prev) => ({
                              ...prev,
                              [task.id]: !prev[task.id],
                            }))
                          }
                          className="text-[11px] font-mono text-sky-300 hover:text-sky-200 cursor-pointer"
                        >
                          {isExpanded ? 'Hide Task Artifact & Proof' : 'Inspect Task Artifact & Proof'}
                        </button>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        disabled={Boolean(solvingTaskId)}
                        onClick={() => handleSpeculativeSolveTask(task)}
                        className="px-2 py-1 bg-gold/15 hover:bg-gold/25 border border-gold/50 text-gold rounded-sm text-[10px] font-mono uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Zap className="w-3 h-3" />
                        {isSolvingSub ? 'Speculative Solving...' : '⚡ Speculative Proof'}
                      </button>
                    </div>

                    {isExpanded && task.artifactSnippet && (
                      <pre className="mt-2 p-2.5 bg-void border border-white/10 rounded text-[11px] font-mono text-slate-300 overflow-x-auto max-h-48 overflow-y-auto whitespace-pre-wrap">
                        {task.artifactSnippet}
                      </pre>
                    )}

                    {isExpanded && subProof && (
                      <div className="mt-2">
                        <TaskCompletionProofPanel proof={subProof} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {activeRun.replanCycles.length > 0 ? (
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-amber-300">
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Governor Audit Reroute &amp; Rework Log</span>
                </div>
                {activeRun.replanCycles.map((rc) => (
                  <div
                    key={rc.cycleNumber}
                    className="p-2.5 bg-charcoal border border-amber-400/25 rounded-md text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-amber-200">
                      <span>Cycle #{rc.cycleNumber}</span>
                      <span>·</span>
                      <span>{rc.actionTaken}</span>
                      {rc.fromAgentName && rc.toAgentName && (
                        <>
                          <span>·</span>
                          <span>{rc.fromAgentName} → {rc.toAgentName}</span>
                        </>
                      )}
                    </div>
                    <p className="text-slate-300">{rc.triggerReason}</p>
                    <p className="text-emerald-200">Resolution: {rc.resolutionSummary}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] font-mono text-slate-400">
                Governor Audit verified all parallel Wave tasks on pass 1 with zero unresolved regressions.
              </p>
            )}
          </section>

          {/* 3. Agent-to-Agent Communication & Deliberation */}
          <section className="bg-void border border-white/10 rounded-md p-4 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-white/10">
              <MessageSquare className="w-4 h-4 text-sky-300" />
              <h5 className="text-xs font-mono uppercase tracking-wider text-parchment">
                Agent-to-Agent Deliberation &amp; Handoffs ({activeRun.deliberationLog.length})
              </h5>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {activeRun.deliberationLog.map((msg) => (
                <div
                  key={msg.id}
                  className="p-2.5 bg-charcoal border border-white/10 rounded-md text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="text-sky-300 font-medium">{msg.kind}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-parchment">
                      {msg.fromAgentName} → {msg.toAgentName}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">Round {msg.round}</span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">{msg.message}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Working Manifested Deliverable, Features & Optional Staged Code Patch */}
          <section className="bg-void border border-white/10 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div>
                <h5 className="text-sm font-semibold text-parchment">
                  Delivered Artifact: {activeRun.deliverable.title}
                </h5>
                <p className="text-xs text-slate-400">
                  {activeRun.deliverable.shortDescription}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeliverableModal(true)}
                  className="px-3 py-1.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-100 text-xs rounded-md cursor-pointer whitespace-nowrap"
                >
                  Inspect Full Deliverable
                </button>
                {onOpenFullDoc && (
                  <button
                    type="button"
                    onClick={() => onOpenFullDoc('', 'deliverables')}
                    className="px-3 py-1.5 bg-charcoal hover:bg-white/5 border border-white/15 text-slate-200 text-xs rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Deliverables Annex
                  </button>
                )}
              </div>
            </div>

            {activeRun.intermediaryVerdict && (
              <div className="p-3 bg-emerald-950/25 border border-emerald-400/35 rounded-md space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="text-emerald-300 font-semibold">
                    INDEPENDENT INTERMEDIARY VERDICT: {activeRun.intermediaryVerdict.decision}
                  </span>
                  <span className="text-amber-200 tabular-nums">
                    Over-Delivery Score: {activeRun.intermediaryVerdict.overDeliveryScore}/100 · Decoupled Judge
                  </span>
                </div>
                <p className="text-slate-300">{activeRun.intermediaryVerdict.adjudicationNotes}</p>
              </div>
            )}

            {activeRun.verifiedFeatures.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-mono uppercase text-slate-400">
                  Described Feature Verification Checklist
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {activeRun.verifiedFeatures.map((vf, i) => (
                    <div
                      key={i}
                      className="p-2.5 bg-charcoal border border-white/10 rounded-md text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-parchment inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          {vf.featureName}
                        </span>
                        <span className="text-[10px] font-mono text-emerald-300 shrink-0">
                          {vf.workingStatus}
                        </span>
                      </div>
                      <p className="text-slate-300">{vf.describedIntention}</p>
                      <p className="text-[11px] font-mono text-slate-400">
                        Verify: {vf.howToRunOrVerify}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeRun.customModule && (
              <div className="p-3 bg-charcoal border border-white/10 rounded-md space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-mono text-emerald-300">
                  <span>Live Runtime Upgrade Installed: {activeRun.customModule.title}</span>
                  <span>{activeRun.customModule.type}</span>
                </div>
                <div className="prose prose-invert prose-xs max-w-none text-slate-200 text-xs">
                  <Markdown>{activeRun.customModule.content}</Markdown>
                </div>
              </div>
            )}

            {activeRun.codePatch && (
              <div className="p-3 bg-charcoal border border-sky-400/30 rounded-md space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <FileCode2 className="w-4 h-4 text-sky-300 shrink-0" />
                    <span className="font-mono text-parchment">{activeRun.codePatch.targetPath}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={dryRunBusy}
                      onClick={() => handleDryRunCodePatch(activeRun)}
                      className="px-2.5 py-1 bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-400/50 text-emerald-200 text-xs font-mono rounded inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {dryRunBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <FlaskConical className="w-3 h-3" />
                      )}
                      {dryRunBusy ? 'Verifying...' : 'Dry-Run Verify'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText('code', activeRun.codePatch?.replacementCode || '')
                      }
                      className="px-2.5 py-1 bg-void border border-white/15 text-slate-300 hover:text-white text-xs rounded inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'code' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      Copy
                    </button>
                    <button
                      type="button"
                      disabled={patchBusy || activePatchApplied}
                      onClick={() => handleApplyPatch(activeRun)}
                      className="px-3 py-1 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 text-xs font-medium rounded cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {activePatchApplied
                        ? 'Applied to Workspace'
                        : patchBusy
                        ? 'Applying...'
                        : 'Apply Code Upgrade'}
                    </button>
                    {activePatchApplied && (
                      <button
                        type="button"
                        disabled={patchBusy}
                        onClick={() => handleRollbackPatch(activeRun)}
                        className="px-2.5 py-1 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-400/50 text-rose-200 text-xs font-mono rounded inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Rollback Patch
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-300">{activeRun.codePatch.description}</p>
                {activeRun.sandboxVerification && (
                  <SandboxVerificationReportPanel report={activeRun.sandboxVerification} />
                )}
                {patchStatus && (
                  <div className="text-xs font-mono text-emerald-300">{patchStatus}</div>
                )}
              </div>
            )}
          </section>

          {/* 5. Gathered Lessons -> Emergent New Variable -> Second-Order Synthesis Deliverable */}
          <section className="bg-void border border-amber-400/30 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <h5 className="text-xs font-mono uppercase tracking-wider text-amber-200">
                  Emergent New Variable &amp; Second-Order Synthesis Deliverable
                </h5>
              </div>
              <span className="font-mono text-xs text-amber-300">
                {activeRun.emergentVariable.symbol} · {activeRun.emergentVariable.variableName}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-charcoal border border-white/10 rounded-md space-y-2">
                <div className="font-mono text-[11px] uppercase text-slate-400">
                  What All Agents Learned Together ({activeRun.emergentVariable.lessonsGathered.length})
                </div>
                <ul className="space-y-1 text-slate-200 list-disc pl-4">
                  {activeRun.emergentVariable.lessonsGathered.map((l, idx) => (
                    <li key={idx}>{l}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3 bg-charcoal border border-white/10 rounded-md space-y-1.5">
                <div className="font-mono text-[11px] uppercase text-amber-300">
                  New Variable: {activeRun.emergentVariable.symbol} ({activeRun.emergentVariable.variableName})
                </div>
                <p className="text-slate-200">{activeRun.emergentVariable.definition}</p>
                <p className="text-slate-400">{activeRun.emergentVariable.whyItEmerged}</p>
              </div>
            </div>

            <div className="p-3 bg-charcoal border border-white/10 rounded-md space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-parchment">
                  Second-Order Creation: {activeRun.emergentVariable.secondarySynthesisTitle}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleQueueChainedSubtasks(activeRun)}
                    className="px-2.5 py-1 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-100 text-xs font-mono rounded inline-flex items-center gap-1 cursor-pointer"
                  >
                    <GitBranch className="w-3 h-3" />
                    Queue Emergent &amp; Critic Chain
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'secondary',
                        activeRun.emergentVariable.secondaryArtifactCodeOrBlueprint
                      )
                    }
                    className="px-2.5 py-1 bg-void border border-white/15 text-slate-300 hover:text-white text-xs rounded inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'secondary' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    Copy Blueprint / Code
                  </button>
                </div>
              </div>
              {chainQueuedStatus && (
                <div className="text-[11px] font-mono text-emerald-300">
                  {chainQueuedStatus}
                </div>
              )}
              <p className="text-slate-300">
                {activeRun.emergentVariable.secondarySynthesisSummary}
              </p>
              <pre className="p-2.5 bg-void border border-white/10 rounded text-[11px] font-mono text-slate-300 overflow-x-auto max-h-56 overflow-y-auto whitespace-pre-wrap">
                {activeRun.emergentVariable.secondaryArtifactCodeOrBlueprint}
              </pre>
            </div>
          </section>
        </div>
      )}

      {showDeliverableModal && activeRun && (
        <DeliverableMonolithModal
          deliverable={activeRun.deliverable}
          totalCount={runs.length}
          onClose={() => setShowDeliverableModal(false)}
        />
      )}
    </div>
  );
};
