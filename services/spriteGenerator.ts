import type { BrainEntity } from '../types';
import { generateOrEditImage } from './geminiService';

const spriteCache = new Map<string, string>();

const hashText = (str: string): number => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
};

const PALETTES: Record<
  string,
  { primary: string; secondary: string; glow: string; core: string }
> = {
  Framework: {
    primary: '#d4af37',
    secondary: '#fde68a',
    glow: 'rgba(212, 175, 55, 0.42)',
    core: '#fffbeb',
  },
  Product: {
    primary: '#38bdf8',
    secondary: '#bae6fd',
    glow: 'rgba(56, 189, 248, 0.42)',
    core: '#f0f9ff',
  },
  Build: {
    primary: '#34d399',
    secondary: '#a7f3d0',
    glow: 'rgba(52, 211, 153, 0.42)',
    core: '#ecfdf5',
  },
  Plan: {
    primary: '#a78bfa',
    secondary: '#ddd6fe',
    glow: 'rgba(167, 139, 250, 0.42)',
    core: '#f5f3ff',
  },
  Goal: {
    primary: '#fbbf24',
    secondary: '#fef08a',
    glow: 'rgba(251, 191, 36, 0.45)',
    core: '#fefce8',
  },
  Theory: {
    primary: '#e879f9',
    secondary: '#f5d0fe',
    glow: 'rgba(232, 121, 249, 0.42)',
    core: '#fdf4ff',
  },
  Tool: {
    primary: '#fb923c',
    secondary: '#fed7aa',
    glow: 'rgba(251, 146, 60, 0.42)',
    core: '#fff7ed',
  },
  Insight: {
    primary: '#2dd4bf',
    secondary: '#99f6e4',
    glow: 'rgba(45, 212, 191, 0.42)',
    core: '#f0fdfa',
  },
  'Business Idea': {
    primary: '#4ade80',
    secondary: '#bbf7d0',
    glow: 'rgba(74, 222, 128, 0.42)',
    core: '#f0fdf4',
  },
};

export type ArchetypeMotif =
  | 'synaptic-core'
  | 'turbine-engine'
  | 'constellation-lattice'
  | 'harmonic-polyhedron'
  | 'celestial-compass'
  | 'crystalline-lens';

export const detectMotifFromDescription = (entity: BrainEntity): ArchetypeMotif => {
  const text = `${entity.name} ${entity.summary} ${entity.visualMotif || ''} ${(
    entity.invariants || []
  )
    .map((i) => i.name)
    .join(' ')}`.toLowerCase();

  if (/(brain|neural|memory|mind|cognitive|agent|llm|ai|thought|knowledge)/.test(text)) {
    return 'synaptic-core';
  }
  if (/(build|engine|server|code|api|pipeline|compile|system|architecture|tool)/.test(text)) {
    return 'turbine-engine';
  }
  if (/(graph|network|connect|cloud|drive|sync|cluster|mesh|web)/.test(text)) {
    return 'constellation-lattice';
  }
  if (/(theory|invariant|law|principle|math|physics|quantum|geometry|logic)/.test(text)) {
    return 'harmonic-polyhedron';
  }
  if (/(plan|goal|timeline|roadmap|strategy|future|milestone|launch|business)/.test(text)) {
    return 'celestial-compass';
  }
  return 'crystalline-lens';
};

/**
 * Generates a high-DPI transparent-background .PNG data URL ("data:image/png;base64,...")
 * directly from the entity's description, components, and invariants.
 */
export const renderDescriptionToTransparentPng = (entity: BrainEntity): string => {
  if (entity.spritePngUrl && entity.spritePngUrl.startsWith('data:image/png')) {
    return entity.spritePngUrl;
  }

  const cacheKey = `${entity.id}-${entity.name}-${entity.type}-${entity.status}-${entity.summary.slice(0, 60)}-${entity.components?.length || 0}-${entity.invariants?.length || 0}-${entity.visualMotif || ''}`;
  const existing = spriteCache.get(cacheKey);
  if (existing) return existing;

  const size = 240;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return '';

  // Ensure 100% clear/transparent background
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const seed = hashText(`${entity.name}:${entity.summary}`);
  const palette = PALETTES[entity.type] || PALETTES.Framework;
  const motif = detectMotifFromDescription(entity);

  // Soft outer radial aura on transparent background
  const aura = ctx.createRadialGradient(cx, cy, 10, cx, cy, 108);
  aura.addColorStop(0, palette.glow);
  aura.addColorStop(0.55, palette.glow.replace('0.42', '0.14'));
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.fill();

  // Outer engraved astrolabe ticks (reflecting status & precision)
  ctx.save();
  ctx.translate(cx, cy);
  const tickCount = 24 + (seed % 12);
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 1.25;
  for (let i = 0; i < tickCount; i++) {
    const angle = (i * Math.PI * 2) / tickCount;
    const innerR = i % 3 === 0 ? 84 : 89;
    const outerR = 94;
    ctx.globalAlpha = i % 3 === 0 ? 0.75 : 0.35;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * innerR, Math.sin(angle) * innerR);
    ctx.lineTo(Math.cos(angle) * outerR, Math.sin(angle) * outerR);
    ctx.stroke();
  }
  ctx.restore();

  // Invariant Rings (1 ring per invariant, min 1, max 4)
  const invCount = Math.min(4, Math.max(1, entity.invariants?.length || 1));
  for (let r = 0; r < invCount; r++) {
    const radius = 76 - r * 11;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(((seed % 360) * Math.PI) / 180 + r * 0.5);
    ctx.strokeStyle = r % 2 === 0 ? palette.primary : palette.secondary;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.65 - r * 0.1;
    if (entity.status === 'idea') {
      ctx.setLineDash([6, 4]);
    } else if (entity.status === 'paused') {
      ctx.setLineDash([3, 6]);
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, radius, radius * (0.68 + (r % 2) * 0.2), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Motif-Specific Central Artifact Drawn from Description Semantics
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = palette.secondary;
  ctx.fillStyle = palette.primary;

  if (motif === 'synaptic-core') {
    // Multi-lobed neural filaments + glowing synaptic nodes
    const branches = 7 + (seed % 5);
    for (let i = 0; i < branches; i++) {
      const a = (i * Math.PI * 2) / branches;
      const r = 42 + ((seed >> i) % 16);
      const bx = Math.cos(a) * r;
      const by = Math.sin(a) * r;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(
        Math.cos(a + 0.35) * (r * 0.55),
        Math.sin(a + 0.35) * (r * 0.55),
        bx,
        by
      );
      ctx.stroke();

      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (motif === 'turbine-engine') {
    // Precision mechanical gear / reactor blades
    const teeth = 10 + (seed % 6);
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i * Math.PI) / teeth;
      const r = i % 2 === 0 ? 48 : 36;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 0.22;
    ctx.fill();
  } else if (motif === 'constellation-lattice') {
    // Interconnected geodesic node web
    const pts: { x: number; y: number }[] = [];
    const nodeCount = 8;
    for (let i = 0; i < nodeCount; i++) {
      const a = (i * Math.PI * 2) / nodeCount + (seed % 5) * 0.1;
      const r = i % 2 === 0 ? 48 : 28;
      pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        if ((i + j) % 2 === 0 || j === i + 1) {
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 0.95;
    pts.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (motif === 'harmonic-polyhedron') {
    // Sacred nested dual polygons
    const sides = 6;
    for (let layer = 0; layer < 2; layer++) {
      ctx.save();
      ctx.rotate((layer * Math.PI) / sides);
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (i * Math.PI * 2) / sides;
        const r = 46 - layer * 10;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 0.16;
      ctx.fill();
      ctx.restore();
    }
  } else if (motif === 'celestial-compass') {
    // 8-point Da Vinci compass star
    const points = 8;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i * Math.PI) / points - Math.PI / 2;
      const r = i % 2 === 0 ? (i % 4 === 0 ? 54 : 40) : 15;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.globalAlpha = 0.3;
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else {
    // Crystalline isometric prism lens
    ctx.beginPath();
    ctx.moveTo(0, -50);
    ctx.lineTo(42, -16);
    ctx.lineTo(32, 42);
    ctx.lineTo(0, 52);
    ctx.lineTo(-32, 42);
    ctx.lineTo(-42, -16);
    ctx.closePath();
    ctx.globalAlpha = 0.25;
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Internal facet lines
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, -50);
    ctx.lineTo(0, 52);
    ctx.moveTo(-42, -16);
    ctx.lineTo(42, -16);
    ctx.moveTo(-32, 42);
    ctx.lineTo(32, 42);
    ctx.stroke();
  }

  // Luminous Central Core Jewel
  const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
  coreGrad.addColorStop(0, palette.core);
  coreGrad.addColorStop(0.45, palette.primary);
  coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Orbital Component Satellites (1 satellite per component, up to 8)
  const compCount = Math.min(8, entity.components?.length || 0);
  for (let c = 0; c < compCount; c++) {
    const angle = (c * Math.PI * 2) / compCount - Math.PI / 4;
    const orbitR = 82;
    const sx = cx + Math.cos(angle) * orbitR;
    const sy = cy + Math.sin(angle) * orbitR;

    ctx.save();
    ctx.fillStyle = palette.core;
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const pngDataUrl = canvas.toDataURL('image/png');
  spriteCache.set(cacheKey, pngDataUrl);
  return pngDataUrl;
};

/**
 * Strips solid/dark studio background pixels from an AI-generated image
 * and returns a genuine transparent-background .PNG data URL.
 */
export const removeBackgroundToTransparentPng = (
  imageDataUrl: string
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) {
        resolve(imageDataUrl);
        return;
      }
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);

      const imgData = ctx.getImageData(0, 0, size, size);
      const data = imgData.data;

      // Sample corner pixels to detect background color
      const bgR = data[0];
      const bgG = data[1];
      const bgB = data[2];

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        const distToCorner = Math.sqrt(
          (r - bgR) * (r - bgR) +
            (g - bgG) * (g - bgG) +
            (b - bgB) * (b - bgB)
        );
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;

        // Key out near-background or near-black studio backdrop with smooth feathering
        if (distToCorner < 36 || luma < 20) {
          data[i + 3] = 0;
        } else if (distToCorner < 62 || luma < 38) {
          const factor = Math.min(
            1,
            Math.max((distToCorner - 36) / 26, (luma - 20) / 18)
          );
          data[i + 3] = Math.round(255 * factor);
        }
      }

      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = (err) => reject(err);
    img.src = imageDataUrl;
  });
};

/**
 * Uses Gemini (gemini-nano-banana-2.1) to generate a custom visual representation
 * from the entity's description, then converts it into a transparent-background .PNG.
 */
export const generateAITransparentPngForEntity = async (
  entity: BrainEntity
): Promise<string> => {
  const prompt = `A single centered 3D isometric artifact icon representing "${entity.name}" (${entity.type}): ${entity.summary.slice(
    0,
    220
  )}. Style: ornate Da Vinci gold, obsidian, and glowing cyan/amber holographic mechanism, isolated in the center on a pure solid pitch-black #000000 background, no text, no borders, crisp edges.`;

  const result = await generateOrEditImage({
    prompt,
    aspectRatio: '1:1',
    imageSize: '1K',
  });

  const transparentPng = await removeBackgroundToTransparentPng(result.imageUrl);
  return transparentPng;
};
