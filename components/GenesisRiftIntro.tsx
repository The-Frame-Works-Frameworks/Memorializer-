import React, { useEffect, useRef, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';

export const GenesisRiftIntro: React.FC = () => {
  const {
    welcomeStage,
    completeGenesisWelcome,
    awakenVoiceAndRift,
    awakenGreeting,
    micPermission,
  } = useAdamRiftSession();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishedRef = useRef(false);
  const [phaseLabel, setPhaseLabel] = useState<'fracture' | 'flash' | 'settle'>('fracture');

  const finalize = (withUserTap: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    completeGenesisWelcome();
    if (withUserTap) {
      awakenVoiceAndRift({ triggerGreeting: true }).catch(() => {});
    } else if (micPermission === 'granted') {
      awakenVoiceAndRift({ triggerGreeting: true }).catch(() => {});
    } else {
      // Attempt non-blocking visual greeting even before tap so captions + wave ignite
      try {
        awakenGreeting();
      } catch {}
    }
  };

  useEffect(() => {
    if (welcomeStage !== 'genesis') return;
    finishedRef.current = false;

    const canvas = canvasRef.current;
    if (!canvas) {
      finalize(false);
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      finalize(false);
      return;
    }

    const totalMs = 2600;
    const startTs = performance.now();
    let rafId = 0;

    const draw = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, elapsed / totalMs);

      if (t < 0.28) setPhaseLabel('fracture');
      else if (t < 0.62) setPhaseLabel('flash');
      else setPhaseLabel('settle');

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cw = Math.round(vw * dpr);
      const ch = Math.round(vh * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, vw, vh);

      // Background fades cleanly in final 28% so it merges seamlessly into Page 1 obsidian chamber
      const bgAlpha = t < 0.72 ? 1.0 : Math.max(0, 1 - (t - 0.72) / 0.28);
      ctx.fillStyle = `rgba(6, 8, 13, ${bgAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, vw, vh);

      // Interpolate anchor center: viewport center -> upper-center hero Rift resting spot
      const settleT = t < 0.62 ? 0 : (t - 0.62) / 0.38;
      const easeSettle = 1 - Math.pow(1 - settleT, 3);
      const cx = vw * 0.5;
      const targetY = Math.min(220, vh * 0.28);
      const cy = vh * 0.5 + (targetY - vh * 0.5) * easeSettle;

      // 1. Hairline Fracture Slit (0..0.35 -> narrows slightly as Egg-Rift forms)
      const slitGrow = Math.min(1, t / 0.26);
      const slitHalfH = (vh * 0.36) * slitGrow * (1 - easeSettle * 0.68);
      const eggOpen =
        t < 0.2
          ? 0.02
          : t < 0.55
          ? ((t - 0.2) / 0.35) * 1.0
          : 1 - easeSettle * 0.32;

      // 2. Full-Screen Anisotropic Flash Shockwave (peaks cleanly around t = 0.36..0.55)
      if (t > 0.22 && t < 0.88) {
        const flashProgress = (t - 0.22) / 0.66;
        const envelope = Math.sin(Math.min(1, flashProgress) * Math.PI);
        const maxRadius = Math.hypot(vw, vh) * (0.25 + flashProgress * 0.95);
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxRadius);
        grad.addColorStop(0, `rgba(254, 243, 199, ${(0.88 * envelope).toFixed(3)})`);
        grad.addColorStop(0.22, `rgba(245, 158, 11, ${(0.48 * envelope).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(56, 189, 248, ${(0.22 * envelope).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(9, 11, 16, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, vw, vh);

        // Expanding crisp horizontal/egg shockwave ring across viewport
        const ringAlpha = Math.max(0, (1 - flashProgress) * 0.72);
        ctx.save();
        ctx.strokeStyle = `rgba(253, 230, 138, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = 2.2 * (1 - flashProgress * 0.6);
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy,
          maxRadius * 0.65,
          maxRadius * 0.32,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      // 3. Settling Three-Halos Geometry morphing straight into Page 1 dimensions
      if (t > 0.28) {
        const haloP = Math.min(1, (t - 0.28) / 0.55);
        const startRx = Math.min(vw * 0.32, 260);
        const endRx = 72;
        const currRx = startRx + (endRx - startRx) * easeSettle;
        const currRy = currRx * 0.42;

        for (let i = 0; i < 3; i++) {
          const offsetY = (i - 1) * (currRx * 0.34);
          ctx.save();
          ctx.globalAlpha = Math.min(0.95, haloP * (1 - easeSettle * 0.15));
          ctx.strokeStyle = i === 1 ? '#F59E0B' : i === 0 ? '#38BDF8' : '#FDE68A';
          ctx.lineWidth = 2.0 - easeSettle * 0.5;
          ctx.beginPath();
          ctx.ellipse(
            cx,
            cy + offsetY,
            currRx * (i === 1 ? 1.18 : 0.92),
            currRy,
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
          ctx.restore();
        }
      }

      // 4. Razor Egg-Rift Spine Core
      const coreAlpha = t < 0.86 ? 1.0 : Math.max(0, 1 - (t - 0.86) / 0.14);
      ctx.save();
      ctx.globalAlpha = coreAlpha;
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2.5 + eggOpen * 4.5 * (1 - easeSettle * 0.7);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy - slitHalfH);
      ctx.quadraticCurveTo(cx + 12 * eggOpen, cy, cx, cy + slitHalfH);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy - slitHalfH);
      ctx.quadraticCurveTo(cx - 10 * eggOpen, cy, cx, cy + slitHalfH);
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      if (t < 1) {
        rafId = requestAnimationFrame(draw);
      } else {
        finalize(false);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [welcomeStage]);

  if (welcomeStage !== 'genesis') return null;

  return (
    <div
      onClick={() => finalize(true)}
      role="dialog"
      aria-label="A.D.A.M. Egg-Rift Genesis Welcome"
      className="fixed inset-0 z-50 cursor-pointer select-none overflow-hidden"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />

      <div className="absolute inset-x-0 bottom-10 flex flex-col items-center gap-3 px-4 text-center pointer-events-none">
        <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-amber-200/90">
          {phaseLabel === 'fracture'
            ? 'RIFT FRACTURE DETECTED'
            : phaseLabel === 'flash'
            ? 'AWAKENING A.D.A.M.S BRAIN'
            : 'SETTLING VOICE SCULPTURE'}
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-void/80 border border-amber-400/45 text-xs text-parchment shadow-xl pointer-events-auto">
          <Volume2 className="w-3.5 h-3.5 text-amber-300" />
          <span>Tap anywhere to grant mic &amp; start voice immediately</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              finalize(false);
            }}
            aria-label="Skip welcome animation"
            className="ml-2 p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
