import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Compass,
  ExternalLink,
  FileText,
  GitBranch,
  Layers,
  Maximize2,
  Search,
  Sparkles,
  Sprout,
  Workflow,
} from 'lucide-react';
import type {
  Archive,
  BrainEntity,
  EntityType,
  RelationType,
  ScoutGuideDossier,
} from '../types';
import { ENTITY_TYPES, RELATION_TYPES } from '../services/secondBrainService';
import {
  buildCanopyGraphData,
  RELATION_COLORS,
  type CanopyGraphEdge,
  type CanopyGraphNode,
  type CanopyLayerVisibility,
  type GraphViewTopology,
} from '../services/canopyGraphBuilder';
import { ScoutLauncherModal, VineStepSpatialCard } from './ScoutVinePanel';
import { CorpusTransmutationCanvas } from './CorpusTransmutationCanvas';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';

interface NetworkGraphProps {
  archive: Archive;
  onInspectEntity?: (entity: BrainEntity) => void;
  onUpdateArchive?: (next: Archive) => void;
  onOpenFullDoc?: (fileName: string) => void;
}

const DEFAULT_LAYERS: CanopyLayerVisibility = {
  documents: true,
  branches: true,
  leaves: true,
  vines: true,
  bridges: true,
};

export const NetworkGraph: React.FC<NetworkGraphProps> = ({
  archive,
  onInspectEntity,
  onUpdateArchive,
  onOpenFullDoc,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const gRootRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);

  const {
    corpusSynthesisState,
    replayCorpusTransmutation,
    dismissCorpusSynthesis,
  } = useAdamRiftSession();

  const [topology, setTopology] = useState<GraphViewTopology>('canopy');
  const [selectedRelation, setSelectedRelation] = useState<RelationType | 'all'>('all');
  const [selectedType, setSelectedType] = useState<EntityType | 'all'>('all');
  const [layers, setLayers] = useState<CanopyLayerVisibility>(DEFAULT_LAYERS);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() =>
    archive.entities?.[0]?.id ? `entity:${archive.entities[0].id}` : 'canopy-heartwood-root'
  );

  // Scout Agent Launcher state
  const [scoutOpen, setScoutOpen] = useState(false);
  const [scoutSeed, setScoutSeed] = useState<{
    product: string;
    goal: string;
    entityId: string;
    workItemId: string;
    componentName: string;
  }>({
    product: '',
    goal: '',
    entityId: '',
    workItemId: '',
    componentName: '',
  });

  const graphData = useMemo(
    () =>
      buildCanopyGraphData({
        archive,
        topology,
        selectedType,
        selectedRelation,
        layers,
      }),
    [archive, topology, selectedType, selectedRelation, layers]
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, CanopyGraphNode>();
    graphData.nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [graphData.nodes]);

  const selectedNode = useMemo(() => {
    if (selectedNodeId && nodeById.has(selectedNodeId)) {
      return nodeById.get(selectedNodeId)!;
    }
    return graphData.nodes[0] || null;
  }, [selectedNodeId, nodeById, graphData.nodes]);

  // Helper to pre-seed and open Scout Launcher from any node
  const openScoutForNode = (opts: {
    product?: string;
    goal?: string;
    entityId?: string;
    workItemId?: string;
    componentName?: string;
  }) => {
    setScoutSeed({
      product: opts.product || '',
      goal: opts.goal || '',
      entityId: opts.entityId || '',
      workItemId: opts.workItemId || '',
      componentName: opts.componentName || '',
    });
    setScoutOpen(true);
  };

  const handleSaveScoutDossier = (dossier: ScoutGuideDossier) => {
    if (onUpdateArchive) {
      onUpdateArchive({
        ...archive,
        scoutGuides: [dossier, ...(archive.scoutGuides || [])].slice(0, 30),
      });
    }
    setLayers((prev) => ({ ...prev, vines: true }));
    setTopology('canopy');
    setScoutOpen(false);
    if (dossier.steps?.[0]) {
      setSelectedNodeId(`vine:${dossier.id}:${dossier.steps[0].id}`);
    }
  };

  // Build & run D3 Force Simulation
  useEffect(() => {
    if (!svgRef.current) return;
    const width = 1040;
    const height = 680;
    const cx = width / 2;
    const cy = height / 2;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const defs = svg.append('defs');

    // Crisp Arrowhead markers per relation type
    RELATION_TYPES.forEach((rel) => {
      defs
        .append('marker')
        .attr('id', `arrow-${rel.replace(/\s+/g, '-')}`)
        .attr('viewBox', '0 -5 10 10')
        .attr('refX', 20)
        .attr('refY', 0)
        .attr('markerWidth', 5.5)
        .attr('markerHeight', 5.5)
        .attr('orient', 'auto')
        .append('path')
        .attr('fill', RELATION_COLORS[rel])
        .attr('d', 'M0,-5L10,0L0,5');
    });

    const g = svg.append('g');
    gRootRef.current = g;

    // Crisp geometric concentric guide rings (shader-free)
    if (topology === 'canopy') {
      const ringsGroup = g.append('g').attr('class', 'canopy-rings').style('pointer-events', 'none');

      [135, 210, 290, 365].forEach((r, idx) => {
        ringsGroup
          .append('circle')
          .attr('cx', cx)
          .attr('cy', cy)
          .attr('r', r)
          .attr('fill', 'none')
          .attr('stroke', idx === 3 ? 'rgba(45,212,191,0.08)' : 'rgba(212,175,55,0.06)')
          .attr('stroke-dasharray', '3 6');
      });
    }

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.25, 3.5])
      .on('zoom', (event) => {
        g.attr('transform', event.transform.toString());
      });
    zoomRef.current = zoom;
    svg.call(zoom);

    const simNodes: CanopyGraphNode[] = graphData.nodes.map((n) => ({
      ...n,
      x: n.kind === 'root' ? cx : cx + (Math.random() - 0.5) * 180,
      y: n.kind === 'root' ? cy : cy + (Math.random() - 0.5) * 180,
    }));
    const simEdges: CanopyGraphEdge[] = graphData.edges.map((e) => ({ ...e }));

    const getRadialTarget = (node: CanopyGraphNode): number => {
      if (node.kind === 'root') return 0;
      if (node.kind === 'limb') return 135;
      if (node.kind === 'document') return 185;
      if (node.kind === 'branch') return 245;
      if (node.kind === 'leaf') return 325;
      return 390 + Math.max(0, node.ringTier - 4) * 44;
    };

    const getLinkDistance = (edge: CanopyGraphEdge): number => {
      switch (edge.kind) {
        case 'trunk':
          return 135;
        case 'cites':
          return topology === 'mesh' ? 120 : 88;
        case 'branch_of':
          return 72;
        case 'leaf_of':
          return 68;
        case 'vine_link':
          return 46;
        case 'relation':
        default:
          return 155;
      }
    };

    const simulation = d3
      .forceSimulation<CanopyGraphNode>(simNodes)
      .force(
        'link',
        d3
          .forceLink<CanopyGraphNode, CanopyGraphEdge>(simEdges)
          .id((d) => d.id)
          .distance((d) => getLinkDistance(d))
          .strength((d) => (d.kind === 'relation' ? 0.25 : d.kind === 'vine_link' ? 0.95 : 0.72))
      )
      .force(
        'charge',
        d3
          .forceManyBody<CanopyGraphNode>()
          .strength((d) => {
            if (d.kind === 'root') return -420;
            if (d.kind === 'limb') return -260;
            if (d.kind === 'document') return -160;
            if (d.kind === 'vine') return -75;
            return -120;
          })
      )
      .force(
        'collide',
        d3.forceCollide<CanopyGraphNode>().radius((d) => d.radius + 14).iterations(2)
      )
      .force('center', d3.forceCenter(cx, cy));

    if (topology === 'canopy') {
      simulation.force(
        'radial',
        d3
          .forceRadial<CanopyGraphNode>((d) => getRadialTarget(d), cx, cy)
          .strength((d) => (d.kind === 'root' ? 0.9 : d.kind === 'vine' ? 0.35 : 0.55))
      );
    }

    // Draw Edges using curved <path> so Vines curl and Trunk/Branches flow organically
    const linkLayer = g.append('g').attr('class', 'links-layer');
    const linkPaths = linkLayer
      .selectAll<SVGPathElement, CanopyGraphEdge>('path')
      .data(simEdges)
      .join('path')
      .attr('fill', 'none')
      .attr('stroke', (d) => d.color)
      .attr('stroke-opacity', (d) => {
        if (d.kind === 'trunk') return 0.7;
        if (d.kind === 'vine_link') return 0.88;
        if (d.kind === 'cites') return 0.48;
        if (d.kind === 'relation') return topology === 'mesh' ? 0.72 : 0.25;
        return 0.55;
      })
      .attr('stroke-width', (d) => {
        if (d.kind === 'trunk') return 2.4;
        if (d.kind === 'vine_link') return 1.8;
        if (d.kind === 'branch_of') return 1.4;
        return 1.15;
      })
      .attr('stroke-dasharray', (d) =>
        d.dashed ? (d.kind === 'cites' ? '2 4' : '4 4') : null
      )
      .attr('marker-end', (d) =>
        d.kind === 'relation' && d.relationType && topology === 'mesh'
          ? `url(#arrow-${d.relationType.replace(/\s+/g, '-')})`
          : null
      );

    const linkLabels = linkLayer
      .selectAll<SVGTextElement, CanopyGraphEdge>('text')
      .data(simEdges.filter((e) => Boolean(e.label)))
      .join('text')
      .text((d) => d.label || '')
      .attr('font-size', 8.5)
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('fill', '#94a3b8')
      .attr('text-anchor', 'middle')
      .style('pointer-events', 'none');

    // Draw Nodes with Distinct Botanical / Architectural SVG Glyphs
    const nodeLayer = g.append('g').attr('class', 'nodes-layer');
    const nodeGroups = nodeLayer
      .selectAll<SVGGElement, CanopyGraphNode>('g.canopy-node')
      .data(simNodes, (d) => d.id)
      .join('g')
      .attr('class', 'canopy-node')
      .style('cursor', 'pointer')
      .on('click', (event, d) => {
        event.stopPropagation();
        setSelectedNodeId(d.id);
      })
      .call(
        d3
          .drag<SVGGElement, CanopyGraphNode>()
          .on('start', (event, d) => {
            if (!event.active) simulation.alphaTarget(0.28).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            if (d.kind !== 'root') {
              d.fx = null;
              d.fy = null;
            }
          })
      );

    nodeGroups.each(function (d) {
      const sel = d3.select(this);

      if (d.kind === 'root') {
        sel
          .append('circle')
          .attr('class', 'node-halo')
          .attr('r', 30)
          .attr('fill', 'none')
          .attr('stroke', '#d4af37')
          .attr('stroke-opacity', 0.45)
          .attr('stroke-dasharray', '3 3');
        sel
          .append('circle')
          .attr('class', 'node-shape')
          .attr('r', 19)
          .attr('fill', '#14171f')
          .attr('stroke', '#d4af37')
          .attr('stroke-width', 2);
        sel.append('circle').attr('r', 7).attr('fill', '#d4af37');
      } else if (d.kind === 'limb') {
        sel
          .append('circle')
          .attr('class', 'node-halo')
          .attr('r', 17)
          .attr('fill', d.color)
          .attr('fill-opacity', 0.14)
          .attr('stroke', d.color)
          .attr('stroke-opacity', 0.45)
          .attr('stroke-width', 1);
        sel
          .append('circle')
          .attr('class', 'node-shape')
          .attr('r', 11)
          .attr('fill', d.color)
          .attr('stroke', '#05070a')
          .attr('stroke-width', 2);
      } else if (d.kind === 'document') {
        // Folded Document Bark Badge
        sel
          .append('path')
          .attr('class', 'node-shape')
          .attr('d', 'M-8,-10 L3,-10 L8,-5 L8,10 L-8,10 Z')
          .attr('fill', '#1f1606')
          .attr('stroke', '#f59e0b')
          .attr('stroke-width', 1.6);
        sel
          .append('path')
          .attr('d', 'M3,-10 L3,-5 L8,-5')
          .attr('fill', 'none')
          .attr('stroke', '#f59e0b')
          .attr('stroke-width', 1.2);
        sel
          .append('line')
          .attr('x1', -4)
          .attr('y1', 0)
          .attr('x2', 4)
          .attr('y2', 0)
          .attr('stroke', '#fcd34d')
          .attr('stroke-width', 1.1);
        sel
          .append('line')
          .attr('x1', -4)
          .attr('y1', 4)
          .attr('x2', 4)
          .attr('y2', 4)
          .attr('stroke', '#fcd34d')
          .attr('stroke-opacity', 0.7)
          .attr('stroke-width', 1.1);
      } else if (d.kind === 'branch') {
        // Component / Invariant Faceted Diamond
        sel
          .append('polygon')
          .attr('class', 'node-shape')
          .attr('points', '0,-8 8,0 0,8 -8,0')
          .attr('fill', '#07111a')
          .attr('stroke', d.color)
          .attr('stroke-width', 1.8);
      } else if (d.kind === 'leaf') {
        // Directional Botanical Task Leaf
        const leafWrap = sel.append('g').attr('class', 'leaf-rotate');
        leafWrap
          .append('path')
          .attr('class', 'node-shape')
          .attr('d', 'M0,-12 C7,-5 8,5 0,12 C-8,5 -7,-5 0,-12 Z')
          .attr('fill', d.color)
          .attr('fill-opacity', 0.85)
          .attr('stroke', '#040608')
          .attr('stroke-width', 1.4);
        leafWrap
          .append('line')
          .attr('x1', 0)
          .attr('y1', -8)
          .attr('x2', 0)
          .attr('y2', 9)
          .attr('stroke', '#040608')
          .attr('stroke-opacity', 0.55)
          .attr('stroke-width', 1);
      } else if (d.kind === 'vine') {
        sel
          .append('circle')
          .attr('class', 'node-shape')
          .attr('r', 7.5)
          .attr('fill', '#071b1c')
          .attr('stroke', '#2dd4bf')
          .attr('stroke-width', 1.8);
        sel
          .append('text')
          .text(String(d.scoutStep?.stepNumber || '•'))
          .attr('y', 2.8)
          .attr('text-anchor', 'middle')
          .attr('font-size', 7.5)
          .attr('font-weight', 700)
          .attr('font-family', 'JetBrains Mono, monospace')
          .attr('fill', '#99f6e4')
          .style('pointer-events', 'none');
      }
    });

    // Labels for nodes
    nodeGroups
      .append('text')
      .attr('class', 'node-label')
      .text((d) => (d.label.length > 26 ? `${d.label.slice(0, 24)}…` : d.label))
      .attr('x', (d) => (d.kind === 'root' ? 0 : d.radius + 7))
      .attr('y', (d) => (d.kind === 'root' ? 34 : 3.5))
      .attr('text-anchor', (d) => (d.kind === 'root' ? 'middle' : 'start'))
      .attr('font-size', (d) =>
        d.kind === 'root'
          ? 11
          : d.kind === 'limb'
          ? 10.5
          : d.kind === 'vine'
          ? 9
          : 9.5
      )
      .attr('font-family', (d) =>
        d.kind === 'document' || d.kind === 'vine'
          ? 'JetBrains Mono, monospace'
          : 'Inter, sans-serif'
      )
      .attr('font-weight', (d) => (d.kind === 'root' || d.kind === 'limb' ? 600 : 400))
      .attr('fill', (d) =>
        d.kind === 'root'
          ? '#f4f1ea'
          : d.kind === 'vine'
          ? '#99f6e4'
          : d.kind === 'document'
          ? '#fde68a'
          : '#cbd5e1'
      )
      .style('pointer-events', 'none');

    simulation.on('tick', () => {
      linkPaths.attr('d', (d) => {
        const s = d.source as CanopyGraphNode;
        const t = d.target as CanopyGraphNode;
        const x1 = s.x ?? cx;
        const y1 = s.y ?? cy;
        const x2 = t.x ?? cx;
        const y2 = t.y ?? cy;

        if (d.kind === 'vine_link' || d.kind === 'trunk') {
          const dx = x2 - x1;
          const dy = y2 - y1;
          const curve = d.kind === 'vine_link' ? d.curvature ?? 0.3 : 0.12;
          const mx = (x1 + x2) / 2 - dy * curve;
          const my = (y1 + y2) / 2 + dx * curve;
          return `M${x1},${y1} Q${mx},${my} ${x2},${y2}`;
        }
        return `M${x1},${y1} L${x2},${y2}`;
      });

      linkLabels
        .attr('x', (d) => {
          const s = d.source as CanopyGraphNode;
          const t = d.target as CanopyGraphNode;
          return ((s.x ?? cx) + (t.x ?? cx)) / 2;
        })
        .attr('y', (d) => {
          const s = d.source as CanopyGraphNode;
          const t = d.target as CanopyGraphNode;
          return ((s.y ?? cy) + (t.y ?? cy)) / 2 - 4;
        });

      nodeGroups.attr('transform', (d) => `translate(${d.x ?? cx},${d.y ?? cy})`);

      // Rotate leaves smoothly outward from root center
      nodeGroups
        .filter((d) => d.kind === 'leaf')
        .select<SVGGElement>('g.leaf-rotate')
        .attr('transform', (d) => {
          const angleDeg =
            (Math.atan2((d.y ?? cy) - cy, (d.x ?? cx) - cx) * 180) / Math.PI + 90;
          return `rotate(${angleDeg})`;
        });
    });

    return () => {
      simulation.stop();
    };
  }, [graphData, topology]);

  // Fast non-destructive highlight pass for selectedNodeId & searchQuery
  useEffect(() => {
    const g = gRootRef.current;
    if (!g) return;
    const q = searchQuery.trim().toLowerCase();

    g.selectAll<SVGGElement, CanopyGraphNode>('g.canopy-node').each(function (d) {
      const sel = d3.select(this);
      const isSelected = d.id === selectedNodeId;
      const matchesSearch =
        !q ||
        d.label.toLowerCase().includes(q) ||
        (d.subtitle || '').toLowerCase().includes(q) ||
        (d.scoutStep?.controlName || '').toLowerCase().includes(q) ||
        (d.scoutStep?.locationArea || '').toLowerCase().includes(q);

      sel.style('opacity', matchesSearch ? 1 : 0.16);
      sel
        .select('.node-shape')
        .attr('stroke', isSelected ? '#ffffff' : d.kind === 'document' ? '#f59e0b' : d.color)
        .attr('stroke-width', isSelected ? 2.6 : d.kind === 'root' ? 2 : 1.6);
    });
  }, [selectedNodeId, searchQuery, graphData]);

  const handleResetZoom = () => {
    if (!svgRef.current || !zoomRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(400)
      .call(zoomRef.current.transform, d3.zoomIdentity);
  };

  const toggleLayer = (key: keyof CanopyLayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const scoutDossiers = archive.scoutGuides || [];

  // Derived edges for Inspector panel when a limb is selected
  const relatedEntityEdges = useMemo(() => {
    if (!selectedNode?.entity) return [];
    const entId = selectedNode.entity.id;
    return (archive.connections || []).filter(
      (c) => c.sourceId === entId || c.targetId === entId
    );
  }, [archive.connections, selectedNode]);

  const linkedWorkItemsForEntity = useMemo(() => {
    if (!selectedNode?.entity) return [];
    const ent = selectedNode.entity;
    return (archive.workItems || []).filter(
      (wi) =>
        wi.entityId === ent.id ||
        wi.entityName?.toLowerCase() === ent.name.toLowerCase()
    );
  }, [archive.workItems, selectedNode]);

  const linkedVinesForEntityOrLeaf = useMemo(() => {
    if (selectedNode?.entity) {
      return scoutDossiers.filter((d) => d.linkedEntityId === selectedNode.entity!.id);
    }
    if (selectedNode?.workItem) {
      return scoutDossiers.filter((d) => d.linkedWorkItemId === selectedNode.workItem!.id);
    }
    return [];
  }, [scoutDossiers, selectedNode]);

  return (
    <div className="w-full space-y-4">
      {corpusSynthesisState.active && (
        <CorpusTransmutationCanvas
          state={corpusSynthesisState}
          onReplay={replayCorpusTransmutation}
          onDismiss={dismissCorpusSynthesis}
        />
      )}

      {/* Top Living Tree & Scout Control Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white/[0.015] border border-white/10 rounded-sm">
        <div className="flex flex-wrap items-center gap-2">
          {/* Topology Switcher */}
          <div className="inline-flex bg-void border border-white/10 rounded-sm p-0.5">
            <button
              type="button"
              onClick={() => setTopology('canopy')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-sm transition-colors ${
                topology === 'canopy'
                  ? 'bg-gold/15 text-gold border border-gold/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Sprout className="w-3.5 h-3.5" />
              Living Canopy Tree
            </button>
            <button
              type="button"
              onClick={() => setTopology('mesh')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-sm transition-colors ${
                topology === 'mesh'
                  ? 'bg-gold/15 text-gold border border-gold/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Workflow className="w-3.5 h-3.5" />
              Entity ↔ Doc Mesh
            </button>
          </div>

          {/* Canopy Layer Toggles */}
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { key: 'documents', label: `Docs (${graphData.stats.documents})`, color: 'text-amber-300 border-amber-500/40 bg-amber-500/10' },
                { key: 'branches', label: `Branches (${graphData.stats.branches})`, color: 'text-sky-300 border-sky-500/40 bg-sky-500/10' },
                { key: 'leaves', label: `Leaves (${graphData.stats.leaves})`, color: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10' },
                { key: 'vines', label: `Vines (${graphData.stats.vines})`, color: 'text-teal-300 border-teal-500/40 bg-teal-500/10' },
                { key: 'bridges', label: `Bridges (${graphData.stats.bridges})`, color: 'text-purple-300 border-purple-500/40 bg-purple-500/10' },
              ] as const
            )
              .filter((item) => topology === 'canopy' || item.key === 'documents')
              .map((item) => {
                const active = layers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleLayer(item.key)}
                    className={`px-2.5 py-1 text-[11px] font-mono border rounded-sm transition-colors ${
                      active
                        ? item.color
                        : 'text-slate-500 border-white/10 bg-void hover:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search limbs, docs, buttons..."
              className="pl-8 pr-3 py-1.5 bg-void border border-white/10 rounded-sm text-xs font-mono text-parchment w-48 focus:border-gold/50 focus:outline-none"
            />
          </div>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as EntityType | 'all')}
            aria-label="Filter entity types"
            className="bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs font-mono text-slate-300"
          >
            <option value="all">All Limbs ({archive.entities?.length || 0})</option>
            {ENTITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleResetZoom}
            title="Reset Zoom & Center"
            className="p-1.5 bg-void border border-white/10 hover:border-white/30 text-slate-300 rounded-sm"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={replayCorpusTransmutation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-200 text-xs font-mono rounded-sm transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Watch Tree Growth
          </button>

          <button
            type="button"
            onClick={() =>
              openScoutForNode({
                product: selectedNode?.entity?.name || '',
                goal: selectedNode?.workItem?.nextAction || selectedNode?.workItem?.title || '',
                entityId: selectedNode?.entity?.id || selectedNode?.parentEntityId || '',
                workItemId: selectedNode?.workItem?.id || '',
                componentName:
                  selectedNode?.kind === 'branch' ? selectedNode.label : '',
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/50 text-teal-200 text-xs font-mono rounded-sm transition-colors"
          >
            <Compass className="w-3.5 h-3.5" />
            Deploy Scout Agent
          </button>
        </div>
      </div>

      {/* Mesh Relation Filter Ribbon (when in Mesh mode or Bridges active) */}
      {topology === 'mesh' && (
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-white/[0.01] border border-white/10 rounded-sm">
          <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500 mr-2">
            Relation Filter:
          </span>
          <button
            type="button"
            onClick={() => setSelectedRelation('all')}
            className={`px-2.5 py-1 text-[11px] font-mono rounded-sm ${
              selectedRelation === 'all'
                ? 'bg-gold/15 text-gold border border-gold/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            All ({archive.connections?.length || 0})
          </button>
          {RELATION_TYPES.map((rel) => (
            <button
              key={rel}
              type="button"
              onClick={() => setSelectedRelation(rel)}
              className={`px-2.5 py-1 text-[11px] font-mono rounded-sm ${
                selectedRelation === rel
                  ? 'bg-gold/15 text-gold border border-gold/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {rel}
            </button>
          ))}
        </div>
      )}

      {/* Existing Scout Vines Quick-Jump Bar */}
      {scoutDossiers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-teal-950/15 border border-teal-500/20 rounded-sm">
          <span className="text-[10px] font-mono uppercase tracking-widest text-teal-300 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3" /> Scout Action Vines ({scoutDossiers.length}):
          </span>
          {scoutDossiers.slice(0, 6).map((dossier) => {
            const firstStep = dossier.steps?.[0];
            return (
              <button
                key={dossier.id}
                type="button"
                onClick={() => {
                  setTopology('canopy');
                  setLayers((prev) => ({ ...prev, vines: true }));
                  if (firstStep) {
                    setSelectedNodeId(`vine:${dossier.id}:${firstStep.id}`);
                  }
                }}
                className="px-2.5 py-1 bg-void hover:bg-teal-500/15 border border-teal-500/35 text-[11px] font-mono text-teal-200 rounded-sm transition-colors truncate max-w-[260px]"
              >
                {dossier.targetProduct}: {dossier.steps.length} steps
              </button>
            );
          })}
        </div>
      )}

      {/* Inline Scout Agent Launcher Modal */}
      {scoutOpen && (
        <ScoutLauncherModal
          archive={archive}
          initialProduct={scoutSeed.product}
          initialGoal={scoutSeed.goal}
          initialEntityId={scoutSeed.entityId}
          initialWorkItemId={scoutSeed.workItemId}
          initialComponentName={scoutSeed.componentName}
          onClose={() => setScoutOpen(false)}
          onSaveDossier={handleSaveScoutDossier}
        />
      )}

      {/* Main D3 Canvas + Right Inspector Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <div className="lg:col-span-2 bg-void border border-white/10 rounded-sm overflow-hidden flex flex-col justify-between min-h-[600px]">
          <svg
            ref={svgRef}
            viewBox="0 0 1040 680"
            className="w-full h-[600px] block select-none"
          />

          {/* Botanical Tier Legend */}
          <div className="px-4 py-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-slate-400 bg-[#050608]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-gold inline-block" />
                Limbs (Projects)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-amber-500/40 border border-amber-400 inline-block" />
                Docs ({graphData.stats.documents})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rotate-45 bg-sky-400 inline-block" />
                Branches (Components/Taxonomies)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-tl-full rounded-br-full bg-emerald-400 inline-block" />
                Leaves (Tasks)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-400 inline-block" />
                Vines (Singular Scout UI Steps)
              </span>
            </div>
            <span className="text-slate-500">Drag · Scroll Zoom · Click Node</span>
          </div>
        </div>

        {/* Context-Aware Right Inspector Panel */}
        <div className="bg-white/[0.015] border border-white/10 rounded-sm p-5 flex flex-col justify-between max-h-[645px] overflow-y-auto custom-scrollbar">
          {!selectedNode ? (
            <div className="text-center py-12 text-xs text-slate-500 font-mono">
              Click any Limb, Document, Branch, Task Leaf, or Action Vine on the D3 tree to inspect its full blueprint.
            </div>
          ) : selectedNode.kind === 'vine' && selectedNode.scoutDossier && selectedNode.scoutStep ? (
            <VineStepSpatialCard
              dossier={selectedNode.scoutDossier}
              step={selectedNode.scoutStep}
              onSelectStep={(nextStep) =>
                setSelectedNodeId(`vine:${selectedNode.scoutDossier!.id}:${nextStep.id}`)
              }
            />
          ) : selectedNode.kind === 'limb' && selectedNode.entity ? (
            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-400 mb-1">
                  <span className="text-gold">{selectedNode.entity.type}</span>
                  <span>·</span>
                  <span>{selectedNode.entity.status}</span>
                  <span>·</span>
                  <span className="tabular-nums">{selectedNode.entity.lastSeen}</span>
                </div>
                <h3 className="font-display text-2xl text-parchment">
                  {selectedNode.entity.name}
                </h3>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed line-clamp-4">
                  {selectedNode.entity.summary}
                </p>
              </div>

              {/* Linked Documents */}
              {(selectedNode.entity.sourceFiles || []).length > 0 && (
                <div>
                  <h4 className="text-[10px] font-mono uppercase tracking-widest text-amber-300/90 mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3 h-3" /> Linked Documents ({selectedNode.entity.sourceFiles.length})
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedNode.entity.sourceFiles.slice(0, 6).map((fileName) => (
                      <button
                        key={fileName}
                        type="button"
                        onClick={() => onOpenFullDoc && onOpenFullDoc(fileName)}
                        className="px-2 py-1 bg-amber-950/30 hover:bg-amber-950/60 border border-amber-500/35 text-[11px] font-mono text-amber-200 rounded-sm truncate max-w-full"
                      >
                        {fileName}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Component Branches & Leaves Summary */}
              {linkedWorkItemsForEntity.length > 0 && (
                <div>
                  <h4 className="text-[10px] font-mono uppercase tracking-widest text-emerald-300/90 mb-1.5 flex items-center gap-1.5">
                    <Sprout className="w-3 h-3" /> Task Leaves ({linkedWorkItemsForEntity.length})
                  </h4>
                  <ul className="space-y-1 max-h-32 overflow-y-auto pr-1 custom-scrollbar">
                    {linkedWorkItemsForEntity.slice(0, 5).map((wi) => (
                      <li key={wi.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(`leaf:${wi.id}`)}
                          className="w-full text-left px-2.5 py-1.5 bg-void hover:bg-white/[0.04] border border-white/10 rounded-sm text-xs flex items-center justify-between gap-2"
                        >
                          <span className="text-slate-200 truncate">{wi.title}</span>
                          <span className="text-[10px] font-mono text-emerald-300 shrink-0">
                            {wi.status}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Direct Graph Bridges */}
              <div>
                <h4 className="text-[10px] font-mono uppercase tracking-widest text-gold/80 mb-1.5 flex items-center gap-1.5">
                  <GitBranch className="w-3 h-3" /> Entity Bridges ({relatedEntityEdges.length})
                </h4>
                {relatedEntityEdges.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No inter-entity bridges recorded.</p>
                ) : (
                  <ul className="space-y-1 max-h-32 overflow-y-auto pr-1 custom-scrollbar">
                    {relatedEntityEdges.slice(0, 6).map((conn) => {
                      const isOutgoing = conn.sourceId === selectedNode.entity!.id;
                      const otherId = isOutgoing ? conn.targetId : conn.sourceId;
                      const other = (archive.entities || []).find((e) => e.id === otherId);
                      if (!other) return null;
                      return (
                        <li
                          key={conn.id}
                          className="p-2 bg-void border border-white/5 rounded-sm text-xs truncate"
                        >
                          <span className="font-mono text-gold/80">{conn.relationType}</span>{' '}
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(`entity:${other.id}`)}
                            className="text-parchment hover:text-gold hover:underline font-medium"
                          >
                            {other.name}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {linkedVinesForEntityOrLeaf.length > 0 && (
                <div>
                  <h4 className="text-[10px] font-mono uppercase tracking-widest text-teal-300 mb-1.5">
                    Attached Scout Vines ({linkedVinesForEntityOrLeaf.length})
                  </h4>
                  {linkedVinesForEntityOrLeaf.slice(0, 3).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        d.steps?.[0] && setSelectedNodeId(`vine:${d.id}:${d.steps[0].id}`)
                      }
                      className="w-full text-left px-2.5 py-1.5 mb-1 bg-teal-950/30 hover:bg-teal-950/50 border border-teal-500/35 rounded-sm text-xs font-mono text-teal-200 truncate"
                    >
                      {d.targetProduct}: {d.steps.length} granular steps →
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    openScoutForNode({
                      product: selectedNode.entity!.name,
                      goal: `Complete workflow for ${selectedNode.entity!.name}`,
                      entityId: selectedNode.entity!.id,
                    })
                  }
                  className="w-full py-2 px-3 bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/45 text-teal-200 text-xs font-mono uppercase tracking-wider rounded-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Scout UI Steps for Limb
                </button>
                {onInspectEntity && (
                  <button
                    type="button"
                    onClick={() => onInspectEntity(selectedNode.entity!)}
                    className="w-full py-2.5 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-xs font-mono uppercase tracking-widest rounded-sm transition-colors"
                  >
                    Open Full Entity Dossier
                  </button>
                )}
              </div>
            </div>
          ) : selectedNode.kind === 'document' ? (
            <div className="space-y-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-amber-300 mb-1 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  {selectedNode.isVirtualDoc ? 'Referenced Document File' : 'Ingested Source Document'}
                </div>
                <h3 className="font-display text-xl text-parchment break-words">
                  {selectedNode.label}
                </h3>
                {selectedNode.document?.ingestedAt && (
                  <p className="text-[11px] font-mono text-slate-400 mt-1">
                    Ingested: {selectedNode.document.ingestedAt.slice(0, 10)} · Origin:{' '}
                    {selectedNode.document.origin || 'local'}
                  </p>
                )}
              </div>

              {selectedNode.document?.content ? (
                <div className="p-3 bg-void border border-white/10 rounded-sm text-xs text-slate-300 leading-relaxed max-h-48 overflow-y-auto custom-scrollbar whitespace-pre-wrap">
                  {selectedNode.document.content.slice(0, 750)}
                  {selectedNode.document.content.length > 750 ? '…' : ''}
                </div>
              ) : (
                <div className="p-3 bg-void border border-white/10 rounded-sm text-xs text-slate-400 font-mono">
                  Document referenced by brain entities; click below to inspect or link full source content.
                </div>
              )}

              <div>
                <h4 className="text-[10px] font-mono uppercase tracking-widest text-gold/80 mb-1.5">
                  Connected Project Limbs ({selectedNode.citingEntityIds?.length || 0})
                </h4>
                <ul className="space-y-1 max-h-40 overflow-y-auto custom-scrollbar">
                  {(selectedNode.citingEntityIds || []).map((entId) => {
                    const ent = (archive.entities || []).find((e) => e.id === entId);
                    if (!ent) return null;
                    return (
                      <li key={entId}>
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(`entity:${ent.id}`)}
                          className="w-full text-left px-2.5 py-1.5 bg-void hover:bg-white/[0.04] border border-white/10 rounded-sm text-xs text-parchment flex items-center justify-between"
                        >
                          <span className="truncate">{ent.name}</span>
                          <span className="text-[10px] font-mono text-gold">{ent.type}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {onOpenFullDoc && (
                <button
                  type="button"
                  onClick={() => onOpenFullDoc(selectedNode.label)}
                  className="w-full py-2.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 text-amber-200 text-xs font-mono uppercase tracking-wider rounded-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Full Document
                </button>
              )}
            </div>
          ) : selectedNode.kind === 'leaf' && selectedNode.workItem ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-widest text-emerald-300 mb-1">
                  <span>Task Leaf · {selectedNode.workItem.status}</span>
                  <span>{Math.round(selectedNode.workItem.completionPct ?? 0)}%</span>
                </div>
                <h3 className="font-display text-xl text-parchment">
                  {selectedNode.workItem.title}
                </h3>
                <p className="text-[11px] font-mono text-slate-400 mt-1">
                  Limb: {selectedNode.workItem.entityName || 'Brain Root'}
                </p>
              </div>

              <div className="p-3 bg-void border border-white/10 rounded-sm text-xs text-slate-200 leading-relaxed">
                <div className="text-[10px] font-mono uppercase text-slate-500 mb-1">
                  Next Action
                </div>
                {selectedNode.workItem.nextAction}
              </div>

              {linkedVinesForEntityOrLeaf.length > 0 && (
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-teal-300 mb-1.5">
                    Action Vines Attached ({linkedVinesForEntityOrLeaf.length})
                  </div>
                  {linkedVinesForEntityOrLeaf.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        d.steps?.[0] && setSelectedNodeId(`vine:${d.id}:${d.steps[0].id}`)
                      }
                      className="w-full text-left px-2.5 py-2 mb-1.5 bg-teal-950/30 hover:bg-teal-950/50 border border-teal-500/40 rounded-sm text-xs font-mono text-teal-200"
                    >
                      Inspect {d.steps.length} singular steps for {d.targetProduct} →
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  openScoutForNode({
                    product: selectedNode.workItem!.entityName || '',
                    goal: selectedNode.workItem!.nextAction || selectedNode.workItem!.title,
                    entityId: selectedNode.workItem!.entityId || '',
                    workItemId: selectedNode.workItem!.id,
                  })
                }
                className="w-full py-2.5 bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/50 text-teal-200 text-xs font-mono uppercase tracking-wider rounded-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Compass className="w-3.5 h-3.5" />
                Scout UI Steps for Task Leaf
              </button>
            </div>
          ) : selectedNode.kind === 'branch' ? (
            <div className="space-y-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-sky-300 mb-1">
                  {selectedNode.branchKind === 'invariant'
                    ? 'Taxonomy / Invariant Branch'
                    : 'Component Branch'}
                </div>
                <h3 className="font-display text-xl text-parchment">{selectedNode.label}</h3>
              </div>
              <div className="p-3 bg-void border border-white/10 rounded-sm text-xs text-slate-300 leading-relaxed">
                {selectedNode.branchDescription || 'Component taxonomy node on project limb.'}
              </div>
              {selectedNode.parentEntityId && (
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(`entity:${selectedNode.parentEntityId}`)}
                  className="w-full py-2 bg-void hover:bg-white/[0.04] border border-white/15 text-xs font-mono text-parchment rounded-sm"
                >
                  Jump to Parent Project Limb
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  openScoutForNode({
                    product:
                      (archive.entities || []).find((e) => e.id === selectedNode.parentEntityId)
                        ?.name || '',
                    goal: `Configure ${selectedNode.label}`,
                    entityId: selectedNode.parentEntityId || '',
                    componentName: selectedNode.label,
                  })
                }
                className="w-full py-2.5 bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/50 text-teal-200 text-xs font-mono uppercase tracking-wider rounded-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Compass className="w-3.5 h-3.5" />
                Scout UI Vines for Branch
              </button>
            </div>
          ) : (
            /* Heartwood Root Core Overview */
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-gold mb-1">
                  <Layers className="w-3.5 h-3.5" /> Heartwood Root Core
                </div>
                <h3 className="font-display text-2xl text-parchment">
                  {selectedNode.label}
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Hierarchical Living Tree rendering Projects as Limbs, Source Documents anchored across citations, Components &amp; Taxonomies as Branches, Work Queue Tasks as Leaves, and Scout Pathfinder singular UI actions as Vines.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="p-2.5 bg-void border border-white/10 rounded-sm">
                  <div className="text-[10px] text-slate-500">Project Limbs</div>
                  <div className="text-lg text-gold tabular-nums">{graphData.stats.limbs}</div>
                </div>
                <div className="p-2.5 bg-void border border-white/10 rounded-sm">
                  <div className="text-[10px] text-slate-500">Linked Docs</div>
                  <div className="text-lg text-amber-300 tabular-nums">{graphData.stats.documents}</div>
                </div>
                <div className="p-2.5 bg-void border border-white/10 rounded-sm">
                  <div className="text-[10px] text-slate-500">Branches</div>
                  <div className="text-lg text-sky-300 tabular-nums">{graphData.stats.branches}</div>
                </div>
                <div className="p-2.5 bg-void border border-white/10 rounded-sm">
                  <div className="text-[10px] text-slate-500">Leaves / Vines</div>
                  <div className="text-lg text-teal-300 tabular-nums">
                    {graphData.stats.leaves} / {graphData.stats.vines}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openScoutForNode({})}
                className="w-full py-2.5 bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/50 text-teal-200 text-xs font-mono uppercase tracking-wider rounded-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Compass className="w-3.5 h-3.5" />
                Deploy Scout Pathfinder
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
