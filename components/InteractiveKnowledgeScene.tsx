import React, { useState, useEffect, useRef, useMemo } from 'react';
import type {
  Archive,
  BrainEntity,
  EntityStatus,
  EntityType,
} from '../types';
import {
  ENTITY_STATUSES,
  ENTITY_TYPES,
} from '../services/secondBrainService';
import {
  renderDescriptionToTransparentPng,
  generateAITransparentPngForEntity,
  detectMotifFromDescription,
} from '../services/spriteGenerator';
import {
  buildAISceneInteractions,
  AISceneBuildResult,
} from '../services/geminiService';
import {
  RocketIcon,
  FileTextIcon,
  DownloadIcon,
} from './Icons';

interface InteractiveKnowledgeSceneProps {
  archive: Archive;
  selectedType: string;
  selectedStatus: EntityStatus | 'all';
  onSelectType: (type: string) => void;
  onSelectStatus: (status: EntityStatus | 'all') => void;
  onInspectEntity: (entity: BrainEntity) => void;
  onUpdateEntity: (entity: BrainEntity) => void;
  onUpdateArchive?: (archive: Archive) => void;
  onOpenFullDoc?: (fileName: string) => void;
}

interface SimNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

interface ActiveInteractionBeam {
  id: string;
  sourceId: string;
  targetId: string;
  label: string;
  insight: string;
  relationType: string;
}

export const InteractiveKnowledgeScene: React.FC<InteractiveKnowledgeSceneProps> = ({
  archive,
  selectedType,
  selectedStatus,
  onSelectType,
  onSelectStatus,
  onInspectEntity,
  onUpdateEntity,
  onUpdateArchive,
  onOpenFullDoc,
}) => {
  const entities = archive.entities || [];
  const connections = archive.connections || [];

  const [sceneFormation, setSceneFormation] = useState<
    'ecosystem' | 'archetypes' | 'lifecycle'
  >('ecosystem');
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [pinnedEntityId, setPinnedEntityId] = useState<string | null>(
    entities[0]?.id || null
  );
  const [hoveredBeamId, setHoveredBeamId] = useState<string | null>(null);
  const [hoveredZoneInfo, setHoveredZoneInfo] = useState<{
    title: string;
    subtitle: string;
    description: string;
    matchingEntities: BrainEntity[];
  } | null>(null);

  const [aiSceneData, setAiSceneData] = useState<AISceneBuildResult | null>(null);
  const [isBuildingAIScene, setIsBuildingAIScene] = useState(false);
  const [renderingPngEntityId, setRenderingPngEntityId] = useState<string | null>(
    null
  );
  const [isBatchRenderingPngs, setIsBatchRenderingPngs] = useState(false);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const nodesRef = useRef<Map<string, SimNode>>(new Map());
  const [, setTick] = useState(0);

  const allEntityTypes = useMemo(() => {
    return Array.from(
      new Set([...ENTITY_TYPES, ...(archive.appConfig?.customEntityTypes || [])])
    );
  }, [archive.appConfig?.customEntityTypes]);

  const visibleEntities = useMemo(() => {
    return entities.filter((e) => {
      if (selectedType !== 'all' && e.type !== selectedType) return false;
      if (selectedStatus !== 'all' && e.status !== selectedStatus) return false;
      return true;
    });
  }, [entities, selectedType, selectedStatus]);

  // Precompute transparent .PNG data URLs from each entity's description
  const entityPngMap = useMemo(() => {
    const map = new Map<string, string>();
    entities.forEach((ent) => {
      map.set(ent.id, renderDescriptionToTransparentPng(ent));
    });
    return map;
  }, [entities]);

  // Combine structural connections + AI-choreographed interactions
  const interactionBeams = useMemo<ActiveInteractionBeam[]>(() => {
    const beams: ActiveInteractionBeam[] = [];
    const visibleIds = new Set(visibleEntities.map((e) => e.id));

    if (aiSceneData?.interactions && aiSceneData.interactions.length > 0) {
      aiSceneData.interactions.forEach((inter) => {
        if (visibleIds.has(inter.sourceId) && visibleIds.has(inter.targetId)) {
          beams.push({
            id: inter.id,
            sourceId: inter.sourceId,
            targetId: inter.targetId,
            label: inter.interactionLabel,
            insight: inter.informationalInsight,
            relationType: 'AI Interaction',
          });
        }
      });
    }

    connections.forEach((conn) => {
      if (!visibleIds.has(conn.sourceId) || !visibleIds.has(conn.targetId)) return;
      const alreadyCovered = beams.some(
        (b) =>
          (b.sourceId === conn.sourceId && b.targetId === conn.targetId) ||
          (b.sourceId === conn.targetId && b.targetId === conn.sourceId)
      );
      if (!alreadyCovered) {
        const sEnt = entities.find((e) => e.id === conn.sourceId);
        const tEnt = entities.find((e) => e.id === conn.targetId);
        beams.push({
          id: conn.id,
          sourceId: conn.sourceId,
          targetId: conn.targetId,
          label: conn.sharedInvariant
            ? `Shares Invariant: ${conn.sharedInvariant}`
            : conn.relationType,
          insight:
            conn.description ||
            `${sEnt?.name || 'Source'} ${conn.relationType} ${
              tEnt?.name || 'Target'
            }. Together they link ${
              (sEnt?.components?.length || 0) + (tEnt?.components?.length || 0)
            } components and ${
              (sEnt?.invariants?.length || 0) + (tEnt?.invariants?.length || 0)
            } conserved invariants.`,
          relationType: conn.relationType,
        });
      }
    });

    return beams;
  }, [visibleEntities, connections, aiSceneData, entities]);

  // Initialize & run 2D interactive physics / choreography in percentage coordinates (8..92)
  useEffect(() => {
    const map = nodesRef.current;
    const count = Math.max(visibleEntities.length, 1);

    visibleEntities.forEach((ent, idx) => {
      if (!map.has(ent.id)) {
        const angle = (idx / count) * Math.PI * 2;
        const radiusX = count === 1 ? 0 : 28 + (idx % 2) * 10;
        const radiusY = count === 1 ? 0 : 24 + (idx % 2) * 8;
        map.set(ent.id, {
          id: ent.id,
          x: 50 + Math.cos(angle) * radiusX,
          y: 50 + Math.sin(angle) * radiusY,
          vx: 0,
          vy: 0,
          phase: idx * 1.15,
        });
      }
    });

    let animId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const list = visibleEntities
        .map((e) => ({ entity: e, node: map.get(e.id)! }))
        .filter((x) => Boolean(x.node));

      for (let i = 0; i < list.length; i++) {
        const { entity, node } = list[i];
        if (draggingNodeId === entity.id) continue;

        node.phase += dt * 1.4;

        let targetX = 50;
        let targetY = 50;

        if (sceneFormation === 'archetypes') {
          const typeIdx = Math.max(0, allEntityTypes.indexOf(entity.type));
          const cols = 3;
          const col = typeIdx % cols;
          const row = Math.floor(typeIdx / cols);
          const totalRows = Math.max(1, Math.ceil(allEntityTypes.length / cols));
          targetX = 20 + col * 30 + Math.cos(node.phase + i) * 5;
          targetY =
            22 +
            (row / Math.max(1, totalRows - 1)) * 56 +
            Math.sin(node.phase + i) * 5;
        } else if (sceneFormation === 'lifecycle') {
          const statusIdx = Math.max(0, ENTITY_STATUSES.indexOf(entity.status));
          targetX = 16 + statusIdx * 22.5 + Math.cos(node.phase + i) * 4.5;
          targetY = 50 + ((i % 3) - 1) * 18 + Math.sin(node.phase + i) * 5;
        } else {
          // Ecosystem force-directed interaction choreography
          const angle = (i / Math.max(1, list.length)) * Math.PI * 2 + node.phase * 0.12;
          const ringR = list.length <= 1 ? 0 : i === 0 ? 10 : 28 + (i % 2) * 9;
          targetX = 50 + Math.cos(angle) * ringR;
          targetY = 50 + Math.sin(angle) * (ringR * 0.82);
        }

        // Gentle spring toward target formation
        let fx = (targetX - node.x) * 1.8;
        let fy = (targetY - node.y) * 1.8;

        // Mutual repulsion so .png representations never overlap
        for (let j = 0; j < list.length; j++) {
          if (i === j) continue;
          const other = list[j].node;
          const dx = node.x - other.x;
          const dy = node.y - other.y;
          const distSq = dx * dx + dy * dy + 0.1;
          const minDist = 15;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const push = ((minDist - dist) / minDist) * 28;
            fx += (dx / dist) * push;
            fy += (dy / dist) * push;
          }
        }

        // Connected entities gently attract when in ecosystem mode
        if (sceneFormation === 'ecosystem') {
          interactionBeams.forEach((beam) => {
            if (beam.sourceId === entity.id || beam.targetId === entity.id) {
              const partnerId =
                beam.sourceId === entity.id ? beam.targetId : beam.sourceId;
              const partner = map.get(partnerId);
              if (partner) {
                const dx = partner.x - node.x;
                const dy = partner.y - node.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist > 24) {
                  fx += dx * 0.35;
                  fy += dy * 0.35;
                }
              }
            }
          });
        }

        node.vx = (node.vx + fx * dt) * 0.85;
        node.vy = (node.vy + fy * dt) * 0.85;
        node.x = Math.max(9, Math.min(91, node.x + node.vx * dt * 12));
        node.y = Math.max(14, Math.min(86, node.y + node.vy * dt * 12));
      }

      setTick((t) => (t + 1) % 1000000);
      animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [
    visibleEntities,
    sceneFormation,
    allEntityTypes,
    interactionBeams,
    draggingNodeId,
  ]);

  // Pointer drag handling on the interactive stage
  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingNodeId || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = Math.max(
      8,
      Math.min(92, ((e.clientX - rect.left) / rect.width) * 100)
    );
    const yPct = Math.max(
      12,
      Math.min(88, ((e.clientY - rect.top) / rect.height) * 100)
    );
    const node = nodesRef.current.get(draggingNodeId);
    if (node) {
      node.x = xPct;
      node.y = yPct;
      node.vx = 0;
      node.vy = 0;
    }
  };

  const handleBuildAIScene = async () => {
    if (entities.length === 0) return;
    setIsBuildingAIScene(true);
    try {
      const result = await buildAISceneInteractions(archive);
      setAiSceneData(result);

      if (result.entityMotifs && result.entityMotifs.length > 0 && onUpdateArchive) {
        const motifMap = new Map(
          result.entityMotifs.map((m) => [m.entityId, m.visualMotif])
        );
        const updatedEntities = entities.map((ent) =>
          motifMap.has(ent.id)
            ? { ...ent, visualMotif: motifMap.get(ent.id) }
            : ent
        );
        onUpdateArchive({
          ...archive,
          entities: updatedEntities,
        });
      }
    } catch (err) {
      console.warn('AI Scene choreography error:', err);
    } finally {
      setIsBuildingAIScene(false);
    }
  };

  const handleRenderSingleAIPng = async (entity: BrainEntity) => {
    setRenderingPngEntityId(entity.id);
    try {
      const pngDataUrl = await generateAITransparentPngForEntity(entity);
      onUpdateEntity({
        ...entity,
        spritePngUrl: pngDataUrl,
      });
    } catch (err) {
      console.warn('Failed to generate AI transparent PNG for entity:', err);
    } finally {
      setRenderingPngEntityId(null);
    }
  };

  const handleBatchRenderAIPngs = async () => {
    if (visibleEntities.length === 0) return;
    setIsBatchRenderingPngs(true);
    try {
      const targets = visibleEntities.slice(0, 4);
      const updatedMap = new Map<string, string>();
      for (const ent of targets) {
        setRenderingPngEntityId(ent.id);
        try {
          const png = await generateAITransparentPngForEntity(ent);
          updatedMap.set(ent.id, png);
        } catch (innerErr) {
          console.warn('Skipped entity PNG generation:', innerErr);
        }
      }
      if (updatedMap.size > 0 && onUpdateArchive) {
        const nextEntities = entities.map((ent) =>
          updatedMap.has(ent.id)
            ? { ...ent, spritePngUrl: updatedMap.get(ent.id) }
            : ent
        );
        onUpdateArchive({
          ...archive,
          entities: nextEntities,
        });
      }
    } finally {
      setRenderingPngEntityId(null);
      setIsBatchRenderingPngs(false);
    }
  };

  const activeEntity = useMemo(() => {
    const id = hoveredEntityId || pinnedEntityId;
    if (!id) return visibleEntities[0] || null;
    return entities.find((e) => e.id === id) || visibleEntities[0] || null;
  }, [hoveredEntityId, pinnedEntityId, entities, visibleEntities]);

  const activeBeam = useMemo(() => {
    if (!hoveredBeamId) return null;
    return interactionBeams.find((b) => b.id === hoveredBeamId) || null;
  }, [hoveredBeamId, interactionBeams]);

  const activeEntityBeams = useMemo(() => {
    if (!activeEntity) return [];
    return interactionBeams.filter(
      (b) => b.sourceId === activeEntity.id || b.targetId === activeEntity.id
    );
  }, [activeEntity, interactionBeams]);

  const downloadEntityPng = (entity: BrainEntity) => {
    const pngUrl = entityPngMap.get(entity.id);
    if (!pngUrl) return;
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${entity.name.replace(/[^a-z0-9]/gi, '_')}_transparent.png`;
    a.click();
  };

  return (
    <div className="w-full bg-void border border-gold/25 rounded-sm overflow-hidden shadow-2xl">
      {/* Top Scene Command Header */}
      <div className="p-4 sm:px-6 border-b border-white/10 bg-white/[0.015] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.25em] text-gold">
            <span>Interactive .PNG Knowledge Ecosystem</span>
            <span aria-hidden="true">•</span>
            <span className="text-slate-400">
              {aiSceneData?.sceneTitle ||
                'Hover or Click Any .PNG Artifact or Interaction Beam for Informational Blueprint'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {aiSceneData?.sceneAtmosphere ||
              'Each entity is rendered as a transparent-background .PNG synthesized from its description, components, and conserved invariants.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scene Formation Modes */}
          {(
            [
              { id: 'ecosystem', label: 'Living Interaction Scene' },
              { id: 'archetypes', label: 'Archetype Sanctums' },
              { id: 'lifecycle', label: 'Lifecycle Forge' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              onClick={() => {
                setSceneFormation(mode.id);
                setHoveredZoneInfo(null);
              }}
              className={`px-3 py-1.5 rounded-sm text-[11px] font-mono uppercase tracking-wider border transition-colors cursor-pointer ${
                sceneFormation === mode.id
                  ? 'bg-gold/20 border-gold text-gold'
                  : 'bg-void border-white/10 text-slate-400 hover:text-parchment hover:border-white/25'
              }`}
            >
              {mode.label}
            </button>
          ))}

          <button
            onClick={handleBuildAIScene}
            disabled={isBuildingAIScene || entities.length === 0}
            className="px-3 py-1.5 rounded-sm text-[11px] font-mono uppercase tracking-wider bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-500/40 text-emerald-300 flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            title="Let Gemini analyze entity descriptions and choreograph custom scene interactions"
          >
            <RocketIcon
              className={`w-3.5 h-3.5 ${isBuildingAIScene ? 'animate-spin' : ''}`}
            />
            {isBuildingAIScene ? 'Choreographing...' : 'AI Choreograph Scene'}
          </button>

          <button
            onClick={handleBatchRenderAIPngs}
            disabled={isBatchRenderingPngs || visibleEntities.length === 0}
            className="px-3 py-1.5 rounded-sm text-[11px] font-mono uppercase tracking-wider bg-sky-950/40 hover:bg-sky-900/50 border border-sky-500/40 text-sky-300 flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            title="Use gemini-nano-banana-2.1 to render bespoke AI .PNGs with transparent backgrounds from descriptions"
          >
            {isBatchRenderingPngs
              ? 'Rendering Transparent .PNGs...'
              : 'AI Render Transparent .PNGs'}
          </button>
        </div>
      </div>

      {/* Visual Archetype & Lifecycle Filter Strip (Replaces Plain Count Boxes with Interactive Visual Totems) */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-white/10 bg-[#070911] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => onSelectType('all')}
            onMouseEnter={() =>
              setHoveredZoneInfo({
                title: 'All Knowledge Archetypes',
                subtitle: 'Unified A.D.A.M.S BRAIN Field',
                description:
                  'Showing all frameworks, products, builds, plans, goals, theories, tools, insights, and business ideas interacting together.',
                matchingEntities: entities,
              })
            }
            onMouseLeave={() => setHoveredZoneInfo(null)}
            className={`px-2.5 py-1 rounded-sm text-[10px] font-mono uppercase tracking-wider border transition-colors cursor-pointer ${
              selectedType === 'all'
                ? 'bg-gold/20 border-gold text-gold'
                : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            All Archetypes
          </button>
          {allEntityTypes.map((type) => {
            const matching = entities.filter((e) => e.type === type);
            if (matching.length === 0 && selectedType !== type) return null;
            const samplePng = matching[0]
              ? entityPngMap.get(matching[0].id)
              : undefined;
            const isActive = selectedType === type;
            return (
              <button
                key={type}
                onClick={() => onSelectType(isActive ? 'all' : type)}
                onMouseEnter={() =>
                  setHoveredZoneInfo({
                    title: `${type} Sanctum`,
                    subtitle: matching.map((m) => m.name).join(' · ') || 'No active items',
                    description:
                      matching
                        .slice(0, 3)
                        .map((m) => `${m.name}: ${m.summary.slice(0, 120)}`)
                        .join(' | ') || `Filter scene to ${type} representations.`,
                    matchingEntities: matching,
                  })
                }
                onMouseLeave={() => setHoveredZoneInfo(null)}
                className={`px-2.5 py-1 rounded-sm text-[10px] font-mono uppercase tracking-wider border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-gold/20 border-gold text-parchment'
                    : 'bg-void border-white/10 text-slate-300 hover:border-gold/40'
                }`}
              >
                {samplePng && (
                  <img
                    src={samplePng}
                    alt={type}
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 object-contain"
                  />
                )}
                <span>{type}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ENTITY_STATUSES.map((st) => {
            const matching = entities.filter((e) => e.status === st);
            const isActive = selectedStatus === st;
            return (
              <button
                key={st}
                onClick={() => onSelectStatus(isActive ? 'all' : st)}
                onMouseEnter={() =>
                  setHoveredZoneInfo({
                    title: `Lifecycle Stage: ${st.toUpperCase()}`,
                    subtitle: matching.map((m) => m.name).join(' · ') || 'Empty stage',
                    description:
                      matching
                        .slice(0, 3)
                        .map((m) => `${m.name} (${m.type}): ${m.summary.slice(0, 110)}`)
                        .join(' | ') || `Entities currently in the "${st}" stage.`,
                    matchingEntities: matching,
                  })
                }
                onMouseLeave={() => setHoveredZoneInfo(null)}
                className={`px-2.5 py-1 rounded-sm text-[10px] font-mono uppercase tracking-wider border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-gold/20 border-gold text-gold'
                    : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
                }`}
              >
                {st}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Interactive .PNG Scene Stage (7 cols) + Hover/Click Informational Blueprint Panel (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
        {/* Interactive Scene Canvas */}
        <div
          ref={stageRef}
          onPointerMove={handleStagePointerMove}
          onPointerUp={() => setDraggingNodeId(null)}
          onPointerLeave={() => setDraggingNodeId(null)}
          className="lg:col-span-7 relative min-h-[480px] bg-[#05070e] overflow-hidden select-none border-b lg:border-b-0 lg:border-r border-white/10"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 50%, rgba(212, 175, 55, 0.07) 0%, transparent 70%), linear-gradient(to right, rgba(212, 175, 55, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(212, 175, 55, 0.04) 1px, transparent 1px)',
            backgroundSize: '100% 100%, 36px 36px, 36px 36px',
          }}
        >
          {/* Background Sanctum / Lifecycle Ambient Zones when in Archetypes or Lifecycle formation */}
          {sceneFormation === 'lifecycle' && (
            <div className="absolute inset-0 grid grid-cols-4 pointer-events-none">
              {ENTITY_STATUSES.map((st) => (
                <div
                  key={st}
                  className="border-r border-white/5 flex flex-col items-center justify-between py-4 px-2"
                >
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-gold/50">
                    {st}
                  </span>
                  <span className="text-[9px] font-mono text-slate-600 uppercase">
                    Lifecycle Zone
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* SVG Layer for Interactive Beams & Travelling Knowledge Packets */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="beamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#d4af37" stopOpacity="0.65" />
                <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#d4af37" stopOpacity="0.65" />
              </linearGradient>
            </defs>

            {interactionBeams.map((beam, idx) => {
              const sNode = nodesRef.current.get(beam.sourceId);
              const tNode = nodesRef.current.get(beam.targetId);
              if (!sNode || !tNode) return null;

              const isHighlighted =
                hoveredBeamId === beam.id ||
                activeEntity?.id === beam.sourceId ||
                activeEntity?.id === beam.targetId;

              const midX = (sNode.x + tNode.x) / 2;
              const midY = (sNode.y + tNode.y) / 2 - 4;
              const pathD = `M ${sNode.x} ${sNode.y} Q ${midX} ${midY} ${tNode.x} ${tNode.y}`;

              // Animated packet position along quadratic curve
              const t = ((performance.now() * 0.00045 + idx * 0.23) % 1);
              const invT = 1 - t;
              const pktX =
                invT * invT * sNode.x +
                2 * invT * t * midX +
                t * t * tNode.x;
              const pktY =
                invT * invT * sNode.y +
                2 * invT * t * midY +
                t * t * tNode.y;

              return (
                <g key={beam.id}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={isHighlighted ? '#d4af37' : 'url(#beamGrad)'}
                    strokeWidth={isHighlighted ? 0.65 : 0.3}
                    strokeDasharray={isHighlighted ? 'none' : '1.2 0.8'}
                    opacity={isHighlighted ? 0.95 : 0.45}
                  />
                  <circle
                    cx={pktX}
                    cy={pktY}
                    r={isHighlighted ? 0.9 : 0.55}
                    fill={isHighlighted ? '#fde68a' : '#38bdf8'}
                  />
                </g>
              );
            })}
          </svg>

          {/* Interactive Midpoint Badges on Beams (Hover or Click to Inspect Interaction) */}
          {interactionBeams.map((beam) => {
            const sNode = nodesRef.current.get(beam.sourceId);
            const tNode = nodesRef.current.get(beam.targetId);
            if (!sNode || !tNode) return null;
            const midX = (sNode.x + tNode.x) / 2;
            const midY = (sNode.y + tNode.y) / 2 - 2;
            const isHighlighted =
              hoveredBeamId === beam.id ||
              activeEntity?.id === beam.sourceId ||
              activeEntity?.id === beam.targetId;

            return (
              <button
                key={`badge-${beam.id}`}
                type="button"
                onMouseEnter={() => setHoveredBeamId(beam.id)}
                onMouseLeave={() => setHoveredBeamId(null)}
                onClick={() => setHoveredBeamId(beam.id)}
                style={{ left: `${midX}%`, top: `${midY}%` }}
                className={`-translate-x-1/2 -translate-y-1/2 absolute z-10 px-2 py-0.5 rounded-sm font-mono text-[9px] uppercase tracking-wider border transition-all cursor-pointer ${
                  isHighlighted
                    ? 'bg-void/95 border-gold text-gold scale-105 shadow-lg'
                    : 'bg-void/80 border-white/10 text-slate-400 opacity-75 hover:opacity-100'
                }`}
              >
                {beam.label}
              </button>
            );
          })}

          {/* Transparent .PNG Entity Representations */}
          {visibleEntities.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
              <p className="text-xs font-mono text-slate-400">
                No entities in this filter view. Select "All Archetypes" or ingest files to populate the interactive scene.
              </p>
            </div>
          ) : (
            visibleEntities.map((entity) => {
              const node = nodesRef.current.get(entity.id) || {
                x: 50,
                y: 50,
                phase: 0,
              };
              const pngUrl = entityPngMap.get(entity.id) || '';
              const isSelected = activeEntity?.id === entity.id;
              const isRenderingThis = renderingPngEntityId === entity.id;
              const bobOffset = Math.sin(node.phase) * 3;

              return (
                <div
                  key={entity.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDraggingNodeId(entity.id);
                    setPinnedEntityId(entity.id);
                  }}
                  onMouseEnter={() => {
                    setHoveredEntityId(entity.id);
                    setHoveredBeamId(null);
                    setHoveredZoneInfo(null);
                  }}
                  onMouseLeave={() => setHoveredEntityId(null)}
                  onClick={() => setPinnedEntityId(entity.id)}
                  onDoubleClick={() => onInspectEntity(entity)}
                  style={{
                    left: `${node.x}%`,
                    top: `calc(${node.y}% + ${bobOffset}px)`,
                  }}
                  className={`-translate-x-1/2 -translate-y-1/2 absolute z-20 flex flex-col items-center group cursor-grab active:cursor-grabbing transition-transform ${
                    isSelected ? 'scale-110 z-30' : 'hover:scale-105'
                  }`}
                >
                  {/* Transparent-Background .PNG Image */}
                  <div className="relative w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center">
                    {isSelected && (
                      <div className="absolute inset-1 rounded-full border border-gold/60 animate-ping opacity-25 pointer-events-none" />
                    )}
                    <img
                      src={pngUrl}
                      alt={entity.name}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
                    />
                    {isRenderingThis && (
                      <div className="absolute inset-0 bg-void/70 rounded-full flex items-center justify-center text-[9px] font-mono text-gold uppercase">
                        AI .PNG...
                      </div>
                    )}
                  </div>

                  {/* Floating Title & Motif Tag */}
                  <div
                    className={`mt-1 px-2.5 py-1 rounded-sm border text-center max-w-[165px] transition-colors ${
                      isSelected
                        ? 'bg-[#0b0f1c] border-gold text-parchment shadow-xl'
                        : 'bg-[#080b14]/90 border-white/15 text-slate-200 group-hover:border-gold/50'
                    }`}
                  >
                    <div className="text-[11px] font-semibold truncate">
                      {entity.name}
                    </div>
                    <div className="text-[9px] font-mono text-gold/80 uppercase tracking-wider truncate">
                      {entity.type} · {entity.status}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {/* Bottom-Left Stage Legend */}
          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none text-[10px] font-mono text-slate-400">
            <span className="bg-void/85 border border-white/10 px-2.5 py-1 rounded-sm">
              Hover or click any transparent .PNG artifact or beam • Drag to rearrange • Double-click for full editor
            </span>
          </div>
        </div>

        {/* Right Column: Dynamic Informational Blueprint Panel (Brings up what was built there on Hover or Click) */}
        <div className="lg:col-span-5 p-5 sm:p-6 bg-[#070a12] flex flex-col justify-between space-y-5">
          {hoveredZoneInfo ? (
            <div className="space-y-4 animate-fade-in">
              <div className="border-b border-white/10 pb-3">
                <div className="text-[10px] font-mono uppercase tracking-widest text-gold">
                  Interactive Domain Overview
                </div>
                <h3 className="font-display text-2xl text-parchment mt-1">
                  {hoveredZoneInfo.title}
                </h3>
                <p className="text-xs font-mono text-gold/80 mt-0.5">
                  {hoveredZoneInfo.subtitle}
                </p>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {hoveredZoneInfo.description}
              </p>
              <div className="grid grid-cols-2 gap-2.5 pt-2 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
                {hoveredZoneInfo.matchingEntities.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => {
                      setPinnedEntityId(m.id);
                      setHoveredZoneInfo(null);
                    }}
                    className="p-2.5 bg-void border border-white/10 hover:border-gold/40 rounded-sm flex items-center gap-2.5 cursor-pointer"
                  >
                    <img
                      src={entityPngMap.get(m.id)}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-parchment truncate">
                        {m.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {m.status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : activeBeam ? (
            <div className="space-y-4 animate-fade-in">
              <div className="border-b border-white/10 pb-3">
                <div className="text-[10px] font-mono uppercase tracking-widest text-gold">
                  Live Interaction Blueprint
                </div>
                <h3 className="font-display text-2xl text-parchment mt-1">
                  {activeBeam.label}
                </h3>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed bg-void p-3.5 border border-gold/30 rounded-sm">
                {activeBeam.insight}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {[activeBeam.sourceId, activeBeam.targetId].map((eid) => {
                  const ent = entities.find((e) => e.id === eid);
                  if (!ent) return null;
                  return (
                    <div
                      key={eid}
                      onClick={() => {
                        setPinnedEntityId(ent.id);
                        setHoveredBeamId(null);
                      }}
                      className="p-3 bg-void border border-white/10 hover:border-gold/40 rounded-sm flex flex-col items-center text-center cursor-pointer"
                    >
                      <img
                        src={entityPngMap.get(ent.id)}
                        alt={ent.name}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 object-contain mb-2"
                      />
                      <div className="text-xs font-semibold text-parchment">
                        {ent.name}
                      </div>
                      <div className="text-[10px] font-mono text-gold mt-0.5">
                        {ent.type}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : activeEntity ? (
            <>
              <div className="space-y-4">
                {/* Header with Transparent .PNG Preview & Status Control */}
                <div className="flex items-start gap-4 border-b border-white/10 pb-4">
                  <div className="relative w-20 h-20 bg-void/60 border border-white/10 rounded-sm p-1.5 shrink-0 flex items-center justify-center">
                    <img
                      src={entityPngMap.get(activeEntity.id)}
                      alt={activeEntity.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="flex-grow min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-gold uppercase tracking-wider">
                      <span>{activeEntity.type}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Motif:{' '}
                        {activeEntity.visualMotif ||
                          detectMotifFromDescription(activeEntity)}
                      </span>
                    </div>

                    <h3 className="font-display text-2xl text-parchment truncate mt-0.5">
                      {activeEntity.name}
                    </h3>

                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <select
                        value={activeEntity.status}
                        onChange={(e) =>
                          onUpdateEntity({
                            ...activeEntity,
                            status: e.target.value as EntityStatus,
                            lastSeen: new Date().toISOString().split('T')[0],
                          })
                        }
                        className="bg-void border border-white/15 rounded-sm px-2 py-0.5 text-[10px] font-mono text-slate-200 focus:outline-none focus:border-gold"
                      >
                        {ENTITY_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            Status: {s}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRenderSingleAIPng(activeEntity)}
                        disabled={renderingPngEntityId === activeEntity.id}
                        className="px-2 py-0.5 bg-sky-950/50 hover:bg-sky-900/60 border border-sky-500/40 text-sky-300 text-[10px] font-mono uppercase rounded-sm cursor-pointer disabled:opacity-50"
                        title="Generate bespoke AI .PNG with transparent background from this description"
                      >
                        {renderingPngEntityId === activeEntity.id
                          ? 'Rendering .PNG...'
                          : 'AI Re-Render .PNG'}
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadEntityPng(activeEntity)}
                        className="px-2 py-0.5 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-[10px] font-mono uppercase rounded-sm flex items-center gap-1 cursor-pointer"
                        title="Download transparent .PNG"
                      >
                        <DownloadIcon className="w-3 h-3" /> .PNG
                      </button>
                    </div>
                  </div>
                </div>

                {/* Informational Description */}
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-gold/80 mb-1">
                    What This Is (Informational Blueprint)
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {activeEntity.summary}
                  </p>
                </div>

                {/* Conserved Invariants */}
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-gold/80 mb-1.5">
                    Conserved Invariants & Core Rules
                  </div>
                  {!activeEntity.invariants ||
                  activeEntity.invariants.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">
                      No invariants logged yet — click Inspect to add principles or conserved rules.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1 custom-scrollbar">
                      {activeEntity.invariants.map((inv) => (
                        <div
                          key={inv.id}
                          className="p-2 bg-void border border-white/10 rounded-sm text-xs"
                        >
                          <span className="font-semibold text-parchment">
                            {inv.name}:{' '}
                          </span>
                          <span className="text-slate-300">{inv.rule}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Structural Components */}
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-gold/80 mb-1.5">
                    Built From Components
                  </div>
                  {!activeEntity.components ||
                  activeEntity.components.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">
                      No sub-components extracted yet.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeEntity.components.map((comp) => (
                        <button
                          key={comp.id}
                          type="button"
                          onClick={() => {
                            if (comp.entityId) {
                              setPinnedEntityId(comp.entityId);
                            } else {
                              onInspectEntity(activeEntity);
                            }
                          }}
                          className="px-2.5 py-1 bg-void border border-white/15 hover:border-gold/40 rounded-sm text-[11px] text-slate-200 text-left cursor-pointer"
                          title={comp.description}
                        >
                          <span className="text-gold font-medium">
                            {comp.name}
                          </span>
                          {comp.description && (
                            <span className="text-slate-400">
                              {' '}
                              — {comp.description.slice(0, 48)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Interactions in Scene */}
                {activeEntityBeams.length > 0 && (
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-gold/80 mb-1.5">
                      Active Scene Interactions
                    </div>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1 custom-scrollbar">
                      {activeEntityBeams.map((beam) => {
                        const otherId =
                          beam.sourceId === activeEntity.id
                            ? beam.targetId
                            : beam.sourceId;
                        const otherEnt = entities.find((e) => e.id === otherId);
                        return (
                          <div
                            key={beam.id}
                            onClick={() => otherEnt && setPinnedEntityId(otherEnt.id)}
                            className="p-2 bg-void border border-white/10 hover:border-gold/40 rounded-sm text-[11px] cursor-pointer flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-mono text-gold">
                                {beam.label}
                              </span>
                              <span className="text-slate-400"> with </span>
                              <span className="text-parchment font-medium">
                                {otherEnt?.name || 'Entity'}
                              </span>
                            </div>
                            <span className="text-[9px] font-mono text-slate-500">
                              Focus →
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Footer */}
              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[10px] font-mono text-slate-400">
                  Seen {activeEntity.firstSeen} → {activeEntity.lastSeen}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenFullDoc &&
                    activeEntity.sourceFiles &&
                    activeEntity.sourceFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenFullDoc(activeEntity.sourceFiles[0])
                        }
                        className="px-3 py-1.5 bg-gold/10 hover:bg-gold/20 border border-gold/40 text-gold text-[10px] font-mono uppercase tracking-wider rounded-sm flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileTextIcon className="w-3 h-3" />
                        View Full Document
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => onInspectEntity(activeEntity)}
                    className="px-3 py-1.5 bg-white/10 hover:bg-white/15 border border-white/20 text-parchment text-[10px] font-mono uppercase tracking-wider rounded-sm cursor-pointer"
                  >
                    Open Full Blueprint →
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="h-full flex items-center justify-center text-center p-6">
              <p className="text-xs font-mono text-slate-400">
                Hover or click any .PNG representation in the scene to inspect what it builds, its conserved invariants, components, and full source documents.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
