import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  FlaskConical,
  GitBranch,
  Layers,
  Loader2,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import type {
  GapGranularTask,
  GapOrchestrationRun,
  LiveExecutionTick,
  LiveSpeculativeRaceEvent,
  SandboxVerificationReport,
  TaskCandidateTrace,
  TaskCompletionProof,
  TaskCompletionStrategy,
} from '../types';
import { runSandboxDryRunVerify } from '../services/selfControlService';

interface ModernTaskCompletionHUDProps {
  activeRun: GapOrchestrationRun | null;
  isRunning: boolean;
  executionTicks: LiveExecutionTick[];
  executionPaused: boolean;
  onPause: () => void;
  onResume: () => void;
  onSpeculativeSolveTask?: (task: GapGranularTask) => void;
  solvingTaskId?: string | null;
}

const STRATEGY_BADGE: Record<
  TaskCompletionStrategy,
  { label: string; className: string }
> = {
  TOPOLOGICAL_DAG: {
    label: 'TOPOLOGICAL DAG',
    className: 'bg-sky-950/60 border-sky-400/50 text-sky-200',
  },
  SPECULATIVE_TOURNAMENT: {
    label: 'SPECULATIVE BEST-OF-2',
    className: 'bg-gold/15 border-gold/60 text-gold',
  },
  ADVERSARIAL_CRITIC: {
    label: 'ADVERSARIAL CRITIC',
    className: 'bg-amber-950/60 border-amber-400/50 text-amber-200',
  },
  KARMA_CIRCUMVENT: {
    label: 'KARMA ESCALATED',
    className: 'bg-rose-950/60 border-rose-400/50 text-rose-200',
  },
};

export const SandboxVerificationReportPanel: React.FC<{
  report: SandboxVerificationReport;
}> = ({ report }) => (
  <div
    className={`p-3 rounded-sm border space-y-2 text-xs ${
      report.ok
        ? 'bg-emerald-950/25 border-emerald-400/45'
        : 'bg-rose-950/25 border-rose-400/45'
    }`}
  >
    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
      <span
        className={`inline-flex items-center gap-1.5 font-semibold uppercase ${
          report.ok ? 'text-emerald-300' : 'text-rose-300'
        }`}
      >
        <FlaskConical className="w-3.5 h-3.5" />
        Sandbox Dry-Run: {report.ok ? 'PASSED' : 'FAILED'}
      </span>
      <div className="flex flex-wrap items-center gap-2 text-slate-300 tabular-nums">
        <span className={report.syntaxPassed ? 'text-emerald-300' : 'text-rose-300'}>
          AST {report.syntaxPassed ? 'OK' : 'ERR'}
        </span>
        <span className={report.typecheckPassed ? 'text-emerald-300' : 'text-rose-300'}>
          TSC {report.typecheckPassed ? 'OK' : 'ERR'}
        </span>
        <span className={report.unitCheckPassed ? 'text-emerald-300' : 'text-rose-300'}>
          VM {report.unitCheckPassed ? 'OK' : 'ERR'}
        </span>
        <span className="text-slate-400">{report.durationMs}ms</span>
      </div>
    </div>
    <p className="text-slate-200">{report.summary}</p>
    <div className="space-y-1">
      {report.checks.map((chk, idx) => (
        <div
          key={idx}
          className="flex items-start justify-between gap-2 px-2 py-1 bg-void/70 border border-white/10 rounded text-[11px]"
        >
          <span className="font-mono text-parchment">{chk.name}</span>
          <span className="text-slate-300 text-right flex-1">{chk.detail}</span>
          <span
            className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm border shrink-0 ${
              chk.status === 'PASS'
                ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200'
                : chk.status === 'WARN'
                ? 'bg-amber-950/60 border-amber-400/50 text-amber-200'
                : 'bg-rose-950/60 border-rose-400/50 text-rose-200'
            }`}
          >
            {chk.status}
          </span>
        </div>
      ))}
    </div>
  </div>
);

export const LiveSpeculativeRaceCard: React.FC<{
  events: LiveSpeculativeRaceEvent[];
  title?: string;
}> = ({ events, title }) => {
  if (!events || events.length === 0) return null;
  const branchEvents = events.filter((e) => e.stage !== 'TOURNAMENT_DONE');
  const tournamentDone = events.find((e) => e.stage === 'TOURNAMENT_DONE');
  const taskLabel = title || events[0]?.taskTitle || 'Active Task';
  const tieTriggered = events.some(
    (e) => e.stage === 'CRITIC_TIEBREAKER' || e.candidateId.endsWith('-C')
  );

  return (
    <div className="bg-void/95 border border-sky-400/50 rounded-md p-3.5 space-y-3 text-xs animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-sky-300 font-semibold">
            <Activity className="w-3.5 h-3.5 animate-pulse text-gold" />
            Live Speculative Branch Race
          </span>
          {tieTriggered && (
            <span className="px-2 py-0.5 rounded-sm bg-amber-950/70 border border-amber-400/60 text-amber-200 font-mono text-[10px] uppercase">
              Best-of-3 Arbiter Triggered
            </span>
          )}
          <span className="text-parchment font-medium truncate max-w-md">
            {taskLabel}
          </span>
        </div>
        {tournamentDone && (
          <span className="font-mono text-[10px] text-emerald-300 tabular-nums">
            Converged {tournamentDone.selfConfidence}% · ${tournamentDone.estimatedCostUsd.toFixed(4)}
          </span>
        )}
      </div>

      <div
        className={`grid grid-cols-1 ${
          branchEvents.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
        } gap-2.5`}
      >
        {branchEvents.map((ev) => {
          const isRacing =
            ev.stage === 'BRANCH_STARTED' || ev.stage === 'CRITIC_TIEBREAKER';
          return (
            <div
              key={ev.candidateId}
              className={`p-2.5 rounded-sm border space-y-1.5 ${
                ev.candidateId.endsWith('-C')
                  ? 'bg-amber-950/20 border-amber-400/50'
                  : isRacing
                  ? 'bg-charcoal/80 border-sky-400/45'
                  : 'bg-charcoal border-emerald-400/45'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-semibold text-parchment truncate">
                  {ev.approachLabel}
                </span>
                <span className="font-mono text-[10px] shrink-0 tabular-nums">
                  {isRacing ? (
                    <span className="text-amber-300 inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      RACING
                    </span>
                  ) : (
                    <span className="text-emerald-300">
                      {ev.selfConfidence || 90}% · {ev.latencyMs}ms
                    </span>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-sky-300 tabular-nums">
                <span className="truncate">{ev.modelUsed}</span>
                {!isRacing && (
                  <span className="text-slate-400">
                    {ev.tokensUsed.toLocaleString()} tok · ${ev.estimatedCostUsd.toFixed(4)}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300 line-clamp-2 leading-relaxed">
                {ev.textPreview}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const TaskCompletionProofPanel: React.FC<{
  proof: TaskCompletionProof;
  onClose?: () => void;
  onSandboxVerified?: (report: SandboxVerificationReport) => void;
}> = ({ proof, onClose, onSandboxVerified }) => {
  const [copiedArtifact, setCopiedArtifact] = useState(false);
  const [dryRunBusy, setDryRunBusy] = useState(false);
  const [dryRunError, setDryRunError] = useState<string | null>(null);
  const [sandboxReport, setSandboxReport] = useState<SandboxVerificationReport | null>(
    proof.sandboxVerification || null
  );
  const badge =
    STRATEGY_BADGE[proof.strategyUsed] || STRATEGY_BADGE.SPECULATIVE_TOURNAMENT;

  useEffect(() => {
    setSandboxReport(proof.sandboxVerification || null);
  }, [proof.proofId, proof.sandboxVerification]);

  const handleCopyArtifact = async () => {
    try {
      await navigator.clipboard.writeText(proof.deliverableArtifact || '');
      setCopiedArtifact(true);
      window.setTimeout(() => setCopiedArtifact(false), 1800);
    } catch {}
  };

  const handleDryRunVerify = async () => {
    if (dryRunBusy || !proof.deliverableArtifact?.trim()) return;
    setDryRunBusy(true);
    setDryRunError(null);
    try {
      const report = await runSandboxDryRunVerify({
        deliverableArtifact: proof.deliverableArtifact,
        deliverableTitle: proof.deliverableTitle,
      });
      setSandboxReport(report);
      onSandboxVerified?.(report);
    } catch (err: any) {
      setDryRunError(err?.message || 'Sandbox dry-run verification failed.');
    } finally {
      setDryRunBusy(false);
    }
  };

  return (
    <div className="bg-void/95 border border-gold/40 rounded-md p-4 space-y-4 text-xs">
      {/* Header Telemetry Strip */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/10">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-sm border ${badge.className}`}
            >
              {badge.label}
            </span>
            {proof.tieBreakerTriggered && (
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-sm bg-amber-950/70 border border-amber-400/60 text-amber-200">
                Best-of-3 Arbiter Invoked
              </span>
            )}
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-sm bg-emerald-950/60 border border-emerald-400/50 text-emerald-200 tabular-nums">
              Confidence {proof.confidenceScore}%
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-sm bg-sky-950/50 border border-sky-400/40 text-sky-200 tabular-nums">
              Consensus {proof.consistencyAgreementPct}%
            </span>
            <span className="text-[10px] font-mono text-slate-400 tabular-nums inline-flex items-center gap-1">
              <Timer className="w-3 h-3 text-gold" />
              {proof.latencyMs}ms · {proof.tokensUsed.toLocaleString()} tok
              {typeof proof.estimatedTotalCostUsd === 'number' &&
                ` · $${proof.estimatedTotalCostUsd.toFixed(4)}`}
            </span>
          </div>
          <h6 className="text-sm font-semibold text-parchment">
            {proof.deliverableTitle}
          </h6>
          <p className="text-slate-300 leading-relaxed">{proof.executionSummary}</p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close proof inspector"
            className="p-1.5 rounded-sm bg-charcoal border border-white/15 text-slate-400 hover:text-parchment cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Speculative Candidates Branch Comparison */}
      {proof.candidatesEvaluated && proof.candidatesEvaluated.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-widest text-gold flex items-center gap-1.5">
            <GitBranch className="w-3.5 h-3.5" />
            Speculative Multi-Branch Tournament ({proof.candidatesEvaluated.length} Paths)
          </div>
          <div
            className={`grid grid-cols-1 ${
              proof.candidatesEvaluated.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
            } gap-3`}
          >
            {proof.candidatesEvaluated.map((cand: TaskCandidateTrace) => (
              <div
                key={cand.candidateId}
                className={`p-3 rounded-sm border space-y-2 ${
                  cand.selectedAsWinner
                    ? 'bg-gold/10 border-gold/60'
                    : 'bg-charcoal/80 border-white/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-parchment">
                    {cand.approachLabel}
                  </span>
                  <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums">
                    {cand.selectedAsWinner && (
                      <span className="px-1.5 py-0.5 rounded-sm bg-emerald-950/70 border border-emerald-400/60 text-emerald-200 inline-flex items-center gap-1">
                        <Award className="w-3 h-3" />
                        WINNER
                      </span>
                    )}
                    <span className="text-slate-400">
                      {cand.selfConfidence}% · {cand.latencyMs}ms
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-sky-300 tabular-nums">
                  <span>Model: {cand.modelUsed}</span>
                  {(cand.tokensUsed || cand.estimatedCostUsd !== undefined) && (
                    <span className="text-slate-400">
                      {(cand.tokensUsed || 0).toLocaleString()}t · $
                      {(cand.estimatedCostUsd || 0).toFixed(4)}
                    </span>
                  )}
                </div>
                <p className="text-slate-300 leading-relaxed">{cand.summary}</p>
                {cand.snippet && (
                  <pre className="p-2 bg-void border border-white/10 rounded text-[11px] font-mono text-slate-300 overflow-x-auto max-h-32 overflow-y-auto whitespace-pre-wrap">
                    {cand.snippet}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Adversarial Critic Defects + Intermediary Verdict + Auto-Promoted Skill */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="p-3 bg-charcoal border border-amber-400/30 rounded-sm space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            Adversarial Critic Defects Caught ({proof.criticDefectsCaught?.length || 0})
          </div>
          {proof.criticDefectsCaught && proof.criticDefectsCaught.length > 0 ? (
            <ul className="space-y-1 text-slate-200 list-disc pl-4">
              {proof.criticDefectsCaught.map((defect, i) => (
                <li key={i}>{defect}</li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-400 font-mono text-[11px]">
              Zero critical defects flagged across Speculative Branch invariant checks.
            </p>
          )}
        </div>

        <div className="p-3 bg-charcoal border border-emerald-400/30 rounded-sm space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider">
            <span className="text-emerald-300 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Intermediary: {proof.intermediaryVerdict?.decision || 'APPROVE_INSTANTIATE'}
            </span>
            {proof.intermediaryVerdict && (
              <span className="text-gold tabular-nums">
                Over-Delivery {proof.intermediaryVerdict.overDeliveryScore}/100
              </span>
            )}
          </div>
          {proof.intermediaryVerdict && (
            <p className="text-slate-300">
              {proof.intermediaryVerdict.adjudicationNotes}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {proof.promotedSkill && (
              <span className="px-2 py-0.5 rounded-sm bg-emerald-950/60 border border-emerald-400/50 text-emerald-200 font-mono text-[10px] inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Skill Auto-Promoted: {proof.promotedSkill.name}
              </span>
            )}
            {proof.karmaTickets && proof.karmaTickets.length > 0 && (
              <span className="px-2 py-0.5 rounded-sm bg-rose-950/60 border border-rose-400/50 text-rose-200 font-mono text-[10px]">
                Karma Escalated ({proof.karmaTickets.length})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Deliverable Artifact + Sandbox Dry-Run Verification */}
      {proof.deliverableArtifact && (
        <div className="p-3 bg-charcoal border border-white/10 rounded-sm space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-sky-300">
              Fused Verified Deliverable Artifact
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={dryRunBusy}
                onClick={handleDryRunVerify}
                className="px-2.5 py-1 bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-400/50 text-emerald-200 rounded-sm text-[10px] font-mono inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {dryRunBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <FlaskConical className="w-3 h-3" />
                )}
                {dryRunBusy ? 'Verifying in Sandbox...' : 'Dry-Run Verify'}
              </button>
              <button
                type="button"
                onClick={handleCopyArtifact}
                className="px-2.5 py-1 bg-void border border-white/15 hover:border-gold/50 text-slate-300 hover:text-parchment rounded-sm text-[10px] font-mono inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedArtifact ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedArtifact ? 'Copied' : 'Copy Artifact'}
              </button>
            </div>
          </div>

          {dryRunError && (
            <div className="p-2 bg-rose-950/40 border border-rose-400/40 rounded text-[11px] font-mono text-rose-200">
              {dryRunError}
            </div>
          )}

          {sandboxReport && <SandboxVerificationReportPanel report={sandboxReport} />}

          <pre className="p-2.5 bg-void border border-white/10 rounded text-[11px] font-mono text-slate-200 overflow-x-auto max-h-60 overflow-y-auto whitespace-pre-wrap">
            {proof.deliverableArtifact}
          </pre>
        </div>
      )}
    </div>
  );
};

export const ModernTaskCompletionHUD: React.FC<ModernTaskCompletionHUDProps> = ({
  activeRun,
  isRunning,
  executionTicks,
  executionPaused,
  onPause,
  onResume,
  onSpeculativeSolveTask,
  solvingTaskId,
}) => {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!isRunning) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 250);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  const recentTicks = useMemo(
    () => [...executionTicks].slice(-6).reverse(),
    [executionTicks]
  );
  const latestTick = recentTicks[0] || null;
  const liveProgressPct =
    latestTick?.progressPct !== undefined
      ? Math.max(8, Math.min(100, latestTick.progressPct))
      : isRunning
      ? 18
      : 100;

  // Build Topological Wave DAG Geometry
  const dagLayout = useMemo(() => {
    const tasks = activeRun?.granularTasks || [];
    if (tasks.length === 0) return null;

    const byWave = new Map<number, GapGranularTask[]>();
    for (const t of tasks) {
      const w = Number(t.wave || 1);
      if (!byWave.has(w)) byWave.set(w, []);
      byWave.get(w)!.push(t);
    }

    const waveKeys = Array.from(byWave.keys()).sort((a, b) => a - b);
    const COL_W = 236;
    const COL_GAP = 68;
    const NODE_H = 92;
    const ROW_GAP = 16;
    const PAD_X = 16;
    const PAD_Y = 34;

    const positions = new Map<string, { x: number; y: number; task: GapGranularTask }>();
    let maxRows = 1;

    waveKeys.forEach((waveNum, colIdx) => {
      const colTasks = byWave.get(waveNum) || [];
      if (colTasks.length > maxRows) maxRows = colTasks.length;
      colTasks.forEach((task, rowIdx) => {
        positions.set(task.id, {
          x: PAD_X + colIdx * (COL_W + COL_GAP),
          y: PAD_Y + rowIdx * (NODE_H + ROW_GAP),
          task,
        });
      });
    });

    const edges: {
      id: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      critical: boolean;
    }[] = [];

    tasks.forEach((task, idx) => {
      const dst = positions.get(task.id);
      if (!dst) return;
      const deps =
        task.dependsOn && task.dependsOn.length > 0
          ? task.dependsOn
          : Number(task.wave || 1) > 1
          ? tasks
              .filter((prev) => Number(prev.wave || 1) === Number(task.wave || 1) - 1)
              .slice(0, 1)
              .map((prev) => prev.id)
          : [];

      deps.forEach((depId, dIdx) => {
        const src = positions.get(depId);
        if (!src) return;
        edges.push({
          id: `${depId}->${task.id}-${idx}-${dIdx}`,
          x1: src.x + COL_W,
          y1: src.y + NODE_H / 2,
          x2: dst.x,
          y2: dst.y + NODE_H / 2,
          critical: Boolean(task.criticalPath || src.task.criticalPath),
        });
      });
    });

    const width = Math.max(
      580,
      PAD_X * 2 + waveKeys.length * COL_W + Math.max(0, waveKeys.length - 1) * COL_GAP
    );
    const height = Math.max(
      170,
      PAD_Y + 14 + maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP
    );

    return {
      waveKeys,
      positions,
      edges,
      width,
      height,
      COL_W,
      COL_GAP,
      NODE_H,
      PAD_X,
    };
  }, [activeRun]);

  const selectedTask = useMemo(() => {
    if (!activeRun || !selectedTaskId) return null;
    return activeRun.granularTasks.find((t) => t.id === selectedTaskId) || null;
  }, [activeRun, selectedTaskId]);

  if (!isRunning && !activeRun) {
    return null;
  }

  return (
    <section className="bg-void border border-sky-400/35 rounded-md p-4 space-y-4">
      {/* Live SSE Swarm Telemetry & Pause/Resume Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 text-sky-300 font-semibold uppercase tracking-wider">
              <Activity
                className={`w-3.5 h-3.5 ${
                  isRunning && !executionPaused ? 'animate-pulse text-gold' : ''
                }`}
              />
              Topological Wave DAG &amp; Speculative Engine
            </span>
            {activeRun?.completionTelemetry && (
              <>
                <span className="text-slate-600">·</span>
                <span className="text-gold tabular-nums">
                  {activeRun.completionTelemetry.speculativeTournamentWins} Speculative Wins
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-emerald-300 tabular-nums">
                  {activeRun.completionTelemetry.avgConsistencyAgreementPct}% Avg Consensus
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-400 tabular-nums">
                  {(activeRun.completionTelemetry.totalLatencyMs / 1000).toFixed(1)}s Total
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-slate-300">
            {isRunning
              ? latestTick?.stepLabel || 'Dispatching topological wave swarm via SSE stream...'
              : 'Topological critical-path DAG and speculative branch evaluations from latest orchestration.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isRunning && (
            <span className="px-2.5 py-1 rounded-sm bg-charcoal border border-white/15 font-mono text-[11px] text-amber-200 tabular-nums">
              {(elapsedMs / 1000).toFixed(1)}s
            </span>
          )}
          {isRunning && (
            <button
              type="button"
              onClick={executionPaused ? onResume : onPause}
              className={`px-3 py-1.5 rounded-sm border text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer ${
                executionPaused
                  ? 'bg-emerald-950/60 border-emerald-400/60 text-emerald-200 hover:bg-emerald-900/60'
                  : 'bg-amber-950/60 border-amber-400/60 text-amber-200 hover:bg-amber-900/60'
              }`}
            >
              {executionPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Resume Swarm
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pause Waves
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Real-Time Backend SSE Ticker Feed while Orchestrating */}
      {isRunning && (
        <div className="p-3 bg-charcoal border border-gold/30 rounded-sm space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
            <span className="text-gold">
              {executionPaused
                ? 'SWARM PAUSED AT WAVE BOUNDARY'
                : latestTick?.actorName || 'Gap Swarm Scheduler'}
            </span>
            <span className="text-sky-300">{liveProgressPct}%</span>
          </div>
          <div className="h-1.5 bg-void rounded-sm overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                executionPaused ? 'bg-amber-400' : 'bg-gradient-to-r from-sky-400 to-gold'
              }`}
              style={{ width: `${liveProgressPct}%` }}
            />
          </div>
          {recentTicks.length > 0 && (
            <div className="space-y-1 max-h-28 overflow-y-auto pt-1">
              {recentTicks.map((tick) => (
                <div
                  key={tick.id}
                  className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-300 border-b border-white/5 pb-1 last:border-0"
                >
                  <span className="truncate">
                    <span className="text-sky-300">[{tick.actorName}]</span>{' '}
                    {tick.stepLabel}
                    {tick.detail ? ` — ${tick.detail}` : ''}
                  </span>
                  <span className="text-slate-500 shrink-0 tabular-nums">
                    {new Date(tick.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Interactive SVG Topological Dependency Wave DAG */}
      {dagLayout && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-parchment">
              <Layers className="w-3.5 h-3.5 text-gold" />
              Topological Dependency DAG (Click Any Node to Inspect Speculative Candidates)
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-gold">
                <span className="w-2.5 h-0.5 bg-gold inline-block" /> Critical Path
              </span>
              <span className="inline-flex items-center gap-1 text-sky-300">
                <span className="w-2.5 h-0.5 bg-sky-400 inline-block" /> Wave Edge
              </span>
            </div>
          </div>

          <div className="bg-charcoal/80 border border-white/10 rounded-sm overflow-x-auto p-2">
            <div
              className="relative"
              style={{ width: dagLayout.width, height: dagLayout.height }}
            >
              {/* Wave Column Headers */}
              {dagLayout.waveKeys.map((wNum, idx) => (
                <div
                  key={wNum}
                  className="absolute top-1 text-[10px] font-mono uppercase tracking-widest text-slate-400"
                  style={{
                    left: dagLayout.PAD_X + idx * (dagLayout.COL_W + dagLayout.COL_GAP),
                    width: dagLayout.COL_W,
                  }}
                >
                  Wave {wNum}
                </div>
              ))}

              {/* Bezier SVG Edges */}
              <svg
                className="absolute inset-0 pointer-events-none"
                width={dagLayout.width}
                height={dagLayout.height}
              >
                {dagLayout.edges.map((e) => {
                  const dx = Math.max(26, (e.x2 - e.x1) * 0.55);
                  const d = `M ${e.x1} ${e.y1} C ${e.x1 + dx} ${e.y1}, ${
                    e.x2 - dx
                  } ${e.y2}, ${e.x2} ${e.y2}`;
                  return (
                    <path
                      key={e.id}
                      d={d}
                      fill="none"
                      stroke={e.critical ? '#D4AF37' : '#22D3EE'}
                      strokeWidth={e.critical ? 2 : 1.4}
                      strokeOpacity={e.critical ? 0.85 : 0.45}
                    />
                  );
                })}
              </svg>

              {/* Positioned DAG Nodes */}
              {Array.from(dagLayout.positions.values()).map(({ x, y, task }) => {
                const isSelected = selectedTaskId === task.id;
                const isSpeculative = (task.candidatesEvaluated?.length || 0) > 1;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() =>
                      setSelectedTaskId(isSelected ? null : task.id)
                    }
                    style={{
                      left: x,
                      top: y,
                      width: dagLayout.COL_W,
                      height: dagLayout.NODE_H,
                    }}
                    className={`absolute text-left p-2.5 rounded-sm border transition-all flex flex-col justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-gold/15 border-gold shadow-[0_0_16px_rgba(212,175,55,0.2)]'
                        : task.criticalPath
                        ? 'bg-void border-gold/45 hover:border-gold'
                        : 'bg-void border-white/15 hover:border-sky-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                      <span
                        className={
                          isSpeculative ? 'text-gold font-semibold' : 'text-sky-300'
                        }
                      >
                        {isSpeculative ? 'BEST-OF-2' : task.executionStrategy || 'DAG'}
                      </span>
                      <span className="text-emerald-300 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {task.qualityScore || 90}%
                      </span>
                    </div>

                    <div className="text-xs font-medium text-parchment line-clamp-2 leading-snug">
                      {task.title}
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400 tabular-nums">
                      <span className="truncate">{task.assignedAgentName}</span>
                      <span className="shrink-0">
                        {task.latencyMs ? `${task.latencyMs}ms` : `${task.tokensUsed || 0}t`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Node Speculative Candidate & Critic Trace Drawer */}
          {selectedTask && (
            <div className="p-3.5 bg-charcoal border border-gold/40 rounded-sm space-y-3 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-white/10">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-gold">
                    <span>WAVE {selectedTask.wave} NODE INSPECTOR</span>
                    {selectedTask.criticalPath && (
                      <span className="px-1.5 py-0.5 bg-gold/15 border border-gold/50 rounded-sm">
                        CRITICAL PATH
                      </span>
                    )}
                    {selectedTask.executionStrategy && (
                      <span className="px-1.5 py-0.5 bg-sky-950/60 border border-sky-400/40 text-sky-200 rounded-sm">
                        {selectedTask.executionStrategy}
                      </span>
                    )}
                  </div>
                  <h6 className="text-sm font-semibold text-parchment">
                    {selectedTask.title}
                  </h6>
                  <p className="text-slate-300">{selectedTask.agentOutputSummary || selectedTask.objective}</p>
                </div>

                <div className="flex items-center gap-2">
                  {onSpeculativeSolveTask && (
                    <button
                      type="button"
                      disabled={solvingTaskId === selectedTask.id}
                      onClick={() => onSpeculativeSolveTask(selectedTask)}
                      className="px-2.5 py-1.5 bg-gold/15 hover:bg-gold/25 border border-gold/60 text-gold rounded-sm text-[10px] font-mono uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Zap className="w-3 h-3" />
                      {solvingTaskId === selectedTask.id
                        ? 'Solving...'
                        : 'Re-Run Speculative Proof'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(null)}
                    aria-label="Close node inspector"
                    className="p-1.5 bg-void border border-white/15 rounded-sm text-slate-400 hover:text-parchment cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {selectedTask.candidatesEvaluated &&
              selectedTask.candidatesEvaluated.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {selectedTask.candidatesEvaluated.map((c) => (
                    <div
                      key={c.candidateId}
                      className={`p-2.5 rounded-sm border space-y-1 ${
                        c.selectedAsWinner
                          ? 'bg-gold/10 border-gold/55'
                          : 'bg-void border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="text-parchment font-semibold">
                          {c.approachLabel}
                        </span>
                        <span
                          className={
                            c.selectedAsWinner ? 'text-emerald-300' : 'text-slate-400'
                          }
                        >
                          {c.selectedAsWinner ? 'WINNER' : 'RUNNER-UP'} · {c.selfConfidence}%
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-sky-300">
                        <Cpu className="w-3 h-3 inline mr-1" />
                        {c.modelUsed} ({c.latencyMs}ms)
                      </div>
                      <p className="text-slate-300">{c.summary}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] font-mono text-slate-400">
                  Executed via topological wave lane ({selectedTask.assignedAgentName}). Click &ldquo;Re-Run Speculative Proof&rdquo; above to launch a Dual-Branch Tournament + Adversarial Critic proof on this sub-task.
                </p>
              )}

              {selectedTask.criticDefectsCaught &&
                selectedTask.criticDefectsCaught.length > 0 && (
                  <div className="p-2.5 bg-void border border-amber-400/30 rounded-sm space-y-1">
                    <div className="text-[10px] font-mono uppercase text-amber-300">
                      Critic Defects Resolved ({selectedTask.criticDefectsCaught.length})
                    </div>
                    <ul className="list-disc pl-4 text-slate-200 space-y-0.5">
                      {selectedTask.criticDefectsCaught.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
