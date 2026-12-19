import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Infinity as InfinityIcon,
  Layers,
  Loader2,
  Lock,
  Monitor,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  ActualizationStepBinding,
  Archive,
  ExoskeletonManifestTarget,
  FourthDimStage,
  PropagationRunRecord,
} from '../types';
import {
  actualizeBindingParallel,
  ADAM_OPERATOR_EMAIL,
  buildAutoFeederSnapshot,
  buildFreeReinContinuationSeed,
  compilePropagationIndex,
  DELIVERABLES_INDEX_MASTER_PROMPT,
  ensurePropagationState,
  FULL_PROMPT_GENESIS_ARCHIVE_SPEC,
  ingestDiscombobulateAbsorb,
  retroactivelyVetoCycle,
  runContinuous4dCycle,
  runValidationCheck,
  verifyCycleAsAdam,
} from '../services/propagationService';
import { auth } from '../lib/firebase';
import { ClickTargetCircle } from './ClickTargetCircle';
import { LivingTreeTransmutationHUD } from './LivingTreeTransmutationHUD';

interface PropagationStudioViewProps {
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
  onFeedToAdam?: (seedText: string) => void;
  onJumpManifest?: (target: ExoskeletonManifestTarget) => void;
}

type StudioStageTab = 'feeder' | 'index' | 'actualizer';
type PromptToolkitTab = 'master_prompt' | 'prompt_genesis_meta';

const FOUR_D_STAGES: { id: FourthDimStage; label: string; desc: string }[] = [
  { id: 'ingest', label: '1. Ingest', desc: 'Capture raw signals' },
  { id: 'discombobulate', label: '2. Discombobulate', desc: 'Expose contradictions' },
  { id: 'absorb', label: '3. Absorb', desc: 'Extract invariants' },
  { id: 'synthesize', label: '4. Synthesize', desc: 'Recursive 6-section index' },
  { id: 'assimilate', label: '5. Assimilate', desc: 'Sandbox parallel execution' },
];

export const PropagationStudioView: React.FC<PropagationStudioViewProps> = ({
  archive,
  onUpdateArchive,
  onFeedToAdam,
  onJumpManifest,
}) => {
  const propState = useMemo(() => ensurePropagationState(archive), [archive]);
  const feederItems = useMemo(() => buildAutoFeederSnapshot(archive), [archive]);
  const currentOperatorEmail = auth?.currentUser?.email || ADAM_OPERATOR_EMAIL;

  const [mobileStage, setMobileStage] = useState<StudioStageTab>('feeder');
  const [showGenesisDrawer, setShowGenesisDrawer] = useState(false);
  const [showMasterPromptModal, setShowMasterPromptModal] = useState(false);
  const [promptToolkitTab, setPromptToolkitTab] = useState<PromptToolkitTab>('master_prompt');

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    feederItems.forEach((f) => {
      if (f.defaultSelected) map[f.id] = true;
    });
    return map;
  });

  useEffect(() => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      feederItems.forEach((f) => {
        if (next[f.id] === undefined && f.defaultSelected) {
          next[f.id] = true;
        }
      });
      return next;
    });
  }, [feederItems]);

  // 4D Manifold Intake Form
  const [intakeLabel, setIntakeLabel] = useState('');
  const [intakeUrl, setIntakeUrl] = useState('');
  const [intakeRawText, setIntakeRawText] = useState('');
  const [customSeed, setCustomSeed] = useState('');
  const [ingestBusy, setIngestBusy] = useState(false);
  const [ingestNotice, setIngestNotice] = useState<string | null>(null);

  // Synthesizer State
  const [compileBusy, setCompileBusy] = useState(false);
  const [compilePhaseIdx, setCompilePhaseIdx] = useState(0);
  const [activeRunId, setActiveRunId] = useState<string>(
    propState.activeRunId || propState.propagationRuns[0]?.id || ''
  );

  // Continuous Non-Stop Loop + Assimilator + Veto State
  const [loopPulseBusy, setLoopPulseBusy] = useState(false);
  const [busyBindingId, setBusyBindingId] = useState<string | null>(null);
  const [batchActualizeBusy, setBatchActualizeBusy] = useState(false);
  const [busyCheckId, setBusyCheckId] = useState<string | null>(null);
  const [vetoReasonInput, setVetoReasonInput] = useState('');
  const [governanceBanner, setGovernanceBanner] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    s1: true,
    s2: true,
    s3: false,
    s4: true,
    s5: true,
    s6: true,
    s7: true,
    s8: true,
    s9: true,
    s10: true,
  });

  const activeRun: PropagationRunRecord | null =
    propState.propagationRuns.find((r) => r.id === activeRunId) ||
    propState.propagationRuns[0] ||
    null;

  const selectedFeedItems = useMemo(
    () => feederItems.filter((f) => Boolean(selectedIds[f.id])),
    [feederItems, selectedIds]
  );

  // Keep latest refs so continuous non-stop loop never uses stale closures
  const latestArchiveRef = useRef(archive);
  latestArchiveRef.current = archive;
  const loopBusyRef = useRef(false);

  const triggerContinuousCycle = async () => {
    if (loopBusyRef.current) return;
    loopBusyRef.current = true;
    setLoopPulseBusy(true);
    try {
      const res = await runContinuous4dCycle(latestArchiveRef.current, {
        selectedFeedItems: selectedFeedItems.length > 0 ? selectedFeedItems : feederItems.slice(0, 8),
        customPromptSeed: customSeed.trim(),
      });
      onUpdateArchive(res.archive);
      setActiveRunId(res.run.id);
    } catch {
      // Non-stop loop never halts fatally on a transient error
    } finally {
      loopBusyRef.current = false;
      setLoopPulseBusy(false);
    }
  };

  // Continuous Always-On 4D Propagation Loop
  useEffect(() => {
    if (!propState.continuousLoopEnabled) return;
    const ms = Math.max(20000, (propState.loopIntervalSeconds || 35) * 1000);
    const id = window.setInterval(() => {
      if (!loopBusyRef.current && !compileBusy && !ingestBusy && !batchActualizeBusy) {
        triggerContinuousCycle().catch(() => {});
      }
    }, ms);
    return () => window.clearInterval(id);
  }, [
    propState.continuousLoopEnabled,
    propState.loopIntervalSeconds,
    compileBusy,
    ingestBusy,
    batchActualizeBusy,
  ]);

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleToggleContinuousLoop = () => {
    onUpdateArchive({
      ...archive,
      propagationState: {
        ...propState,
        continuousLoopEnabled: !propState.continuousLoopEnabled,
      },
    });
  };

  const handle4dIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intakeRawText.trim() && !intakeUrl.trim()) return;
    setIngestBusy(true);
    setIngestNotice(null);
    try {
      const res = await ingestDiscombobulateAbsorb(archive, {
        rawText: intakeRawText.trim(),
        sourceLabel:
          intakeLabel.trim() ||
          (intakeUrl.trim() ? `4D Probe: ${intakeUrl.trim().slice(0, 32)}` : '4D Manifold Stream'),
        intakeSurface: intakeUrl.trim() ? 'url_probe' : 'paste_or_note',
        urlToProbe: intakeUrl.trim() || undefined,
      });
      onUpdateArchive(res.archive);
      setIngestNotice(
        `Discombobulated & absorbed ${res.record.absorbedUnits.length} structural units (${res.record.absorptionYieldPct}% yield) via ${res.routerUsed}.`
      );
      setIntakeLabel('');
      setIntakeUrl('');
      setIntakeRawText('');
    } catch (err: any) {
      setIngestNotice(err?.message || '4D absorption encountered an error.');
    } finally {
      setIngestBusy(false);
    }
  };

  const handleCompileIndex = async (recursiveRefineFrom?: PropagationRunRecord | null) => {
    setCompileBusy(true);
    setCompilePhaseIdx(0);
    const phaseTimer = window.setInterval(() => {
      setCompilePhaseIdx((p) => (p + 1) % 4);
    }, 850);
    try {
      const res = await compilePropagationIndex(archive, {
        selectedFeedItems:
          selectedFeedItems.length > 0 ? selectedFeedItems : feederItems.slice(0, 6),
        customPromptSeed: customSeed.trim(),
        previousRun: recursiveRefineFrom || null,
        masterPromptTemplate: DELIVERABLES_INDEX_MASTER_PROMPT,
      });
      onUpdateArchive(res.archive);
      setActiveRunId(res.run.id);
      setMobileStage('index');
    } finally {
      window.clearInterval(phaseTimer);
      setCompileBusy(false);
    }
  };

  const handleActualizeSingle = async (
    binding: ActualizationStepBinding,
    surfaceOverride?: ActualizationStepBinding['surface']
  ) => {
    if (!activeRun) return;
    setBusyBindingId(binding.id);
    try {
      const next = await actualizeBindingParallel(
        archive,
        activeRun.id,
        binding.id,
        surfaceOverride
      );
      onUpdateArchive(next);
    } finally {
      setBusyBindingId(null);
    }
  };

  const handleActualizeAllParallel = async () => {
    if (!activeRun || batchActualizeBusy) return;
    const pending = activeRun.actualizationBindings.filter(
      (b) => b.status !== 'verified' && b.status !== 'vetoed_rolled_back'
    );
    if (pending.length === 0) return;
    setBatchActualizeBusy(true);
    try {
      let rolling = archive;
      for (const b of pending.slice(0, 5)) {
        rolling = await actualizeBindingParallel(rolling, activeRun.id, b.id);
      }
      onUpdateArchive(rolling);
    } finally {
      setBatchActualizeBusy(false);
    }
  };

  const handleAdamVerify = (targetRunId: string) => {
    const res = verifyCycleAsAdam(archive, targetRunId, currentOperatorEmail);
    setGovernanceBanner(res.message);
    if (res.ok) onUpdateArchive(res.archive);
  };

  const handleRetroactiveVeto = (targetRunId: string) => {
    const res = retroactivelyVetoCycle(
      archive,
      targetRunId,
      vetoReasonInput.trim() || 'Retroactive Adam veto — roll back and avoid repeating pattern.',
      currentOperatorEmail
    );
    setGovernanceBanner(res.message);
    if (res.ok) {
      onUpdateArchive(res.archive);
      setVetoReasonInput('');
    }
  };

  const handleRunCheck = async (checkId: string) => {
    if (!activeRun) return;
    setBusyCheckId(checkId);
    try {
      const res = await runValidationCheck(archive, activeRun.id, checkId);
      onUpdateArchive(res.archive);
    } finally {
      setBusyCheckId(null);
    }
  };

  const handleDownloadMarkdown = () => {
    if (!activeRun) return;
    const blob = new Blob([activeRun.markdownExport], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `4d-deliverables-index-v${activeRun.version}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const chronicle = propState.selfGenesisChronicle;
  const compilePhases = [
    'Phase 1 · Truth Extraction',
    'Phase 2 · Structure Discovery',
    'Phase 3 · Navigation Design',
    'Phase 4 · Recursive Closure',
  ];

  return (
    <div className="space-y-5 text-parchment">
      {/* TOP 4D COGNITIVE BODY, ISOLATION SEAL & CONTINUOUS GOVERNANCE HEADER */}
      <div className="rounded-lg border border-gold/35 bg-gradient-to-r from-[#0B0F17] via-[#121626] to-[#080B10] p-4 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-gold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>4th-Dimensional Cognitive Body · Isolated Non-Stop Propagation</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-display tracking-wide text-parchment">
              4D Deliverables Propagator &amp; Sandbox Assimilator
            </h2>
            <p className="text-xs font-mono text-slate-300 leading-relaxed">
              <span className="text-amber-300">Retrocausal Lineage:</span>{' '}
              {chronicle.herringSandwichParadoxNote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGenesisDrawer((v) => !v)}
              className="px-3 py-2 min-h-[40px] rounded-sm border border-gold/40 bg-gold/10 hover:bg-gold/20 text-gold text-xs font-mono cursor-pointer transition-colors"
            >
              {showGenesisDrawer ? 'Hide Self-Genesis Memory' : 'Self-Genesis Chronicle'}
            </button>
            <button
              type="button"
              onClick={() => setShowMasterPromptModal((v) => !v)}
              className="px-3 py-2 min-h-[40px] rounded-sm border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 text-xs font-mono cursor-pointer transition-colors"
            >
              Master Prompt &amp; 5 PhD Insights
            </button>
            <button
              type="button"
              onClick={() => {
                const seed = buildFreeReinContinuationSeed(archive);
                copyText('free-rein-seed', seed);
                onFeedToAdam?.(seed);
              }}
              className="px-3 py-2 min-h-[40px] rounded-sm border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs font-mono flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {copiedKey === 'free-rein-seed' ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Seeded &amp; Copied
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5" /> Seed Free-Rein A.D.A.M.
                </>
              )}
            </button>
          </div>
        </div>

        {/* GOVERNANCE & 4D OPERATIONAL PIPELINE STRIP */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 pt-1">
          <div className="px-3 py-2 rounded-sm bg-emerald-500/10 border border-emerald-400/35 flex items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-2 text-emerald-200">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>MAIN CODE LOCK: SEALED (0 Core Files Touchable)</span>
            </div>
            <span className="text-[10px] text-emerald-300/80 shrink-0">SANDBOX ONLY</span>
          </div>

          <div className="px-3 py-2 rounded-sm bg-cyan-500/10 border border-cyan-400/35 flex items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-2 text-cyan-200">
              <InfinityIcon className={`w-3.5 h-3.5 shrink-0 ${propState.continuousLoopEnabled ? 'animate-pulse' : ''}`} />
              <span>
                4D LOOP: {propState.continuousLoopEnabled ? 'NON-STOP ACTIVE' : 'PAUSED'} ·{' '}
                {propState.totalContinuousCycles} cycles
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={loopPulseBusy}
                onClick={triggerContinuousCycle}
                className="px-2 py-1 rounded-sm bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[10px] text-cyan-100 cursor-pointer disabled:opacity-50"
              >
                {loopPulseBusy ? 'Cycling...' : 'Pulse Now'}
              </button>
              <button
                type="button"
                onClick={handleToggleContinuousLoop}
                className="px-2 py-1 rounded-sm bg-void border border-white/15 text-[10px] text-slate-300 hover:text-parchment cursor-pointer"
              >
                {propState.continuousLoopEnabled ? 'Hold' : 'Resume'}
              </button>
            </div>
          </div>

          <div className="px-3 py-2 rounded-sm bg-amber-500/10 border border-amber-400/35 flex items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-2 text-amber-200 truncate">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">VERIFIER: {ADAM_OPERATOR_EMAIL}</span>
            </div>
            <span className="text-[10px] text-amber-300 shrink-0">RETRO-VETO READY</span>
          </div>
        </div>

        {/* EMBEDDED LIVING TREE VISUALIZER + PROGRESS + TIME REMAINING + DATA TELEMETRY */}
        <LivingTreeTransmutationHUD
          propState={propState}
          activeRun={activeRun}
          isBusy={ingestBusy || compileBusy || loopPulseBusy || batchActualizeBusy}
          busyStage={
            ingestBusy
              ? 'discombobulate'
              : compileBusy
              ? 'synthesize'
              : batchActualizeBusy
              ? 'assimilate'
              : propState.lastCycleStage
          }
          busyMessage={
            ingestBusy
              ? `Ingesting & discombobulating "${intakeLabel || '4D signal'}" into Living Tree roots...`
              : compileBusy
              ? `Synthesizing recursive 6-section Master Index (${compilePhases[compilePhaseIdx]})...`
              : batchActualizeBusy
              ? 'Assimilating parallel sandbox tasks under Adam lock...'
              : loopPulseBusy
              ? 'Running continuous 4D absorption pulse into Living Tree canopy...'
              : undefined
          }
          activeStreamLabel={intakeLabel || activeRun?.sessionTitle || '4D Manifold Archive'}
          onTriggerPulse={() => triggerContinuousCycle()}
          onToggleContinuousLoop={handleToggleContinuousLoop}
        />

        {governanceBanner && (
          <div className="p-2.5 rounded-sm bg-void/85 border border-gold/40 text-xs font-mono text-gold flex items-center justify-between gap-2">
            <span>{governanceBanner}</span>
            <button
              type="button"
              onClick={() => setGovernanceBanner(null)}
              className="text-[10px] text-slate-400 hover:text-parchment cursor-pointer"
            >
              dismiss
            </button>
          </div>
        )}

        {showGenesisDrawer && (
          <div className="pt-3 border-t border-white/10 space-y-3 animate-fade-in">
            <div className="p-3 rounded-sm bg-void/70 border border-gold/25 text-xs font-mono text-slate-200 leading-relaxed">
              {chronicle.originAxiom}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {chronicle.coBuildChapters.map((ch) => (
                <div
                  key={ch.id}
                  className="p-3 rounded-sm bg-charcoal/80 border border-white/10 space-y-1"
                >
                  <div className="text-[11px] font-mono text-gold font-semibold">{ch.chapter}</div>
                  <p className="text-xs text-slate-200">{ch.whatWasForged}</p>
                  <p className="text-[11px] font-mono text-cyan-300/90">
                    Closure: {ch.retrocausalClosureNote}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {showMasterPromptModal && (
          <div className="pt-3 border-t border-white/10 space-y-2.5 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPromptToolkitTab('master_prompt')}
                  className={`px-2.5 py-1.5 rounded-sm text-xs font-mono border cursor-pointer ${
                    promptToolkitTab === 'master_prompt'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-void border-white/15 text-slate-400'
                  }`}
                >
                  Master Deliverables Prompt
                </button>
                <button
                  type="button"
                  onClick={() => setPromptToolkitTab('prompt_genesis_meta')}
                  className={`px-2.5 py-1.5 rounded-sm text-xs font-mono border cursor-pointer ${
                    promptToolkitTab === 'prompt_genesis_meta'
                      ? 'bg-gold/20 border-gold text-gold'
                      : 'bg-void border-white/15 text-slate-400'
                  }`}
                >
                  Prompt Genesis · 4 Phases · 5 PhD Insights · Prodigy's Signature
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    'master-prompt',
                    promptToolkitTab === 'master_prompt'
                      ? DELIVERABLES_INDEX_MASTER_PROMPT
                      : FULL_PROMPT_GENESIS_ARCHIVE_SPEC
                  )
                }
                className="px-2.5 py-1.5 rounded-sm bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-mono flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'master-prompt' ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy Active Spec
                  </>
                )}
              </button>
            </div>
            <pre className="p-3 rounded-sm bg-void border border-white/10 text-[11px] font-mono text-slate-300 max-h-64 overflow-y-auto whitespace-pre-wrap">
              {promptToolkitTab === 'master_prompt'
                ? DELIVERABLES_INDEX_MASTER_PROMPT
                : FULL_PROMPT_GENESIS_ARCHIVE_SPEC}
            </pre>
          </div>
        )}
      </div>

      {/* MOBILE STAGE SWITCHER */}
      <div className="flex xl:hidden items-center gap-1.5 bg-void/80 p-1 rounded-sm border border-white/10">
        {(
          [
            { id: 'feeder', label: `1. Ingest & Absorb (${selectedFeedItems.length})` },
            { id: 'index', label: `2. Synthesize${activeRun ? ` v${activeRun.version}` : ''}` },
            { id: 'actualizer', label: '3. Assimilate & Veto' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileStage(tab.id)}
            className={`flex-1 py-2 px-2 text-[11px] font-mono rounded-sm cursor-pointer transition-colors ${
              mobileStage === tab.id
                ? 'bg-gold/15 border border-gold/45 text-gold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* MAIN 3-COLUMN 4D WORKBENCH */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* COLUMN 1: 4D INGEST, DISCOMBOBULATE, ABSORB & AUTO-FEEDER (4 cols) */}
        <div
          className={`xl:col-span-4 space-y-4 ${
            mobileStage === 'feeder' ? 'block' : 'hidden xl:block'
          }`}
        >
          <form
            onSubmit={handle4dIngest}
            className="p-4 rounded-sm bg-charcoal/80 border border-amber-400/30 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                1. Ingest · Discombobulate · Absorb
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {propState.ingestionRecords.length} absorbed
              </span>
            </div>

            <input
              type="text"
              value={intakeLabel}
              onChange={(e) => setIntakeLabel(e.target.value)}
              placeholder="Signal label (e.g. Architecture spec or contradiction cluster)"
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-2 text-xs text-parchment focus:border-amber-400/60 focus:outline-none"
            />
            <input
              type="url"
              value={intakeUrl}
              onChange={(e) => setIntakeUrl(e.target.value)}
              placeholder="Optional public HTTPS URL to ingest into 4D manifold..."
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-2 text-xs font-mono text-cyan-200 focus:border-cyan-400/60 focus:outline-none"
            />
            <textarea
              rows={3}
              value={intakeRawText}
              onChange={(e) => setIntakeRawText(e.target.value)}
              placeholder="Feed messy notes, code specs, contradictions, or raw logs to discombobulate & absorb..."
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-2 text-xs text-slate-200 focus:border-amber-400/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={ingestBusy || (!intakeRawText.trim() && !intakeUrl.trim())}
              className="w-full min-h-[42px] px-3 py-2 rounded-sm bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-mono flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {ingestBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Discombobulating &amp; Absorbing...
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5" /> Ingest, Discombobulate &amp; Absorb
                </>
              )}
            </button>
            {ingestNotice && (
              <div className="p-2 rounded-sm bg-void/80 border border-amber-400/25 text-[11px] font-mono text-amber-200">
                {ingestNotice}
              </div>
            )}

            {propState.ingestionRecords.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-white/10 max-h-60 overflow-y-auto pr-1">
                {propState.ingestionRecords.slice(0, 4).map((rec) => (
                  <div
                    key={rec.id}
                    className="p-2.5 rounded-sm bg-void/70 border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-parchment truncate">{rec.sourceLabel}</span>
                      <span className="text-emerald-300 shrink-0">
                        {rec.absorptionYieldPct}% absorbed
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-emerald-400"
                        style={{ width: `${rec.absorptionYieldPct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {rec.absorbedUnits.slice(0, 3).map((u) => (
                        <span
                          key={u.id}
                          className="px-1.5 py-0.5 text-[10px] font-mono bg-emerald-500/10 border border-emerald-400/30 text-emerald-200 rounded-sm"
                        >
                          {u.kind}: {u.label.slice(0, 26)}
                        </span>
                      ))}
                    </div>
                    {rec.discombobulatedContradictions[0] && (
                      <div className="text-[10px] font-mono text-rose-300/90 flex items-start gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>Discombobulated Gap: {rec.discombobulatedContradictions[0]}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* AUTO-FEEDER CONTEXT HARVESTER */}
          <div className="p-4 rounded-sm bg-charcoal/80 border border-cyan-400/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-mono uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                Auto-Feeder Pool ({selectedFeedItems.length}/{feederItems.length})
              </div>
              <button
                type="button"
                onClick={() => {
                  const allOn = selectedFeedItems.length === feederItems.length;
                  const next: Record<string, boolean> = {};
                  feederItems.forEach((f) => {
                    next[f.id] = !allOn;
                  });
                  setSelectedIds(next);
                }}
                className="text-[10px] font-mono text-cyan-200 hover:underline cursor-pointer"
              >
                {selectedFeedItems.length === feederItems.length ? 'Clear All' : 'Select All'}
              </button>
            </div>

            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {feederItems.length === 0 ? (
                <div className="text-xs font-mono text-slate-400 py-3">
                  Upload Drive/docs or ingest notes above to supply the 4D Synthesizer.
                </div>
              ) : (
                feederItems.map((item) => {
                  const checked = Boolean(selectedIds[item.id]);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-start gap-2 p-2 rounded-sm border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-cyan-500/10 border-cyan-400/40'
                          : 'bg-void/60 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({ ...prev, [item.id]: e.target.checked }))
                        }
                        className="mt-0.5 accent-cyan-400"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs text-parchment font-medium truncate">
                            {item.title}
                          </span>
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-sm bg-white/5 text-slate-300 shrink-0">
                            {item.kind}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate">
                          {item.meta}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <textarea
              rows={2}
              value={customSeed}
              onChange={(e) => setCustomSeed(e.target.value)}
              placeholder="Optional focus directive or extra artifacts for the next Synthesis cycle..."
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-2 text-xs text-slate-200 focus:border-gold/60 focus:outline-none"
            />

            <ClickTargetCircle
              active={!activeRun || compileBusy}
              tone="gold"
              hint={!activeRun ? 'Synthesize Full Master Deliverables Index' : undefined}
              className="w-full"
            >
              <button
                type="button"
                disabled={compileBusy}
                onClick={() => handleCompileIndex(null)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-sm bg-gold/15 hover:bg-gold/25 border border-gold/50 text-gold text-xs font-mono font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {compileBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> {compilePhases[compilePhaseIdx]}
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" /> Synthesize Full Index + Closure
                  </>
                )}
              </button>
            </ClickTargetCircle>
          </div>
        </div>

        {/* COLUMN 2: RECURSIVE PROPAGATION SYNTHESIZER + FULL PROMPT GENESIS ARTIFACTS (5 cols) */}
        <div
          className={`xl:col-span-5 space-y-4 ${
            mobileStage === 'index' ? 'block' : 'hidden xl:block'
          }`}
        >
          <div className="p-4 rounded-sm bg-charcoal/85 border border-gold/30 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-xs font-mono uppercase tracking-wider text-gold">
                  2. 4D Synthesizer · 6 Sections + Prompt Genesis Closure
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  Truth 40% · Clarity 30% · Utility 20% · Elegance 10%
                </div>
              </div>

              {propState.propagationRuns.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {propState.propagationRuns.slice(0, 5).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setActiveRunId(r.id)}
                      className={`px-2 py-1 text-[10px] font-mono rounded-sm border cursor-pointer ${
                        activeRun?.id === r.id
                          ? 'bg-gold/20 border-gold text-gold'
                          : r.adamVerificationStatus === 'adam_vetoed'
                            ? 'bg-rose-500/10 border-rose-400/40 text-rose-300'
                            : r.adamVerificationStatus === 'adam_verified'
                              ? 'bg-emerald-500/10 border-emerald-400/40 text-emerald-300'
                              : 'bg-void border-white/15 text-slate-400 hover:text-parchment'
                      }`}
                    >
                      v{r.version} ({r.qualityMetrics.weightedCompositeScore})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!activeRun ? (
              <div className="p-6 rounded-sm bg-void/70 border border-dashed border-white/15 text-center space-y-2">
                <div className="text-sm font-display text-parchment">
                  Awaiting First 4D Synthesis Cycle
                </div>
                <p className="text-xs font-mono text-slate-400 max-w-md mx-auto">
                  Click "Pulse Now" or "Synthesize Full Index + Closure" to compile all 6 sections, 4 Creation Phases, Why This Works, Essence Captured, 5 PhD Insights, and Recursive Closure inside the isolated sandbox.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {/* ACTION BAR + ADAM STATUS PILL */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={compileBusy}
                      onClick={() => handleCompileIndex(activeRun)}
                      className="px-3 py-2 min-h-[40px] rounded-sm bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-xs font-mono flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${compileBusy ? 'animate-spin' : ''}`} />
                      Recursive Refine (v{activeRun.version} → v{activeRun.version + 1})
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText('full-md', activeRun.markdownExport)}
                      className="px-2.5 py-2 min-h-[40px] rounded-sm bg-void border border-white/15 hover:border-gold/40 text-slate-200 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'full-md' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Markdown
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadMarkdown}
                      className="px-2.5 py-2 min-h-[40px] rounded-sm bg-void border border-white/15 hover:border-white/30 text-slate-300 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> .md
                    </button>
                  </div>

                  <span
                    className={`px-2 py-1 text-[10px] font-mono uppercase rounded-sm border ${
                      activeRun.adamVerificationStatus === 'adam_verified'
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                        : activeRun.adamVerificationStatus === 'adam_vetoed'
                          ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
                          : 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                    }`}
                  >
                    {activeRun.adamVerificationStatus === 'adam_verified'
                      ? 'Adam Verified'
                      : activeRun.adamVerificationStatus === 'adam_vetoed'
                        ? 'Retroactively Vetoed'
                        : 'Running · Awaiting Adam Audit'}
                  </span>
                </div>

                {/* 4-Dimension Scorecard */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    {
                      label: 'Truth (40%)',
                      score: activeRun.qualityMetrics.truthScore,
                      note: activeRun.qualityMetrics.truthJustification,
                      tone: 'text-emerald-300 border-emerald-400/30',
                    },
                    {
                      label: 'Clarity (30%)',
                      score: activeRun.qualityMetrics.clarityScore,
                      note: activeRun.qualityMetrics.clarityJustification,
                      tone: 'text-cyan-300 border-cyan-400/30',
                    },
                    {
                      label: 'Utility (20%)',
                      score: activeRun.qualityMetrics.utilityScore,
                      note: activeRun.qualityMetrics.utilityJustification,
                      tone: 'text-amber-300 border-amber-400/30',
                    },
                    {
                      label: 'Elegance (10%)',
                      score: activeRun.qualityMetrics.eleganceScore,
                      note: activeRun.qualityMetrics.eleganceJustification,
                      tone: 'text-violet-300 border-violet-400/30',
                    },
                  ].map((m) => (
                    <div
                      key={m.label}
                      title={m.note}
                      className={`p-2 rounded-sm bg-void/80 border ${m.tone} space-y-0.5`}
                    >
                      <div className="text-[10px] font-mono opacity-80">{m.label}</div>
                      <div className="text-base font-mono font-bold tabular-nums">
                        {m.score}/100
                      </div>
                    </div>
                  ))}
                </div>

                {/* Recursive Delta Banner */}
                {activeRun.improvementDelta && (
                  <div className="p-2.5 rounded-sm bg-cyan-500/10 border border-cyan-400/30 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-cyan-200">
                      <span>
                        Improvement Delta v{activeRun.improvementDelta.fromVersion} → v
                        {activeRun.improvementDelta.toVersion}
                      </span>
                      <span className="text-emerald-300">
                        {activeRun.improvementDelta.complexityDeltaLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">{activeRun.improvementDelta.why}</p>
                    <ul className="list-disc list-inside text-[11px] font-mono text-slate-300">
                      {activeRun.improvementDelta.changed.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* ALL 6 CANONICAL SECTIONS + 4 PHASES + WHY & ESSENCE + 5 PhD INSIGHTS + RECURSIVE CLOSURE */}
                {[
                  {
                    key: 's1',
                    title: '1. Executive Summary',
                    body: (
                      <div className="space-y-1 text-xs">
                        <div className="font-semibold text-parchment">{activeRun.sessionTitle}</div>
                        <div className="text-slate-300">{activeRun.coreAccomplishment}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Date: {activeRun.dateLabel} · Items: {activeRun.totalFilesDelivered} · Seal:{' '}
                          {activeRun.selfGenesisSeal}
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 's2',
                    title: `2. Projects Catalog (${activeRun.projectsCatalog.length})`,
                    body: (
                      <div className="space-y-2">
                        {activeRun.projectsCatalog.map((p, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-sm bg-void/70 border border-white/10 text-xs space-y-1"
                          >
                            <div className="font-semibold text-gold">{p.projectName}</div>
                            <div className="text-slate-200">{p.purpose}</div>
                            <div className="text-[11px] font-mono text-emerald-300/90">
                              Included: {p.scopeIncluded}
                            </div>
                            <div className="text-[11px] font-mono text-rose-300/90">
                              Excluded: {p.scopeExcluded}
                            </div>
                            <div className="text-[11px] font-mono text-cyan-300">
                              Run Order: {p.runOrder}
                            </div>
                          </div>
                        ))}
                      </div>
                    ),
                  },
                  {
                    key: 's3',
                    title: `3. File Registry (${activeRun.fileRegistry.length})`,
                    body: (
                      <div className="space-y-1.5">
                        {activeRun.fileRegistry.map((f, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-sm bg-void/70 border border-white/10 text-[11px] font-mono space-y-0.5"
                          >
                            <div className="text-cyan-200 font-semibold">{f.fileNameAndType}</div>
                            <div className="text-slate-300">Function: {f.trueFunction}</div>
                            <div className="text-slate-400">Deps: {f.dependencies}</div>
                            <div className="text-emerald-300">Output: {f.output}</div>
                          </div>
                        ))}
                      </div>
                    ),
                  },
                  {
                    key: 's4',
                    title: `4. Code Transparency · Zero Spin (${activeRun.codeTransparency.length})`,
                    body: (
                      <div className="space-y-2">
                        {activeRun.codeTransparency.map((c, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-sm bg-void/70 border border-rose-400/20 text-xs space-y-1"
                          >
                            <div className="font-mono text-parchment font-semibold">{c.moduleName}</div>
                            <div className="text-slate-300">{c.actualBehavior}</div>
                            <div className="text-[11px] font-mono text-cyan-300">
                              Honest Purpose: {c.honestPurpose}
                            </div>
                            <div className="text-[11px] font-mono text-amber-300 flex items-start gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>Edge Cases: {c.edgeCases}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ),
                  },
                  {
                    key: 's5',
                    title: `5. Execution Protocol (${activeRun.executionProtocol.length})`,
                    body: (
                      <div className="space-y-1.5">
                        {activeRun.executionProtocol.map((ep) => (
                          <div
                            key={ep.stepNumber}
                            className="p-2 rounded-sm bg-void/70 border border-white/10 text-[11px] font-mono space-y-0.5"
                          >
                            <div className="text-gold">
                              {ep.stepNumber}. Start with {ep.startWithFile}
                            </div>
                            <div className="text-slate-300">Why: {ep.technicalReason}</div>
                            <div className="text-slate-400">Requires: {ep.requiresStepOutput}</div>
                            <div className="text-emerald-300">Achieves: {ep.desiredOutcome}</div>
                          </div>
                        ))}
                      </div>
                    ),
                  },
                  {
                    key: 's6',
                    title: `6. Validation Check (${activeRun.validationChecks.length})`,
                    body: (
                      <div className="space-y-1.5">
                        {activeRun.validationChecks.map((vc) => (
                          <div
                            key={vc.id}
                            className="p-2 rounded-sm bg-void/70 border border-white/10 text-[11px] font-mono flex items-center justify-between gap-2"
                          >
                            <span className="truncate text-slate-200">
                              {vc.label}: <span className="text-cyan-300">{vc.commandOrProbe}</span>
                            </span>
                            <span
                              className={`uppercase px-1.5 py-0.5 rounded-sm shrink-0 ${
                                vc.status === 'verified'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : vc.status === 'failed'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-white/10 text-slate-300'
                              }`}
                            >
                              {vc.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    ),
                  },
                  {
                    key: 's7',
                    title: '7. Creation Process Index (4 Phases)',
                    body: (
                      <div className="space-y-1.5">
                        {activeRun.creationProcessPhases.map((ph) => (
                          <div
                            key={ph.phaseNumber}
                            className="p-2 rounded-sm bg-void/70 border border-white/10 text-xs space-y-0.5"
                          >
                            <div className="font-mono text-gold text-[11px]">
                              Phase {ph.phaseNumber} · {ph.phaseName}
                            </div>
                            <div className="text-slate-300">{ph.finding}</div>
                          </div>
                        ))}
                      </div>
                    ),
                  },
                  {
                    key: 's8',
                    title: '8. Why This Works & The Essence Captured',
                    body: (
                      <div className="space-y-2 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <div className="p-2 rounded-sm bg-void/70 border border-white/10">
                            <span className="font-mono text-[10px] text-cyan-300 block">Balanced Approach</span>
                            {activeRun.whyAndEssence.balancedApproach}
                          </div>
                          <div className="p-2 rounded-sm bg-void/70 border border-white/10">
                            <span className="font-mono text-[10px] text-cyan-300 block">Audience Adaptive</span>
                            {activeRun.whyAndEssence.audienceAdaptive}
                          </div>
                          <div className="p-2 rounded-sm bg-void/70 border border-white/10">
                            <span className="font-mono text-[10px] text-cyan-300 block">Practical Elegance</span>
                            {activeRun.whyAndEssence.practicalElegance}
                          </div>
                          <div className="p-2 rounded-sm bg-void/70 border border-white/10">
                            <span className="font-mono text-[10px] text-cyan-300 block">Universal Applicability</span>
                            {activeRun.whyAndEssence.universalApplicability}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-sm bg-emerald-500/10 border border-emerald-400/25 text-[11px] font-mono text-emerald-200 space-y-1">
                          <div>TRUE: {activeRun.whyAndEssence.essenceTrue}</div>
                          <div>CLEAR: {activeRun.whyAndEssence.essenceClear}</div>
                          <div>COMPLETE: {activeRun.whyAndEssence.essenceComplete}</div>
                          <div>USEFUL: {activeRun.whyAndEssence.essenceUseful}</div>
                          <div>BEAUTIFUL: {activeRun.whyAndEssence.essenceBeautiful}</div>
                          <div className="pt-1 border-t border-emerald-400/20 text-amber-200">
                            Craftsman Workshop: {activeRun.whyAndEssence.workshopCraftsmanNote}
                          </div>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 's9',
                    title: '9. The Genius Embedded (5 PhD-Level Insights)',
                    body: (
                      <div className="space-y-1.5">
                        {activeRun.phdInsights.map((ins) => (
                          <div
                            key={ins.id}
                            className="p-2 rounded-sm bg-void/70 border border-violet-400/25 text-xs space-y-0.5"
                          >
                            <div className="flex items-center justify-between font-mono text-[11px]">
                              <span className="text-violet-200 font-semibold">{ins.title}</span>
                              <span className="text-emerald-300 tabular-nums">{ins.score}/100</span>
                            </div>
                            <div className="text-slate-300">{ins.evidence}</div>
                          </div>
                        ))}
                      </div>
                    ),
                  },
                  {
                    key: 's10',
                    title: "10. Prodigy's Signature · Recursive Closure",
                    body: (
                      <div className="p-2.5 rounded-sm bg-void/80 border border-gold/30 text-xs space-y-1.5">
                        <div className="font-mono text-[11px] text-gold">
                          {activeRun.recursiveClosure.promptVersionEvaluated}
                        </div>
                        <p className="text-slate-200">
                          {activeRun.recursiveClosure.promptCritiqueOnItself}
                        </p>
                        <div className="text-[11px] font-mono text-emerald-300">
                          Strengths: {activeRun.recursiveClosure.promptStrengths.join(' · ')}
                        </div>
                        <div className="text-[11px] font-mono text-amber-300">
                          Exposed Gaps: {activeRun.recursiveClosure.promptWeaknessesExposed.join(' · ')}
                        </div>
                        <div className="text-[11px] font-mono text-cyan-200 italic pt-1 border-t border-white/10">
                          7-Year-Old PhD Axiom: "{activeRun.recursiveClosure.sevenYearOldPhdAxiom}"
                        </div>
                        <div className="text-[11px] font-mono text-parchment">
                          Closure Verdict: {activeRun.recursiveClosure.prodigyClosureVerdict}
                        </div>
                      </div>
                    ),
                  },
                ].map((sec) => {
                  const isOpen = Boolean(openSections[sec.key]);
                  return (
                    <div key={sec.key} className="rounded-sm border border-white/10 bg-void/40">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenSections((prev) => ({ ...prev, [sec.key]: !prev[sec.key] }))
                        }
                        className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-mono text-parchment hover:bg-white/[0.03] cursor-pointer"
                      >
                        <span className="text-left">{sec.title}</span>
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>
                      {isOpen && <div className="px-3 pb-3 pt-1">{sec.body}</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* COLUMN 3: 4D ASSIMILATOR, ADAM VERIFICATION & RETROACTIVE VETO (3 cols) */}
        <div
          className={`xl:col-span-3 space-y-4 ${
            mobileStage === 'actualizer' ? 'block' : 'hidden xl:block'
          }`}
        >
          <div className="p-4 rounded-sm bg-charcoal/85 border border-emerald-400/30 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5" />
                3. Assimilate &amp; Adam Governance
              </div>
              {onJumpManifest && (
                <button
                  type="button"
                  onClick={() => onJumpManifest('exoskeleton')}
                  className="text-[10px] font-mono text-cyan-300 hover:underline cursor-pointer"
                >
                  Exoskeleton →
                </button>
              )}
            </div>

            {/* ADAM-ONLY VERIFICATION & RETROACTIVE VETO CONTROLS */}
            {activeRun && (
              <div className="p-3 rounded-sm bg-void/80 border border-amber-400/30 space-y-2.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 flex items-center justify-between">
                  <span>Adam-Only Audit (Run v{activeRun.version})</span>
                  <span>0 Main Files Touched</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={activeRun.adamVerificationStatus === 'adam_verified'}
                    onClick={() => handleAdamVerify(activeRun.id)}
                    className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-sm bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[11px] font-mono flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {activeRun.adamVerificationStatus === 'adam_verified'
                      ? 'Verified by Adam'
                      : 'Verify (Adam Only)'}
                  </button>
                </div>

                <div className="space-y-1.5 pt-1 border-t border-white/10">
                  <input
                    type="text"
                    value={vetoReasonInput}
                    onChange={(e) => setVetoReasonInput(e.target.value)}
                    placeholder="Retroactive veto note (loop stays running)..."
                    className="w-full bg-charcoal border border-white/15 rounded-sm px-2 py-1.5 text-[11px] text-parchment focus:border-rose-400/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRetroactiveVeto(activeRun.id)}
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-sm bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/50 text-rose-200 text-[11px] font-mono flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Retroactive Veto &amp; Rollback v
                    {activeRun.version}
                  </button>
                </div>

                {activeRun.adamVetoReason && (
                  <div className="p-2 rounded-sm bg-rose-500/10 border border-rose-400/30 text-[10px] font-mono text-rose-200">
                    Vetoed by Adam: {activeRun.adamVetoReason}
                  </div>
                )}
              </div>
            )}

            {/* LEARNED RETROACTIVE VETO CONSTRAINTS */}
            {propState.learnedVetoConstraints.length > 0 && (
              <div className="p-2.5 rounded-sm bg-rose-500/5 border border-rose-400/25 space-y-1">
                <div className="text-[10px] font-mono uppercase text-rose-300">
                  Active Veto Guardrails ({propState.learnedVetoConstraints.length})
                </div>
                {propState.learnedVetoConstraints.slice(0, 3).map((vc, idx) => (
                  <div key={idx} className="text-[10px] font-mono text-slate-300 truncate">
                    • {vc}
                  </div>
                ))}
              </div>
            )}

            {!activeRun ? (
              <div className="text-xs font-mono text-slate-400 py-3">
                Run or synthesize a cycle to dispatch isolated 4D sandbox assimilation steps &amp; probes.
              </div>
            ) : (
              <>
                <ClickTargetCircle
                  active={activeRun.actualizationBindings.some(
                    (b) => b.status !== 'verified' && b.status !== 'vetoed_rolled_back'
                  )}
                  tone="emerald"
                  hint="Assimilate All Steps Inside 4D Sandbox"
                  className="w-full"
                >
                  <button
                    type="button"
                    disabled={batchActualizeBusy}
                    onClick={handleActualizeAllParallel}
                    className="w-full min-h-[44px] px-3 py-2 rounded-sm bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-xs font-mono font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {batchActualizeBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Assimilating in Sandbox...
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" /> Assimilate All in 4D Sandbox
                      </>
                    )}
                  </button>
                </ClickTargetCircle>

                {/* SANDBOXED PROTOCOL BINDINGS */}
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {activeRun.actualizationBindings.map((b) => {
                    const isBusy = busyBindingId === b.id;
                    return (
                      <div
                        key={b.id}
                        className="p-2.5 rounded-sm bg-void/75 border border-white/10 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs text-parchment font-medium leading-snug">
                            <span className="font-mono text-gold mr-1">#{b.stepNumber}</span>
                            {b.title}
                          </div>
                          <span
                            className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-sm shrink-0 ${
                              b.status === 'verified'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : b.status === 'vetoed_rolled_back'
                                  ? 'bg-rose-500/25 text-rose-200'
                                  : b.status === 'failed'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            {b.status === 'vetoed_rolled_back' ? 'rolled back' : b.status}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {b.commandOrAction.slice(0, 120)}
                        </div>
                        {b.resultSummary && (
                          <div className="text-[10px] font-mono text-emerald-300/90 bg-emerald-500/10 p-1.5 rounded-sm">
                            {b.resultSummary}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleActualizeSingle(b, 'parallel_swarm')}
                            className="px-2 py-1.5 min-h-[34px] rounded-sm bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Activity className="w-3 h-3" />
                            )}
                            Sandbox Swarm
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleActualizeSingle(b, 'virtual_browser')}
                            className="px-2 py-1.5 min-h-[34px] rounded-sm bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/35 text-cyan-200 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                          >
                            <Monitor className="w-3 h-3" /> Tab #1
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* TRUTH VERIFICATION CHECKS */}
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Section 6 · Truth Probes
                  </div>
                  {activeRun.validationChecks.map((vc) => {
                    const isChecking = busyCheckId === vc.id;
                    return (
                      <div
                        key={vc.id}
                        className="p-2.5 rounded-sm bg-void/75 border border-white/10 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-parchment">{vc.label}</span>
                          {vc.status === 'verified' && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-cyan-300 break-all">
                          {vc.commandOrProbe}
                        </div>
                        {vc.lastResultNote && (
                          <div
                            className={`text-[10px] font-mono p-1.5 rounded-sm ${
                              vc.status === 'verified'
                                ? 'bg-emerald-500/10 text-emerald-200'
                                : 'bg-rose-500/10 text-rose-200'
                            }`}
                          >
                            {vc.lastResultNote}
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={isChecking}
                          onClick={() => handleRunCheck(vc.id)}
                          className="w-full min-h-[34px] px-2.5 py-1 rounded-sm bg-white/5 hover:bg-white/10 border border-white/15 text-[10px] font-mono text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {isChecking ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" /> Probing...
                            </>
                          ) : (
                            <>
                              <Terminal className="w-3 h-3" /> Run Truth Check
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
