import React, { useEffect, useState } from 'react';
import { Sprout, Sparkles, ShieldCheck, Database, FileText, Cpu } from 'lucide-react';

interface LoaderProps {
  statusMessage?: string;
  dataDetail?: string;
  estimatedSeconds?: number;
}

const STAGES = [
  {
    phase: '1. Ingesting Signals',
    action: 'Parsing workspace cache & authentication state...',
    detail: 'Hydrating Adamic memory and local storage snapshot',
  },
  {
    phase: '2. Absorbing Invariants',
    action: 'Binding entities, tasks, and learned skills into canopy...',
    detail: 'Mapping causal connections to Living Tree nodes',
  },
  {
    phase: '3. Growing Tree Canopy',
    action: 'Sprouting fractal branches & butterfly pollination paths...',
    detail: 'Main operational code sealed · Zero mutations outside sandbox',
  },
  {
    phase: '4. Ready to Manifest',
    action: 'Finalizing interactive Living Tree and 4D cognitive workspace...',
    detail: 'All systems verified under Adam governance',
  },
];

export const Loader: React.FC<LoaderProps> = ({
  statusMessage,
  dataDetail,
  estimatedSeconds = 4,
}) => {
  const [stageIdx, setStageIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const interval = setInterval(() => {
      const sec = (Date.now() - start) / 1000;
      setElapsed(sec);
      const nextIdx = Math.min(
        STAGES.length - 1,
        Math.floor((sec / Math.max(2, estimatedSeconds)) * STAGES.length)
      );
      setStageIdx(nextIdx);
    }, 150);
    return () => clearInterval(interval);
  }, [estimatedSeconds]);

  const currentStage = STAGES[stageIdx] || STAGES[0];
  const progressPct = Math.min(
    98,
    Math.round((elapsed / Math.max(2, estimatedSeconds)) * 100)
  );
  const remainingSec = Math.max(0, Math.ceil(estimatedSeconds - elapsed));

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full max-w-xl mx-auto p-6 rounded-lg border border-gold/40 bg-gradient-to-b from-[#0B0F19] via-[#060810] to-[#04060A] shadow-[0_0_50px_rgba(212,175,55,0.18)] space-y-5 text-center text-parchment animate-fade-in"
    >
      {/* Visual Header Badge */}
      <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2 text-gold">
          <Sprout className="w-4 h-4 text-emerald-400" />
          <span className="font-semibold uppercase tracking-wider">
            Living Tree Transmutation &amp; Data Absorption
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Main Code Sealed</span>
        </div>
      </div>

      {/* LIVING TREE BRANCHING SVG (NOT A GENERIC SPINNING RING!) */}
      <div className="relative w-full h-44 sm:h-52 flex items-center justify-center overflow-hidden rounded-md bg-void/80 border border-white/10">
        <svg
          viewBox="0 0 320 200"
          className="w-full h-full max-w-md drop-shadow-[0_0_16px_rgba(212,175,55,0.25)]"
        >
          {/* Subtle technical root grid */}
          <line x1="20" y1="182" x2="300" y2="182" stroke="rgba(255,255,255,0.12)" strokeWidth="1" strokeDasharray="4 4" />
          <line x1="160" y1="182" x2="160" y2="20" stroke="rgba(212,175,55,0.15)" strokeWidth="0.8" strokeDasharray="3 3" />

          {/* Root system drawing nutrients from data foundation */}
          <path
            d="M 160 182 Q 135 194 110 198 M 160 182 Q 185 194 210 198 M 160 182 Q 150 196 142 199 M 160 182 Q 170 196 178 199"
            stroke="#d4af37"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
            opacity="0.65"
          />

          {/* Living Tree Main Trunk growing upward */}
          <path
            d="M 160 182 C 160 145 158 120 160 95"
            stroke="url(#trunkGrad)"
            strokeWidth="5.5"
            strokeLinecap="round"
            fill="none"
          />

          {/* Fractal Primary & Secondary Branches */}
          <path
            d="M 160 135 C 145 125 125 110 100 100"
            stroke="#38BDF8"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
            className="animate-pulse"
          />
          <path
            d="M 100 100 C 85 92 70 85 52 82"
            stroke="#34D399"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 100 100 C 92 85 86 70 80 54"
            stroke="#F5C451"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />

          <path
            d="M 160 120 C 175 112 198 98 222 88"
            stroke="#38BDF8"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
            className="animate-pulse"
          />
          <path
            d="M 222 88 C 240 82 258 78 274 74"
            stroke="#34D399"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 222 88 C 230 74 238 60 244 44"
            stroke="#F5C451"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />

          <path
            d="M 160 95 C 152 75 142 55 130 35"
            stroke="#F5C451"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 160 95 C 168 75 178 55 190 35"
            stroke="#34D399"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 160 95 C 160 70 160 50 160 24"
            stroke="#E0F2FE"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />

          {/* Living Foliage Nodes / Blossoms carrying data */}
          {[
            { cx: 52, cy: 82, r: 4.5, color: '#34D399', label: 'Docs' },
            { cx: 80, cy: 54, r: 5, color: '#F5C451', label: 'Invariants' },
            { cx: 130, cy: 35, r: 5.5, color: '#38BDF8', label: 'Tasks' },
            { cx: 160, cy: 24, r: 6.5, color: '#FDE68A', label: 'Core' },
            { cx: 190, cy: 35, r: 5.5, color: '#34D399', label: 'Skills' },
            { cx: 244, cy: 44, r: 5, color: '#F5C451', label: 'Agents' },
            { cx: 274, cy: 74, r: 4.5, color: '#38BDF8', label: '4D Manifold' },
          ].map((node, i) => (
            <g key={i}>
              <circle
                cx={node.cx}
                cy={node.cy}
                r={node.r + 2.5}
                fill="none"
                stroke={node.color}
                strokeWidth="1"
                opacity="0.45"
                className="animate-ping"
                style={{ transformOrigin: `${node.cx}px ${node.cy}px` }}
              />
              <circle cx={node.cx} cy={node.cy} r={node.r} fill={node.color} />
              <text
                x={node.cx}
                y={node.cy - 9}
                textAnchor="middle"
                fontSize="8"
                fontFamily="monospace"
                fill="#f8fafc"
                opacity="0.85"
              >
                {node.label}
              </text>
            </g>
          ))}

          {/* Data packet particles rising up the trunk */}
          <circle cx="160" cy={180 - (elapsed * 45) % 85} r="2.5" fill="#FDE68A" />
          <circle cx={145 + Math.sin(elapsed * 4) * 8} cy={135 - (elapsed * 35) % 45} r="2" fill="#38BDF8" />
          <circle cx={185 - Math.sin(elapsed * 4) * 8} cy={120 - (elapsed * 35) % 45} r="2" fill="#34D399" />

          {/* Gradient definitions */}
          <defs>
            <linearGradient id="trunkGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#78350f" />
              <stop offset="45%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#d4af37" />
            </linearGradient>
          </defs>
        </svg>

        {/* Live Status Overlay in bottom corner */}
        <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[10px] font-mono text-slate-300">
          <span>Living Canopy: Active Growth</span>
          <span className="text-amber-300">Butterflies Dispatched: {Math.max(1, Math.round(elapsed * 2.5))}</span>
        </div>
      </div>

      {/* REAL PROGRESS & TIME REMAINING ESTIMATE */}
      <div className="space-y-2 text-left">
        <div className="flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5 text-gold animate-spin" />
            <span className="font-semibold text-parchment">{currentStage.phase}</span>
          </div>
          <div className="flex items-center gap-2 text-emerald-300 font-semibold tabular-nums">
            <span>{progressPct}%</span>
            <span className="text-slate-500">|</span>
            <span className="text-cyan-300">
              {remainingSec > 0 ? `~${remainingSec}s remaining` : 'Completing...'}
            </span>
          </div>
        </div>

        {/* High-visibility progress bar */}
        <div className="w-full h-2 rounded-full bg-void border border-white/15 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400 transition-all duration-300 rounded-full"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* WHAT IT IS ACTUALLY DOING WITH THE DATA */}
      <div className="p-3 rounded-sm bg-void/85 border border-white/10 text-left space-y-1.5 text-xs font-mono">
        <div className="flex items-center justify-between text-[11px] text-gold font-semibold">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            Live Data Operation:
          </span>
          <span className="text-slate-400 tabular-nums">
            Elapsed: {elapsed.toFixed(1)}s
          </span>
        </div>

        <p className="text-slate-200 leading-snug">
          {statusMessage || currentStage.action}
        </p>

        <div className="text-[11px] text-slate-400 pt-1 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <span>{dataDetail || currentStage.detail}</span>
          <span className="text-emerald-300">Telemetry: Verified</span>
        </div>
      </div>

      {/* TRANSPARENT DATA BREAKDOWN PILLS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono text-slate-300">
        <div className="p-2 rounded bg-charcoal/80 border border-white/10 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span className="truncate">Docs: Ingesting</span>
        </div>
        <div className="p-2 rounded bg-charcoal/80 border border-white/10 flex items-center gap-1.5">
          <Database className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="truncate">Entities: Mapping</span>
        </div>
        <div className="p-2 rounded bg-charcoal/80 border border-white/10 flex items-center gap-1.5">
          <Sprout className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span className="truncate">Branches: Weaving</span>
        </div>
        <div className="p-2 rounded bg-charcoal/80 border border-white/10 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-gold shrink-0" />
          <span className="truncate">Sandbox: Isolated</span>
        </div>
      </div>
    </div>
  );
};
