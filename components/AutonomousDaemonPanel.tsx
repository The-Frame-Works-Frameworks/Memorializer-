import React, { useEffect, useState } from 'react';
import {
  Play,
  RefreshCw,
  Shield,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileCode2,
  Pause,
  Zap,
} from 'lucide-react';
import type {
  Archive,
  AutonomousEvolutionCycle,
  CodeEvolutionProposal,
  DaemonFunctionConfig,
} from '../types';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import {
  addFreeCodingRouter,
  testRouterFailover,
  updateFreeCodingRouter,
} from '../services/daemonClientService';
import { applyCodeEvolutionPatch } from '../services/selfControlService';

interface AutonomousDaemonPanelProps {
  archive: Archive;
  onUpdateArchive: (updated: Archive) => void;
}

const CADENCE_OPTIONS = [
  { label: '1m', ms: 60_000 },
  { label: '2m', ms: 120_000 },
  { label: '3m', ms: 180_000 },
  { label: '5m', ms: 300_000 },
];

export const AutonomousDaemonPanel: React.FC<AutonomousDaemonPanelProps> = ({
  archive,
  onUpdateArchive,
}) => {
  const {
    daemonState,
    refreshDaemonState,
    updateDaemonLaneConfig,
    triggerDaemonLane,
    toggleDaemonKill,
  } = useAdamRiftSession();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyLaneId, setBusyLaneId] = useState<string | null>(null);
  const [routerBusy, setRouterBusy] = useState(false);
  const [routerMessage, setRouterMessage] = useState<string | null>(null);
  const [showAddRouter, setShowAddRouter] = useState(false);
  const [newRouterLabel, setNewRouterLabel] = useState('');
  const [newRouterModel, setNewRouterModel] = useState('');
  const [newRouterUrl, setNewRouterUrl] = useState('');
  const [newRouterKey, setNewRouterKey] = useState('');
  const [applyingCyclePatchId, setApplyingCyclePatchId] = useState<string | null>(null);
  const [expandedCycleId, setExpandedCycleId] = useState<string | null>(null);

  useEffect(() => {
    refreshDaemonState();
    const t = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, [refreshDaemonState]);

  const functions = daemonState?.functions || [];
  const routers = daemonState?.routers || [];
  const activeCount = functions.filter((f) => f.enabled).length;
  const cycles: AutonomousEvolutionCycle[] =
    archive.autonomousEvolutionCycles && archive.autonomousEvolutionCycles.length > 0
      ? archive.autonomousEvolutionCycles
      : daemonState?.recentCycles || [];

  const formatCooldownSec = (iso?: string) => {
    if (!iso) return 0;
    return Math.max(0, Math.ceil((Date.parse(iso) - nowMs) / 1000));
  };

  const handleToggleEnabled = async (fn: DaemonFunctionConfig) => {
    setBusyLaneId(fn.functionId);
    try {
      await updateDaemonLaneConfig(fn.functionId, { enabled: !fn.enabled });
    } finally {
      setBusyLaneId(null);
    }
  };

  const handleToggleApex = async (fn: DaemonFunctionConfig) => {
    setBusyLaneId(fn.functionId);
    try {
      await updateDaemonLaneConfig(fn.functionId, {
        apexInstructionsEnabled: !fn.apexInstructionsEnabled,
      });
    } finally {
      setBusyLaneId(null);
    }
  };

  const handleTrigger = async (fn: DaemonFunctionConfig) => {
    setBusyLaneId(fn.functionId);
    try {
      await triggerDaemonLane(fn.functionId);
    } finally {
      setBusyLaneId(null);
    }
  };

  const handleTestFailover = async () => {
    if (routerBusy) return;
    setRouterBusy(true);
    setRouterMessage(null);
    try {
      const res = await testRouterFailover();
      setRouterMessage(
        `Failover verified (${res.failoverCount} switch) -> ${res.routerUsed}`
      );
      await refreshDaemonState();
    } catch (err: any) {
      setRouterMessage(err?.message || 'Router failover check failed.');
    } finally {
      setRouterBusy(false);
    }
  };

  const handleAddRouter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRouterLabel.trim() || !newRouterModel.trim() || !newRouterUrl.trim()) return;
    setRouterBusy(true);
    setRouterMessage(null);
    try {
      await addFreeCodingRouter({
        label: newRouterLabel.trim(),
        model: newRouterModel.trim(),
        endpointUrl: newRouterUrl.trim(),
        apiKey: newRouterKey.trim(),
      });
      setNewRouterLabel('');
      setNewRouterModel('');
      setNewRouterUrl('');
      setNewRouterKey('');
      setShowAddRouter(false);
      setRouterMessage('Added free coding router to automatic pool.');
      await refreshDaemonState();
    } catch (err: any) {
      setRouterMessage(err?.message || 'Unable to add router.');
    } finally {
      setRouterBusy(false);
    }
  };

  const handleApplyCyclePatch = async (cycle: AutonomousEvolutionCycle) => {
    if (!cycle.codePatch || applyingCyclePatchId) return;
    setApplyingCyclePatchId(cycle.id);
    try {
      const propId = `prop-cycle-${cycle.id}`;
      const proposal: CodeEvolutionProposal = {
        id: propId,
        title: cycle.codePatch.title,
        description: cycle.codePatch.description,
        targetPath: cycle.codePatch.targetPath,
        patchMode: cycle.codePatch.patchMode,
        searchSnippet: cycle.codePatch.searchSnippet,
        replacementCode: cycle.codePatch.replacementCode,
        status: 'PENDING_REVIEW',
        createdAt: cycle.completedAt,
      };
      await applyCodeEvolutionPatch(proposal);
      const nextEvolutions = (archive.codeEvolutions || []).map((ev) =>
        ev.id === propId || ev.id === `prop-gap-${cycle.gapRun?.id || ''}`
          ? { ...ev, status: 'APPLIED' as const, appliedAt: new Date().toISOString() }
          : ev
      );
      onUpdateArchive({ ...archive, codeEvolutions: nextEvolutions });
    } catch (err: any) {
      setRouterMessage(err?.message || 'Failed to apply staged patch.');
    } finally {
      setApplyingCyclePatchId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Independent Per-Function Always-On Checklist */}
      <section className="bg-void border border-white/10 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="space-y-0.5">
            <h4 className="text-sm font-semibold text-parchment">
              Always-On Per-Function Automation Checklist
            </h4>
            <p className="text-xs text-slate-400">
              Toggle each autonomous function on or off independently. Each lane manages its own elastic parallel worker spawns, skill synthesis, condition verification, and load-safe backoff.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
            <span className="text-slate-300">
              {activeCount}/{functions.length || 6} active
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-sky-300">
              Slots {daemonState?.activeServerSlots ?? 0}/{daemonState?.maxConcurrentServerWorkers ?? 6}
            </span>
            <button
              type="button"
              onClick={() => toggleDaemonKill(!(daemonState?.globalKillSwitch ?? false))}
              className={`px-3 py-1.5 rounded-md border text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                daemonState?.globalKillSwitch
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/25'
                  : 'bg-charcoal border-white/15 text-slate-200 hover:border-rose-400/50 hover:text-rose-200'
              }`}
            >
              {daemonState?.globalKillSwitch ? (
                <>
                  <Play className="w-3 h-3" />
                  Resume All Lanes
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" />
                  Pause All Lanes
                </>
              )}
            </button>
          </div>
        </div>

        <div className="divide-y divide-white/10 border border-white/10 rounded-md bg-charcoal overflow-hidden">
          {functions.map((fn) => {
            const cooldownSec = formatCooldownSec(fn.cooldownUntil);
            const busy = busyLaneId === fn.functionId;
            return (
              <div
                key={fn.functionId}
                className="px-3 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={fn.enabled}
                    disabled={busy}
                    onChange={() => handleToggleEnabled(fn)}
                    aria-label={`Toggle ${fn.label}`}
                    className="mt-0.5 h-4 w-4 accent-amber-400 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-parchment">{fn.label}</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {fn.running
                          ? `Running · ${fn.activeWorkers} workers`
                          : cooldownSec > 0
                          ? `Backoff ${cooldownSec}s`
                          : fn.enabled
                          ? `Armed · ${fn.totalCyclesCompleted} cycles`
                          : 'Off'}
                      </span>
                      {fn.synthesizedSkillsCount > 0 && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="font-mono text-[11px] text-emerald-300 tabular-nums">
                            +{fn.synthesizedSkillsCount} skills
                          </span>
                        </>
                      )}
                      {fn.lastRouterUsed && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="font-mono text-[11px] text-sky-300">
                            {fn.lastRouterUsed}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      {fn.lastError
                        ? `Last backoff: ${fn.lastError}`
                        : fn.lastSummary || fn.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-6 lg:pl-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleApex(fn)}
                    className={`px-2 py-1 rounded border text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer ${
                      fn.apexInstructionsEnabled
                        ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                        : 'bg-void border-white/10 text-slate-400'
                    }`}
                    title="Toggle APEX defense-grade instructions for this lane"
                  >
                    <Shield className="w-3 h-3" />
                    APEX {fn.apexInstructionsEnabled ? 'On' : 'Off'}
                  </button>

                  <select
                    aria-label={`Max parallel workers for ${fn.label}`}
                    value={fn.maxParallelWorkers}
                    onChange={(e) =>
                      updateDaemonLaneConfig(fn.functionId, {
                        maxParallelWorkers: Number(e.target.value),
                      })
                    }
                    className="bg-void border border-white/15 rounded px-2 py-1 text-[11px] font-mono text-slate-200 cursor-pointer"
                  >
                    {[2, 4, 6, 8].map((n) => (
                      <option key={n} value={n}>
                        Max {n} spawns
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={`Cadence for ${fn.label}`}
                    value={fn.cadenceMs}
                    onChange={(e) =>
                      updateDaemonLaneConfig(fn.functionId, {
                        cadenceMs: Number(e.target.value),
                      })
                    }
                    className="bg-void border border-white/15 rounded px-2 py-1 text-[11px] font-mono text-slate-200 cursor-pointer"
                  >
                    {CADENCE_OPTIONS.map((c) => (
                      <option key={c.ms} value={c.ms}>
                        Every {c.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={fn.running || busy}
                    onClick={() => handleTrigger(fn)}
                    className="px-2.5 py-1 bg-void hover:bg-white/5 border border-white/15 text-parchment rounded text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  >
                    {fn.running ? (
                      <RefreshCw className="w-3 h-3 animate-spin text-amber-300" />
                    ) : (
                      <Play className="w-3 h-3 text-emerald-300" />
                    )}
                    Run Now
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Automatic Free Coding Router Switcher */}
      <section className="bg-void border border-white/10 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div>
            <h5 className="text-xs font-mono uppercase tracking-wider text-parchment flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              Automatic Free Coding Router Switcher ({routers.filter((r) => r.status === 'READY').length} Ready)
            </h5>
            <p className="text-[11px] text-slate-400">
              Rotates automatically across free coding routers on 429 rate limits, 5xx errors, or timeouts with exponential cooldowns.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={routerBusy}
              onClick={handleTestFailover}
              className="px-2.5 py-1 bg-charcoal hover:bg-white/5 border border-white/15 text-xs text-slate-200 rounded cursor-pointer disabled:opacity-50"
            >
              {routerBusy ? 'Testing...' : 'Test Failover'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddRouter((prev) => !prev)}
              className="px-2.5 py-1 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-xs text-amber-100 rounded inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add Router
            </button>
          </div>
        </div>

        {routerMessage && (
          <div className="px-3 py-2 bg-charcoal border border-white/10 rounded text-xs font-mono text-sky-200">
            {routerMessage}
          </div>
        )}

        {showAddRouter && (
          <form
            onSubmit={handleAddRouter}
            className="p-3 bg-charcoal border border-white/10 rounded-md grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
          >
            <input
              type="text"
              value={newRouterLabel}
              onChange={(e) => setNewRouterLabel(e.target.value)}
              placeholder="Label (e.g. OpenRouter Qwen Coder)"
              className="bg-void border border-white/15 rounded px-2.5 py-1.5 text-parchment"
            />
            <input
              type="text"
              value={newRouterModel}
              onChange={(e) => setNewRouterModel(e.target.value)}
              placeholder="Model ID (e.g. qwen/qwen3-coder:free)"
              className="bg-void border border-white/15 rounded px-2.5 py-1.5 text-parchment font-mono"
            />
            <input
              type="url"
              value={newRouterUrl}
              onChange={(e) => setNewRouterUrl(e.target.value)}
              placeholder="https://... OpenAI-compatible completions URL"
              className="bg-void border border-white/15 rounded px-2.5 py-1.5 text-parchment font-mono"
            />
            <div className="flex gap-2">
              <input
                type="password"
                value={newRouterKey}
                onChange={(e) => setNewRouterKey(e.target.value)}
                placeholder="API key (stored server-side)"
                className="flex-1 bg-void border border-white/15 rounded px-2.5 py-1.5 text-parchment"
              />
              <button
                type="submit"
                disabled={routerBusy}
                className="px-3 py-1.5 bg-emerald-500/20 border border-emerald-400/50 text-emerald-100 rounded cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-white/10 border border-white/10 rounded-md bg-charcoal overflow-hidden">
          {routers.map((r) => {
            const cd = formatCooldownSec(r.cooldownUntil);
            return (
              <div
                key={r.id}
                className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={r.enabled}
                    onChange={() =>
                      updateFreeCodingRouter({ routerId: r.id, enabled: !r.enabled }).then(
                        refreshDaemonState
                      )
                    }
                    aria-label={`Toggle ${r.label}`}
                    className="h-3.5 w-3.5 accent-sky-400 cursor-pointer"
                  />
                  <span className="font-medium text-parchment truncate">{r.label}</span>
                  <span className="font-mono text-[11px] text-slate-400">{r.model}</span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                  {r.lastLatencyMs ? (
                    <span className="text-slate-400">{r.lastLatencyMs}ms</span>
                  ) : null}
                  <span className="text-slate-400">
                    {r.successCount} ok · {r.failoverCount} switch
                  </span>
                  <span
                    className={
                      r.status === 'READY'
                        ? 'text-emerald-300'
                        : r.status === 'COOLDOWN'
                        ? 'text-amber-300'
                        : 'text-slate-500'
                    }
                  >
                    {r.status === 'COOLDOWN'
                      ? `COOLDOWN ${cd}s`
                      : !r.hasKeyConfigured
                      ? 'NO KEY'
                      : r.status}
                  </span>
                  {r.status === 'COOLDOWN' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateFreeCodingRouter({
                          routerId: r.id,
                          resetCooldown: true,
                        }).then(refreshDaemonState)
                      }
                      className="text-sky-300 hover:text-sky-200 underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Autonomous Self-Evolution & Chained Next-Action Ledger */}
      {cycles.length > 0 && (
        <section className="bg-void border border-white/10 rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <h5 className="text-xs font-mono uppercase tracking-wider text-parchment">
              Autonomous Self-Evolution &amp; Skill Synthesis Ledger ({cycles.length})
            </h5>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {(archive.synthesizedSkills || []).length} persistent skills added
            </span>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {cycles.slice(0, 12).map((cy) => {
              const isOpen = expandedCycleId === cy.id;
              const propId = `prop-cycle-${cy.id}`;
              const patchApplied = (archive.codeEvolutions || []).some(
                (ev) =>
                  (ev.id === propId || ev.id === `prop-gap-${cy.gapRun?.id || ''}`) &&
                  ev.status === 'APPLIED'
              );
              return (
                <div
                  key={cy.id}
                  className="p-3 bg-charcoal border border-white/10 rounded-md text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                      <span className="text-amber-300">{cy.mode}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-sky-300">{cy.routerUsed}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">
                        {cy.spawnedWorkerNames.length} workers · +{cy.synthesizedSkills.length} skills
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedCycleId(isOpen ? null : cy.id)}
                      className="text-[11px] font-mono text-sky-300 hover:text-sky-200 cursor-pointer"
                    >
                      {isOpen ? 'Hide Trace' : 'Inspect Trace'}
                    </button>
                  </div>

                  <p className="text-parchment">{cy.executionSummary}</p>
                  <p className="text-[11px] text-slate-300">
                    Next queued action: {cy.nextAction}
                  </p>

                  {cy.actualizedConditions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                      {cy.actualizedConditions.map((cond) => (
                        <span
                          key={cond.conditionId}
                          className={`inline-flex items-center gap-1 ${
                            cond.status === 'SATISFIED'
                              ? 'text-emerald-300'
                              : cond.status === 'DEFERRED_BACKOFF'
                              ? 'text-amber-300'
                              : 'text-slate-400'
                          }`}
                        >
                          {cond.status === 'SATISFIED' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : cond.status === 'DEFERRED_BACKOFF' ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {cond.statement.slice(0, 48)}
                        </span>
                      ))}
                    </div>
                  )}

                  {isOpen && (
                    <div className="pt-2 border-t border-white/10 space-y-1.5 text-[11px] text-slate-300">
                      <div>
                        <span className="font-mono text-slate-400">Monologue: </span>
                        {cy.internalMonologue}
                      </div>
                      <div>
                        <span className="font-mono text-slate-400">Self-Improvement: </span>
                        {cy.selfImprovementInsight}
                      </div>
                      {cy.synthesizedSkills.length > 0 && (
                        <div>
                          <span className="font-mono text-emerald-300">Synthesized Skills: </span>
                          {cy.synthesizedSkills.map((s) => `${s.name} (${s.description})`).join(' · ')}
                        </div>
                      )}
                      {cy.codePatch && (
                        <div className="pt-1 flex items-center justify-between gap-2">
                          <span className="font-mono text-sky-300 inline-flex items-center gap-1">
                            <FileCode2 className="w-3.5 h-3.5" />
                            Staged patch: {cy.codePatch.targetPath}
                          </span>
                          <button
                            type="button"
                            disabled={patchApplied || applyingCyclePatchId === cy.id}
                            onClick={() => handleApplyCyclePatch(cy)}
                            className="px-2.5 py-1 bg-sky-500/20 border border-sky-400/50 text-sky-100 rounded cursor-pointer disabled:opacity-50"
                          >
                            {patchApplied
                              ? 'Applied'
                              : applyingCyclePatchId === cy.id
                              ? 'Applying...'
                              : 'Apply Code Upgrade'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
