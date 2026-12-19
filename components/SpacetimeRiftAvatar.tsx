import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AuraTelemetry, TtsSentimentTelemetry } from '../types';
import { WebGlRiftSculpture } from './WebGlRiftSculpture';

export interface SpeechSpectralBands {
  low: number;
  mid: number;
  high: number;
}

interface SpacetimeRiftAvatarProps {
  speechEnergy: number;
  micEnergy?: number;
  fftBinsRef?: React.MutableRefObject<Float32Array>;
  ttsVolume?: number;
  ttsSentiment?: TtsSentimentTelemetry | null;
  speechBands?: SpeechSpectralBands;
  micBands?: SpeechSpectralBands;
  isSpeaking: boolean;
  isListening?: boolean;
  isThinking?: boolean;
  cameraActive?: boolean;
  aura?: AuraTelemetry | null;
  compact?: boolean;
  minimal?: boolean;
  onClick?: () => void;
}

export function computeRiftDynamics(params: {
  speechEnergy: number;
  ttsVolume: number;
  isSpeaking: boolean;
  isThinking: boolean;
  sentiment?: TtsSentimentTelemetry | null;
}) {
  const vol =
    Math.max(0, Math.min(1, params.speechEnergy)) *
    Math.max(0, Math.min(1, params.ttsVolume));
  const tone = params.sentiment?.tone || 'warm';
  const score = params.sentiment?.sentimentScore ?? 0.3;

  const toneBaseHz =
    params.sentiment?.breathingHz ??
    (tone === 'urgent'
      ? 2.1
      : tone === 'playful'
      ? 1.5
      : tone === 'warm'
      ? 0.95
      : tone === 'analytical'
      ? 0.85
      : 0.65);

  const breathingHz = Math.max(
    0.45,
    Math.min(
      3.6,
      (params.isSpeaking
        ? toneBaseHz + vol * 1.4
        : params.isThinking
        ? toneBaseHz * 1.05
        : toneBaseHz * 0.52) + (params.isSpeaking ? Math.max(-0.15, score * 0.18) : 0)
    )
  );

  const sentimentMagnitude = Math.min(
    1,
    Math.abs(score) * 0.65 + (tone === 'urgent' ? 0.35 : tone === 'playful' ? 0.25 : 0.15)
  );

  const crackBrightness = Math.max(
    0.28,
    Math.min(
      1.8,
      (params.isSpeaking ? 0.55 + vol * 1.05 : params.isThinking ? 0.5 : 0.32) +
        sentimentMagnitude * (params.isSpeaking ? 0.28 : 0.1)
    )
  );

  // Warm heat palette for "hot breath" emanating out of the rift
  let coreHex = '#FDE68A'; // warm champagne core
  let midHex = '#F59E0B'; // hot amber halo
  let emberHex = '#FB7185'; // thermal rose ember

  if (tone === 'urgent') {
    coreHex = '#FEF08A';
    midHex = '#F97316';
    emberHex = '#EF4444';
  } else if (tone === 'reflective' || score < -0.15) {
    coreHex = '#E0F2FE';
    midHex = '#38BDF8';
    emberHex = '#A78BFA';
  } else if (tone === 'playful' || score >= 0.45) {
    coreHex = '#FEF3C7';
    midHex = '#F59E0B';
    emberHex = '#38BDF8';
  } else if (tone === 'analytical') {
    coreHex = '#F8FAFC';
    midHex = '#F59E0B';
    emberHex = '#38BDF8';
  }

  return {
    effectiveVolume: vol,
    breathingHz,
    crackBrightness,
    sentimentMagnitude,
    coreHex,
    midHex,
    emberHex,
  };
}

/**
 * Minimal, razor-sharp Rift centerpiece:
 * A slender vertical rift fissure emitting 3 stacked throbbing oval halos
 * expanding OUTWARD from the rift like a hot breath (zero blur shaders).
 */
export const SpacetimeRiftAvatar: React.FC<SpacetimeRiftAvatarProps> = ({
  speechEnergy,
  micEnergy = 0,
  fftBinsRef,
  ttsVolume = 0.9,
  ttsSentiment,
  speechBands,
  micBands,
  isSpeaking,
  isListening = false,
  isThinking = false,
  cameraActive = false,
  aura,
  compact = false,
  minimal = false,
  onClick,
}) => {
  const activeSentiment = ttsSentiment || aura?.adamAura?.ttsSentiment || null;
  const clampedEnergy = Math.max(0, Math.min(1, speechEnergy));
  const clampedMic = Math.max(0, Math.min(1, micEnergy));
  const clampedVol = Math.max(0, Math.min(1, ttsVolume));
  const userColor = aura?.userAura?.dominantColorHex || '#38BDF8';
  const [webglFallback, setWebglFallback] = useState(false);

  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );
  const useWebGlHero = !compact && !reducedMotion && !webglFallback;

  const dynamics = useMemo(
    () =>
      computeRiftDynamics({
        speechEnergy: Math.max(clampedEnergy, !isSpeaking && isListening ? clampedMic : 0),
        ttsVolume: clampedVol,
        isSpeaking: isSpeaking || isListening,
        isThinking,
        sentiment: activeSentiment,
      }),
    [clampedEnergy, clampedMic, clampedVol, isSpeaking, isListening, isThinking, activeSentiment]
  );

  const liveRef = useRef({
    energy: dynamics.effectiveVolume,
    low: speechBands?.low ?? dynamics.effectiveVolume * 0.85,
    mid: speechBands?.mid ?? dynamics.effectiveVolume,
    high: speechBands?.high ?? dynamics.effectiveVolume * 0.72,
    breathingHz: dynamics.breathingHz,
    coreHex: dynamics.coreHex,
    midHex: dynamics.midHex,
    emberHex: dynamics.emberHex,
    userColor,
    isSpeaking,
    isListening,
    isThinking,
    cameraActive,
  });

  liveRef.current = {
    energy: dynamics.effectiveVolume,
    low: isSpeaking
      ? speechBands?.low ?? dynamics.effectiveVolume * 0.85
      : micBands?.low ?? clampedMic * 0.85,
    mid: isSpeaking
      ? speechBands?.mid ?? dynamics.effectiveVolume
      : micBands?.mid ?? clampedMic,
    high: isSpeaking
      ? speechBands?.high ?? dynamics.effectiveVolume * 0.72
      : micBands?.high ?? clampedMic * 0.72,
    breathingHz: dynamics.breathingHz,
    coreHex: !isSpeaking && isListening && clampedMic > 0.08 ? '#E0F2FE' : dynamics.coreHex,
    midHex: !isSpeaking && isListening && clampedMic > 0.08 ? '#38BDF8' : dynamics.midHex,
    emberHex: !isSpeaking && isListening && clampedMic > 0.08 ? '#818CF8' : dynamics.emberHex,
    userColor,
    isSpeaking,
    isListening,
    isThinking,
    cameraActive,
  };

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (useWebGlHero) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cycle = 0;
    let smoothedAmp = 0.08;
    let lastTs = performance.now();
    let rafId = 0;

    // Slender central vertical cleavage seam
    const riftSpines = [
      { x: 0.0, y: -0.34 },
      { x: -0.012, y: -0.2 },
      { x: 0.014, y: -0.06 },
      { x: -0.014, y: 0.07 },
      { x: 0.011, y: 0.21 },
      { x: 0.0, y: 0.34 },
    ];

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const s = liveRef.current;

      const targetAmp = s.isSpeaking
        ? Math.max(0.24, s.energy)
        : s.isListening && s.energy > 0.06
        ? Math.max(0.18, s.energy)
        : s.isThinking
        ? 0.28
        : 0.08;
      smoothedAmp += (targetAmp - smoothedAmp) * 0.18;

      if (!reducedMotion) {
        cycle += dt * s.breathingHz * 0.65;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(80, Math.round(rect.width * dpr));
      const height = Math.max(80, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      // Base throb scalar (smooth warm breathing cadence)
      const throbWave = reducedMotion
        ? 0.55
        : 0.5 + 0.5 * Math.sin(cycle * Math.PI * 2);

      // 3 Stacked Elliptical Halos Breathing OUTWARD from the Rift like Hot Breath
      // Each halo is vertically stacked slightly AND expands outward radially
      const haloOffsetsY = [-h * 0.12, 0, h * 0.12];
      const maxRx = w * (compact ? 0.38 : 0.36);
      const maxRy = h * (compact ? 0.14 : 0.13);

      for (let haloIdx = 0; haloIdx < 3; haloIdx++) {
        // Staggered outward breath wave per stacked halo (0..1 looping outward from slit)
        const baseOffset = (cycle + haloIdx / 3) % 1;
        const easeOut = 1 - Math.pow(1 - baseOffset, 2.2);

        // Second harmonic shimmer from voice bands
        const bandEnergy =
          haloIdx === 0 ? s.high : haloIdx === 1 ? s.mid : s.low;

        const rx =
          3 +
          easeOut *
            (maxRx * (0.76 + smoothedAmp * 0.35 + bandEnergy * 0.16));
        const ry =
          6 +
          easeOut *
            (maxRy * (0.82 + smoothedAmp * 0.32 + throbWave * 0.12));

        const hy =
          cy +
          haloOffsetsY[haloIdx] * (0.55 + easeOut * 0.55) -
          // Hot breath gently rises upward as it exhales outward
          (reducedMotion ? 0 : easeOut * h * 0.035);

        // Crisp alpha envelope: emerges bright and warm right out of the rift, fades clean at edge
        const birthPeak = Math.sin(Math.min(1, baseOffset * 2.2) * (Math.PI / 2));
        const decayTail = Math.pow(1 - baseOffset, 1.35);
        const alpha =
          Math.max(
            0.05,
            Math.min(
              0.92,
              birthPeak *
                decayTail *
                (0.58 + smoothedAmp * 0.45 + throbWave * 0.15)
            )
          );

        // Crisp elliptical breath stroke (zero shadowBlur!)
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle =
          baseOffset < 0.28
            ? s.coreHex
            : baseOffset < 0.65
            ? s.midHex
            : s.emberHex;
        ctx.lineWidth =
          (compact ? 1.2 : 1.5) * (1.15 - baseOffset * 0.45 + smoothedAmp * 0.35);
        ctx.beginPath();
        ctx.ellipse(cx, hy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Inner fine thermal rim accent on the middle breath halo
        if (baseOffset < 0.55) {
          ctx.globalAlpha = alpha * 0.45;
          ctx.strokeStyle = s.coreHex;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.ellipse(cx, hy, Math.max(2, rx * 0.82), Math.max(3, ry * 0.78), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Subtle resting 3-stacked-oval silhouette so the motif stays unmistakable between breaths
      const anchorScale = 0.82 + throbWave * 0.08 + smoothedAmp * 0.18;
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.globalAlpha = s.isSpeaking || s.isThinking ? 0.34 : 0.22;
        ctx.strokeStyle = i === 1 ? s.midHex : s.coreHex;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy + (i - 1) * h * 0.11,
          w * (i === 1 ? 0.24 : 0.19) * anchorScale,
          h * 0.075 * anchorScale,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      // Central Razor-Sharp Vertical Rift Fissure (source of the hot breath)
      const slitBreath = 1 + throbWave * 0.12 + smoothedAmp * 0.45;
      // Outer warm seam
      ctx.strokeStyle = s.midHex;
      ctx.globalAlpha = 0.65 + throbWave * 0.25;
      ctx.lineWidth = (compact ? 2.4 : 3.2) * slitBreath;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      riftSpines.forEach((pt, idx) => {
        const pin = idx === 0 || idx === riftSpines.length - 1 ? 0 : 1;
        const flutter =
          (reducedMotion ? 0 : Math.sin(cycle * 6.5 + idx * 1.7)) *
          (0.8 + smoothedAmp * 4.5) *
          pin;
        const px = cx + pt.x * w + flutter;
        const py = cy + pt.y * h * (0.94 + smoothedAmp * 0.12);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // Inner razor white-champagne core fissure
      ctx.globalAlpha = 0.98;
      ctx.strokeStyle = s.isSpeaking ? '#FFFFFF' : s.coreHex;
      ctx.lineWidth = compact ? 1.15 : 1.5;
      ctx.beginPath();
      riftSpines.forEach((pt, idx) => {
        const pin = idx === 0 || idx === riftSpines.length - 1 ? 0 : 1;
        const flutter =
          (reducedMotion ? 0 : Math.sin(cycle * 6.5 + idx * 1.7)) *
          (0.6 + smoothedAmp * 3.8) *
          pin;
        const px = cx + pt.x * w + flutter;
        const py = cy + pt.y * h * (0.94 + smoothedAmp * 0.12);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      ctx.restore();
      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [compact, reducedMotion, useWebGlHero]);

  const sizeClass = compact
    ? 'w-16 h-16'
    : useWebGlHero
    ? 'w-64 h-64 sm:w-72 sm:h-72'
    : minimal
    ? 'w-56 h-40 sm:w-64 sm:h-44'
    : 'w-56 h-48 sm:w-64 sm:h-52';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      aria-label="A.D.A.M. Breathing Rift & Three Stacked Halos"
      className={`relative flex items-center justify-center select-none ${sizeClass} ${
        minimal || useWebGlHero
          ? 'bg-transparent'
          : 'bg-void/60 border border-white/10 rounded-lg'
      } ${
        onClick
          ? 'cursor-pointer hover:opacity-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/60 transition-opacity'
          : ''
      }`}
    >
      {useWebGlHero ? (
        <WebGlRiftSculpture
          fftBinsRef={fftBinsRef}
          speechEnergy={clampedEnergy}
          micEnergy={clampedMic}
          ttsVolume={clampedVol}
          speechBands={speechBands || { low: 0, mid: 0, high: 0 }}
          micBands={micBands || { low: 0, mid: 0, high: 0 }}
          isSpeaking={isSpeaking}
          isListening={isListening}
          isThinking={isThinking}
          coreHex={dynamics.coreHex}
          midHex={dynamics.midHex}
          emberHex={dynamics.emberHex}
          userColorHex={userColor}
          sizePx={276}
          onWebGlFallback={() => setWebglFallback(true)}
        />
      ) : (
        <canvas ref={canvasRef} className="w-full h-full block" />
      )}
      {!compact && !minimal && (
        <span className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[10px] font-mono text-slate-400 pointer-events-none">
          <span>
            {isSpeaking
              ? 'BREATHING AUDIO'
              : isListening
              ? 'LISTENING IN'
              : isThinking
              ? 'THINKING'
              : 'BREATHING'}
          </span>
          <span>{cameraActive ? 'CAM ON' : '3 HALOS'}</span>
        </span>
      )}
    </div>
  );
};
