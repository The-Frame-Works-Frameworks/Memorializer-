import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Compass,
  CornerUpLeft,
  Cpu,
  Eye,
  GitBranch,
  KeyRound,
  Layers,
  Loader2,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  Archive,
  BrowserAppAutomationTask,
  ExcursionFrame,
  ExoskeletonManifestTarget,
  TaskCardRecord,
} from '../types';
import {
  buildVibrationProvenance,
  compileArchivistDigest,
  ensureExoskeletonState,
  executeBrowserAppAutomationTask,
  getLoginVaultSecrets,
  morphTaskCardIslandToSkill,
  promoteLatentMemoryToArchive,
  pushSideExcursion,
  resolveExcursionFrame,
  routeThroughSpindleAndSpools,
  setPrimaryGoal,
} from '../services/exoskeletonService';
import { executeModernTaskCompletion, applyModernTaskCompletionToArchive } from '../services/karmaAgentService';
import { ClickTargetCircle } from './ClickTargetCircle';

interface ExoskeletonNervousSystemViewProps {
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
  onJumpManifest: (
    target: ExoskeletonManifestTarget,
    opts?: { entityId?: string; docName?: string }
  ) => void;
  onFeedReportToAdam?: (reportText: string) => void;
}

type ExoTab = 'islands' | 'loom' | 'latent' | 'archivist' | 'virtual';

export const ExoskeletonNervousSystemView: React.FC<ExoskeletonNervousSystemViewProps> = ({
  archive,
  onUpdateArchive,
  onJumpManifest,
  onFeedReportToAdam,
}) => {
  const [activeTab, setActiveTab] = useState<ExoTab>('islands');
  const [goalInput, setGoalInput] = useState('');
  const [excTitle, setExcTitle] = useState('');
  const [excWhy, setExcWhy] = useState('');
  const [spoolTitle, setSpoolTitle] = useState('');
  const [spoolContent, setSpoolContent] = useState('');
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [archivistBusy, setArchivistBusy] = useState(false);

  // Virtual-Screen & Digital Twin Task Form
  const [vsSurface, setVsSurface] = useState<BrowserAppAutomationTask['surfaceType']>('browser_tab');
  const [vsTitle, setVsTitle] = useState('');
  const [vsUrl, setVsUrl] = useState('https://');
  const [vsGoal, setVsGoal] = useState('');
  const [vsSecretId, setVsSecretId] = useState('');
  const [vsAdvocate, setVsAdvocate] = useState(true);
  const [vsBusy, setVsBusy] = useState(false);
  const [vsNotice, setVsNotice] = useState<string | null>(null);

  // Twin Profile editor
  const state = useMemo(() => ensureExoskeletonState(archive), [archive]);
  const [twinTone, setTwinTone] = useState(state.digitalTwin.preferredTone);
  const [twinFloor, setTwinFloor] = useState(state.digitalTwin.negotiationFloor);
  const [twinPriorities, setTwinPriorities] = useState(state.digitalTwin.corePriorities.join('\n'));
  const [twinSavedNotice, setTwinSavedNotice] = useState(false);

  const loginSecrets = useMemo(() => getLoginVaultSecrets(archive), [archive]);
  const taskCards = archive.taskCards || [];
  const activeIslands = useMemo(
    () => taskCards.filter((c) => c.islandStatus === 'active' || c.islandStatus === 'parallel_running' || c.status === 'EXECUTING'),
    [taskCards]
  );
  const morphedSkills = useMemo(
    () => taskCards.filter((c) => c.islandStatus === 'morphed_to_skill'),
    [taskCards]
  );

  const handleSetGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalInput.trim()) return;
    onUpdateArchive(
      setPrimaryGoal(archive, {
        title: goalInput.trim(),
        anchorManifest: 'exoskeleton',
      })
    );
    setGoalInput('');
  };

  const handleAddExcursion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!excTitle.trim()) return;
    const res = pushSideExcursion(archive, {
      title: excTitle.trim(),
      whyBranched: excWhy.trim() || 'Investigating side lead before returning to goal',
      originLabel: state.primaryGoal?.title.slice(0, 20) || 'Primary Goal',
      originManifest: state.primaryGoal?.anchorManifest || 'feed',
    });
    onUpdateArchive(res.archive);
    setExcTitle('');
    setExcWhy('');
  };

  const handleReturnExcursion = (exc: ExcursionFrame) => {
    const updated = resolveExcursionFrame(archive, exc.id);
    onUpdateArchive(updated);
    onJumpManifest(exc.originManifest, {
      entityId: exc.originEntityId,
      docName: exc.originDocName,
    });
  };

  const handleRunParallelOnIsland = async (card: TaskCardRecord) => {
    setBusyCardId(card.cardId);
    try {
      const syntheticWorkItem = {
        id: card.workItemId || card.cardId,
        title: card.title,
        nextAction: card.inferredTrueIntent || card.rawUserPrompt,
        suggestedAgent: 'Exoskeleton Parallel Agent',
      };
      const result = await executeModernTaskCompletion({
        workItem: syntheticWorkItem,
        entity: null,
        archive,
        preferPaidTier: false,
        enableBestOf3TieBreaker: false,
      });
      const updatedArch = applyModernTaskCompletionToArchive(archive, syntheticWorkItem.id, result);
      const winnerModel =
        result.candidatesEvaluated?.find((c) => c.selectedAsWinner)?.modelUsed || result.strategyUsed;
      const morphed = morphTaskCardIslandToSkill(updatedArch, card.cardId, [
        `Parallel winner: ${winnerModel}`,
        (result.executionSummary || result.deliverableArtifact || '').slice(0, 140),
      ]);
      onUpdateArchive(morphed.archive);
    } catch {
      // Fallback: morph locally with recorded trace
      const morphed = morphTaskCardIslandToSkill(archive, card.cardId, [
        'Recorded execution context onto Skill Roster',
      ]);
      onUpdateArchive(morphed.archive);
    } finally {
      setBusyCardId(null);
    }
  };

  const handleFeedSpools = (e: React.FormEvent) => {
    e.preventDefault();
    if (!spoolTitle.trim() && !spoolContent.trim()) return;
    const routed = routeThroughSpindleAndSpools(archive, {
      title: spoolTitle.trim() || 'Manual Spool Thread',
      content: spoolContent.trim() || spoolTitle.trim(),
      createTaskCardIsland: true,
    });
    onUpdateArchive(routed.archive);
    setSpoolTitle('');
    setSpoolContent('');
  };

  const handleRunArchivist = async () => {
    setArchivistBusy(true);
    try {
      const resp = await fetch('/api/exoskeleton/archivist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          primaryGoal: state.primaryGoal,
          excursions: state.excursionStack,
          spindleThreads: state.spindleThreads,
          spoolSegments: state.spoolSegments,
          latentBuffer: state.latentBuffer,
          digitalTwin: state.digitalTwin,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.report) {
          const nextState = ensureExoskeletonState(archive);
          const nextArch: Archive = {
            ...archive,
            exoskeletonState: {
              ...nextState,
              archivistReports: [data.report, ...nextState.archivistReports].slice(0, 25),
              lastArchivistSyncAt: new Date().toISOString(),
            },
          };
          onUpdateArchive(nextArch);
          onFeedReportToAdam?.(data.report.digest);
          return;
        }
      }
      const fallback = compileArchivistDigest(archive);
      onUpdateArchive(fallback.archive);
      onFeedReportToAdam?.(fallback.report.digest);
    } catch {
      const fallback = compileArchivistDigest(archive);
      onUpdateArchive(fallback.archive);
      onFeedReportToAdam?.(fallback.report.digest);
    } finally {
      setArchivistBusy(false);
    }
  };

  const handleQueueVirtualScreenTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vsTitle.trim() || !vsGoal.trim()) return;
    setVsBusy(true);
    setVsNotice(null);
    try {
      const selectedSecret = loginSecrets.find((s) => s.id === vsSecretId) || null;
      const res = await executeBrowserAppAutomationTask({
        archive,
        title: vsTitle.trim(),
        surfaceType: vsSurface,
        targetUrlOrApp: vsUrl.trim(),
        vaultSecret: selectedSecret,
        goalPrompt: vsGoal.trim(),
        representBestInterests: vsAdvocate,
      });
      onUpdateArchive(res.archive);
      setVsNotice(res.serverNotice);
      setVsTitle('');
      setVsGoal('');
    } catch (err: any) {
      setVsNotice(err?.message || 'Unable to dispatch virtual-screen task.');
    } finally {
      setVsBusy(false);
    }
  };

  const handleSaveTwinProfile = () => {
    const nextState = ensureExoskeletonState(archive);
    onUpdateArchive({
      ...archive,
      exoskeletonState: {
        ...nextState,
        digitalTwin: {
          ...nextState.digitalTwin,
          preferredTone: twinTone.trim(),
          negotiationFloor: twinFloor.trim(),
          corePriorities: twinPriorities
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          updatedAt: new Date().toISOString(),
        },
      },
    });
    setTwinSavedNotice(true);
    window.setTimeout(() => setTwinSavedNotice(false), 2200);
  };

  const toggleWatcher = () => {
    onUpdateArchive({
      ...archive,
      exoskeletonState: {
        ...state,
        watcherEnabled: !state.watcherEnabled,
      },
    });
  };

  const toggleDefaultParallel = () => {
    onUpdateArchive({
      ...archive,
      exoskeletonState: {
        ...state,
        defaultParallelHandoff: !state.defaultParallelHandoff,
      },
    });
  };

  const provenanceStamp = useMemo(
    () => buildVibrationProvenance(archive, ['exoskeleton-console']),
    [archive]
  );

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header Banner */}
      <div className="p-4 sm:p-5 bg-charcoal/85 border border-gold/30 rounded-sm flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-gold flex items-center gap-2">
            <Compass className="w-3.5 h-3.5" />
            Cognitive Exoskeleton &amp; Anticipatory Nervous System
          </div>
          <h3 className="text-2xl font-display text-parchment tracking-wide">
            E.T.H.E.R. → GOD → SPINDLE → SPOOLS · Provenance Loom
          </h3>
          <p className="text-xs font-mono text-slate-300">
            Vibration Stamp <span className="text-cyan-300">{provenanceStamp.threadSignatureHash}</span> ·{' '}
            <span className="text-gold">{provenanceStamp.kmNapsVector}</span> · Identity:{' '}
            <span className="text-parchment">{state.digitalTwin.userName}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleWatcher}
            className={`px-3 py-1.5 text-[11px] font-mono border rounded-sm cursor-pointer flex items-center gap-1.5 ${
              state.watcherEnabled
                ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                : 'bg-void border-white/15 text-slate-400'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            E.T.H.E.R. Watcher: {state.watcherEnabled ? 'ON' : 'PAUSED'}
          </button>

          <button
            type="button"
            onClick={toggleDefaultParallel}
            className={`px-3 py-1.5 text-[11px] font-mono border rounded-sm cursor-pointer flex items-center gap-1.5 ${
              state.defaultParallelHandoff
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                : 'bg-void border-white/15 text-slate-400'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            1-Click Parallel Default: {state.defaultParallelHandoff ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: 'islands' as const, label: `Goal, Excursions & Islands (${activeIslands.length + morphedSkills.length})`, Icon: Compass },
          { id: 'loom' as const, label: `E.T.H.E.R. → SPOOLS (${state.spoolSegments.length})`, Icon: GitBranch },
          { id: 'latent' as const, label: `Latent Space (${state.latentBuffer.filter((l) => l.promotionState !== 'dismissed').length})`, Icon: Layers },
          { id: 'archivist' as const, label: `Archivist & Parallel (${state.archivistReports.length})`, Icon: Sparkles },
          { id: 'virtual' as const, label: `24/7 Virtual Screens & Twin (${state.virtualScreens.length})`, Icon: Monitor },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-3 py-2 text-xs font-mono rounded-sm border flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === id
                ? 'bg-gold/15 border-gold text-gold'
                : 'bg-charcoal/50 border-white/10 text-slate-300 hover:text-parchment'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: GOAL, SIDE EXCURSIONS & TASK CARD ISLANDS -> IN-PLACE SKILL MORPH */}
      {activeTab === 'islands' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Primary Goal Anchor */}
            <div className="p-4 bg-charcoal/70 border border-gold/25 rounded-sm space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-widest text-gold">
                Primary Goal (North Star Anchor)
              </div>
              <div className="text-lg font-display text-parchment">
                {state.primaryGoal?.title || 'No primary goal anchored'}
              </div>
              <form onSubmit={handleSetGoal} className="flex gap-2">
                <input
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  placeholder="Lock new primary goal..."
                  className="flex-1 px-3 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment focus:border-gold outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-2 bg-gold/20 border border-gold/40 text-gold text-xs font-mono rounded-sm hover:bg-gold/30 cursor-pointer"
                >
                  Anchor
                </button>
              </form>
            </div>

            {/* Side Excursion Stack */}
            <div className="p-4 bg-charcoal/70 border border-cyan-400/25 rounded-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-widest text-cyan-300">
                  Side Excursion Stack ({state.excursionStack.filter((e) => !e.resolved).length} open)
                </span>
              </div>
              <form onSubmit={handleAddExcursion} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={excTitle}
                  onChange={(e) => setExcTitle(e.target.value)}
                  placeholder="Excursion title..."
                  className="px-2.5 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment focus:border-cyan-400 outline-none"
                />
                <input
                  value={excWhy}
                  onChange={(e) => setExcWhy(e.target.value)}
                  placeholder="Why branching?"
                  className="px-2.5 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment focus:border-cyan-400 outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-2 bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-mono rounded-sm hover:bg-cyan-500/30 cursor-pointer flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Branch
                </button>
              </form>

              <div className="space-y-2 max-h-40 overflow-y-auto">
                {state.excursionStack.filter((e) => !e.resolved).length === 0 ? (
                  <div className="text-xs font-mono text-slate-500">
                    On main track — no open side excursions.
                  </div>
                ) : (
                  state.excursionStack
                    .filter((e) => !e.resolved)
                    .map((exc) => (
                      <div
                        key={exc.id}
                        className="p-2.5 bg-void/80 border border-white/10 rounded-sm flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-parchment truncate">
                            {exc.title}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate">
                            Why: {exc.whyBranched} · Return → {exc.originLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleReturnExcursion(exc)}
                          className="px-2.5 py-1 bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[11px] font-mono rounded-sm shrink-0 cursor-pointer flex items-center gap-1"
                        >
                          <CornerUpLeft className="w-3 h-3" /> Return
                        </button>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>

          {/* Active Task Card Islands & In-Place Morphed Skills */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-mono uppercase tracking-widest text-gold">
                Task Card Islands → In-Place Skill Metamorphosis
              </h4>
              <span className="text-xs font-mono text-slate-400">
                Every active excursion/task logs here and morphs in-place into a Skill when earned
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {taskCards.slice(0, 12).map((card, idx) => {
                const isMorphed = card.islandStatus === 'morphed_to_skill';
                const isFirstActive = !isMorphed && idx === 0;
                return (
                  <div
                    key={card.cardId}
                    className={`p-4 rounded-sm border transition-all space-y-3 ${
                      isMorphed
                        ? 'bg-emerald-950/20 border-emerald-400/45'
                        : 'bg-charcoal/75 border-gold/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded-sm border mb-1.5 ${
                            isMorphed
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                          }`}
                        >
                          {isMorphed ? 'LEARNED SKILL (MORPHED IN-PLACE)' : `TASK CARD ISLAND · ${card.spindleDesignation || 'LIVE'}`}
                        </span>
                        <h5 className="text-sm font-semibold text-parchment">
                          {card.title}
                        </h5>
                      </div>
                      {card.provenance && (
                        <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                          {card.provenance.threadSignatureHash}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {isMorphed
                        ? `Now lives directly on the Skill Roster (${card.morphedSkillId || 'active'}) knowing ${(card.knownCapabilities || []).length} learned trigger/recovery capabilities.`
                        : card.inferredTrueIntent}
                    </p>

                    {(card.knownCapabilities && card.knownCapabilities.length > 0) && (
                      <div className="space-y-1 bg-void/70 p-2.5 rounded-sm border border-white/10">
                        <div className="text-[10px] font-mono uppercase text-slate-400">
                          {isMorphed ? 'Skill Knows:' : 'Recorded Steps & Signals:'}
                        </div>
                        {card.knownCapabilities.slice(0, 4).map((cap, kIdx) => (
                          <div key={kIdx} className="text-[11px] font-mono text-slate-200 truncate">
                            • {cap}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {!isMorphed ? (
                        <>
                          <ClickTargetCircle
                            active={isFirstActive && state.defaultParallelHandoff}
                            tone="emerald"
                            hint="Default 1-Click Parallel Handoff & In-Place Skill Morph"
                          >
                            <button
                              type="button"
                              onClick={() => handleRunParallelOnIsland(card)}
                              disabled={busyCardId === card.cardId}
                              className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-mono rounded-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {busyCardId === card.cardId ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Zap className="w-3.5 h-3.5" />
                              )}
                              <span>1-Click Parallel &amp; Morph</span>
                            </button>
                          </ClickTargetCircle>

                          <button
                            type="button"
                            onClick={() => {
                              const morphed = morphTaskCardIslandToSkill(archive, card.cardId);
                              onUpdateArchive(morphed.archive);
                            }}
                            className="px-3 py-1.5 bg-void border border-gold/35 text-gold text-xs font-mono rounded-sm hover:bg-gold/10 cursor-pointer"
                          >
                            Morph → Skill Here
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onJumpManifest('gap-orchestrator')}
                          className="px-3 py-1.5 bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-mono rounded-sm flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Active in Skill Roster →</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {taskCards.length === 0 && (
                <div className="col-span-full p-6 bg-charcoal/50 border border-white/10 rounded-sm text-center text-xs font-mono text-slate-400">
                  Branch an excursion, ask A.D.A.M., or spool a thread above to spawn your first live Task Card Island.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: E.T.H.E.R. -> GOD -> SPINDLE -> SPOOLS */}
      {activeTab === 'loom' && (
        <div className="space-y-5">
          <form onSubmit={handleFeedSpools} className="p-4 bg-charcoal/70 border border-cyan-400/25 rounded-sm space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-widest text-cyan-300">
              Feed Thread to SPINDLE → SPOOLS (Semantic Chopping + Next-Semic + Ordered Designation)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input
                value={spoolTitle}
                onChange={(e) => setSpoolTitle(e.target.value)}
                placeholder="Thread title (SPINDLE binds existing or creates new)..."
                className="px-3 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment focus:border-cyan-400 outline-none"
              />
              <input
                value={spoolContent}
                onChange={(e) => setSpoolContent(e.target.value)}
                placeholder="Paste multi-part thoughts, logs, or specs to chop into SPOOLS..."
                className="md:col-span-2 px-3 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment focus:border-cyan-400 outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-mono rounded-sm cursor-pointer"
            >
              Route via GOD → SPINDLE → Chop into SPOOLS
            </button>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* SPOOLS Segments */}
            <div className="p-4 bg-charcoal/70 border border-white/10 rounded-sm space-y-3">
              <div className="text-xs font-mono uppercase tracking-widest text-violet-300">
                SPOOLS Segments (Ordered Whole-Thread Preservation)
              </div>
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {state.spoolSegments.slice(0, 20).map((seg) => (
                  <div key={seg.id} className="p-3 bg-void/80 border border-violet-400/25 rounded-sm space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold text-gold">
                        {seg.orderedDesignation}
                      </span>
                      <span className="text-[10px] font-mono text-cyan-300">
                        {seg.provenance.threadSignatureHash} · {seg.provenance.kmNapsVector}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-parchment">{seg.semanticLabel}</div>
                    <p className="text-xs text-slate-300 leading-relaxed">{seg.contentSummary}</p>
                    <div className="text-[11px] font-mono text-violet-300">
                      ↳ {seg.nextSemicMeaning}
                    </div>
                  </div>
                ))}
                {state.spoolSegments.length === 0 && (
                  <div className="text-xs font-mono text-slate-500">
                    No Spool segments chopped yet.
                  </div>
                )}
              </div>
            </div>

            {/* E.T.H.E.R. + GOD Verdicts */}
            <div className="p-4 bg-charcoal/70 border border-white/10 rounded-sm space-y-3">
              <div className="text-xs font-mono uppercase tracking-widest text-cyan-300">
                Live E.T.H.E.R. Stream &amp; GOD Judgments
              </div>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {state.etherStream.slice(0, 20).map((frame) => (
                  <div key={frame.id} className="p-2.5 bg-void/80 border border-white/10 rounded-sm space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-gold">GOD: {frame.godJudgment.label}</span>
                      <span className="text-slate-400">
                        Z₄₂={frame.godJudgment.z42Lane} · Trust {frame.godJudgment.trustScore}%
                      </span>
                    </div>
                    <div className="text-xs text-slate-200">{frame.summary}</div>
                  </div>
                ))}
                {state.etherStream.length === 0 && (
                  <div className="text-xs font-mono text-slate-500">
                    E.T.H.E.R. stream listening across workspace navigation, Ask, Chat, and A.D.A.M. turns.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LATENT SPACE STAGING ("EARN THEIR NAME") */}
      {activeTab === 'latent' && (
        <div className="space-y-3">
          <p className="text-xs font-mono text-slate-300">
            Extended-context Latent Space buffers observations until they earn promotion (score ≥ 70%, reuse, or manual Pin), keeping permanent Brain memory clutter-free.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {state.latentBuffer
              .filter((l) => l.promotionState !== 'dismissed')
              .map((item) => (
                <div key={item.id} className="p-3.5 bg-charcoal/75 border border-violet-400/25 rounded-sm space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-parchment">{item.title}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-sm bg-violet-500/20 text-violet-200">
                      {item.promotionState.toUpperCase()} · {item.earnScore}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{item.summary}</p>
                  <div className="text-[10px] font-mono text-slate-400">
                    {item.spindleDesignation || 'SPINDLE'} · Reuses: {item.reuseCount} · {item.provenance.threadSignatureHash}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onUpdateArchive(promoteLatentMemoryToArchive(archive, item.id, 'entity'))}
                      className="px-2.5 py-1 bg-gold/20 border border-gold/40 text-gold text-[11px] font-mono rounded-sm cursor-pointer"
                    >
                      Pin → Brain Entity
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateArchive(promoteLatentMemoryToArchive(archive, item.id, 'skill'))}
                      className="px-2.5 py-1 bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-mono rounded-sm cursor-pointer"
                    >
                      Morph → Skill
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateArchive(promoteLatentMemoryToArchive(archive, item.id, 'dismiss'))}
                      className="px-2.5 py-1 bg-void border border-white/15 text-slate-400 text-[11px] font-mono rounded-sm cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 4: ARCHIVIST SYNTHESIS & PARALLEL CO-PILOT */}
      {activeTab === 'archivist' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-charcoal/70 border border-gold/25 rounded-sm">
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-gold">
                Archivist Continuous Report Feed → A.D.A.M.
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Synthesizes SPINDLE threads, SPOOLS bridges, Latent Space insights, and Parallel Handoff candidates straight into A.D.A.M.&apos;s active prompt.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunArchivist}
              disabled={archivistBusy}
              className="px-4 py-2 bg-gold/20 hover:bg-gold/30 border border-gold/50 text-gold text-xs font-mono rounded-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {archivistBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Synthesize &amp; Feed A.D.A.M.</span>
            </button>
          </div>

          <div className="space-y-3">
            {state.archivistReports.map((rep) => (
              <div key={rep.id} className="p-4 bg-charcoal/70 border border-white/10 rounded-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-parchment">{rep.title}</span>
                  <span className="text-[10px] font-mono text-emerald-300">
                    Fed to A.D.A.M. {rep.fedToAdamAt ? '✓' : ''}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{rep.digest}</p>
                {rep.recommendedNextMoves.length > 0 && (
                  <div className="text-[11px] font-mono text-cyan-200 space-y-0.5">
                    {rep.recommendedNextMoves.map((m, i) => (
                      <div key={i}>• {m}</div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: 24/7 VIRTUAL SCREENS, VAULT AUTH & DIGITAL TWIN ADVOCATE */}
      {activeTab === 'virtual' && (
        <div className="space-y-5">
          {/* Isolated Virtual Screen Slots */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {state.virtualScreens.map((slot) => (
              <div key={slot.slotId} className="p-3.5 bg-charcoal/75 border border-cyan-400/25 rounded-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-parchment">{slot.label}</span>
                  <span className="px-2 py-0.5 text-[10px] font-mono uppercase rounded-sm bg-cyan-500/15 border border-cyan-400/35 text-cyan-200">
                    {slot.status}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-gold truncate">{slot.currentUrlOrApp}</div>
                <p className="text-xs text-slate-300">{slot.activeTaskTitle}</p>
                <div className="text-[10px] font-mono text-slate-400">{slot.advocacyNote}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Dispatch Browser / Android Virtual Screen Runner */}
            <form onSubmit={handleQueueVirtualScreenTask} className="p-4 bg-charcoal/70 border border-emerald-400/30 rounded-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-widest text-emerald-300">
                  24/7 Isolated Browser / App Runner (Vault Blind Auth)
                </span>
                <button
                  type="button"
                  onClick={() => onJumpManifest('vault')}
                  className="text-[11px] font-mono text-gold hover:underline cursor-pointer flex items-center gap-1"
                >
                  <KeyRound className="w-3 h-3" /> Open Login Vault
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'browser_tab', label: 'Browser Tab' },
                  { id: 'android_virtual_display', label: 'Android V-Screen' },
                  { id: 'vault_proxy', label: 'Vault Proxy' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVsSurface(opt.id)}
                    className={`px-2 py-1.5 text-[11px] font-mono border rounded-sm cursor-pointer ${
                      vsSurface === opt.id
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-void border-white/15 text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <input
                value={vsTitle}
                onChange={(e) => setVsTitle(e.target.value)}
                placeholder="Task title (e.g., Check billing portal & negotiate renewal)"
                className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment outline-none focus:border-emerald-400"
              />
              <input
                value={vsUrl}
                onChange={(e) => setVsUrl(e.target.value)}
                placeholder="Target URL or Android App Package"
                className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment outline-none focus:border-emerald-400"
              />
              <select
                value={vsSecretId}
                onChange={(e) => setVsSecretId(e.target.value)}
                className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs font-mono text-parchment outline-none focus:border-emerald-400"
              >
                <option value="">No Vault Login Selected (Public / Active Session)</option>
                {loginSecrets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.key} ({s.usernameOrEmail || s.category}) — {s.accessTier || 'T1'}
                  </option>
                ))}
              </select>
              <textarea
                value={vsGoal}
                onChange={(e) => setVsGoal(e.target.value)}
                rows={2}
                placeholder="What should your Digital Twin accomplish while representing your best interests?"
                className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment outline-none focus:border-emerald-400"
              />
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vsAdvocate}
                  onChange={(e) => setVsAdvocate(e.target.checked)}
                />
                <span>Represent my identity, tone &amp; best interests (Digital Twin Mandate)</span>
              </label>

              <button
                type="submit"
                disabled={vsBusy}
                className="w-full px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-mono rounded-sm cursor-pointer flex items-center justify-center gap-2"
              >
                {vsBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                <span>Dispatch to Isolated Virtual Screen</span>
              </button>

              {vsNotice && (
                <div className="p-2.5 bg-void border border-emerald-400/30 rounded-sm text-xs font-mono text-emerald-200">
                  {vsNotice}
                </div>
              )}

              <div className="text-[11px] font-mono text-slate-400">
                Note: Browser-tab tasks queue to your Chromium Extension worker; Android V-Screen tasks queue to your paired Termux/Android daemon; Vault Proxy checks run immediately server-side.
              </div>
            </form>

            {/* Digital Twin Best-Interest Profile */}
            <div className="p-4 bg-charcoal/70 border border-gold/25 rounded-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-widest text-gold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Digital Twin Advocate Profile ({state.digitalTwin.userName})
                </span>
                {twinSavedNotice && (
                  <span className="text-[11px] font-mono text-emerald-300">Saved ✓</span>
                )}
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] font-mono text-slate-400">
                  Communication Voice &amp; Stance
                </label>
                <input
                  value={twinTone}
                  onChange={(e) => setTwinTone(e.target.value)}
                  className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment outline-none focus:border-gold"
                />
                <label className="block text-[11px] font-mono text-slate-400">
                  Negotiation Floor / Red Lines
                </label>
                <input
                  value={twinFloor}
                  onChange={(e) => setTwinFloor(e.target.value)}
                  className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment outline-none focus:border-gold"
                />
                <label className="block text-[11px] font-mono text-slate-400">
                  Best-Interest Priorities (one per line)
                </label>
                <textarea
                  value={twinPriorities}
                  onChange={(e) => setTwinPriorities(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 bg-void border border-white/15 rounded-sm text-xs text-parchment outline-none focus:border-gold"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveTwinProfile}
                className="px-4 py-2 bg-gold/20 hover:bg-gold/30 border border-gold/50 text-gold text-xs font-mono rounded-sm cursor-pointer"
              >
                Save Digital Twin Mandate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
