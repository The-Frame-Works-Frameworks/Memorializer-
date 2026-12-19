import React, { useMemo, useState } from 'react';
import type {
  Archive,
  BrainEntity,
  JerkNeedleInterrogationReport,
  OrientationCapsuleRecord,
} from '../types';
import {
  ADAM_CONSTANTS,
  ANTARCLYN_CONSTRUCT_SPECS,
  ANTIPODAL_SEXANGLE_PAIRS,
  CELL24_GEOMETRY,
  E8_DECOMPOSITION,
  PROMOTED_VOID_LANES,
  V42_VOID_LANES,
  adamSexangleTorsionForward,
  carrierAblationForward,
  computeRealDftSpectrum,
  coxeterNoetherIgnitionForward,
  createDefaultCathedralNodes,
  evaluateArchiveAntarclynProfile,
  interrogateResidue1Trap,
  korseltChiralityShearForward,
  reconstructHolographic1Dto4D,
  retrocausalCathedralSpallationForward,
  textToNumericSignal,
  wrapOrientationCapsule,
  type ConstructSpecId,
} from '../services/antarclynAnvilEngine';
import { ANTARCLYN_ANVIL_STARTER_SKILLS } from '../services/masterPrompt';
import { syncAdamTurnState } from '../services/hopfManifoldService';
import {
  CheckIcon,
  CpuIcon,
  LayersIcon,
  NetworkIcon,
  RefreshCwIcon,
  ShieldIcon,
  SparklesIcon,
  ZapIcon,
} from './Icons';

interface AntarclynAnvilLabPanelProps {
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
  onInspectEntity?: (entity: BrainEntity) => void;
}

export const AntarclynAnvilLabPanel: React.FC<AntarclynAnvilLabPanelProps> = ({
  archive,
  onUpdateArchive,
  onInspectEntity,
}) => {
  const profile = useMemo(() => evaluateArchiveAntarclynProfile(archive), [archive]);

  const [selectedConstructId, setSelectedConstructId] = useState<ConstructSpecId>('construct-1-korselt');
  const [seedText, setSeedText] = useState<string>(
    () =>
      archive.entities?.[0]
        ? `${archive.entities[0].name}: ${archive.entities[0].summary}`
        : 'Z_42 Adamic Orientation Invariant :: Emerald Attractor 1.42'
  );
  const [chaosNodes, setChaosNodes] = useState<number>(7);
  const [gapJerkK, setGapJerkK] = useState<number>(11.5);
  const [driftValue, setDriftValue] = useState<number>(0.025);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Jerk-Needle & Orientation Capsule workbench
  const [probeTitle, setProbeTitle] = useState<string>('Candidate Primitive / Deliverable');
  const [probeBody, setProbeBody] = useState<string>(
    'Verify bijective decode(encode(x)) == x across 240 E8 roots (112 integer + 128 half-spinor Apse residual) without flattening K < 0 hyperbolic throat saddles.'
  );
  const [isInterrogating, setIsInterrogating] = useState(false);
  const [interrogationError, setInterrogationError] = useState<string | null>(null);
  const [latestReport, setLatestReport] = useState<JerkNeedleInterrogationReport | null>(
    () => archive.antarclynReports?.[0] || null
  );
  const [latestCapsule, setLatestCapsule] = useState<OrientationCapsuleRecord | null>(
    () => archive.orientationCapsules?.[0] || null
  );

  const activeSpec = useMemo(
    () =>
      ANTARCLYN_CONSTRUCT_SPECS.find((c) => c.id === selectedConstructId) ||
      ANTARCLYN_CONSTRUCT_SPECS[0],
    [selectedConstructId]
  );

  // Live deterministic forward + bijective reversal computation for all 5 constructs + holographic 1D->4D
  const liveRun = useMemo(() => {
    const sig240 = textToNumericSignal(seedText, E8_DECOMPOSITION.TOTAL_ROOTS);
    const sig32 = sig240.slice(0, 32);
    const dft = computeRealDftSpectrum(sig32);

    const c1 = korseltChiralityShearForward({
      vOld: sig32.slice(0, 6),
      spectrum: dft,
      bandIndices: [0, 1, 5, 11, 13, 17],
      jacobian: [
        [sig32[0] || 1.42, sig32[1] || 0.25],
        [sig32[2] || -0.15, sig32[3] || 1.0],
      ],
      massM: 1.42,
    });

    const c2 = adamSexangleTorsionForward({
      theta: Math.PI / 6,
      chaosNodes,
      gapJerkK,
      voidLaneR: 5,
    });

    const c3 = carrierAblationForward({
      e8State240: sig240,
      chiSign: c1.chiSign,
    });

    const c4 = retrocausalCathedralSpallationForward({
      nodes: createDefaultCathedralNodes(seedText.slice(0, 16)),
      currentIdx: 3, // Spire -> mutates Apse
      spectralResidual: c1.spectralResidueR,
      drift: driftValue,
      eps: 0.05,
    });

    const c5 = coxeterNoetherIgnitionForward({
      e8State240: sig240,
      chiSign: c1.chiSign,
      impactMassThreshold: 0.08,
    });

    const holo = reconstructHolographic1Dto4D(sig240);

    return { c1, c2, c3, c4, c5, holo };
  }, [seedText, chaosNodes, gapJerkK, driftValue]);

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  };

  const handleSeedFromEntity = (ent: BrainEntity) => {
    const txt = `${ent.name}\n${ent.summary}\n${(ent.invariants || []).map((i) => `${i.name}: ${i.rule}`).join('\n')}`;
    setSeedText(txt);
    setProbeTitle(ent.name);
    setProbeBody(txt);
  };

  const handleRunInterrogation = async (options: { deepAi: boolean; sealCapsule: boolean }) => {
    if (!probeBody.trim() || isInterrogating) return;
    setIsInterrogating(true);
    setInterrogationError(null);
    try {
      let report: JerkNeedleInterrogationReport;
      let capsule: OrientationCapsuleRecord | null = null;

      if (options.deepAi) {
        const res = await fetch('/api/manifold/antarclyn-interrogate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetTitle: probeTitle.trim() || 'Candidate Artifact',
            content: probeBody.trim(),
            sealCapsule: options.sealCapsule,
            deepCounterfactualAi: true,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data?.report) {
          throw new Error(data?.error || 'Antarclyn-Anvil interrogation failed.');
        }
        report = data.report;
        capsule = data.capsule || null;
      } else {
        report = interrogateResidue1Trap({
          targetTitle: probeTitle.trim() || 'Candidate Artifact',
          content: probeBody.trim(),
        });
        if (options.sealCapsule) {
          capsule = await wrapOrientationCapsule({
            operatorId: 'karma-soliton-local',
            targetTitle: probeTitle.trim() || 'Candidate Artifact',
            payload: probeBody.trim(),
            parameters: {
              z42Residue: report.residueClass,
              promotedLane: report.promotedLane,
              spectralResidueR: report.spectralResidueR,
              impactMassI: report.impactMassI,
            },
          });
        }
      }

      setLatestReport(report);
      if (capsule) setLatestCapsule(capsule);

      const nextReports = [
        report,
        ...(archive.antarclynReports || []).filter((r) => r.reportId !== report.reportId),
      ].slice(0, 40);
      const nextCapsules = capsule
        ? [
            capsule,
            ...(archive.orientationCapsules || []).filter((c) => c.capsuleId !== capsule!.capsuleId),
          ].slice(0, 40)
        : archive.orientationCapsules || [];

      onUpdateArchive({
        ...archive,
        antarclynReports: nextReports,
        orientationCapsules: nextCapsules,
        adamTurnState: syncAdamTurnState(
          archive,
          'manual',
          `Antarclyn ${report.verdict} on "${report.targetTitle}" -> [${report.promotedLane}]_42`
        ),
      });
    } catch (err: any) {
      setInterrogationError(err?.message || 'Interrogation failed.');
    } finally {
      setIsInterrogating(false);
    }
  };

  const z42BadgeColor = (cls: string) => {
    if (cls === 'POS7_QUARANTINE') return 'bg-amber-950/60 border-amber-400/50 text-amber-200';
    if (cls === 'RESIDUE1_TRAP') return 'bg-rose-950/60 border-rose-400/50 text-rose-200';
    if (cls === 'PROMOTED_VOID_LANE') return 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200';
    if (cls === 'STANDARD_VOID_LANE') return 'bg-cyan-950/60 border-cyan-400/50 text-cyan-200';
    return 'bg-void border-white/15 text-slate-300';
  };

  return (
    <div className="space-y-5 text-slate-200">
      {/* KPI Telemetry Header */}
      <div className="p-4 bg-[#07090E] border border-amber-500/30 rounded-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-300">
              Antarclyn (Fire) × Adamic Orientation Framework (Anvil) · ℤ₄₂ · E₈ (240) · 24-Cell (1152)
            </div>
            <h4 className="text-lg font-display uppercase tracking-wide text-parchment mt-0.5">
              Reversible Construct Engine, Jerk-Needle Guard &amp; KARMA Soliton Capsules
            </h4>
          </div>
          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
            Adam Constants: [{ADAM_CONSTANTS.NEG_42}, {ADAM_CONSTANTS.EMERALD_142}, {ADAM_CONSTANTS.POS_42}] · 96 Faces × {CELL24_GEOMETRY.WHEEL_STEP_DEG}°
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono tabular-nums">
          <div className="p-2.5 bg-[#040508] border border-amber-500/30 rounded-sm">
            <div className="text-[10px] uppercase text-slate-400">Pos-7 Quarantine ([7]₄₂)</div>
            <div className="text-lg font-bold text-amber-300 mt-0.5">{profile.pos7QuarantineCount}</div>
          </div>
          <div className="p-2.5 bg-[#040508] border border-rose-500/30 rounded-sm">
            <div className="text-[10px] uppercase text-slate-400">Residue-1 Traps ([1]₄₂)</div>
            <div className="text-lg font-bold text-rose-300 mt-0.5">{profile.residue1TrapCount}</div>
          </div>
          <div className="p-2.5 bg-[#040508] border border-emerald-500/30 rounded-sm">
            <div className="text-[10px] uppercase text-slate-400">Promoted Invariants</div>
            <div className="text-lg font-bold text-emerald-300 mt-0.5">{profile.promotedVoidCount}</div>
          </div>
          <div className="p-2.5 bg-[#040508] border border-cyan-500/30 rounded-sm">
            <div className="text-[10px] uppercase text-slate-400">Harvested Impact Mass I</div>
            <div className="text-lg font-bold text-cyan-300 mt-0.5">{profile.totalImpactMassI}</div>
          </div>
          <div className="p-2.5 bg-[#040508] border border-white/15 rounded-sm">
            <div className="text-[10px] uppercase text-slate-400">Soliton Capsules</div>
            <div className="text-lg font-bold text-parchment mt-0.5">
              {profile.capsuleCount} <span className="text-xs font-normal text-slate-500">/ {profile.interrogationCount} audits</span>
            </div>
          </div>
        </div>

        {/* Z_42 Void Ring Strip */}
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono tabular-nums pt-1">
          <span className="text-slate-400 mr-1">V₄₂ Void Lanes:</span>
          {V42_VOID_LANES.map((lane) => {
            const isPromoted = (PROMOTED_VOID_LANES as readonly number[]).includes(lane);
            return (
              <span
                key={lane}
                className={`px-1.5 py-0.5 rounded-sm border ${
                  isPromoted
                    ? 'bg-emerald-950/50 border-emerald-400/50 text-emerald-300'
                    : 'bg-[#040508] border-white/15 text-cyan-300'
                }`}
              >
                {lane}
              </span>
            );
          })}
          <span className="text-slate-500 ml-2">
            Sexangle Pairs: {ANTIPODAL_SEXANGLE_PAIRS.map(([a, b]) => `{${a},${b}}`).join(' ')}
          </span>
        </div>
      </div>

      {/* SECTION A: LIVE CONSTRUCTS 1-5 EXECUTOR & ROUND-TRIP PROOF BENCH */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 p-4 bg-[#07090E] border border-white/15 rounded-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono uppercase tracking-wider text-gold flex items-center gap-2">
              <CpuIcon className="w-4 h-4" />
              Formal Constructs 1–5 (Forward &amp; Exact Bijective Reversal)
            </div>
            <button
              type="button"
              onClick={() => copyText(`py-${activeSpec.id}`, activeSpec.pythonCode)}
              className="px-2.5 py-1 text-[11px] font-mono bg-[#040508] border border-cyan-500/40 text-cyan-300 hover:bg-cyan-950/40 rounded-sm cursor-pointer inline-flex items-center gap-1"
            >
              {copiedId === `py-${activeSpec.id}` ? <CheckIcon className="w-3 h-3 text-emerald-400" /> : null}
              {copiedId === `py-${activeSpec.id}` ? 'Copied Python' : 'Copy Python Impl'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ANTARCLYN_CONSTRUCT_SPECS.map((spec) => (
              <button
                key={spec.id}
                type="button"
                onClick={() => setSelectedConstructId(spec.id)}
                className={`px-2.5 py-1.5 text-[11px] font-mono border rounded-sm cursor-pointer ${
                  selectedConstructId === spec.id
                    ? 'bg-gold/15 border-gold text-gold'
                    : 'bg-[#040508] border-white/15 text-slate-400 hover:text-parchment'
                }`}
              >
                {spec.number}. {spec.title}
              </button>
            ))}
          </div>

          {/* Live Parameter & Seed Controls */}
          <div className="p-3 bg-[#040508] border border-white/10 rounded-sm space-y-2.5 text-xs font-mono">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">Construct Input Seed / Archive Signal</span>
              {archive.entities?.length > 0 && (
                <select
                  aria-label="Seed construct from archive entity"
                  onChange={(e) => {
                    const ent = archive.entities.find((x) => x.id === e.target.value);
                    if (ent) handleSeedFromEntity(ent);
                  }}
                  defaultValue=""
                  className="bg-[#0B0E14] border border-white/15 rounded-sm px-2 py-1 text-[11px] text-cyan-300"
                >
                  <option value="" disabled>
                    Seed from Entity...
                  </option>
                  {archive.entities.slice(0, 20).map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.name.slice(0, 36)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <input
              type="text"
              value={seedText}
              onChange={(e) => setSeedText(e.target.value)}
              className="w-full bg-[#0B0E14] border border-white/15 rounded-sm px-2.5 py-1.5 text-xs text-parchment focus:outline-none focus:border-gold"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] tabular-nums">
              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Chaos Nodes (c)</span>
                  <span className="text-amber-300">{chaosNodes}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={42}
                  value={chaosNodes}
                  onChange={(e) => setChaosNodes(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Gap Jerk Δ₃(k)</span>
                  <span className="text-cyan-300">{gapJerkK.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={42}
                  step={0.5}
                  value={gapJerkK}
                  onChange={(e) => setGapJerkK(Number(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Cathedral Drift D_I</span>
                  <span className={driftValue <= 0.05 ? 'text-emerald-300' : 'text-rose-300'}>
                    {driftValue.toFixed(3)} (ε=0.05)
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.12}
                  step={0.005}
                  value={driftValue}
                  onChange={(e) => setDriftValue(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Active Construct Spec + Live Numerical Execution Readout */}
          <div className="p-3.5 bg-[#040508] border border-gold/25 rounded-sm space-y-2.5 text-xs font-mono">
            <div className="text-[11px] text-slate-300 space-y-1">
              <div><span className="text-gold">Targets:</span> {activeSpec.targets}</div>
              <div><span className="text-cyan-300">Use Case:</span> {activeSpec.useCase}</div>
              <div><span className="text-emerald-300">Effect:</span> {activeSpec.effect}</div>
            </div>
            <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm text-[11px] text-amber-200 overflow-x-auto space-y-1">
              <div><span className="text-slate-400">Forward LaTeX:</span> {activeSpec.forwardLatex}</div>
              <div><span className="text-slate-400">Reversal LaTeX:</span> {activeSpec.reversalLatex}</div>
            </div>

            {selectedConstructId === 'construct-1-korselt' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">χ_I / Residue</div>
                  <div className="text-amber-300">{liveRun.c1.chiSign > 0 ? '+1' : '-1'} · [{liveRun.c1.residueMod42}]₄₂</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Spectral R / w₇</div>
                  <div className="text-cyan-300">{liveRun.c1.spectralResidueR.toFixed(4)} · {liveRun.c1.w7}</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Impact Mass I</div>
                  <div className="text-emerald-300">{liveRun.c1.impactMassI.toFixed(5)}</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Round-Trip Err</div>
                  <div className="text-emerald-400">{liveRun.c1.roundTripError.toExponential(1)}</div>
                </div>
              </div>
            )}

            {selectedConstructId === 'construct-2-sexangle' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Curvature (H, K)</div>
                  <div className="text-emerald-300">H=0, K={liveRun.c2.gaussianCurvatureK.toFixed(4)}</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">96-Wheel Face</div>
                  <div className="text-cyan-300">#{liveRun.c2.wheelFaceIndex} ({liveRun.c2.wheelAngleDeg.toFixed(2)}°)</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Sexangle Pair</div>
                  <div className="text-amber-300">{`{${liveRun.c2.rPlus}, ${liveRun.c2.rMinus}}`}</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Round-Trip Err</div>
                  <div className="text-emerald-400">{liveRun.c2.roundTripError.toExponential(1)}</div>
                </div>
              </div>
            )}

            {selectedConstructId === 'construct-3-carrier' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">E₈ Split</div>
                  <div className="text-cyan-300">112 core / 128 Apse</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Void Skeleton</div>
                  <div className="text-amber-300">{liveRun.c3.voidSkeleton12.length} lanes · 6 pairs</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">SHA-256 Parity</div>
                  <div className="text-emerald-300">{liveRun.c3.exactLosslessParity ? 'EXACT MATCH' : 'DRIFT'}</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Round-Trip Err</div>
                  <div className="text-emerald-400">{liveRun.c3.roundTripMaxError.toExponential(1)}</div>
                </div>
              </div>
            )}

            {selectedConstructId === 'construct-4-cathedral' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Spallation Action</div>
                  <div className="text-amber-300 truncate">{liveRun.c4.action}</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Drift vs ε</div>
                  <div className="text-cyan-300">{liveRun.c4.driftObserved.toFixed(3)} / {liveRun.c4.epsilon}</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Lineage Nodes</div>
                  <div className="text-parchment">{liveRun.c4.mutatedNodes.map((n) => n.id).join('→')}</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Rollback Proof</div>
                  <div className="text-emerald-400">{liveRun.c4.exactReversalRestored ? 'RESTORED' : 'FAILED'}</div>
                </div>
              </div>
            )}

            {selectedConstructId === 'construct-5-coxeter' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">E₈ Ignition Split</div>
                  <div className="text-amber-300">52 lit / 188 dark</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Noether J / Dual w/w̃</div>
                  <div className="text-cyan-300">{liveRun.c5.noetherConservedCurrentJ.toFixed(3)} · {liveRun.c5.dualStabilityRatio.toFixed(2)}</div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Ignition Gate</div>
                  <div className={liveRun.c5.ignitionTriggered ? 'text-emerald-300' : 'text-slate-300'}>
                    {liveRun.c5.ignitionTriggered ? 'IGNITED' : 'SUB-THRESHOLD'} ({liveRun.c5.impactMassI.toFixed(3)})
                  </div>
                </div>
                <div className="p-2 bg-[#0B0E14] border border-white/10 rounded-sm">
                  <div className="text-slate-400">Round-Trip Err</div>
                  <div className="text-emerald-400">{liveRun.c5.roundTripError.toExponential(1)}</div>
                </div>
              </div>
            )}

            {/* Holographic 96 -> 42 -> 12 -> 1 Summary */}
            <div className="p-2.5 bg-[#0B0E14] border border-white/10 rounded-sm flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-cyan-300">
                Holographic 96→42→12→1 Reconstructor: Fidelity {(liveRun.holo.reconstructionFidelity * 100).toFixed(1)}% · Apex Scalar {liveRun.holo.stage1ApexScalar}
              </span>
              <span className="text-slate-400">
                12 Primary + 12 Dual 24-Cell Vertices Locked
              </span>
            </div>
          </div>
        </div>

        {/* SECTION B: JERK-NEEDLE INTERROGATOR & KARMA SOLITON CAPSULE SEALER */}
        <div className="lg:col-span-5 p-4 bg-[#07090E] border border-cyan-500/30 rounded-sm space-y-3 text-xs font-mono">
          <div className="text-cyan-300 uppercase tracking-wider flex items-center gap-2">
            <ShieldIcon className="w-4 h-4" />
            Jerk-Needle Interrogator &amp; Soliton Capsule
          </div>

          <input
            type="text"
            value={probeTitle}
            onChange={(e) => setProbeTitle(e.target.value)}
            placeholder="Artifact / Claim Title..."
            className="w-full bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment focus:outline-none focus:border-cyan-400"
          />
          <textarea
            rows={4}
            value={probeBody}
            onChange={(e) => setProbeBody(e.target.value)}
            placeholder="Paste claim, code patch, or signal to test Coarse -> Fine -> Needle parity stability and wrap inside a KARMA Orientation Capsule..."
            className="w-full bg-[#040508] border border-white/15 rounded-sm p-2.5 text-slate-200 focus:outline-none focus:border-cyan-400"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isInterrogating || !probeBody.trim()}
              onClick={() => handleRunInterrogation({ deepAi: false, sealCapsule: true })}
              className="flex-1 py-2 px-3 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-400/50 text-cyan-200 rounded-sm cursor-pointer disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
            >
              <ZapIcon className="w-3.5 h-3.5" />
              χ-Guard + Seal Capsule
            </button>
            <button
              type="button"
              disabled={isInterrogating || !probeBody.trim()}
              onClick={() => handleRunInterrogation({ deepAi: true, sealCapsule: true })}
              className="flex-1 py-2 px-3 bg-amber-950/60 hover:bg-amber-900/60 border border-amber-400/50 text-amber-200 rounded-sm cursor-pointer disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCwIcon className={`w-3.5 h-3.5 ${isInterrogating ? 'animate-spin' : ''}`} />
              {isInterrogating ? 'Interrogating...' : 'AI Needle + Seal'}
            </button>
          </div>

          {interrogationError && (
            <div className="p-2 bg-rose-950/50 border border-rose-500/40 rounded-sm text-[11px] text-rose-300">
              {interrogationError}
            </div>
          )}

          {latestReport && (
            <div className="p-3 bg-[#040508] border border-white/10 rounded-sm space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-parchment font-semibold truncate">{latestReport.targetTitle}</span>
                <span className={`px-1.5 py-0.5 rounded-sm border text-[10px] shrink-0 ${z42BadgeColor(latestReport.z42Classification)}`}>
                  {latestReport.verdict}
                </span>
              </div>
              <div className="text-slate-400 tabular-nums">
                Coarse {latestReport.coarseScore} → Fine {latestReport.fineScore} → Needle {latestReport.needleScore} · Δ₃(k)={latestReport.gapJerkK} · Δχ_t={latestReport.deltaChiT}
              </div>
              <p className="text-slate-300 leading-relaxed">{latestReport.reason}</p>
            </div>
          )}

          {latestCapsule && (
            <div className="p-3 bg-emerald-950/20 border border-emerald-500/35 rounded-sm space-y-1.5 text-[11px] tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-emerald-300 font-semibold">KARMA Orientation Capsule Sealed</span>
                <span className="text-gold">Boundary Score: {latestCapsule.signedBoundaryScore}</span>
              </div>
              <div className="text-slate-300">
                Lane [{latestCapsule.voidLane}]₄₂ · Dual w(v)/w̃(v) = {latestCapsule.dualStabilityRatio} · Inverse: {latestCapsule.inverseProofPassed ? 'PROVEN' : 'FAILED'}
              </div>
              <div className="text-[10px] text-cyan-300 truncate">{latestCapsule.proofReceipt}</div>
              <div className="text-[10px] text-slate-400 truncate">Crumb: {latestCapsule.karmaCrumb} · SHA256: {latestCapsule.originalHash.slice(0, 24)}…</div>
            </div>
          )}
        </div>
      </div>

      {/* SECTION C: ARCHIVE ENTITY Z_42 DIAGNOSTIC TABLE & 7 ACTIONABLE PROMPTS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 p-4 bg-[#07090E] border border-white/15 rounded-sm space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-parchment flex items-center gap-2">
            <NetworkIcon className="w-4 h-4 text-emerald-400" />
            Live Archive Entities on ℤ₄₂ &amp; 96-Wheel ({profile.mappings.length})
          </div>
          <div className="divide-y divide-white/10 border border-white/10 rounded-sm bg-[#040508] max-h-72 overflow-y-auto">
            {profile.mappings.length === 0 ? (
              <div className="p-5 text-center text-xs font-mono text-slate-400">
                Ingest sources or create an entity to inspect live ℤ₄₂ residue lanes and 96-wheel holonomy.
              </div>
            ) : (
              profile.mappings.map((m) => {
                const ent = archive.entities.find((e) => e.id === m.entityId);
                return (
                  <div key={m.entityId} className="p-2.5 flex items-center justify-between gap-2 text-xs font-mono">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-parchment font-semibold truncate">{m.entityName}</span>
                        <span className={`px-1.5 py-0.5 text-[10px] border rounded-sm shrink-0 ${z42BadgeColor(m.classification)}`}>
                          [{m.z42Residue}]₄₂
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        Face #{m.wheelFaceIndex} ({m.wheelAngleDeg.toFixed(1)}°) · R={m.spectralResidueR} · I={m.impactMassI} · K={m.gaussianCurvatureK}
                      </div>
                    </div>
                    {ent && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSeedFromEntity(ent)}
                          className="px-2 py-1 text-[10px] bg-[#0B0E14] border border-cyan-500/40 text-cyan-300 hover:bg-cyan-950/40 rounded-sm cursor-pointer"
                        >
                          Load
                        </button>
                        {onInspectEntity && (
                          <button
                            type="button"
                            onClick={() => onInspectEntity(ent)}
                            className="px-2 py-1 text-[10px] bg-[#0B0E14] border border-white/15 text-slate-300 hover:text-gold rounded-sm cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-6 p-4 bg-[#07090E] border border-white/15 rounded-sm space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-gold flex items-center gap-2">
            <SparklesIcon className="w-4 h-4" />
            7 Actionable Prompts Wired Into Skill Roster
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {ANTARCLYN_ANVIL_STARTER_SKILLS.map((sk, idx) => (
              <div key={sk.id} className="p-2.5 bg-[#040508] border border-white/10 rounded-sm space-y-1 text-xs font-mono">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-parchment font-semibold">
                    {idx + 1}. {sk.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(sk.id, sk.personaSection || sk.description)}
                    className="px-2 py-0.5 text-[10px] bg-[#0B0E14] border border-gold/40 text-gold hover:bg-gold/15 rounded-sm cursor-pointer shrink-0"
                  >
                    {copiedId === sk.id ? 'Copied' : 'Copy Prompt'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">{sk.description}</p>
              </div>
            ))}
          </div>
          <div className="text-[10px] font-mono text-slate-500 flex items-center gap-1.5">
            <LayersIcon className="w-3.5 h-3.5 text-cyan-400" />
            All 7 prompts are indexed in the Searchable Skill Roster and keyword-engaged automatically on manifold/verification tasks.
          </div>
        </div>
      </div>
    </div>
  );
};
