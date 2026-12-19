import React, { useEffect, useMemo, useRef } from 'react';
import {
  RotateCcw,
  Sparkles,
  Sprout,
  X,
  Cpu,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { CorpusSynthesisProgress } from '../hooks/useAdamRiftSession';

interface CorpusTransmutationCanvasProps {
  state: CorpusSynthesisProgress;
  onReplay: () => void;
  onDismiss: () => void;
}

interface TreeBranchSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  depth: number;
  maxDepth: number;
  startAt: number;
  endAt: number;
  thickness: number;
  isTip: boolean;
  label?: string;
}

interface ButterflyAgent {
  id: number;
  t: number;
  speed: number;
  targetX: number;
  targetY: number;
  cp1X: number;
  cp1Y: number;
  cp2X: number;
  cp2Y: number;
  flapPhase: number;
  flapRate: number;
  scale: number;
  kind: 'task' | 'branch' | 'entity';
  label: string;
  trail: { x: number; y: number; life: number }[];
}

interface BlossomBurst {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  label: string;
}

function drawParametricGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  teeth: number,
  angle: number,
  strokeColor: string,
  fillColor: string,
  spokes = 5
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  ctx.beginPath();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.66;
    const a4 = a0 + step * 0.82;

    if (i === 0) {
      ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    } else {
      ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    }
    ctx.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
    ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    ctx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    ctx.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
  }
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();

  // Inner spoked rim
  const hubR = innerR * 0.34;
  const rimR = innerR * 0.78;
  ctx.beginPath();
  ctx.arc(0, 0, rimR, 0, Math.PI * 2);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;
  ctx.stroke();

  for (let s = 0; s < spokes; s++) {
    const sa = (s * Math.PI * 2) / spokes;
    ctx.beginPath();
    ctx.moveTo(Math.cos(sa) * hubR, Math.sin(sa) * hubR);
    ctx.lineTo(Math.cos(sa) * rimR, Math.sin(sa) * rimR);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, 0, hubR, 0, Math.PI * 2);
  ctx.fillStyle = '#07090f';
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = strokeColor;
  ctx.fill();

  ctx.restore();
}

function drawButterfly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heading: number,
  flap: number,
  scale: number,
  kind: 'task' | 'branch' | 'entity',
  label: string
) {
  const palette =
    kind === 'task'
      ? {
          wingA: 'rgba(52, 211, 153, 0.88)',
          wingB: 'rgba(16, 185, 129, 0.45)',
          vein: '#a7f3d0',
          glow: 'rgba(52, 211, 153, 0.45)',
        }
      : kind === 'branch'
      ? {
          wingA: 'rgba(56, 189, 248, 0.88)',
          wingB: 'rgba(14, 165, 233, 0.45)',
          vein: '#bae6fd',
          glow: 'rgba(56, 189, 248, 0.45)',
        }
      : {
          wingA: 'rgba(245, 196, 81, 0.92)',
          wingB: 'rgba(212, 175, 55, 0.45)',
          vein: '#fef08a',
          glow: 'rgba(245, 196, 81, 0.48)',
        };

  const wingSpanScale = 0.28 + 0.72 * Math.abs(Math.cos(flap));

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading + Math.PI / 2);
  ctx.scale(scale, scale);

  // Soft aura
  const aura = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
  aura.addColorStop(0, palette.glow);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right pairs of wings
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * wingSpanScale, 1);

    // Forewing
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.bezierCurveTo(10, -18, 24, -14, 21, -1);
    ctx.bezierCurveTo(18, 5, 8, 5, 0, 2);
    ctx.closePath();
    const gradTop = ctx.createLinearGradient(0, -14, 22, 4);
    gradTop.addColorStop(0, palette.wingA);
    gradTop.addColorStop(1, palette.wingB);
    ctx.fillStyle = gradTop;
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = palette.vein;
    ctx.stroke();

    // Hindwing
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.bezierCurveTo(14, 3, 17, 15, 7, 15);
    ctx.bezierCurveTo(2, 14, 1, 8, 0, 5);
    ctx.closePath();
    ctx.fillStyle = palette.wingB;
    ctx.fill();
    ctx.strokeStyle = palette.vein;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Stained-glass wing vein
    ctx.beginPath();
    ctx.moveTo(1, -1);
    ctx.quadraticCurveTo(11, -8, 17, -4);
    ctx.moveTo(1, 3);
    ctx.quadraticCurveTo(8, 7, 10, 11);
    ctx.strokeStyle = palette.vein;
    ctx.lineWidth = 0.6;
    ctx.stroke();

    ctx.restore();
  }

  // Thorax & Antennae
  ctx.beginPath();
  ctx.ellipse(0, 1, 1.8, 6.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fefce8';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-0.5, -5);
  ctx.quadraticCurveTo(-3, -11, -5, -12);
  ctx.moveTo(0.5, -5);
  ctx.quadraticCurveTo(3, -11, 5, -12);
  ctx.strokeStyle = palette.vein;
  ctx.lineWidth = 0.7;
  ctx.stroke();

  ctx.restore();

  // Attached micro-tag carrying task/branch name
  if (label) {
    ctx.save();
    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    const shortLabel = label.length > 20 ? `${label.slice(0, 18)}…` : label;
    const textW = ctx.measureText(shortLabel).width;
    const px = x - textW / 2 - 5;
    const py = y + 16;
    ctx.fillStyle = 'rgba(7, 10, 18, 0.82)';
    ctx.strokeStyle = palette.vein;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.roundRect(px, py, textW + 10, 15, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(shortLabel, px + 5, py + 10.5);
    ctx.restore();
  }
}

export const CorpusTransmutationCanvas: React.FC<
  CorpusTransmutationCanvasProps
> = ({ state, onReplay, onDismiss }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<CorpusSynthesisProgress>(state);
  stateRef.current = state;

  // Build deterministic tree skeleton in normalized coordinates (0..1 within right tree zone)
  const treeTemplate = useMemo(() => {
    const segments: TreeBranchSegment[] = [];
    const branchNames =
      state.branchLabels.length > 0
        ? state.branchLabels
        : [
            'Project Core',
            'Task Streams',
            'Invariants',
            'Agents',
            'Timeline',
            'Synthesis',
          ];

    let labelIdx = 0;

    const addBranch = (
      x: number,
      y: number,
      angle: number,
      len: number,
      depth: number,
      maxDepth: number,
      startAt: number,
      span: number
    ) => {
      const x2 = x + Math.cos(angle) * len;
      const y2 = y + Math.sin(angle) * len;
      const midX = (x + x2) / 2;
      const midY = (y + y2) / 2;
      const bend = (depth % 2 === 0 ? 1 : -1) * len * 0.14;
      const cx = midX - Math.sin(angle) * bend;
      const cy = midY + Math.cos(angle) * bend;
      const isTip = depth >= maxDepth;

      segments.push({
        x1: x,
        y1: y,
        x2,
        y2,
        cx,
        cy,
        depth,
        maxDepth,
        startAt,
        endAt: Math.min(0.95, startAt + span),
        thickness: Math.max(1.2, (maxDepth - depth + 1) * 1.9),
        isTip,
        label:
          depth >= maxDepth - 1
            ? branchNames[labelIdx++ % branchNames.length]
            : undefined,
      });

      if (depth < maxDepth) {
        const nextStart = startAt + span * 0.65;
        const spread = depth === 0 ? 0.56 : 0.42;
        const nextLen = len * (depth === 0 ? 0.72 : 0.74);
        addBranch(
          x2,
          y2,
          angle - spread,
          nextLen,
          depth + 1,
          maxDepth,
          nextStart,
          0.16
        );
        addBranch(
          x2,
          y2,
          angle + spread * 0.92,
          nextLen * 0.96,
          depth + 1,
          maxDepth,
          nextStart + 0.03,
          0.16
        );
        if (depth === 1) {
          addBranch(
            x2,
            y2,
            angle + 0.05,
            nextLen * 0.82,
            depth + 1,
            maxDepth,
            nextStart + 0.05,
            0.16
          );
        }
      }
    };

    // Normalized around tree center x=0.5, base y=0.86
    addBranch(0.5, 0.87, -Math.PI / 2, 0.24, 0, 3, 0.04, 0.18);
    return segments;
  }, [state.branchLabels]);

  const treeTemplateRef = useRef(treeTemplate);
  treeTemplateRef.current = treeTemplate;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 960;
    let height = 340;
    let smoothProgress = Math.max(0.05, stateRef.current.progressPct / 100);
    let lastSpawnAt = 0;
    let butterflySeq = 0;

    const butterflies: ButterflyAgent[] = [];
    const blossoms: BlossomBurst[] = [];
    const landedTips = new Map<
      string,
      { x: number; y: number; color: string; pulse: number; label: string }
    >();
    const sparks: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      color: string;
    }[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.25);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const cubicPoint = (
      p0: number,
      p1: number,
      p2: number,
      p3: number,
      t: number
    ) => {
      const u = 1 - t;
      return (
        u * u * u * p0 +
        3 * u * u * t * p1 +
        3 * u * t * t * p2 +
        t * t * t * p3
      );
    };

    const renderFrame = (now: number) => {
      const timeSec = now * 0.001;
      const curState = stateRef.current;
      const targetProgress = Math.max(
        0.06,
        Math.min(1, curState.progressPct / 100)
      );
      smoothProgress += (targetProgress - smoothProgress) * 0.08;

      ctx.clearRect(0, 0, width, height);

      // Background nebula + subtle technical blueprint grid
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, '#06080f');
      bgGrad.addColorStop(0.45, '#080b14');
      bgGrad.addColorStop(1, '#05090d');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < width; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy < height; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      // Zone coordinates
      const loomCx = width * 0.19;
      const loomCy = height * 0.54;
      const crucibleX = width * 0.33;
      const crucibleY = height * 0.52;
      const treeOriginX = width * 0.62;
      const treeWidth = width * 0.36;

      // ================================================================
      // 1. LEFT ZONE: MECHANICAL-DIGITAL SYNTHESIS LOOM
      // ================================================================
      const gearSpeed =
        curState.phase === 'complete' ? 0.35 : 0.95 + smoothProgress * 1.1;

      // Circuit bus conduits feeding from left edge into gears & crucible
      const rawFiles =
        curState.fileNames.length > 0
          ? curState.fileNames
          : ['notes.md', 'drive_corpus.json', 'tasks.txt', 'spec.pdf'];

      for (let lane = 0; lane < 4; lane++) {
        const ly = height * (0.24 + lane * 0.18);
        ctx.beginPath();
        ctx.moveTo(12, ly);
        ctx.lineTo(loomCx - 48, ly);
        ctx.lineTo(crucibleX, crucibleY);
        ctx.strokeStyle =
          lane % 2 === 0
            ? 'rgba(56, 189, 248, 0.25)'
            : 'rgba(212, 175, 55, 0.25)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Moving digital packet pulses along bus
        const packetT = (timeSec * (0.42 + lane * 0.09) + lane * 0.27) % 1;
        const px =
          packetT < 0.55
            ? 12 + (packetT / 0.55) * (loomCx - 60)
            : loomCx -
              48 +
              ((packetT - 0.55) / 0.45) * (crucibleX - (loomCx - 48));
        const py =
          packetT < 0.55
            ? ly
            : ly + ((packetT - 0.55) / 0.45) * (crucibleY - ly);

        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fillStyle = lane % 2 === 0 ? '#38bdf8' : '#f5c451';
        ctx.fill();

        // File tag sliding into gear intake
        if (packetT < 0.48) {
          const fname = rawFiles[lane % rawFiles.length];
          const shortF = fname.length > 15 ? `${fname.slice(0, 13)}..` : fname;
          ctx.font = '500 9px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
          ctx.fillText(shortF, Math.max(14, px - 22), ly - 6);
        }
      }

      // Precision interlocking gears
      drawParametricGear(
        ctx,
        loomCx - 42,
        loomCy - 48,
        36,
        29,
        14,
        timeSec * gearSpeed,
        'rgba(56, 189, 248, 0.75)',
        'rgba(14, 116, 144, 0.16)',
        4
      );
      drawParametricGear(
        ctx,
        loomCx + 10,
        loomCy + 2,
        52,
        43,
        18,
        -timeSec * gearSpeed * 0.76,
        'rgba(212, 175, 55, 0.85)',
        'rgba(180, 130, 30, 0.14)',
        6
      );
      drawParametricGear(
        ctx,
        loomCx - 46,
        loomCy + 54,
        30,
        24,
        12,
        timeSec * gearSpeed * 1.25,
        'rgba(245, 196, 81, 0.7)',
        'rgba(120, 80, 20, 0.14)',
        4
      );

      // Chrysalis Crucible Portal (transition from mechanical -> organic)
      const crucibleGlow = ctx.createRadialGradient(
        crucibleX,
        crucibleY,
        4,
        crucibleX,
        crucibleY,
        46
      );
      crucibleGlow.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
      crucibleGlow.addColorStop(0.55, 'rgba(212, 175, 55, 0.25)');
      crucibleGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = crucibleGlow;
      ctx.beginPath();
      ctx.arc(crucibleX, crucibleY, 46, 0, Math.PI * 2);
      ctx.fill();

      // Rotating octagonal crucible rings
      ctx.save();
      ctx.translate(crucibleX, crucibleY);
      ctx.rotate(timeSec * 0.9);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = 24 + Math.sin(timeSec * 3 + i) * 1.5;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Inner waveform pulse
      ctx.beginPath();
      for (let wx = -16; wx <= 16; wx += 2) {
        const wy =
          Math.sin(wx * 0.45 + timeSec * 8) *
          (4 + Math.sin(timeSec * 2.4) * 3);
        if (wx === -16) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.strokeStyle = '#f5c451';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // ================================================================
      // 2. RIGHT ZONE: ORGANIC LIVING TREE GROWING IN REAL TIME
      // ================================================================
      const segs = treeTemplateRef.current;
      const toTreeXY = (nx: number, ny: number) => ({
        x: treeOriginX + nx * treeWidth,
        y: ny * height,
      });

      // Subterranean luminous root filaments
      const rootBase = toTreeXY(0.5, 0.87);
      for (let r = -3; r <= 3; r++) {
        if (r === 0) continue;
        ctx.beginPath();
        ctx.moveTo(rootBase.x, rootBase.y);
        ctx.quadraticCurveTo(
          rootBase.x + r * 18,
          rootBase.y + 12,
          rootBase.x + r * 34,
          rootBase.y + 24 + Math.abs(r) * 3
        );
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      const activeTips: { x: number; y: number; label: string; key: string }[] =
        [];

      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const growFrac = Math.max(
          0,
          Math.min(1, (smoothProgress - s.startAt) / Math.max(0.05, s.endAt - s.startAt))
        );
        if (growFrac <= 0.01) continue;

        const p1 = toTreeXY(s.x1, s.y1);
        const p2 = toTreeXY(s.x2, s.y2);
        const cp = toTreeXY(s.cx, s.cy);

        const curX = p1.x + (p2.x - p1.x) * growFrac;
        const curY = p1.y + (p2.y - p1.y) * growFrac;
        const curCx = p1.x + (cp.x - p1.x) * growFrac;
        const curCy = p1.y + (cp.y - p1.y) * growFrac;

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(curCx, curCy, curX, curY);
        ctx.strokeStyle =
          s.depth === 0
            ? 'rgba(212, 175, 55, 0.92)'
            : s.depth === 1
            ? 'rgba(245, 196, 81, 0.82)'
            : s.depth === 2
            ? 'rgba(56, 189, 248, 0.78)'
            : 'rgba(52, 211, 153, 0.8)';
        ctx.lineWidth = s.thickness;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Travelling sap pulse along grown branch
        if (growFrac > 0.45) {
          const sapT = (timeSec * 0.7 + i * 0.17) % 1;
          const sx =
            (1 - sapT) * (1 - sapT) * p1.x +
            2 * (1 - sapT) * sapT * curCx +
            sapT * sapT * curX;
          const sy =
            (1 - sapT) * (1 - sapT) * p1.y +
            2 * (1 - sapT) * sapT * curCy +
            sapT * sapT * curY;
          ctx.beginPath();
          ctx.arc(sx, sy, 2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
          ctx.fill();
        }

        if (growFrac > 0.55 && (s.isTip || s.depth >= 2)) {
          activeTips.push({
            x: curX,
            y: curY,
            label: s.label || `Branch ${i + 1}`,
            key: `tip-${i}`,
          });
        }
      }

      // Draw bloomed canopy leaves/nodes on landed tips
      landedTips.forEach((tip) => {
        tip.pulse += 0.04;
        const glowR = 7 + Math.sin(tip.pulse) * 2;
        const g = ctx.createRadialGradient(
          tip.x,
          tip.y,
          1,
          tip.x,
          tip.y,
          glowR * 2
        );
        g.addColorStop(0, tip.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, glowR * 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#fefce8';
        ctx.fill();
      });

      // ================================================================
      // 3. BUTTERFLIES TRANSPORTING TASKS & BRANCHES TO THE LIVING TREE
      // ================================================================
      const spawnIntervalMs =
        curState.phase === 'complete' ? 950 : 420;
      if (
        now - lastSpawnAt > spawnIntervalMs &&
        butterflies.length < (curState.phase === 'complete' ? 7 : 12) &&
        activeTips.length > 0
      ) {
        lastSpawnAt = now;
        const tip = activeTips[butterflySeq % activeTips.length];
        const kinds: ('task' | 'branch' | 'entity')[] = [
          'task',
          'branch',
          'entity',
        ];
        const kind = kinds[butterflySeq % kinds.length];
        const pool =
          kind === 'task'
            ? curState.taskLabels
            : kind === 'branch'
            ? curState.branchLabels
            : curState.fileNames;
        const label =
          (pool && pool.length > 0
            ? pool[butterflySeq % pool.length]
            : tip.label) || 'Knowledge Node';

        const midX = (crucibleX + tip.x) * 0.5;
        const arcLift = (butterflySeq % 2 === 0 ? -1 : 1) * (40 + (butterflySeq % 3) * 26);

        butterflies.push({
          id: butterflySeq++,
          t: 0,
          speed: 0.0055 + (butterflySeq % 4) * 0.0014,
          targetX: tip.x,
          targetY: tip.y,
          cp1X: crucibleX + (midX - crucibleX) * 0.55,
          cp1Y: crucibleY + arcLift,
          cp2X: midX + (tip.x - midX) * 0.45,
          cp2Y: tip.y - arcLift * 0.65,
          flapPhase: Math.random() * Math.PI * 2,
          flapRate: 13 + Math.random() * 5,
          scale: 0.76 + (butterflySeq % 3) * 0.14,
          kind,
          label,
          trail: [],
        });
      }

      for (let i = butterflies.length - 1; i >= 0; i--) {
        const b = butterflies[i];
        b.t += b.speed;
        b.flapPhase += b.flapRate * 0.016;

        const curT = Math.min(1, b.t);
        const bx = cubicPoint(crucibleX, b.cp1X, b.cp2X, b.targetX, curT);
        const by = cubicPoint(crucibleY, b.cp1Y, b.cp2Y, b.targetY, curT);

        const nextT = Math.min(1, curT + 0.02);
        const nx = cubicPoint(crucibleX, b.cp1X, b.cp2X, b.targetX, nextT);
        const ny = cubicPoint(crucibleY, b.cp1Y, b.cp2Y, b.targetY, nextT);
        const heading = Math.atan2(ny - by, nx - bx);

        b.trail.push({ x: bx, y: by, life: 1 });
        if (b.trail.length > 18) b.trail.shift();

        // Draw stardust wing trail
        for (let k = 0; k < b.trail.length; k++) {
          const pt = b.trail[k];
          pt.life *= 0.94;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.8 * pt.life, 0, Math.PI * 2);
          ctx.fillStyle =
            b.kind === 'task'
              ? `rgba(52, 211, 153, ${pt.life * 0.55})`
              : b.kind === 'branch'
              ? `rgba(56, 189, 248, ${pt.life * 0.55})`
              : `rgba(245, 196, 81, ${pt.life * 0.55})`;
          ctx.fill();
        }

        drawButterfly(
          ctx,
          bx,
          by,
          heading,
          b.flapPhase,
          b.scale,
          b.kind,
          b.label
        );

        if (b.t >= 1) {
          const color =
            b.kind === 'task'
              ? 'rgba(52, 211, 153, 0.8)'
              : b.kind === 'branch'
              ? 'rgba(56, 189, 248, 0.8)'
              : 'rgba(245, 196, 81, 0.85)';
          blossoms.push({
            x: b.targetX,
            y: b.targetY,
            radius: 3,
            maxRadius: 28,
            alpha: 0.9,
            color,
            label: b.label,
          });
          landedTips.set(`${Math.round(b.targetX)}-${Math.round(b.targetY)}`, {
            x: b.targetX,
            y: b.targetY,
            color,
            pulse: 0,
            label: b.label,
          });

          for (let s = 0; s < 6; s++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 0.6 + Math.random() * 1.4;
            sparks.push({
              x: b.targetX,
              y: b.targetY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 1,
              color,
            });
          }

          butterflies.splice(i, 1);
        }
      }

      // Draw blossom landing ripples & sparks
      for (let i = blossoms.length - 1; i >= 0; i--) {
        const bl = blossoms[i];
        bl.radius += 0.7;
        bl.alpha *= 0.94;
        ctx.beginPath();
        ctx.arc(bl.x, bl.y, bl.radius, 0, Math.PI * 2);
        ctx.strokeStyle = bl.color;
        ctx.globalAlpha = bl.alpha;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (bl.alpha < 0.05 || bl.radius >= bl.maxRadius) {
          blossoms.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.life *= 0.93;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = sp.life;
        ctx.fill();
        ctx.globalAlpha = 1;
        if (sp.life < 0.06) sparks.splice(i, 1);
      }

      // Zone subtle bottom labels inside canvas
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.fillText('MECHANICAL DIGITAL LOOM', 18, height - 12);
      ctx.fillText('METAMORPHOSIS FLIGHT', width * 0.39, height - 12);
      ctx.fillText('LIVING TREE CANOPY', treeOriginX + 18, height - 12);

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const phaseBadge =
    state.phase === 'error'
      ? {
          text: 'SYNTHESIS ERROR',
          cls: 'bg-rose-950/70 border-rose-500/50 text-rose-300',
        }
      : state.phase === 'complete'
      ? {
          text: 'TREE CANOPY GROWN',
          cls: 'bg-emerald-950/70 border-emerald-400/50 text-emerald-300',
        }
      : state.phase === 'transmuting'
      ? {
          text: 'BUTTERFLY POLLINATION',
          cls: 'bg-amber-950/70 border-amber-400/50 text-amber-200',
        }
      : {
          text: `LIVE PROCESSING • ${state.phase.toUpperCase()}`,
          cls: 'bg-sky-950/70 border-sky-400/50 text-sky-200',
        };

  return (
    <section
      aria-label="Real-Time Corpus Transmutation into Living Tree"
      className="w-full rounded-md border border-gold/40 bg-[#060810] overflow-hidden shadow-[0_0_45px_rgba(212,175,55,0.12)]"
    >
      {/* Top Telemetry Ribbon */}
      <div className="px-4 py-2.5 bg-charcoal/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span
            className={`px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-widest border rounded-sm flex items-center gap-1.5 ${phaseBadge.cls}`}
          >
            {state.phase === 'complete' ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : state.phase === 'error' ? (
              <AlertTriangle className="w-3 h-3" />
            ) : (
              <Cpu className="w-3 h-3 animate-spin" />
            )}
            {phaseBadge.text}
          </span>
          <span className="text-xs font-mono text-parchment font-semibold tabular-nums">
            {state.progressPct}%
          </span>
          <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
            • {state.filesProcessed}/{state.totalFiles || 1} Files •{' '}
            {state.branchesGrown} Branches • {state.tasksDiscovered} Task
            Butterflies • {state.entitiesDiscovered} Entities
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReplay}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-void border border-gold/35 hover:border-gold text-gold text-[10px] font-mono uppercase tracking-wider rounded-sm cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Replay Growth
          </button>
          <button
            type="button"
            onClick={onDismiss}
            title="Minimize live loom"
            aria-label="Minimize live corpus visualization"
            className="p-1 text-slate-400 hover:text-white rounded-sm hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main HiDPI Canvas Stage */}
      <div className="relative w-full h-[270px] sm:h-[340px]">
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
        />

        {/* Top-Right Legend Pills */}
        <div className="absolute top-2.5 right-3 flex flex-wrap items-center gap-1.5 pointer-events-none">
          <span className="px-2 py-0.5 rounded-sm bg-black/70 border border-emerald-400/40 text-emerald-300 text-[9px] font-mono uppercase">
            ● Task Butterfly
          </span>
          <span className="px-2 py-0.5 rounded-sm bg-black/70 border border-sky-400/40 text-sky-300 text-[9px] font-mono uppercase">
            ● Branch Limb
          </span>
          <span className="px-2 py-0.5 rounded-sm bg-black/70 border border-amber-400/40 text-amber-200 text-[9px] font-mono uppercase">
            ● Entity Blossom
          </span>
        </div>
      </div>

      {/* Bottom Real-Time Progress Rail & Milestone Tracker */}
      <div className="px-4 py-2.5 bg-charcoal/80 border-t border-white/10 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center gap-2 text-gold">
            {state.phase === 'complete' ? (
              <Sprout className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 animate-pulse shrink-0" />
            )}
            <span className="truncate">
              {state.errorMessage || state.statusText}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider">
            {[
              { id: 'ingesting', label: '1. Parse' },
              { id: 'indexing', label: '2. Index' },
              { id: 'synthesizing', label: '3. Butterflies' },
              { id: 'complete', label: '4. Tree Grown' },
            ].map((m) => (
              <span
                key={m.id}
                className={`px-2 py-0.5 rounded-sm border ${
                  state.phase === m.id ||
                  (state.phase === 'transmuting' && m.id === 'synthesizing')
                    ? 'bg-gold/20 border-gold text-gold'
                    : 'bg-void/60 border-white/10 text-slate-400'
                }`}
              >
                {m.label}
              </span>
            ))}
          </div>
        </div>

        <div className="w-full h-1.5 bg-void rounded-full overflow-hidden border border-white/10">
          <div
            className="h-full bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400 transition-all duration-300"
            style={{ width: `${Math.max(4, state.progressPct)}%` }}
          />
        </div>
      </div>
    </section>
  );
};
