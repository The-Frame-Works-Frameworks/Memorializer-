import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  Archive,
  BrainEntity,
  HopfRetrievalHit,
  HopfT2Signature,
  ParadoxJunction,
  StreamIngestEvent,
} from '../types';
import {
  DEFAULT_EMERALD_ATTRACTOR,
  DEFAULT_HOPF_HEADS,
  ensureHopfManifoldSynchronized,
  getFeatureFlags,
  syncAdamTurnState,
} from '../services/hopfManifoldService';
import {
  recomputeArchiveHopfEmbeddings,
  requestServerMathCheck,
  retrieveHybridHopfContext,
} from '../services/hybridRetrievalService';
import {
  commitStreamEventsToArchive,
  generateTermuxBridgeScript,
  parseNdjsonOrChatPaste,
  pushStreamIngest,
} from '../services/connectorService';
import {
  CpuIcon,
  DownloadIcon,
  LayersIcon,
  NetworkIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldIcon,
  SparklesIcon,
  TerminalIcon,
  ZapIcon,
} from './Icons';
import { AntarclynAnvilLabPanel } from './AntarclynAnvilLabPanel';

interface HopfManifoldConsoleProps {
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
  onInspectEntity?: (entity: BrainEntity) => void;
  onNavigateAxiomatic?: () => void;
}

export const HopfManifoldConsole: React.FC<HopfManifoldConsoleProps> = ({
  archive,
  onUpdateArchive,
  onInspectEntity,
  onNavigateAxiomatic,
}) => {
  const flags = useMemo(() => getFeatureFlags(archive), [archive]);
  const syncedArchive = useMemo(() => ensureHopfManifoldSynchronized(archive), [archive]);
  const hopfIndex = syncedArchive.hopfIndex || {};
  const mathReports = syncedArchive.mathCheckReports || {};
  const junctions = syncedArchive.paradoxJunctions || [];
  const turnState = syncedArchive.adamTurnState;

  const [activeTab, setActiveTab] = useState<'torus' | 'antarclyn' | 'math-junctions' | 'stream'>('torus');
  const [selectedHead, setSelectedHead] = useState<number>(0);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    () => Object.keys(hopfIndex)[0] || null
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Indexing & probe state
  const [isReindexing, setIsReindexing] = useState(false);
  const [indexProgress, setIndexProgress] = useState<string | null>(null);
  const [probeQuery, setProbeQuery] = useState('');
  const [isProbing, setIsProbing] = useState(false);
  const [probeHits, setProbeHits] = useState<HopfRetrievalHit[]>([]);
  const [probeSig, setProbeSig] = useState<HopfT2Signature | null>(null);
  const [probeModel, setProbeModel] = useState<string | null>(null);

  // Math / Junction lift state
  const [liftingJunctionId, setLiftingJunctionId] = useState<string | null>(null);
  const [liftResults, setLiftResults] = useState<
    Record<
      string,
      {
        mathematicallyClosed: boolean;
        conservedInvariant: string;
        liftResolution: string;
        residualOrGap: string;
      }
    >
  >({});
  const [junctionError, setJunctionError] = useState<string | null>(null);

  // Live Stream & Termux bridge state
  const [sseConnected, setSseConnected] = useState(false);
  const [liveBuffer, setLiveBuffer] = useState<StreamIngestEvent[]>(
    () => archive.streamEvents || []
  );
  const [pastePlatform, setPastePlatform] =
    useState<StreamIngestEvent['platform']>('gemini');
  const [pastePayload, setPastePayload] = useState('');
  const [isPushingStream, setIsPushingStream] = useState(false);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Subscribe to SSE /api/ingest/stream when stream ingest flag is active
  useEffect(() => {
    if (!flags.enableLiveStreamIngest || typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/ingest/stream');
    es.addEventListener('open', () => setSseConnected(true));
    es.addEventListener('snapshot', (ev: MessageEvent) => {
      try {
        const rows = JSON.parse(ev.data) as StreamIngestEvent[];
        if (Array.isArray(rows) && rows.length > 0) {
          setLiveBuffer((prev) => {
            const seen = new Set(rows.map((r) => r.id));
            return [...rows, ...prev.filter((p) => !seen.has(p.id))].slice(0, 60);
          });
        }
      } catch {}
    });
    es.addEventListener('ingest', (ev: MessageEvent) => {
      try {
        const item = JSON.parse(ev.data) as StreamIngestEvent;
        setLiveBuffer((prev) => [item, ...prev.filter((p) => p.id !== item.id)].slice(0, 60));
      } catch {}
    });
    es.onerror = () => setSseConnected(false);
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [flags.enableLiveStreamIngest]);

  const sigList = useMemo(() => Object.values(hopfIndex), [hopfIndex]);

  const updateFlags = (patch: Partial<typeof flags>) => {
    const nextFlags = { ...flags, ...patch };
    const next = ensureHopfManifoldSynchronized({
      ...syncedArchive,
      appConfig: {
        appTitle: syncedArchive.appConfig?.appTitle || 'A.D.A.M.S BRAIN',
        appSubtitle: syncedArchive.appConfig?.appSubtitle || 'Living Knowledge System',
        accentColor: syncedArchive.appConfig?.accentColor || '#D4AF37',
        voidColor: syncedArchive.appConfig?.voidColor || '#040508',
        customEntityTypes: syncedArchive.appConfig?.customEntityTypes || [],
        customCategories: syncedArchive.appConfig?.customCategories || [],
        customSystemInstruction: syncedArchive.appConfig?.customSystemInstruction || '',
        customCss: syncedArchive.appConfig?.customCss || '',
        customModules: syncedArchive.appConfig?.customModules || [],
        ...syncedArchive.appConfig,
        featureFlags: nextFlags,
      },
    });
    onUpdateArchive(next);
  };

  // Interactive 2D Clifford Torus (theta, phi) Canvas renderer
  const nodePositions = useMemo(() => {
    const W = 720;
    const H = 400;
    const padX = 48;
    const padY = 38;
    const mapX = (theta: number) => padX + ((theta + Math.PI) / (Math.PI * 2)) * (W - padX * 2);
    const mapY = (phi: number) =>
      padY + (1 - (phi + Math.PI / 2) / Math.PI) * (H - padY * 2);

    return sigList
      .map((sig) => {
        const head = sig.heads[Math.min(selectedHead, Math.max(0, sig.heads.length - 1))];
        if (!head) return null;
        return {
          sig,
          head,
          x: mapX(head.theta),
          y: mapY(head.phi),
        };
      })
      .filter(Boolean) as {
      sig: HopfT2Signature;
      head: HopfT2Signature['heads'][number];
      x: number;
      y: number;
    }[];
  }, [sigList, selectedHead]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Obsidian grid
    ctx.fillStyle = '#040508';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const gx = 48 + (i / 8) * (W - 96);
      ctx.beginPath();
      ctx.moveTo(gx, 38);
      ctx.lineTo(gx, H - 38);
      ctx.stroke();
    }
    for (let j = 0; j <= 4; j++) {
      const gy = 38 + (j / 4) * (H - 76);
      ctx.beginPath();
      ctx.moveTo(48, gy);
      ctx.lineTo(W - 48, gy);
      ctx.stroke();
    }

    // Center equator axes
    ctx.strokeStyle = 'rgba(34,211,238,0.22)';
    ctx.beginPath();
    ctx.moveTo(48, H / 2);
    ctx.lineTo(W - 48, H / 2);
    ctx.moveTo(W / 2, 38);
    ctx.lineTo(W / 2, H - 38);
    ctx.stroke();

    // Axis labels
    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('θ = -π', 46, H - 14);
    ctx.fillText('θ = 0 (Emerald Core)', W / 2 - 58, H - 14);
    ctx.fillText('θ = +π', W - 84, H - 14);
    ctx.fillText('+π/2', 8, 44);
    ctx.fillText('φ=0', 12, H / 2 + 4);
    ctx.fillText('-π/2', 8, H - 40);

    const posMap = new Map(nodePositions.map((n) => [n.sig.targetId, n]));

    // Draw Paradox Junction tension arcs
    if (flags.enableParadoxJunctions) {
      junctions.forEach((junc) => {
        const a = posMap.get(junc.sourceIdA);
        const b = posMap.get(junc.sourceIdB);
        if (!a || !b) return;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle =
          junc.status === 'verified'
            ? 'rgba(16,185,129,0.75)'
            : 'rgba(245,158,11,0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        const midX = (a.x + b.x) / 2;
        const midY = Math.min(a.y, b.y) - 28;
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(midX, midY, b.x, b.y);
        ctx.stroke();
        ctx.restore();
      });
    }

    // Draw Probe Resonance rays
    if (probeSig) {
      const pHead = probeSig.heads[Math.min(selectedHead, Math.max(0, probeSig.heads.length - 1))];
      if (pHead) {
        const px = 48 + ((pHead.theta + Math.PI) / (Math.PI * 2)) * (W - 96);
        const py = 38 + (1 - (pHead.phi + Math.PI / 2) / Math.PI) * (H - 76);

        probeHits.forEach((hit) => {
          const targetPos = posMap.get(hit.targetId);
          if (!targetPos) return;
          ctx.strokeStyle = 'rgba(34,211,238,0.45)';
          ctx.lineWidth = Math.max(1, hit.attractorWeight * 5);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(targetPos.x, targetPos.y);
          ctx.stroke();
        });

        // Probe diamond
        ctx.fillStyle = '#22D3EE';
        ctx.beginPath();
        ctx.moveTo(px, py - 8);
        ctx.lineTo(px + 8, py);
        ctx.lineTo(px, py + 8);
        ctx.lineTo(px - 8, py);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Draw Toroidal Nodes
    nodePositions.forEach(({ sig, x, y }) => {
      const isSelected = sig.targetId === selectedNodeId;
      const isHovered = sig.targetId === hoveredNodeId;
      const report = mathReports[sig.targetId];
      const passed = report ? report.passed : true;

      const color =
        sig.targetKind === 'synthesis'
          ? '#10B981'
          : !passed
          ? '#F43F5E'
          : sig.embeddingModel === 'gemini-embedding-2'
          ? '#22D3EE'
          : '#D4AF37';

      const r = isSelected ? 7.5 : isHovered ? 6.5 : 4.8;
      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(x, y, r + 5, 0, Math.PI * 2);
        ctx.strokeStyle = `${color}88`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      if (isSelected || isHovered || nodePositions.length <= 16) {
        ctx.fillStyle = '#F2EFE9';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText(sig.title.slice(0, 22), Math.min(W - 140, x + 9), y + 3);
      }
    });
  }, [
    nodePositions,
    selectedNodeId,
    hoveredNodeId,
    selectedHead,
    flags.enableParadoxJunctions,
    junctions,
    mathReports,
    probeSig,
    probeHits,
  ]);

  const handleCanvasPointer = (
    e: React.MouseEvent<HTMLCanvasElement>,
    mode: 'hover' | 'click'
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;

    let closest: string | null = null;
    let bestDist = 18;
    nodePositions.forEach((n) => {
      const d = Math.hypot(n.x - cx, n.y - cy);
      if (d < bestDist) {
        bestDist = d;
        closest = n.sig.targetId;
      }
    });
    if (mode === 'hover') setHoveredNodeId(closest);
    else if (closest) setSelectedNodeId(closest);
  };

  const handleReindex = async () => {
    setIsReindexing(true);
    setIndexProgress('Initializing batch embedding...');
    try {
      const result = await recomputeArchiveHopfEmbeddings(syncedArchive, setIndexProgress);
      const nextWithTurn: Archive = {
        ...result.archive,
        adamTurnState: syncAdamTurnState(
          result.archive,
          'manual',
          `Re-indexed ${result.indexedCount} nodes on (T^2)^${flags.hopfHeadCount} (${result.modelUsed})`
        ),
      };
      onUpdateArchive(nextWithTurn);
      setIndexProgress(
        `Indexed ${result.indexedCount} nodes (${result.modelUsed}${result.fallbackUsed ? ' deterministic harmonic fallback' : ''}).`
      );
    } catch (err: any) {
      setIndexProgress(err?.message || 'Embedding projection failed.');
    } finally {
      setIsReindexing(false);
    }
  };

  const handleRunProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!probeQuery.trim()) return;
    setIsProbing(true);
    try {
      const res = await retrieveHybridHopfContext(syncedArchive, probeQuery.trim(), {
        topK: 6,
        maxGraphHops: 2,
      });
      setProbeHits(res.hits);
      setProbeSig(res.querySignature);
      setProbeModel(res.modelUsed);
      if (res.hits[0]) setSelectedNodeId(res.hits[0].targetId);
    } finally {
      setIsProbing(false);
    }
  };

  const handleLiftJunction = async (junc: ParadoxJunction) => {
    setLiftingJunctionId(junc.id);
    setJunctionError(null);
    try {
      const entA = (syncedArchive.entities || []).find((e) => e.id === junc.sourceIdA);
      const entB = (syncedArchive.entities || []).find((e) => e.id === junc.sourceIdB);
      const solved = await requestServerMathCheck({
        title: `${junc.titleA} ↔ ${junc.titleB}`,
        junction: {
          ...junc,
          summaryA: entA?.summary,
          summaryB: entB?.summary,
        },
      });
      setLiftResults((prev) => ({ ...prev, [junc.id]: solved }));

      const updatedJunctions = junctions.map((j) =>
        j.id === junc.id
          ? {
              ...j,
              status: solved.mathematicallyClosed ? ('verified' as const) : ('lifted' as const),
              sharedInvariantCandidate: solved.conservedInvariant,
              liftDimensionNote: solved.liftResolution,
            }
          : j
      );
      onUpdateArchive({
        ...syncedArchive,
        paradoxJunctions: updatedJunctions,
        adamTurnState: syncAdamTurnState(
          syncedArchive,
          'manual',
          `Lifted bifurcation junction "${junc.titleA}" ↔ "${junc.titleB}" -> ${solved.conservedInvariant}`
        ),
      });
    } catch (err: any) {
      setJunctionError(err?.message || 'Failed to compute bifurcation lift.');
    } finally {
      setLiftingJunctionId(null);
    }
  };

  const handlePushPasteToStream = async () => {
    const parsed = parseNdjsonOrChatPaste(pastePayload, pastePlatform);
    if (parsed.length === 0) return;
    setIsPushingStream(true);
    try {
      const accepted = await pushStreamIngest(parsed);
      const next = commitStreamEventsToArchive(syncedArchive, accepted);
      onUpdateArchive(next);
      setPastePayload('');
    } finally {
      setIsPushingStream(false);
    }
  };

  const handleCommitLiveBuffer = () => {
    const uncommitted = liveBuffer.filter((ev) => !ev.processedToBrain);
    const target = uncommitted.length > 0 ? uncommitted : liveBuffer.slice(0, 10);
    if (target.length === 0) return;
    const next = commitStreamEventsToArchive(syncedArchive, target);
    onUpdateArchive(next);
    setLiveBuffer((prev) => prev.map((ev) => ({ ...ev, processedToBrain: true })));
  };

  const handleDownloadTermuxScript = () => {
    const script = generateTermuxBridgeScript(window.location.origin);
    const blob = new Blob([script], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'adam_termux_bridge.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyBookmarklet = () => {
    const origin = window.location.origin;
    const code = `javascript:(function(){var t=window.getSelection().toString()||document.body.innerText.slice(0,12000);fetch('${origin}/api/ingest/stream',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({platform:'bookmarklet',title:document.title,content:t})}).then(()=>alert('Streamed to A.D.A.M.S BRAIN'));})();`;
    navigator.clipboard?.writeText(code);
    setCopiedBookmarklet(true);
    setTimeout(() => setCopiedBookmarklet(false), 2000);
  };

  const selectedSig = selectedNodeId ? hopfIndex[selectedNodeId] : null;
  const selectedMath = selectedNodeId ? mathReports[selectedNodeId] : null;
  const selectedEntity = useMemo(
    () => (syncedArchive.entities || []).find((e) => e.id === selectedNodeId) || null,
    [syncedArchive.entities, selectedNodeId]
  );

  const mathPassCount = Object.values(mathReports).filter((r) => r.passed).length;
  const mathTotalCount = Object.values(mathReports).length;

  return (
    <div className="space-y-5 text-slate-200">
      {/* Header + Sub-Navigation Ribbon */}
      <div className="p-4 sm:p-5 bg-[#07090E] border border-white/15 rounded-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-cyan-400">
            Hopf Fibration (S⁷ / ℂ² → S³ → S² → (T²)ᴹ) · Emerald Attractor {flags.emeraldAttractorGain.toFixed(2)}
          </div>
          <h3 className="text-xl sm:text-2xl font-display uppercase tracking-wide text-parchment">
            Toroidal Manifold, Math-Check &amp; Live Stream Console
          </h3>
          <p className="text-xs font-mono text-slate-400">
            Zero-shot geometric fiber resonance, conservation-law verification, bifurcation junction lifting, and real-time turn synchronization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('torus')}
            className={`px-3 py-1.5 text-xs font-mono border rounded-sm whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'torus'
                ? 'bg-cyan-950/60 border-cyan-400 text-cyan-300'
                : 'bg-[#040508] border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            Clifford T² Manifold
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('antarclyn')}
            className={`px-3 py-1.5 text-xs font-mono border rounded-sm whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'antarclyn'
                ? 'bg-gold/15 border-gold text-gold'
                : 'bg-[#040508] border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            Antarclyn–Anvil Lab (ℤ₄₂)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('math-junctions')}
            className={`px-3 py-1.5 text-xs font-mono border rounded-sm whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'math-junctions'
                ? 'bg-amber-950/60 border-amber-400 text-amber-300'
                : 'bg-[#040508] border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            Math Checks &amp; Junctions ({junctions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stream')}
            className={`px-3 py-1.5 text-xs font-mono border rounded-sm whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'stream'
                ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300'
                : 'bg-[#040508] border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            Live Stream &amp; Termux ({liveBuffer.length})
          </button>
        </div>
      </div>

      {/* Telemetry Readouts Strip (4 KPI Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
        <div className="p-3.5 bg-[#0B0E14] border border-white/10 rounded-sm">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Indexed (T²)ᴹ Nodes</div>
          <div className="text-xl font-bold text-cyan-300 mt-0.5">
            {sigList.length}{' '}
            <span className="text-xs font-normal text-slate-500">× {flags.hopfHeadCount} heads</span>
          </div>
        </div>
        <div className="p-3.5 bg-[#0B0E14] border border-white/10 rounded-sm">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Conservation Closure</div>
          <div className="text-xl font-bold text-emerald-300 mt-0.5">
            {mathPassCount} <span className="text-xs font-normal text-slate-500">/ {mathTotalCount} passed</span>
          </div>
        </div>
        <div className="p-3.5 bg-[#0B0E14] border border-white/10 rounded-sm">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Bifurcation Junctions</div>
          <div className="text-xl font-bold text-amber-300 mt-0.5">{junctions.length}</div>
        </div>
        <div className="p-3.5 bg-[#0B0E14] border border-white/10 rounded-sm">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">A.D.A.M. Turn Lock</div>
          <div className="text-xl font-bold text-parchment mt-0.5">
            T{turnState?.turnsElapsed ?? 0}{' '}
            <span className="text-[11px] font-normal text-slate-400">
              {turnState?.lastStateHash || 'init'}
            </span>
          </div>
        </div>
      </div>

      {/* TAB 1: INTERACTIVE CLIFFORD TORUS MANIFOLD & HYBRID PROBE */}
      {activeTab === 'torus' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 8 cols: Interactive Toroidal Phase Projection + Probe */}
          <div className="lg:col-span-8 space-y-4">
            <div className="p-4 bg-[#07090E] border border-white/15 rounded-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-mono">
                  <NetworkIcon className="w-4 h-4 text-cyan-400" />
                  <span className="text-parchment font-semibold uppercase tracking-wider">
                    Clifford Torus Phase Space · Head {selectedHead} of {flags.hopfHeadCount}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedHead}
                    onChange={(e) => setSelectedHead(Number(e.target.value))}
                    aria-label="Select Hopf Head"
                    className="bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1 text-xs font-mono text-cyan-300 focus:outline-none focus:border-cyan-400"
                  >
                    {Array.from({ length: flags.hopfHeadCount }).map((_, idx) => (
                      <option key={idx} value={idx}>
                        Head H{idx} {idx === 0 ? '(Primary)' : '(Orthogonal Lift)'}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleReindex}
                    disabled={isReindexing}
                    className="px-3 py-1.5 text-xs font-mono bg-cyan-950/50 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-900/50 rounded-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
                  >
                    <RefreshCwIcon className={`w-3.5 h-3.5 ${isReindexing ? 'animate-spin' : ''}`} />
                    {isReindexing ? 'Projecting...' : 'Re-Index Gemini Embeddings'}
                  </button>
                </div>
              </div>

              {indexProgress && (
                <div className="text-[11px] font-mono text-cyan-300 bg-[#040508] border border-cyan-500/30 px-3 py-1.5 rounded-sm">
                  {indexProgress}
                </div>
              )}

              <div className="border border-white/10 rounded-sm overflow-hidden bg-[#040508]">
                <canvas
                  ref={canvasRef}
                  width={720}
                  height={400}
                  onMouseMove={(e) => handleCanvasPointer(e, 'hover')}
                  onMouseLeave={() => setHoveredNodeId(null)}
                  onClick={(e) => handleCanvasPointer(e, 'click')}
                  className="w-full h-auto block cursor-crosshair"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                <span>Cyan = gemini-embedding-2 · Gold = harmonic fallback · Green = synthesis · Amber arc = bifurcation junction</span>
                <span>Click any node to inspect fiber invariants</span>
              </div>
            </div>

            {/* Hybrid Vector + Hopf-T2 + GraphRAG Probe */}
            <div className="p-4 bg-[#07090E] border border-white/15 rounded-sm space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                <SearchIcon className="w-4 h-4" />
                Hybrid Resonance + 2-Hop GraphRAG Retrieval Probe
              </div>
              <form onSubmit={handleRunProbe} className="flex gap-2">
                <input
                  type="text"
                  value={probeQuery}
                  onChange={(e) => setProbeQuery(e.target.value)}
                  placeholder="Query invariants, paradox junctions, or tensor concepts..."
                  className="flex-1 bg-[#040508] border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={isProbing || !probeQuery.trim()}
                  className="px-4 py-2 text-xs font-mono bg-emerald-950/60 border border-emerald-400/60 text-emerald-300 hover:bg-emerald-900/60 rounded-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
                >
                  {isProbing ? 'Resonating...' : 'Run Resonance Query'}
                </button>
              </form>

              {probeHits.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-mono text-slate-400">
                    Top {probeHits.length} Resonant Targets · Model: {probeModel}
                  </div>
                  <div className="divide-y divide-white/10 border border-white/10 rounded-sm bg-[#040508]">
                    {probeHits.map((hit) => (
                      <button
                        key={hit.targetId}
                        type="button"
                        onClick={() => setSelectedNodeId(hit.targetId)}
                        className="w-full text-left p-3 hover:bg-white/5 transition-colors cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-mono">
                          <span className="text-parchment font-semibold">{hit.title}</span>
                          <span className="text-cyan-300 tabular-nums shrink-0">
                            R={hit.toroidalResonance.toFixed(3)} · W={(hit.attractorWeight * 100).toFixed(1)}% · {hit.graphHops}h
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-slate-400 line-clamp-2">{hit.excerpt}</p>
                        {hit.paradoxJunctionNote && (
                          <div className="text-[10px] font-mono text-amber-300">
                            Junction: {hit.paradoxJunctionNote}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right 4 cols: Selected Fiber Telemetry + Manifold Feature Controls */}
          <div className="lg:col-span-4 space-y-4">
            <div className="p-4 bg-[#0B0E14] border border-white/15 rounded-sm space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-gold flex items-center justify-between">
                <span>Selected Fiber Signature</span>
                {selectedEntity && onInspectEntity && (
                  <button
                    type="button"
                    onClick={() => onInspectEntity(selectedEntity)}
                    className="text-[10px] text-cyan-300 hover:underline cursor-pointer"
                  >
                    Open Entity →
                  </button>
                )}
              </div>

              {selectedSig ? (
                <div className="space-y-3 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-sm text-parchment font-semibold">{selectedSig.title}</div>
                    <div className="text-[11px] text-slate-400">
                      {selectedSig.targetKind} · {selectedSig.embeddingModel}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 bg-[#040508] border border-white/10 rounded-sm">
                      <div className="text-slate-400">S⁷ Polarity</div>
                      <div className="text-cyan-300 font-semibold">
                        {selectedSig.basePolarity.toFixed(4)}
                      </div>
                    </div>
                    <div className="p-2 bg-[#040508] border border-white/10 rounded-sm">
                      <div className="text-slate-400">Max S³ Residual</div>
                      <div className="text-emerald-300 font-semibold">
                        {selectedSig.maxS3NormError.toExponential(1)}
                      </div>
                    </div>
                  </div>

                  {selectedSig.heads[selectedHead] && (
                    <div className="p-2.5 bg-[#040508] border border-white/10 rounded-sm space-y-1 text-[11px]">
                      <div className="text-slate-400">Head H{selectedHead} Toroidal State</div>
                      <div className="text-parchment">
                        θ = {selectedSig.heads[selectedHead].theta.toFixed(4)} rad · φ ={' '}
                        {selectedSig.heads[selectedHead].phi.toFixed(4)} rad
                      </div>
                      <div className="text-slate-400 truncate">
                        S² = [{selectedSig.heads[selectedHead].s2.map((v) => v.toFixed(2)).join(', ')}]
                      </div>
                    </div>
                  )}

                  {selectedMath && (
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Math Conservation</span>
                        <span
                          className={
                            selectedMath.passed ? 'text-emerald-300 font-semibold' : 'text-rose-400 font-semibold'
                          }
                        >
                          {selectedMath.passed ? 'CLOSED' : 'RESIDUAL'}
                        </span>
                      </div>
                      {selectedMath.symbolicChecks.map((chk, idx) => (
                        <div key={idx} className="text-[10px] flex items-start justify-between gap-2 text-slate-300">
                          <span className="truncate">{chk.label}</span>
                          <span className={chk.passed ? 'text-emerald-400 shrink-0' : 'text-rose-400 shrink-0'}>
                            {chk.passed ? 'PASS' : 'FAIL'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs font-mono text-slate-400">Select a node on the Clifford torus plot.</div>
              )}
            </div>

            {/* Feature Flag & Hyperparameter Controls */}
            <div className="p-4 bg-[#0B0E14] border border-white/15 rounded-sm space-y-3 text-xs font-mono">
              <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                Pipeline Controls &amp; Feature Flags
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span>Multi-Head Count (M)</span>
                  <span className="text-cyan-300">{flags.hopfHeadCount}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={16}
                  step={2}
                  value={flags.hopfHeadCount}
                  onChange={(e) => updateFlags({ hopfHeadCount: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span>Emerald Attractor Gain</span>
                  <span className="text-emerald-300">{flags.emeraldAttractorGain.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={3.0}
                  step={0.02}
                  value={flags.emeraldAttractorGain}
                  onChange={(e) => updateFlags({ emeraldAttractorGain: Number(e.target.value) })}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>

              <div className="space-y-1.5 pt-2 border-t border-white/10 text-[11px]">
                {(
                  [
                    ['enableHopfRetrieval', 'Hopf-T2 Retrieval in Threshold'],
                    ['enableMathCheckGuard', 'Conservation Math-Check Guard'],
                    ['enableParadoxJunctions', 'Bifurcation Junction Detector'],
                    ['enableLiveStreamIngest', 'Live SSE & Webhook Ingest'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-slate-300">{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(flags[key])}
                      onChange={(e) => updateFlags({ [key]: e.target.checked })}
                      className="accent-cyan-400 cursor-pointer"
                    />
                  </label>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    updateFlags({
                      hopfHeadCount: DEFAULT_HOPF_HEADS,
                      emeraldAttractorGain: DEFAULT_EMERALD_ATTRACTOR,
                    })
                  }
                  className="mt-2 w-full py-1.5 text-[10px] border border-white/15 text-slate-300 hover:border-gold/40 hover:text-gold rounded-sm cursor-pointer"
                >
                  Reset Defaults (M=8 · Gain=1.42)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MATH-CHECK INVARIANTS & PARADOX BIFURCATION JUNCTIONS */}
      {activeTab === 'math-junctions' && (
        <div className="space-y-5">
          {junctionError && (
            <div className="p-3 bg-rose-950/50 border border-rose-500/40 rounded-sm text-xs font-mono text-rose-300">
              {junctionError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Bifurcation Junctions Panel */}
            <div className="p-4 bg-[#07090E] border border-amber-500/30 rounded-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-mono uppercase tracking-wider text-amber-300 flex items-center gap-2">
                  <ZapIcon className="w-4 h-4" />
                  Bifurcation &amp; Paradox Junctions ({junctions.length})
                </div>
                {onNavigateAxiomatic && (
                  <button
                    type="button"
                    onClick={onNavigateAxiomatic}
                    className="px-2.5 py-1 text-[10px] font-mono bg-emerald-950/50 border border-emerald-400/50 text-emerald-300 rounded-sm cursor-pointer whitespace-nowrap"
                  >
                    Open in Synthesis Lab →
                  </button>
                )}
              </div>

              {junctions.length === 0 ? (
                <p className="text-xs font-mono text-slate-400 py-6 text-center">
                  No antipodal collisions detected at current head resolution. Add more interconnected entities or re-index.
                </p>
              ) : (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {junctions.map((junc) => {
                    const lift = liftResults[junc.id];
                    return (
                      <div
                        key={junc.id}
                        className="p-3.5 bg-[#040508] border border-white/10 rounded-sm space-y-2 text-xs font-mono"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-parchment font-semibold">
                            {junc.titleA} ↔ {junc.titleB}
                          </span>
                          <span className="text-[10px] text-amber-300 tabular-nums shrink-0">
                            Δθ₀={junc.phaseTensionRad} · Orth={(junc.orthogonalResonance * 100).toFixed(0)}%
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300">{junc.collisionDescription}</p>
                        <div className="text-[11px] text-cyan-300">
                          Candidate Invariant: {junc.sharedInvariantCandidate}
                        </div>
                        <div className="text-[11px] text-slate-400">{junc.liftDimensionNote}</div>

                        {lift && (
                          <div className="p-2.5 bg-emerald-950/30 border border-emerald-500/40 rounded-sm space-y-1 text-[11px]">
                            <div className="text-emerald-300 font-semibold">
                              Solver Closure: {lift.mathematicallyClosed ? 'VERIFIED' : 'LIFT REQUIRED'}
                            </div>
                            <div className="text-parchment">{lift.conservedInvariant}</div>
                            <div className="text-slate-300">{lift.liftResolution}</div>
                            <div className="text-slate-400">Residual: {lift.residualOrGap}</div>
                          </div>
                        )}

                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => handleLiftJunction(junc)}
                            disabled={liftingJunctionId === junc.id}
                            className="px-3 py-1 text-[11px] bg-amber-950/50 border border-amber-400/50 text-amber-300 hover:bg-amber-900/50 rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                          >
                            {liftingJunctionId === junc.id
                              ? 'Solving Fiber Lift...'
                              : 'Verify Math & Lift Junction'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Conservation Math-Check Ledger */}
            <div className="p-4 bg-[#07090E] border border-emerald-500/30 rounded-sm space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                <ShieldIcon className="w-4 h-4" />
                Deterministic Conservation Math-Check Ledger
              </div>
              <div className="divide-y divide-white/10 border border-white/10 rounded-sm bg-[#040508] max-h-[540px] overflow-y-auto">
                {Object.values(mathReports).map((rep) => (
                  <div key={rep.id} className="p-3 space-y-1.5 text-xs font-mono tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-parchment font-semibold truncate">{rep.targetTitle}</span>
                      <span className={rep.passed ? 'text-emerald-300 shrink-0' : 'text-rose-400 shrink-0'}>
                        {rep.passed ? 'CLOSED' : 'RESIDUAL'}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      S³={rep.s3NormResidual.toExponential(1)} · S²={rep.s2RadiusResidual.toExponential(1)} · T²=
                      {rep.t2CurvatureResidual.toExponential(1)}
                    </div>
                    <div className="text-[11px] text-slate-300">{rep.summary}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LIVE CROSS-LLM STREAM & TERMUX BRIDGE */}
      {activeTab === 'stream' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 6 cols: Paste / Webhook / Bookmarklet / Termux Bridge */}
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 bg-[#07090E] border border-white/15 rounded-sm space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs font-mono">
                <span className="uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                  <TerminalIcon className="w-4 h-4" />
                  Stream Capture (NDJSON / ChatGPT / Claude / Gemini)
                </span>
                <span className={sseConnected ? 'text-emerald-400' : 'text-amber-300'}>
                  {sseConnected ? 'SSE Connected' : 'SSE Standby'}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono">
                <select
                  value={pastePlatform}
                  onChange={(e) => setPastePlatform(e.target.value as StreamIngestEvent['platform'])}
                  className="bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
                >
                  <option value="gemini">Gemini</option>
                  <option value="claude">Claude</option>
                  <option value="chatgpt">ChatGPT</option>
                  <option value="grok">Grok</option>
                  <option value="deepseek">DeepSeek</option>
                  <option value="termux">Termux</option>
                </select>
                <button
                  type="button"
                  onClick={handleCopyBookmarklet}
                  className="px-3 py-1.5 bg-[#040508] border border-cyan-500/40 text-cyan-300 hover:bg-cyan-950/40 rounded-sm cursor-pointer whitespace-nowrap"
                >
                  {copiedBookmarklet ? 'Bookmarklet Copied' : 'Copy Browser Capture Bookmarklet'}
                </button>
              </div>

              <textarea
                value={pastePayload}
                onChange={(e) => setPastePayload(e.target.value)}
                rows={5}
                placeholder="Paste raw markdown, NDJSON lines, or exported JSON chat transcript..."
                className="w-full bg-[#040508] border border-white/15 rounded-sm p-3 text-xs font-mono text-parchment focus:outline-none focus:border-emerald-400"
              />

              <button
                type="button"
                onClick={handlePushPasteToStream}
                disabled={isPushingStream || !pastePayload.trim()}
                className="w-full py-2 text-xs font-mono bg-emerald-950/60 border border-emerald-400/60 text-emerald-300 hover:bg-emerald-900/60 rounded-sm cursor-pointer disabled:opacity-40"
              >
                {isPushingStream ? 'Streaming & Projecting...' : 'Stream to /api/ingest/stream & Commit to Brain'}
              </button>
            </div>

            {/* Honest Termux Bridge */}
            <div className="p-4 bg-[#0B0E14] border border-white/15 rounded-sm space-y-2.5 text-xs font-mono">
              <div className="text-gold uppercase tracking-wider flex items-center gap-2">
                <CpuIcon className="w-4 h-4" />
                Termux Edge Companion Bridge (adam_termux_bridge.py)
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Hosted browser sandboxes cannot invoke Android Accessibility APIs or local Termux sockets directly. Download and run this Python companion script inside Termux to stream local outputs directly into this workspace&apos;s SSE pipeline and turn log:
              </p>
              <div className="p-2.5 bg-[#040508] border border-white/10 rounded-sm text-[11px] text-cyan-300 overflow-x-auto">
                <code>POST {typeof window !== 'undefined' ? window.location.origin : ''}/api/ingest/stream</code>
              </div>
              <button
                type="button"
                onClick={handleDownloadTermuxScript}
                className="px-3.5 py-2 text-xs bg-gold/15 border border-gold/50 text-gold hover:bg-gold/25 rounded-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <DownloadIcon className="w-4 h-4" />
                Download adam_termux_bridge.py
              </button>
            </div>
          </div>

          {/* Right 6 cols: Live Event Feed + Turn Sync Checkpoints */}
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 bg-[#07090E] border border-white/15 rounded-sm space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs font-mono">
                <span className="uppercase tracking-wider text-parchment flex items-center gap-2">
                  <SparklesIcon className="w-4 h-4 text-cyan-400" />
                  Incoming Stream Events ({liveBuffer.length})
                </span>
                <button
                  type="button"
                  onClick={handleCommitLiveBuffer}
                  disabled={liveBuffer.length === 0}
                  className="px-3 py-1 bg-cyan-950/60 border border-cyan-400/50 text-cyan-300 rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  Commit Buffer to Archive
                </button>
              </div>
              <div className="divide-y divide-white/10 border border-white/10 rounded-sm bg-[#040508] max-h-[260px] overflow-y-auto">
                {liveBuffer.length === 0 ? (
                  <div className="p-6 text-center text-xs font-mono text-slate-500">
                    Awaiting stream turns from /api/ingest/stream or bookmarklet.
                  </div>
                ) : (
                  liveBuffer.map((ev) => (
                    <div key={ev.id} className="p-3 space-y-1 text-xs font-mono">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-parchment font-semibold truncate">
                          [{ev.platform.toUpperCase()}] {ev.title}
                        </span>
                        <span className="text-[10px] text-emerald-300 shrink-0">
                          {ev.processedToBrain ? 'Indexed' : 'Buffered'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2">{ev.content}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-4 bg-[#0B0E14] border border-white/15 rounded-sm space-y-2.5 text-xs font-mono">
              <div className="text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <LayersIcon className="w-4 h-4 text-emerald-400" />
                A.D.A.M. Stateful Turn-Sync Checkpoints ({turnState?.checkpoints.length || 0})
              </div>
              <div className="divide-y divide-white/10 border border-white/10 rounded-sm bg-[#040508] max-h-[190px] overflow-y-auto">
                {(turnState?.checkpoints || []).map((cp) => (
                  <div key={`${cp.turn}-${cp.stateHash}`} className="p-2.5 flex items-center justify-between gap-3 text-[11px]">
                    <div className="min-w-0">
                      <div className="text-parchment truncate">
                        T{cp.turn} · {cp.source} · {cp.summary}
                      </div>
                      <div className="text-slate-500">{cp.timestamp.slice(0, 19).replace('T', ' ')}</div>
                    </div>
                    <span className="text-cyan-300 shrink-0 tabular-nums">{cp.stateHash}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ANTARCLYN-ANVIL LAB (Z42, CONSTRUCTS 1-5, JERK-NEEDLE, KARMA CAPSULES) */}
      {activeTab === 'antarclyn' && (
        <AntarclynAnvilLabPanel
          archive={syncedArchive}
          onUpdateArchive={onUpdateArchive}
          onInspectEntity={onInspectEntity}
        />
      )}
    </div>
  );
};
