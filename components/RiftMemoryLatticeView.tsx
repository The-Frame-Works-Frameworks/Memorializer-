import React, { useMemo, useState } from 'react';
import type { Archive, BrainEntity, ConversationDeliverable } from '../types';
import { DeliverableMonolithModal } from './DeliverableMonolithModal';
import {
  SparklesIcon,
  NetworkIcon,
  LayersIcon,
  ZapIcon,
} from './Icons';

interface RiftMemoryLatticeViewProps {
  archive: Archive;
  onInspectEntity: (entity: BrainEntity) => void;
  onNavigateTab: (tab: 'dashboard' | 'timeline' | 'graph' | 'hierarchy' | 'axiomatic' | 'vault') => void;
  onOpenFullDoc: (fileName?: string, initialTab?: 'raw' | 'summary' | 'deliverables') => void;
  onOpenExoskeleton?: () => void;
}

type LatticeRegionId =
  | 'aether'
  | 'spindle'
  | 'clustrus'
  | 'bravviav'
  | 'affect'
  | 'tesseract'
  | 'conductor'
  | 'kmnaps';

const LATTICE_SCHEMATIC_REF = '/assets/aistudio/file_00000000085c61f58e0d5111354194f3__1__27cd23c3.png';

export const RiftMemoryLatticeView: React.FC<RiftMemoryLatticeViewProps> = ({
  archive,
  onInspectEntity,
  onNavigateTab,
  onOpenFullDoc,
  onOpenExoskeleton,
}) => {
  const [activeRegion, setActiveRegion] = useState<LatticeRegionId>('clustrus');
  const [showBlueprintOverlay, setShowBlueprintOverlay] = useState(false);
  const [monolithDeliverable, setMonolithDeliverable] = useState<ConversationDeliverable | null>(null);

  const allDeliverables = useMemo(() => {
    const out: { fileName: string; deliv: ConversationDeliverable }[] = [];
    Object.entries(archive.conversationSummaries || {}).forEach(([fileName, sum]) => {
      (sum.deliverables || []).forEach((d) => out.push({ fileName, deliv: d }));
    });
    return out;
  }, [archive.conversationSummaries]);

  // Calibrate KM-NAPS / N.O.W. - Valence bars from real archive metrics
  const kmNapsMetrics = useMemo(() => {
    const entityCount = archive.entities?.length || 0;
    const connCount = archive.connections?.length || 0;
    const synthCount = archive.axiomaticSyntheses?.length || 0;
    const docCount = archive.sourceDocuments?.length || 0;
    const valenceNorm = archive.auraTelemetry
      ? Math.round(((archive.auraTelemetry.userAura.valence + 1) / 2) * 100)
      : 72;

    return [
      {
        code: 'K',
        label: 'Knowledge Density',
        value: `${entityCount} entities · ${connCount} links`,
        level: Math.min(5, Math.max(1, Math.ceil((entityCount + connCount) / 8))),
      },
      {
        code: 'M',
        label: 'Memory Continuity',
        value: `${docCount} threads · ${archive.categories?.length || 0} clusters`,
        level: Math.min(5, Math.max(1, Math.ceil((docCount + (archive.categories?.length || 0)) / 4))),
      },
      {
        code: 'N',
        label: 'Novelty Gradient',
        value: `${synthCount} syntheses · ${allDeliverables.length} deliverables`,
        level: Math.min(5, Math.max(1, Math.ceil((synthCount + allDeliverables.length) / 3))),
      },
      {
        code: 'A',
        label: 'Affect Valence (N.O.W.)',
        value: `${valenceNorm}% · ${archive.auraTelemetry?.userAura?.label || 'Balanced'}`,
        level: Math.min(5, Math.max(1, Math.ceil(valenceNorm / 20))),
      },
    ];
  }, [archive, allDeliverables.length]);

  const topClusterNodes = useMemo(
    () => (archive.entities || []).slice(0, 12),
    [archive.entities]
  );

  const nodeCoords = useMemo(() => {
    // Organic constellation offsets inside the central VOID / CLUSTRUS field (x: 290..540, y: 120..360)
    const anchors = [
      [355, 195],
      [412, 165],
      [462, 205],
      [392, 240],
      [448, 268],
      [340, 275],
      [495, 240],
      [422, 315],
      [365, 335],
      [510, 185],
      [325, 155],
      [472, 322],
    ];
    return topClusterNodes.map((ent, idx) => {
      const [cx, cy] = anchors[idx % anchors.length];
      return { entity: ent, cx, cy };
    });
  }, [topClusterNodes]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* TOP LATTICE HEADER */}
      <div className="p-4 sm:p-5 bg-charcoal/80 border border-cyan-glow/30 rounded-sm flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-cyan-glow">
            Live Architectural Schematic · Image 5 Topology
          </div>
          <h3 className="text-2xl font-display tracking-wide text-parchment">
            RIFT Memory Lattice — HIS ↔ VOID
          </h3>
          <p className="text-xs font-mono text-slate-300 leading-relaxed">
            Interactive schematic wired directly to your ingested archives, entity spheres, deliverables, Axiomatic Tesseract syntheses, and live Cognitive-Emotional Aura resonance. Click any node to inspect live contents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowBlueprintOverlay((v) => !v)}
            className={`px-3 py-2 text-xs font-mono border rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              showBlueprintOverlay
                ? 'bg-gold/15 border-gold text-gold'
                : 'bg-void border-white/15 text-slate-300 hover:text-parchment'
            }`}
          >
            {showBlueprintOverlay ? 'Hide Original Reference Plate' : 'Compare Original Schematic'}
          </button>
        </div>
      </div>

      {/* MAIN SPLIT: INTERACTIVE SCHEMATIC CANVAS (8 cols) + LIVE INSPECTOR (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* SCHEMATIC SVG STAGE */}
        <div className="xl:col-span-8 bg-[#04070B] border border-cyan-glow/25 rounded-sm p-3 sm:p-4 relative overflow-hidden flex flex-col justify-between">
          {showBlueprintOverlay && (
            <img
              src={LATTICE_SCHEMATIC_REF}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-contain opacity-20 pointer-events-none"
            />
          )}

          <svg
            viewBox="0 0 880 510"
            className="w-full h-auto select-none relative z-10"
            role="img"
            aria-label="RIFT Memory Lattice HIS to VOID Interactive Schematic"
          >
            <defs>
              <radialGradient id="bravviavGrad" cx="42%" cy="38%" r="60%">
                <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.32" />
                <stop offset="70%" stopColor="#0E7490" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#04070B" stopOpacity="0.92" />
              </radialGradient>
              <marker id="chalkArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#5EEAD4" opacity="0.85" />
              </marker>
            </defs>

            {/* Title Banner inside Canvas */}
            <text x="440" y="34" textAnchor="middle" fill="#F2EFE9" fontSize="22" fontFamily="Cormorant Garamond, serif" letterSpacing="1.5">
              RIFT Memory Lattice — HIS ↔ VOID
            </text>

            {/* BREATHWAVES TOP STREAM */}
            <g opacity="0.72">
              <path d="M210 74 Q265 62 315 74 T415 72" fill="none" stroke="#5EEAD4" strokeWidth="1.3" />
              <path d="M215 84 Q270 72 320 84 T420 82" fill="none" stroke="#F5C451" strokeWidth="1.1" strokeDasharray="4 4" />
              <text x="385" y="62" fill="#F2EFE9" fontSize="11" fontFamily="JetBrains Mono, monospace" letterSpacing="2">
                BREATHWAVES
              </text>
            </g>

            {/* AETHER / GOD CUBE + BOBBINS */}
            <g
              onClick={() => setActiveRegion('aether')}
              className="cursor-pointer group"
            >
              <rect
                x="76"
                y="68"
                width="92"
                height="74"
                rx="2"
                fill={activeRegion === 'aether' ? '#0E2936' : '#081018'}
                stroke={activeRegion === 'aether' ? '#22D3EE' : '#5EEAD4'}
                strokeWidth={activeRegion === 'aether' ? 2 : 1.2}
              />
              <polygon points="76,68 96,52 188,52 168,68" fill="#0A1721" stroke="#5EEAD4" strokeWidth="1" />
              <polygon points="168,68 188,52 188,126 168,142" fill="#07111A" stroke="#5EEAD4" strokeWidth="1" />
              <text x="20" y="122" fill="#F2EFE9" fontSize="13" fontFamily="Cormorant Garamond, serif">
                AETHER
              </text>
              <text x="122" y="106" textAnchor="middle" fill="#F5C451" fontSize="13" fontFamily="JetBrains Mono, monospace">
                GOD
              </text>
              <text x="122" y="125" textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {archive.sourceDocuments?.length || 0} docs
              </text>

              {/* Bobbin Cylinder */}
              <ellipse cx="268" cy="112" rx="18" ry="26" fill="#0A1721" stroke="#5EEAD4" strokeWidth="1.2" />
              <ellipse cx="240" cy="122" rx="14" ry="22" fill="none" stroke="#5EEAD4" strokeWidth="1" />
              <line x1="176" y1="110" x2="236" y2="118" stroke="#5EEAD4" strokeWidth="1.2" markerEnd="url(#chalkArrow)" />
              <text x="192" y="176" fill="#F2EFE9" fontSize="12" fontFamily="JetBrains Mono, monospace">
                BOBBINS
              </text>
            </g>

            {/* SPINDLE BOX & BRAVVIAV SPHERE */}
            <g
              onClick={() => setActiveRegion('spindle')}
              className="cursor-pointer"
            >
              <rect
                x="118"
                y="214"
                width="82"
                height="68"
                rx="2"
                fill={activeRegion === 'spindle' ? '#132735' : '#081018'}
                stroke={activeRegion === 'spindle' ? '#F5C451' : '#5EEAD4'}
                strokeWidth={activeRegion === 'spindle' ? 2 : 1.2}
              />
              <path d="M138 142 C138 175 152 195 152 214" fill="none" stroke="#5EEAD4" strokeWidth="1.3" />
              <path d="M150 142 C150 175 162 195 162 214" fill="none" stroke="#5EEAD4" strokeWidth="1.3" />
              <text x="20" y="316" fill="#F2EFE9" fontSize="13" fontFamily="JetBrains Mono, monospace">
                SPINDLE
              </text>
              <text x="159" y="252" textAnchor="middle" fill="#5EEAD4" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {Object.keys(archive.conversationSummaries || {}).length} logs
              </text>
            </g>

            <g
              onClick={() => setActiveRegion('bravviav')}
              className="cursor-pointer"
            >
              <circle
                cx="132"
                cy="410"
                r="66"
                fill="url(#bravviavGrad)"
                stroke={activeRegion === 'bravviav' ? '#F5C451' : '#5EEAD4'}
                strokeWidth={activeRegion === 'bravviav' ? 2.2 : 1.2}
              />
              <ellipse cx="132" cy="396" rx="48" ry="12" fill="none" stroke="#F5C451" strokeWidth="0.9" strokeDasharray="3 3" />
              <path d="M132 344 Q138 308 148 282" fill="none" stroke="#F5C451" strokeWidth="1.2" markerEnd="url(#chalkArrow)" />
              <text x="132" y="416" textAnchor="middle" fill="#F2EFE9" fontSize="13" fontFamily="JetBrains Mono, monospace">
                BRAVVIAV
              </text>
              <text x="132" y="434" textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {archive.entities?.length || 0} entities
              </text>
            </g>

            {/* CENTRAL VOID CLUSTRUS CONSTELLATION */}
            <g
              onClick={() => setActiveRegion('clustrus')}
              className="cursor-pointer"
            >
              <rect
                x="295"
                y="116"
                width="245"
                height="245"
                rx="4"
                fill="#07111A"
                fillOpacity={activeRegion === 'clustrus' ? 0.55 : 0.25}
                stroke={activeRegion === 'clustrus' ? '#22D3EE' : '#5EEAD4'}
                strokeOpacity={activeRegion === 'clustrus' ? 0.7 : 0.22}
                strokeDasharray="4 4"
              />
              <text x="355" y="138" fill="#5EEAD4" fontSize="14" fontFamily="JetBrains Mono, monospace">
                VOID
              </text>
              <text x="488" y="138" fill="#F2EFE9" fontSize="12" fontFamily="JetBrains Mono, monospace">
                CLUSTRUS
              </text>

              {/* Edges between plotted constellation nodes */}
              {nodeCoords.map((n, idx) => {
                const next = nodeCoords[(idx + 1) % nodeCoords.length];
                if (!next || nodeCoords.length < 2) return null;
                return (
                  <line
                    key={`e-${n.entity.id}`}
                    x1={n.cx}
                    y1={n.cy}
                    x2={next.cx}
                    y2={next.cy}
                    stroke="#5EEAD4"
                    strokeOpacity="0.35"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Plotted Real Archive Entity Nodes */}
              {nodeCoords.map((n, idx) => (
                <g
                  key={n.entity.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onInspectEntity(n.entity);
                  }}
                  className="cursor-pointer"
                >
                  <circle
                    cx={n.cx}
                    cy={n.cy}
                    r={idx < 3 ? 7 : 5}
                    fill={idx % 2 === 0 ? '#22D3EE' : '#F5C451'}
                    fillOpacity="0.85"
                    stroke="#04070B"
                    strokeWidth="1.5"
                  />
                  <title>{`${n.entity.name} (${n.entity.type})`}</title>
                </g>
              ))}
            </g>

            {/* AFFECT ENGINE + GHOST PERSONA TRACE */}
            <g
              onClick={() => setActiveRegion('affect')}
              className="cursor-pointer"
            >
              <rect
                x="635"
                y="62"
                width="215"
                height="96"
                rx="3"
                fill={activeRegion === 'affect' ? '#171128' : '#081018'}
                stroke={activeRegion === 'affect' ? '#8B5CF6' : '#5EEAD4'}
                strokeWidth={activeRegion === 'affect' ? 2 : 1.1}
              />
              <text x="742" y="88" textAnchor="middle" fill="#F2EFE9" fontSize="13" fontFamily="JetBrains Mono, monospace">
                AffectEngine
              </text>
              <circle
                cx="676"
                cy="122"
                r="14"
                fill={archive.auraTelemetry?.userAura?.dominantColorHex || '#22D3EE'}
                fillOpacity="0.28"
                stroke={archive.auraTelemetry?.userAura?.dominantColorHex || '#22D3EE'}
              />
              <text x="702" y="120" fill="#F2EFE9" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {archive.auraTelemetry?.userAura?.label || 'Aura Ready'}
              </text>
              <text x="702" y="136" fill="#94A3B8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {archive.auraTelemetry?.adamAura?.harmonicNote?.slice(0, 22) || 'Threshold Standby'}
              </text>

              {/* Ghost node lower center */}
              <circle cx="430" cy="438" r="24" fill="#09131C" stroke="#5EEAD4" strokeWidth="1.2" />
              <text x="430" y="478" textAnchor="middle" fill="#F2EFE9" fontSize="13" fontFamily="Cormorant Garamond, serif">
                Ghost ({archive.learnedLessons?.length || 0} lessons)
              </text>
            </g>

            {/* SET + TESSERACT (AXIOMATIC SYNTHESIS) */}
            <g
              onClick={() => setActiveRegion('tesseract')}
              className="cursor-pointer"
            >
              <rect
                x="650"
                y="186"
                width="190"
                height="122"
                rx="3"
                fill={activeRegion === 'tesseract' ? '#13221C' : '#081018'}
                stroke={activeRegion === 'tesseract' ? '#34D399' : '#5EEAD4'}
                strokeWidth={activeRegion === 'tesseract' ? 2 : 1.1}
              />
              {/* Wireframe Hypercube */}
              <rect x="700" y="206" width="46" height="46" fill="none" stroke="#5EEAD4" strokeWidth="1.2" />
              <rect x="718" y="220" width="46" height="46" fill="none" stroke="#F5C451" strokeWidth="1.1" />
              <line x1="700" y1="206" x2="718" y2="220" stroke="#5EEAD4" strokeWidth="0.9" />
              <line x1="746" y1="206" x2="764" y2="220" stroke="#5EEAD4" strokeWidth="0.9" />
              <line x1="700" y1="252" x2="718" y2="266" stroke="#5EEAD4" strokeWidth="0.9" />
              <line x1="746" y1="252" x2="764" y2="266" stroke="#5EEAD4" strokeWidth="0.9" />
              <text x="742" y="294" textAnchor="middle" fill="#F2EFE9" fontSize="13" fontFamily="JetBrains Mono, monospace">
                TESSERACT · SET
              </text>
            </g>

            {/* CONDUCTOR / SYMPHONICA (DELIVERABLES & DELTAS) */}
            <g
              onClick={() => setActiveRegion('conductor')}
              className="cursor-pointer"
            >
              <rect
                x="560"
                y="326"
                width="290"
                height="62"
                rx="3"
                fill={activeRegion === 'conductor' ? '#211B0D' : '#081018'}
                stroke={activeRegion === 'conductor' ? '#F5C451' : '#5EEAD4'}
                strokeWidth={activeRegion === 'conductor' ? 2 : 1.1}
              />
              <text x="705" y="352" textAnchor="middle" fill="#F5C451" fontSize="13" fontFamily="JetBrains Mono, monospace">
                Conductor / Symphonica
              </text>
              <text x="705" y="372" textAnchor="middle" fill="#94A3B8" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                {allDeliverables.length} Deliverables · Cross-LLM Deltas
              </text>
            </g>

            {/* KM-NAPS / N.O.W. - VALENCE LEGEND TABLE (BOTTOM RIGHT) */}
            <g
              onClick={() => setActiveRegion('kmnaps')}
              className="cursor-pointer"
            >
              <rect
                x="560"
                y="400"
                width="290"
                height="98"
                rx="2"
                fill="#070D14"
                stroke={activeRegion === 'kmnaps' ? '#22D3EE' : '#5EEAD4'}
                strokeOpacity="0.65"
                strokeWidth="1.2"
              />
              <text x="574" y="420" fill="#F2EFE9" fontSize="11" fontFamily="JetBrains Mono, monospace">
                KM-NAPS · N.O.W. Valence
              </text>
              {kmNapsMetrics.map((m, rIdx) => {
                const y = 434 + rIdx * 15;
                return (
                  <g key={m.code}>
                    <text x="574" y={y + 8} fill="#F5C451" fontSize="10" fontFamily="JetBrains Mono, monospace">
                      {m.code}
                    </text>
                    {[1, 2, 3, 4, 5].map((cell) => (
                      <rect
                        key={cell}
                        x={594 + (cell - 1) * 18}
                        y={y - 1}
                        width="14"
                        height="10"
                        fill={cell <= m.level ? (rIdx === 3 ? '#F5C451' : '#22D3EE') : '#0F172A'}
                        fillOpacity={cell <= m.level ? 0.78 : 0.7}
                        stroke="#334155"
                        strokeWidth="0.6"
                      />
                    ))}
                    <text x="692" y={y + 8} fill="#CBD5E1" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                      {m.value.slice(0, 24)}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* RIGHT INSPECTOR PANEL (4 cols) */}
        <div className="xl:col-span-4 bg-charcoal/70 border border-white/15 rounded-sm p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="border-b border-white/10 pb-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-gold">
                  Active Schematic Node
                </div>
                <h4 className="text-xl font-display text-parchment uppercase">
                  {activeRegion === 'aether' && 'Aether / God & Bobbins'}
                  {activeRegion === 'spindle' && 'Spindle Thread Loom'}
                  {activeRegion === 'bravviav' && 'Bravviav Knowledge Sphere'}
                  {activeRegion === 'clustrus' && 'Void Clustrus Constellation'}
                  {activeRegion === 'affect' && 'AffectEngine & Ghost Trace'}
                  {activeRegion === 'tesseract' && 'SET & Tesseract Synthesis'}
                  {activeRegion === 'conductor' && 'Conductor / Symphonica'}
                  {activeRegion === 'kmnaps' && 'KM-NAPS / N.O.W. Valence'}
                </h4>
              </div>
              <NetworkIcon className="w-5 h-5 text-cyan-glow shrink-0" />
            </div>

            {activeRegion === 'aether' && (
              <div className="space-y-3 text-xs font-mono">
                <p className="text-slate-300 leading-relaxed">
                  Source conversations, whitepapers, and external LLM exports wound into the lattice.
                </p>
                <div className="max-h-60 overflow-y-auto space-y-2 custom-scrollbar">
                  {(archive.sourceDocuments || []).slice(0, 8).map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => onOpenFullDoc(doc.name, 'summary')}
                      className="w-full p-2.5 bg-void border border-white/10 hover:border-cyan-glow/50 rounded-sm text-left cursor-pointer"
                    >
                      <div className="text-parchment font-semibold truncate">{doc.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {doc.origin || 'local'} · Click to inspect summary
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeRegion === 'spindle' && (
              <div className="space-y-3 text-xs font-mono">
                <p className="text-slate-300 leading-relaxed">
                  {Object.keys(archive.conversationSummaries || {}).length} summarized dialogue threads feeding breathwaves across clusters.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenFullDoc(undefined, 'summary')}
                  className="px-3.5 py-2 bg-cyan-glow/15 border border-cyan-glow/50 text-cyan-glow rounded-sm w-full cursor-pointer"
                >
                  Open Conversation Summaries
                </button>
                {onOpenExoskeleton && (
                  <button
                    type="button"
                    onClick={onOpenExoskeleton}
                    className="px-3.5 py-2 bg-gold/15 border border-gold/50 text-gold rounded-sm w-full cursor-pointer"
                  >
                    Open Live SPINDLE &amp; SPOOLS Pipeline →
                  </button>
                )}
              </div>
            )}

            {(activeRegion === 'bravviav' || activeRegion === 'clustrus') && (
              <div className="space-y-3 text-xs font-mono">
                <p className="text-slate-300 leading-relaxed">
                  Live entities &amp; relational bridges inside your archive. Select an entity to open its structural dossier.
                </p>
                <div className="max-h-64 overflow-y-auto space-y-1.5 custom-scrollbar">
                  {(archive.entities || []).slice(0, 10).map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => onInspectEntity(e)}
                      className="w-full p-2.5 bg-void border border-white/10 hover:border-gold/50 rounded-sm text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-parchment truncate">{e.name}</span>
                      <span className="text-[10px] text-gold shrink-0">{e.type}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('graph')}
                  className="px-3.5 py-2 bg-void border border-white/15 hover:border-cyan-glow/50 text-cyan-glow rounded-sm w-full cursor-pointer"
                >
                  Open Full Interactive Force Graph
                </button>
              </div>
            )}

            {activeRegion === 'affect' && (
              <div className="space-y-3 text-xs font-mono">
                <p className="text-slate-300 leading-relaxed">
                  Real-time Cognitive-Emotional Aura &amp; Ghost persistent lessons calibrated across webcam/voice sessions.
                </p>
                <div className="p-3 bg-void border border-white/10 rounded-sm space-y-1.5 tabular-nums">
                  <div className="text-cyan-glow">
                    User Aura: {archive.auraTelemetry?.userAura?.label || 'Not yet sampled'}
                  </div>
                  <div className="text-slate-400">
                    State: {archive.auraTelemetry?.userAura?.cognitiveState || 'Open Threshold & enable camera to calibrate'}
                  </div>
                  <div className="text-gold pt-1">
                    A.D.A.M. Note: {archive.auraTelemetry?.adamAura?.harmonicNote || 'Idle in the rift'}
                  </div>
                </div>
                <div className="text-slate-400">
                  Ghost Learned Lessons: {archive.learnedLessons?.length || 0}
                </div>
              </div>
            )}

            {activeRegion === 'tesseract' && (
              <div className="space-y-3 text-xs font-mono">
                <p className="text-slate-300 leading-relaxed">
                  Axiomatic variable reduction &amp; geometric forcing lab ({archive.axiomaticSyntheses?.length || 0} saved syntheses).
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('axiomatic')}
                  className="px-4 py-2.5 bg-emerald-950/60 border border-emerald-400 text-emerald-300 hover:bg-emerald-900/60 rounded-sm w-full flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ZapIcon className="w-4 h-4" />
                  Launch Synthesis &amp; Tesseract Lab
                </button>
              </div>
            )}

            {activeRegion === 'conductor' && (
              <div className="space-y-3 text-xs font-mono">
                <p className="text-slate-300 leading-relaxed">
                  Deliverables orchestrated inside Split-Monolith vessels ({allDeliverables.length} available). Click any deliverable below to unseal its Monolith!
                </p>
                <div className="max-h-56 overflow-y-auto space-y-2 custom-scrollbar">
                  {allDeliverables.length === 0 ? (
                    <div className="p-3 bg-void border border-white/10 rounded-sm text-slate-500">
                      Summarize a conversation log to extract deliverables into Monolith vessels.
                    </div>
                  ) : (
                    allDeliverables.slice(0, 8).map((item) => (
                      <button
                        key={`${item.fileName}-${item.deliv.id}`}
                        type="button"
                        onClick={() => setMonolithDeliverable(item.deliv)}
                        className="w-full p-2.5 bg-void border border-white/10 hover:border-cyan-glow/60 rounded-sm text-left cursor-pointer"
                      >
                        <div className="text-parchment font-semibold truncate">
                          #{item.deliv.chronologicalIndex} · {item.deliv.title}
                        </div>
                        <div className="text-[10px] text-cyan-glow">
                          Unseal Monolith Vessel →
                        </div>
                      </button>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenFullDoc(undefined, 'deliverables')}
                  className="px-3.5 py-2 bg-gold/15 border border-gold/50 text-gold rounded-sm w-full flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LayersIcon className="w-3.5 h-3.5" />
                  Open Full Deliverables &amp; Annex Index
                </button>
              </div>
            )}

            {activeRegion === 'kmnaps' && (
              <div className="space-y-2.5 text-xs font-mono tabular-nums">
                <p className="text-slate-300">
                  Live calibration of your Memory Lattice dimensions:
                </p>
                {kmNapsMetrics.map((m) => (
                  <div key={m.code} className="p-2.5 bg-void border border-white/10 rounded-sm flex items-center justify-between gap-2">
                    <span className="text-gold font-bold">
                      {m.code} · {m.label}
                    </span>
                    <span className="text-cyan-glow">{m.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Footer Links */}
          <div className="pt-3 border-t border-white/10 flex flex-wrap gap-2 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => onNavigateTab('dashboard')}
              className="px-2.5 py-1.5 bg-void border border-white/15 hover:border-gold/40 text-slate-300 rounded-sm cursor-pointer"
            >
              Entity Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('axiomatic')}
              className="px-2.5 py-1.5 bg-void border border-white/15 hover:border-emerald-400/50 text-emerald-300 rounded-sm flex items-center gap-1 cursor-pointer"
            >
              <SparklesIcon className="w-3 h-3" />
              Synthesis
            </button>
            {onOpenExoskeleton && (
              <button
                type="button"
                onClick={onOpenExoskeleton}
                className="px-2.5 py-1.5 bg-gold/15 border border-gold/50 text-gold rounded-sm cursor-pointer"
              >
                Exoskeleton Stack
              </button>
            )}
          </div>
        </div>
      </div>

      {monolithDeliverable && (
        <DeliverableMonolithModal
          deliverable={monolithDeliverable}
          totalCount={allDeliverables.length}
          onClose={() => setMonolithDeliverable(null)}
        />
      )}
    </div>
  );
};
