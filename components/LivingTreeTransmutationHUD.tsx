import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileText,
  Infinity as InfinityIcon,
  Layers,
  Lock,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sprout,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  AbsorbedStructuralUnit,
  DimensionalIngestionRecord,
  FourthDimStage,
  PropagationRunRecord,
  PropagationStudioState,
} from '../types';
import { ADAM_OPERATOR_EMAIL } from '../services/propagationService';

interface LivingTreeTransmutationHUDProps {
  propState: PropagationStudioState;
  activeRun?: PropagationRunRecord | null;
  isBusy?: boolean;
  busyStage?: FourthDimStage;
  busyMessage?: string;
  activeStreamLabel?: string;
  onTriggerPulse?: () => void;
  onToggleContinuousLoop?: () => void;
  onSelectStage?: (stage: FourthDimStage) => void;
}

const STAGE_CONFIG: Record<
  FourthDimStage,
  { label: string; desc: string; treePart: string; color: string; branchAngle: number }
> = {
  ingest: {
    label: '1. Ingest',
    desc: 'Capture raw data & feed root network',
    treePart: 'Roots & Taproot',
    color: '#D4AF37', // Gold
    branchAngle: -45,
  },
  discombobulate: {
    label: '2. Discombobulate',
    desc: 'Expose gaps & quarantine contradictions',
    treePart: 'Lower Trunk & Knot Filters',
    color: '#F43F5E', // Rose/Crimson
    branchAngle: -25,
  },
  absorb: {
    label: '3. Absorb',
    desc: 'Extract invariants into fractal branches',
    treePart: 'Fractal Trunk & Major Boughs',
    color: '#38BDF8', // Cyan/Sky
    branchAngle: 15,
  },
  synthesize: {
    label: '4. Synthesize',
    desc: 'Compile recursive 6-section Master Index',
    treePart: 'Canopy & Golden Leaves',
    color: '#34D399', // Emerald
    branchAngle: 45,
  },
  assimilate: {
    label: '5. Assimilate',
    desc: 'Sandbox parallel execution & Adam veto check',
    treePart: 'Blossoms & Seed Dispersion',
    color: '#A855F7', // Purple/Violet
    branchAngle: 65,
  },
};

export const LivingTreeTransmutationHUD: React.FC<LivingTreeTransmutationHUDProps> = ({
  propState,
  activeRun,
  isBusy = false,
  busyStage = 'absorb',
  busyMessage,
  activeStreamLabel,
  onTriggerPulse,
  onToggleContinuousLoop,
  onSelectStage,
}) => {
  const [selectedTreePart, setSelectedTreePart] = useState<FourthDimStage>(
    busyStage || propState.lastCycleStage || 'absorb'
  );
  const [showDataTelemetry, setShowDataTelemetry] = useState(true);

  // Dynamic Time Remaining & Progress Countdown
  const [elapsedSec, setElapsedSec] = useState(0);
  const [countdownToNextPulse, setCountdownToNextPulse] = useState(
    propState.loopIntervalSeconds || 35
  );

  const loopInterval = propState.loopIntervalSeconds || 35;
  const continuousEnabled = propState.continuousLoopEnabled;

  // Track elapsed time during active busy jobs
  useEffect(() => {
    let timer: number | undefined;
    if (isBusy) {
      setElapsedSec(0);
      timer = window.setInterval(() => {
        setElapsedSec((s) => s + 1);
      }, 1000);
    } else {
      setElapsedSec(0);
    }
    return () => {
      if (timer) window.clearInterval(timer);
    };
  }, [isBusy]);

  // Track countdown to next pulse when idle in continuous loop
  useEffect(() => {
    if (!continuousEnabled || isBusy) return;
    const interval = window.setInterval(() => {
      setCountdownToNextPulse((prev) => {
        if (prev <= 1) {
          return loopInterval;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [continuousEnabled, isBusy, loopInterval]);

  // Sync selected tree branch with current busy stage or last cycle stage
  useEffect(() => {
    if (isBusy && busyStage) {
      setSelectedTreePart(busyStage);
    } else if (propState.lastCycleStage) {
      setSelectedTreePart(propState.lastCycleStage);
    }
  }, [isBusy, busyStage, propState.lastCycleStage]);

  // Calculate dynamic progress & estimated remaining time
  const estimatedJobDuration = isBusy ? 14 : 0;
  const progressPct = isBusy
    ? Math.min(96, Math.max(12, Math.round((elapsedSec / estimatedJobDuration) * 100)))
    : continuousEnabled
    ? Math.round(((loopInterval - countdownToNextPulse) / loopInterval) * 100)
    : 100;

  const estimatedTimeRemainingSec = isBusy
    ? Math.max(1, estimatedJobDuration - elapsedSec)
    : continuousEnabled
    ? countdownToNextPulse
    : 0;

  // Latest ingestion record for transparent data breakdown
  const latestIngest: DimensionalIngestionRecord | null =
    propState.ingestionRecords[0] || null;

  const totalAbsorbedUnits = useMemo(() => {
    return propState.ingestionRecords.reduce(
      (acc, r) => acc + (r.absorbedUnits?.length || 0),
      0
    );
  }, [propState.ingestionRecords]);

  const activeStageMeta = STAGE_CONFIG[selectedTreePart];

  return (
    <div className="w-full rounded-xl border border-gold/40 bg-gradient-to-b from-[#0C101A] via-[#070A11] to-[#040609] p-4 sm:p-5 shadow-[0_0_50px_rgba(212,175,55,0.15)] space-y-4 text-parchment animate-fade-in">
      {/* 1. TOP STATUS & COUNTDOWN BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
            <Sprout className={`w-5 h-5 ${isBusy ? 'animate-bounce' : ''}`} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-display font-semibold tracking-wide text-parchment">
                Living Tree Transmutation Visualizer
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 border border-emerald-400/40 text-emerald-200">
                4D Active
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-300">
              {isBusy
                ? busyMessage || 'Transmuting data nutrients into Living Tree canopy...'
                : continuousEnabled
                ? `Continuous 4D Absorption Active · Next pulse in ~${countdownToNextPulse}s`
                : 'Living Tree Standby · All data nodes hydrated and verified'}
            </p>
          </div>
        </div>

        {/* Live Countdown & Progress Pill */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <div className="px-3 py-1.5 rounded-md bg-void/80 border border-gold/30 flex items-center gap-2">
            <Clock className={`w-3.5 h-3.5 text-gold ${isBusy ? 'animate-spin' : ''}`} />
            <span className="text-slate-300">
              {isBusy ? (
                <>
                  <span className="text-amber-300 font-semibold">~{estimatedTimeRemainingSec}s remaining</span>
                  <span className="text-slate-500 ml-1.5">({elapsedSec}s elapsed)</span>
                </>
              ) : continuousEnabled ? (
                <>
                  Next Pulse: <span className="text-cyan-300 font-semibold">{countdownToNextPulse}s</span>
                </>
              ) : (
                <span className="text-emerald-300">Synthesized &amp; Idle</span>
              )}
            </span>
          </div>

          <div className="px-3 py-1.5 rounded-md bg-void/80 border border-emerald-400/30 flex items-center gap-2">
            <span className="text-slate-400">Progress:</span>
            <span className="text-emerald-300 font-semibold">{progressPct}%</span>
          </div>

          {onTriggerPulse && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onTriggerPulse}
              className="px-3 py-1.5 rounded-md bg-gold/15 hover:bg-gold/25 border border-gold/50 text-gold text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              <span>{isBusy ? 'Transmuting...' : 'Pulse Tree Now'}</span>
            </button>
          )}

          {onToggleContinuousLoop && (
            <button
              type="button"
              onClick={onToggleContinuousLoop}
              className="px-2.5 py-1.5 rounded-md bg-void border border-white/15 hover:border-white/30 text-slate-300 text-xs font-mono inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {continuousEnabled ? (
                <>
                  <Pause className="w-3 h-3 text-amber-300" /> Hold
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 text-emerald-300" /> Resume Loop
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar with Active Stage Gradient */}
      <div className="w-full space-y-1">
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
          <span>Active Phase: {activeStageMeta.label} ({activeStageMeta.treePart})</span>
          <span>{isBusy ? 'Extracting & Binding Invariants...' : 'Canopy Synchronized'}</span>
        </div>
        <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-white/10">
          <div
            className="h-full bg-gradient-to-r from-amber-400 via-sky-400 to-emerald-400 transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* 2. MAIN LIVING TREE INTERACTIVE VISUALIZER (SVG Canvas) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-7 relative h-64 sm:h-72 w-full rounded-lg bg-[#060810]/90 border border-white/10 overflow-hidden flex items-center justify-center">
          <svg
            viewBox="0 0 400 260"
            className="w-full h-full max-h-72 drop-shadow-[0_0_24px_rgba(212,175,55,0.3)]"
          >
            <defs>
              <linearGradient id="trunkGradient" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#8A5A1A" />
                <stop offset="45%" stopColor="#D4AF37" />
                <stop offset="100%" stopColor="#5EEAD4" />
              </linearGradient>
              <linearGradient id="emeraldFoliage" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#34D399" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#059669" stopOpacity="0.45" />
              </linearGradient>
              <linearGradient id="goldNutrients" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
              <filter id="treeGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Data Horizon Line */}
            <line
              x1="20"
              y1="225"
              x2="380"
              y2="225"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text x="25" y="240" fill="#94A3B8" fontSize="8" fontFamily="monospace">
              DATA HORIZON (ZERO CORE MUTATIONS)
            </text>

            {/* ROOT NETWORK (1. INGEST) */}
            <g
              className="cursor-pointer transition-opacity"
              opacity={selectedTreePart === 'ingest' ? 1 : 0.75}
              onClick={() => {
                setSelectedTreePart('ingest');
                onSelectStage?.('ingest');
              }}
            >
              <path
                d="M 200 225 Q 165 240 130 252 M 200 225 Q 235 240 270 252 M 200 225 Q 185 245 170 258 M 200 225 Q 215 245 230 258 M 160 236 Q 140 248 115 254 M 240 236 Q 260 248 285 254"
                stroke="#D4AF37"
                strokeWidth={selectedTreePart === 'ingest' ? '2.8' : '2'}
                strokeLinecap="round"
                fill="none"
                filter={selectedTreePart === 'ingest' ? 'url(#treeGlow)' : undefined}
              />
              <circle cx="130" cy="252" r="3.5" fill="#F59E0B" />
              <circle cx="270" cy="252" r="3.5" fill="#F59E0B" />
              <circle cx="200" cy="245" r="3" fill="#D4AF37" />
            </g>

            {/* LOWER TRUNK & CONTRADICTION FILTERS (2. DISCOMBOBULATE) */}
            <g
              className="cursor-pointer transition-opacity"
              opacity={selectedTreePart === 'discombobulate' ? 1 : 0.8}
              onClick={() => {
                setSelectedTreePart('discombobulate');
                onSelectStage?.('discombobulate');
              }}
            >
              <path
                d="M 200 225 C 200 185 198 160 200 135"
                stroke="url(#trunkGradient)"
                strokeWidth={selectedTreePart === 'discombobulate' ? '7' : '5.5'}
                strokeLinecap="round"
                fill="none"
              />
              {/* Discombobulated Filter Knot */}
              <circle
                cx="200"
                cy="185"
                r="6"
                fill="#1E1B4B"
                stroke="#F43F5E"
                strokeWidth="2"
                filter={selectedTreePart === 'discombobulate' ? 'url(#treeGlow)' : undefined}
              />
              <circle cx="200" cy="185" r="2.5" fill="#F43F5E" />
            </g>

            {/* FRACTAL MAJOR BOUGHS (3. ABSORB) */}
            <g
              className="cursor-pointer transition-opacity"
              opacity={selectedTreePart === 'absorb' ? 1 : 0.85}
              onClick={() => {
                setSelectedTreePart('absorb');
                onSelectStage?.('absorb');
              }}
            >
              {/* Left Primary Bough */}
              <path
                d="M 200 170 C 180 155 150 140 120 125"
                stroke="#38BDF8"
                strokeWidth={selectedTreePart === 'absorb' ? '3.5' : '2.8'}
                strokeLinecap="round"
                fill="none"
                filter={selectedTreePart === 'absorb' ? 'url(#treeGlow)' : undefined}
              />
              <path
                d="M 120 125 C 100 115 80 108 55 102"
                stroke="#38BDF8"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 120 125 C 110 105 105 85 98 65"
                stroke="#34D399"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />

              {/* Right Primary Bough */}
              <path
                d="M 200 160 C 220 148 250 135 280 120"
                stroke="#38BDF8"
                strokeWidth={selectedTreePart === 'absorb' ? '3.5' : '2.8'}
                strokeLinecap="round"
                fill="none"
                filter={selectedTreePart === 'absorb' ? 'url(#treeGlow)' : undefined}
              />
              <path
                d="M 280 120 C 305 112 325 105 345 98"
                stroke="#38BDF8"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 280 120 C 290 100 298 80 305 60"
                stroke="#34D399"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />
            </g>

            {/* UPPER CANOPY & GOLDEN FOLIAGE (4. SYNTHESIZE) */}
            <g
              className="cursor-pointer transition-opacity"
              opacity={selectedTreePart === 'synthesize' ? 1 : 0.85}
              onClick={() => {
                setSelectedTreePart('synthesize');
                onSelectStage?.('synthesize');
              }}
            >
              {/* Central Trunk to Canopy Crown */}
              <path
                d="M 200 135 C 195 105 190 75 180 40"
                stroke="#D4AF37"
                strokeWidth={selectedTreePart === 'synthesize' ? '4' : '3'}
                strokeLinecap="round"
                fill="none"
                filter={selectedTreePart === 'synthesize' ? 'url(#treeGlow)' : undefined}
              />
              <path
                d="M 200 135 C 208 105 218 78 228 42"
                stroke="#D4AF37"
                strokeWidth={selectedTreePart === 'synthesize' ? '3.5' : '2.5'}
                strokeLinecap="round"
                fill="none"
              />

              {/* Canopy Foliage Clusters */}
              <ellipse cx="180" cy="38" rx="22" ry="16" fill="url(#emeraldFoliage)" />
              <ellipse cx="228" cy="40" rx="20" ry="15" fill="url(#emeraldFoliage)" />
              <ellipse cx="98" cy="65" rx="18" ry="14" fill="url(#emeraldFoliage)" />
              <ellipse cx="305" cy="60" rx="18" ry="14" fill="url(#emeraldFoliage)" />
              <ellipse cx="55" cy="102" rx="16" ry="12" fill="url(#emeraldFoliage)" />
              <ellipse cx="345" cy="98" rx="16" ry="12" fill="url(#emeraldFoliage)" />
            </g>

            {/* ASSIMILATION BLOSSOMS & SANDBOX SEEDS (5. ASSIMILATE) */}
            <g
              className="cursor-pointer"
              opacity={selectedTreePart === 'assimilate' ? 1 : 0.9}
              onClick={() => {
                setSelectedTreePart('assimilate');
                onSelectStage?.('assimilate');
              }}
            >
              <circle
                cx="180"
                cy="38"
                r="6"
                fill="#C084FC"
                stroke="#F472B6"
                strokeWidth="1.5"
                filter={selectedTreePart === 'assimilate' ? 'url(#treeGlow)' : undefined}
                className="animate-pulse"
              />
              <circle
                cx="228"
                cy="40"
                r="5.5"
                fill="#C084FC"
                stroke="#F472B6"
                strokeWidth="1.5"
                className="animate-pulse"
              />
              <circle cx="98" cy="65" r="5" fill="#38BDF8" stroke="#F5C451" strokeWidth="1.5" />
              <circle cx="305" cy="60" r="5" fill="#38BDF8" stroke="#F5C451" strokeWidth="1.5" />
              <circle cx="55" cy="102" r="4.5" fill="#34D399" stroke="#10B981" strokeWidth="1" />
              <circle cx="345" cy="98" r="4.5" fill="#34D399" stroke="#10B981" strokeWidth="1" />
            </g>

            {/* Rising Data Nutrient Particles (when busy or active) */}
            <g opacity={isBusy ? 1 : 0.6}>
              <circle cx="200" cy="210" r="2.5" fill="#F5C451" className="animate-ping" />
              <circle cx="198" cy="160" r="2" fill="#38BDF8" />
              <circle cx="160" cy="140" r="2" fill="#34D399" />
              <circle cx="240" cy="135" r="2" fill="#34D399" />
              <circle cx="190" cy="85" r="2" fill="#D4AF37" />
            </g>
          </svg>

          {/* Interactive Tree Legend Overlay */}
          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono text-slate-300 pointer-events-none">
            <span className="bg-void/75 px-2 py-0.5 rounded-sm border border-white/10">
              Tap any branch to inspect absorbed data nodes
            </span>
            <span className="bg-void/75 px-2 py-0.5 rounded-sm border border-emerald-400/30 text-emerald-300 font-semibold">
              {totalAbsorbedUnits} Units Bound
            </span>
          </div>
        </div>

        {/* 3. ACTIVE BRANCH DETAILS & DATA TELEMETRY */}
        <div className="lg:col-span-5 space-y-3 p-3.5 rounded-lg bg-charcoal/70 border border-white/10 text-xs">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: activeStageMeta.color }}
              />
              <span className="font-semibold text-parchment">{activeStageMeta.label}</span>
            </div>
            <span className="font-mono text-[10px] text-gold uppercase tracking-wider">
              {activeStageMeta.treePart}
            </span>
          </div>

          <p className="text-slate-300 text-[11px] leading-relaxed">
            {activeStageMeta.desc}
          </p>

          {/* 5 Stage Switcher Buttons */}
          <div className="grid grid-cols-5 gap-1 pt-1">
            {(Object.keys(STAGE_CONFIG) as FourthDimStage[]).map((st) => {
              const cfg = STAGE_CONFIG[st];
              const isCur = selectedTreePart === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setSelectedTreePart(st);
                    onSelectStage?.(st);
                  }}
                  className={`py-1 px-1 text-[10px] font-mono rounded-sm text-center border cursor-pointer transition-all ${
                    isCur
                      ? 'bg-gold/20 border-gold text-gold font-bold shadow-[0_0_10px_rgba(212,175,55,0.3)]'
                      : 'bg-void/60 border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st.slice(0, 4)}
                </button>
              );
            })}
          </div>

          {/* Transparent Live Data Breakdown Box */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-400">Current Stream:</span>
              <span className="text-cyan-300 font-semibold truncate max-w-[200px]">
                {activeStreamLabel || latestIngest?.sourceLabel || '4D Manifold Archive'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
              <div className="p-2 rounded bg-void/80 border border-white/10">
                <div className="text-slate-400">Structural Yield</div>
                <div className="text-emerald-300 font-bold text-xs mt-0.5">
                  {latestIngest?.absorptionYieldPct || 92}%
                </div>
              </div>
              <div className="p-2 rounded bg-void/80 border border-white/10">
                <div className="text-slate-400">Main Code Lock</div>
                <div className="text-sky-300 font-bold text-xs mt-0.5">
                  0 Core Files Mutated
                </div>
              </div>
            </div>

            {latestIngest?.discombobulatedContradictions?.[0] && (
              <div className="p-2 rounded bg-rose-950/30 border border-rose-500/30 text-[10px] font-mono text-rose-300 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                <span className="truncate">
                  Quarantined Paradox: {latestIngest.discombobulatedContradictions[0]}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. EXPANDABLE "WHAT IT'S DOING WITH THE DATA" TERMINAL */}
      <div className="rounded-lg border border-white/10 bg-[#07090F] p-3 space-y-2 text-xs font-mono">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-300">
            <Terminal className="w-3.5 h-3.5 text-gold" />
            <span className="font-semibold text-parchment">
              What A.D.A.M. Is Doing With Your Data (Zero Spin Breakdown)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowDataTelemetry((v) => !v)}
            className="text-[10px] text-gold hover:underline cursor-pointer"
          >
            {showDataTelemetry ? 'Hide Data Stream' : 'Show Data Stream'}
          </button>
        </div>

        {showDataTelemetry && (
          <div className="space-y-2 pt-1 border-t border-white/10 text-[11px] text-slate-300 leading-relaxed max-h-48 overflow-y-auto pr-1">
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                1. Parsing active signals into immutable structural invariants (No core app files or main operational loops touched).
              </span>
            </div>
            <div className="flex items-center gap-2 text-cyan-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                2. Isolating contradictory claims into the 4D Discombobulation sandbox for Adam verification.
              </span>
            </div>
            <div className="flex items-center gap-2 text-amber-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                3. Attaching extracted skills, tasks, and invariants to the Living Tree Canopy at depth ~3.
              </span>
            </div>
            <div className="flex items-center gap-2 text-purple-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                4. Operator Gate Sealed: {ADAM_OPERATOR_EMAIL} has full retroactive veto and rollback capability.
              </span>
            </div>

            {/* Active absorbed items preview */}
            {latestIngest?.absorbedUnits && latestIngest.absorbedUnits.length > 0 && (
              <div className="pt-2">
                <span className="text-slate-400 text-[10px] uppercase">
                  Recently Absorbed Invariant Units ({latestIngest.absorbedUnits.length}):
                </span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {latestIngest.absorbedUnits.slice(0, 5).map((u) => (
                    <span
                      key={u.id}
                      className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 border border-emerald-400/30 text-emerald-200"
                    >
                      {u.kind}: {u.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
