import React, { useEffect, useRef, useState } from 'react';
import type { ConversationDeliverable } from '../types';
import {
  XMarkIcon,
  CheckIcon,
  LayersIcon,
  SparklesIcon,
} from './Icons';

interface DeliverableMonolithModalProps {
  deliverable: ConversationDeliverable;
  totalCount?: number;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
}

const MONOLITH_IMAGE_SRC =
  '/assets/aistudio/file_00000000e644622fb3bfd6c3eac0640e_9abffaa7.png';
const SKIP_STORAGE_KEY = 'adamic_skip_monolith_anim';

type ObeliskPhase = 'sealed' | 'igniting' | 'splitting' | 'open';

export const DeliverableMonolithModal: React.FC<DeliverableMonolithModalProps> = ({
  deliverable,
  totalCount = 1,
  onPrev,
  onNext,
  onClose,
}) => {
  const [skipAnimation, setSkipAnimation] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SKIP_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [replayNonce, setReplayNonce] = useState(0);
  const [phase, setPhase] = useState<ObeliskPhase>(() =>
    skipAnimation ? 'open' : 'sealed'
  );
  const [copiedMode, setCopiedMode] = useState<'payload' | 'annex' | null>(null);
  const emberCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (skipAnimation && replayNonce === 0) {
      setPhase('open');
      return;
    }
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setPhase('open');
      return;
    }

    setPhase('sealed');
    const t1 = window.setTimeout(() => setPhase('igniting'), 520);
    const t2 = window.setTimeout(() => setPhase('splitting'), 1140);
    const t3 = window.setTimeout(() => setPhase('open'), 2080);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [deliverable.id, skipAnimation, replayNonce]);

  // Horizon perspective grid & rising ember particle canvas for the Obelisk chamber
  useEffect(() => {
    const canvas = emberCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const motes = Array.from({ length: 36 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      speed: 0.0014 + (i % 5) * 0.00055,
      size: 1.1 + (i % 3) * 0.65,
      isGold: i % 3 === 0,
      swayPhase: i * 0.7,
    }));

    let rafId = 0;
    let tick = 0;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(200, Math.round(rect.width * dpr));
      const height = Math.max(200, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;
      const horizonY = h * 0.72;
      const cx = w * 0.5;

      ctx.clearRect(0, 0, w, h);
      if (!reducedMotion) tick += 0.02;

      // Perspective wireframe grid below the levitating Obelisk
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.lineWidth = 0.85;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * (w * 0.03), horizonY);
        ctx.lineTo(cx + i * (w * 0.14), h);
        ctx.stroke();
      }
      for (let r = 1; r <= 6; r++) {
        const frac = Math.pow((r + ((tick * 0.35) % 1)) / 7, 1.85);
        const yLine = horizonY + frac * (h - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, yLine);
        ctx.lineTo(w, yLine);
        ctx.stroke();
      }
      ctx.restore();

      // Rising cosmic embers / rift plasma motes
      for (const m of motes) {
        if (!reducedMotion) {
          m.y -= m.speed * (phase === 'igniting' || phase === 'splitting' ? 2.4 : 1);
          if (m.y < 0.04) m.y = 0.96;
        }
        const px = m.x * w + Math.sin(tick + m.swayPhase) * 8;
        const py = m.y * h;
        const distFade = Math.sin(m.y * Math.PI);
        ctx.fillStyle = m.isGold
          ? `rgba(245, 196, 81, ${0.42 * distFade})`
          : `rgba(34, 211, 238, ${0.46 * distFade})`;
        ctx.beginPath();
        ctx.arc(px, py, m.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      if (!reducedMotion) rafId = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [phase]);

  const toggleSkipPreference = () => {
    const next = !skipAnimation;
    setSkipAnimation(next);
    try {
      localStorage.setItem(SKIP_STORAGE_KEY, String(next));
    } catch {}
    if (next) setPhase('open');
  };

  const handleReplay = () => {
    setReplayNonce((n) => n + 1);
  };

  const handleCopy = async (includeAnnex: boolean) => {
    const text = includeAnnex
      ? `${deliverable.copyPastePayload}\n\n---\n### Technical Annex: ${deliverable.title}\n- Framework: ${deliverable.annex.framework}\n- Category: ${deliverable.annex.category}\n- Domains: ${deliverable.annex.domains}\n- Monetization Ease: ${deliverable.annex.monetizationEase}\n- TAM: ${deliverable.annex.tam}\n- Honesty Scale: ${deliverable.annex.honestyScale}\n\n#### Technical Description\n${deliverable.annex.technicalDescription}\n${deliverable.annex.latexFormulation ? `\n#### LaTeX\n${deliverable.annex.latexFormulation}` : ''}\n${deliverable.annex.completeCode ? `\n#### Code\n${deliverable.annex.completeCode}` : ''}`
      : deliverable.copyPastePayload;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(includeAnnex ? 'annex' : 'payload');
      setTimeout(() => setCopiedMode(null), 2200);
    } catch {}
  };

  const isOpen = phase === 'open';
  const isIgniting = phase === 'igniting';
  const isSplitting = phase === 'splitting';

  const leftPlateTransform = isOpen
    ? 'perspective(1200px) translateX(-115%) rotateY(28deg) scale(0.88)'
    : isSplitting
    ? 'perspective(1200px) translateX(-82%) rotateY(22deg) scale(0.95)'
    : 'perspective(1200px) translateX(0%) rotateY(0deg) scale(1)';

  const rightPlateTransform = isOpen
    ? 'perspective(1200px) translateX(115%) rotateY(-28deg) scale(0.88)'
    : isSplitting
    ? 'perspective(1200px) translateX(82%) rotateY(-22deg) scale(0.95)'
    : 'perspective(1200px) translateX(0%) rotateY(0deg) scale(1)';

  return (
    <div className="fixed inset-0 z-[60] bg-void/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-hidden">
      {/* Geometric Horizon Wireframe Backdrop + Canvas Embers */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 48% at 50% 46%, rgba(34,211,238,0.16) 0%, rgba(245,158,11,0.08) 38%, #030407 82%)',
        }}
      />
      <canvas
        ref={emberCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      />

      {/* MONOLITH / OBELISK VESSEL CONTAINER */}
      <div className="relative w-full max-w-5xl h-[86vh] max-h-[840px] flex items-center justify-center">
        {/* TOP-RIGHT VESSEL CONTROLS (Always accessible) */}
        <div className="absolute top-3 right-3 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={handleReplay}
            className="px-2.5 py-1.5 text-[11px] font-mono bg-void/90 border border-gold/40 text-gold hover:bg-gold/15 rounded-sm whitespace-nowrap cursor-pointer"
          >
            Replay Obelisk
          </button>
          <button
            type="button"
            onClick={toggleSkipPreference}
            className="px-2.5 py-1.5 text-[11px] font-mono bg-void/90 border border-white/15 text-slate-300 hover:border-cyan-glow/50 hover:text-cyan-glow rounded-sm whitespace-nowrap cursor-pointer"
          >
            {skipAnimation ? 'Instant Open: On' : 'Instant Open: Off'}
          </button>
          {!isOpen && (
            <button
              type="button"
              onClick={() => setPhase('open')}
              className="px-2.5 py-1.5 text-[11px] font-mono bg-cyan-glow/15 border border-cyan-glow/60 text-cyan-glow rounded-sm whitespace-nowrap cursor-pointer"
            >
              Skip Animation
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Obelisk Vessel"
            className="p-2 bg-void/90 border border-white/15 text-slate-300 hover:text-parchment rounded-sm cursor-pointer"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>

        {/* STAGE 0–2: ANIMATED LEVITATING OBSIDIAN OBELISK DOORS (Image 4) */}
        <div
          aria-hidden={isOpen}
          className={`absolute inset-0 z-30 flex items-center justify-center pointer-events-none transition-opacity duration-500 ${
            isOpen ? 'opacity-15' : 'opacity-100'
          }`}
        >
          <div className="relative w-[340px] sm:w-[440px] h-[520px] sm:h-[620px] flex items-center justify-center animate-obelisk-float">
            {/* Horizon Under-Glow beneath Levitating Obelisk */}
            <div
              aria-hidden="true"
              className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-64 h-10 rounded-full transition-all duration-500"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(34,211,238,0.55) 0%, rgba(245,196,81,0.22) 45%, transparent 75%)',
                filter: 'blur(12px)',
                transform: `scale(${isIgniting || isSplitting ? 1.35 : 0.95})`,
              }}
            />

            {/* Left Obsidian Obelisk Plate */}
            <div
              className="absolute inset-y-0 left-0 w-1/2 overflow-hidden rounded-l-[999px] border-l border-y border-cyan-glow/45 shadow-[0_0_55px_rgba(34,211,238,0.24)] transition-transform duration-[920ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ transform: leftPlateTransform }}
            >
              <img
                src={MONOLITH_IMAGE_SRC}
                alt="Obsidian Obelisk Left Plate"
                referrerPolicy="no-referrer"
                className="w-[200%] max-w-none h-full object-cover object-left"
              />
            </div>

            {/* Right Obsidian Obelisk Plate */}
            <div
              className="absolute inset-y-0 right-0 w-1/2 overflow-hidden rounded-r-[999px] border-r border-y border-amber-400/45 shadow-[0_0_55px_rgba(245,158,11,0.22)] transition-transform duration-[920ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ transform: rightPlateTransform }}
            >
              <img
                src={MONOLITH_IMAGE_SRC}
                alt="Obsidian Obelisk Right Plate"
                referrerPolicy="no-referrer"
                className="w-[200%] max-w-none h-full object-cover object-right -translate-x-1/2"
              />
            </div>

            {/* Center Ignition Lightning Fissure Seam */}
            <div
              className={`absolute inset-y-4 w-1.5 bg-gradient-to-b from-transparent via-cyan-glow to-amber-300 transition-all duration-500 ${
                !isOpen ? 'animate-obelisk-seam' : ''
              }`}
              style={{
                transform: `scaleX(${
                  isIgniting ? 4.5 : isSplitting ? 9.5 : 1.1
                })`,
                opacity: isOpen ? 0 : isIgniting || isSplitting ? 1 : 0.72,
                filter: `blur(${isSplitting ? 5 : 1.5}px)`,
              }}
            />

            {/* Shockwave Ignition Ring */}
            {(isIgniting || isSplitting) && (
              <div
                aria-hidden="true"
                className="absolute w-72 h-72 rounded-full border border-cyan-glow/55 transition-all duration-700"
                style={{
                  transform: `scale(${isSplitting ? 2.1 : 1.08})`,
                  opacity: isSplitting ? 0 : 0.75,
                }}
              />
            )}

            {/* Sealed Emblem Caption */}
            {!isOpen && (
              <div className="relative z-10 px-5 py-2.5 bg-void/90 border border-cyan-glow/50 rounded-sm text-center shadow-[0_0_30px_rgba(3,4,7,0.9)]">
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-cyan-glow">
                  {isIgniting
                    ? `Igniting Obelisk Seam · #${deliverable.chronologicalIndex}`
                    : isSplitting
                    ? `Unsealing Obelisk Chamber · #${deliverable.chronologicalIndex}`
                    : `Obsidian Obelisk Sealed · #${deliverable.chronologicalIndex}`}
                </div>
                <div className="text-sm font-display text-parchment mt-0.5">
                  {deliverable.title}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* STAGE 3: UNSEALED DELIVERABLE COSMIC CHAMBER */}
        <div
          className={`relative z-20 w-full h-full bg-charcoal/95 border border-cyan-glow/35 rounded-sm flex flex-col overflow-hidden shadow-[0_0_80px_rgba(34,211,238,0.16)] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isOpen
              ? 'opacity-100 scale-100 translate-y-0'
              : 'opacity-0 scale-90 translate-y-4 pointer-events-none'
          }`}
        >
          {/* Ambient Monolith Nebula Header Strip */}
          <div className="relative p-5 bg-void border-b border-gold/25 flex flex-wrap items-center justify-between gap-4 overflow-hidden">
            <img
              src={MONOLITH_IMAGE_SRC}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
            />
            <div className="relative z-10 space-y-1 min-w-0">
              <div className="text-[11px] font-mono text-cyan-glow tabular-nums">
                Obelisk Deliverable #{deliverable.chronologicalIndex}
                {totalCount > 1 ? ` of ${totalCount}` : ''} ·{' '}
                {deliverable.deliverableType}
              </div>
              <h3 className="text-2xl font-display text-parchment leading-tight">
                {deliverable.title}
              </h3>
              <div className="text-xs font-mono text-slate-400">
                {deliverable.annex.framework} · {deliverable.annex.domains} · Honesty{' '}
                {deliverable.annex.honestyScale}
              </div>
            </div>

            <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
              {onPrev && (
                <button
                  type="button"
                  onClick={onPrev}
                  className="px-3 py-1.5 text-xs font-mono bg-void/90 border border-white/15 text-slate-300 hover:text-gold rounded-sm cursor-pointer"
                >
                  ← Prev
                </button>
              )}
              {onNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="px-3 py-1.5 text-xs font-mono bg-void/90 border border-white/15 text-slate-300 hover:text-gold rounded-sm cursor-pointer"
                >
                  Next →
                </button>
              )}
              <button
                type="button"
                onClick={() => handleCopy(false)}
                className="px-3 py-1.5 text-xs font-mono bg-void/90 border border-gold/40 text-gold hover:bg-gold/15 rounded-sm flex items-center gap-1.5 cursor-pointer"
              >
                {copiedMode === 'payload' ? (
                  <CheckIcon className="w-3.5 h-3.5" />
                ) : (
                  <LayersIcon className="w-3.5 h-3.5" />
                )}
                {copiedMode === 'payload' ? 'Payload Copied' : 'Copy Payload'}
              </button>
              <button
                type="button"
                onClick={() => handleCopy(true)}
                className="px-3.5 py-1.5 text-xs font-mono bg-emerald-950/70 border border-emerald-400/60 text-emerald-300 hover:bg-emerald-900/60 rounded-sm flex items-center gap-1.5 cursor-pointer"
              >
                {copiedMode === 'annex' ? (
                  <CheckIcon className="w-3.5 h-3.5" />
                ) : (
                  <SparklesIcon className="w-3.5 h-3.5" />
                )}
                {copiedMode === 'annex'
                  ? 'Payload + Annex Copied'
                  : 'Join Annex & Copy'}
              </button>
            </div>
          </div>

          {/* Unsealed Payload & Technical Annex Content */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 custom-scrollbar">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Main Deliverable Payload */}
              <div className="lg:col-span-7 space-y-4">
                <div className="p-4 bg-void/85 border border-white/10 rounded-sm space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-gold">
                    Deliverable Essence &amp; Evolution Delta
                  </div>
                  <p className="text-sm text-parchment leading-relaxed">
                    {deliverable.shortDescription}
                  </p>
                  {deliverable.deltaFromPrevious && (
                    <p className="text-xs font-mono text-cyan-glow/90 pt-2 border-t border-white/10">
                      Delta: {deliverable.deltaFromPrevious}
                    </p>
                  )}
                </div>

                <div className="p-4 bg-void border border-gold/25 rounded-sm space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-glow">
                    Complete Deliverable Payload
                  </div>
                  <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed select-all">
                    {deliverable.copyPastePayload}
                  </pre>
                </div>

                {deliverable.annex.latexFormulation && (
                  <div className="p-4 bg-void border border-white/10 rounded-sm space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
                      Formal LaTeX Formulation
                    </div>
                    <pre className="text-xs font-mono text-amber-200 whitespace-pre-wrap">
                      {deliverable.annex.latexFormulation}
                    </pre>
                  </div>
                )}

                {deliverable.annex.completeCode && (
                  <div className="p-4 bg-void border border-white/10 rounded-sm space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                      Reference Code
                    </div>
                    <pre className="text-xs font-mono text-emerald-200 whitespace-pre-wrap overflow-x-auto">
                      {deliverable.annex.completeCode}
                    </pre>
                  </div>
                )}
              </div>

              {/* Right Column: Obelisk Technical Annex */}
              <div className="lg:col-span-5 bg-void/80 border border-white/10 rounded-sm p-4 space-y-3 h-fit">
                <div className="text-[11px] font-mono uppercase tracking-wider text-gold border-b border-white/10 pb-2">
                  Technical Annex Specification
                </div>
                <dl className="space-y-2.5 text-xs font-mono">
                  <div>
                    <dt className="text-slate-400">Plain Language</dt>
                    <dd className="text-parchment mt-0.5 leading-relaxed">
                      {deliverable.annex.plainLanguageDescription}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Technical Description</dt>
                    <dd className="text-slate-200 mt-0.5 leading-relaxed">
                      {deliverable.annex.technicalDescription}
                    </dd>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 tabular-nums">
                    <div>
                      <dt className="text-slate-500">AI Model</dt>
                      <dd className="text-cyan-glow">
                        {deliverable.annex.aiModel}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Thread</dt>
                      <dd className="text-parchment truncate">
                        {deliverable.annex.threadName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Monetization</dt>
                      <dd className="text-emerald-300">
                        {deliverable.annex.monetizationEase}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">TAM</dt>
                      <dd className="text-gold">{deliverable.annex.tam}</dd>
                    </div>
                  </div>
                  {deliverable.annex.synthesisSuggestion && (
                    <div className="pt-2 border-t border-white/10">
                      <dt className="text-slate-400">Synthesis Suggestion</dt>
                      <dd className="text-violet-300 mt-0.5 leading-relaxed">
                        {deliverable.annex.synthesisSuggestion}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
