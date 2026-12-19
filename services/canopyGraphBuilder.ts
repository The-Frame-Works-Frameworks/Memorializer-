import type {
  Archive,
  BrainEntity,
  EntityConnection,
  EntityType,
  RelationType,
  ScoutActionStep,
  ScoutGuideDossier,
  SourceDocument,
  WorkItem,
} from '../types';

export type GraphViewTopology = 'canopy' | 'mesh';

export type CanopyNodeKind =
  | 'root'
  | 'limb'
  | 'document'
  | 'branch'
  | 'leaf'
  | 'vine';

export type CanopyEdgeKind =
  | 'trunk'
  | 'cites'
  | 'branch_of'
  | 'leaf_of'
  | 'vine_link'
  | 'relation';

export interface CanopyLayerVisibility {
  documents: boolean;
  branches: boolean;
  leaves: boolean;
  vines: boolean;
  bridges: boolean;
}

export interface CanopyGraphNode {
  id: string;
  kind: CanopyNodeKind;
  label: string;
  subtitle?: string;
  ringTier: number; // 0=root, 1=limb, 1.5=document, 2=branch, 3=leaf, 4+=vine
  radius: number;
  color: string;
  entity?: BrainEntity;
  document?: SourceDocument;
  isVirtualDoc?: boolean;
  citingEntityIds?: string[];
  branchKind?: 'component' | 'invariant';
  branchDescription?: string;
  parentEntityId?: string;
  workItem?: WorkItem;
  scoutDossier?: ScoutGuideDossier;
  scoutStep?: ScoutActionStep;
  // d3 simulation mutable coordinates
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  fx?: number | null;
  fy?: number | null;
}

export interface CanopyGraphEdge {
  id: string;
  source: string | CanopyGraphNode;
  target: string | CanopyGraphNode;
  kind: CanopyEdgeKind;
  label?: string;
  relationType?: RelationType;
  color: string;
  dashed?: boolean;
  curvature?: number;
}

export interface CanopyGraphBuildResult {
  nodes: CanopyGraphNode[];
  edges: CanopyGraphEdge[];
  stats: {
    limbs: number;
    documents: number;
    branches: number;
    leaves: number;
    vines: number;
    bridges: number;
  };
}

export const RELATION_COLORS: Record<RelationType, string> = {
  'builds on': '#d4af37',
  'part of': '#818cf8',
  uses: '#10b981',
  'evolved into': '#f59e0b',
  'shares invariant with': '#ec4899',
};

export const ENTITY_TYPE_COLORS: Record<EntityType, string> = {
  Framework: '#d4af37',
  Product: '#38bdf8',
  Build: '#34d399',
  Plan: '#a78bfa',
  Goal: '#fbbf24',
  Theory: '#e879f9',
  Tool: '#fb923c',
  Insight: '#94a3b8',
  'Business Idea': '#4ade80',
  Organism: '#10b981',
};

export function getWorkItemLeafColor(item: WorkItem): string {
  if (item.blocked) return '#fb7185';
  switch (item.status) {
    case 'Done':
      return '#34d399';
    case 'In progress':
    case 'Claimed':
      return '#38bdf8';
    case 'Needs approval':
      return '#f59e0b';
    case 'Ready':
    default:
      return '#a3e635';
  }
}

function normalizeDocKey(rawName: string): string {
  return String(rawName || '').trim().toLowerCase();
}

export function buildCanopyGraphData(params: {
  archive: Archive;
  topology: GraphViewTopology;
  selectedType: EntityType | 'all';
  selectedRelation: RelationType | 'all';
  layers: CanopyLayerVisibility;
}): CanopyGraphBuildResult {
  const { archive, topology, selectedType, selectedRelation, layers } = params;
  const nodes: CanopyGraphNode[] = [];
  const edges: CanopyGraphEdge[] = [];
  const nodeIds = new Set<string>();

  const addNode = (node: CanopyGraphNode) => {
    if (nodeIds.has(node.id)) return;
    nodeIds.add(node.id);
    nodes.push(node);
  };

  // 1. Filtered Project Limbs (Entities)
  const filteredEntities = (archive.entities || []).filter(
    (e) => selectedType === 'all' || e.type === selectedType
  );
  const filteredEntityIds = new Set(filteredEntities.map((e) => e.id));

  // Root Heartwood Anchor (active in canopy topology)
  const ROOT_ID = 'canopy-heartwood-root';
  if (topology === 'canopy') {
    addNode({
      id: ROOT_ID,
      kind: 'root',
      label: archive.appConfig?.appTitle || 'A.D.A.M.S BRAIN',
      subtitle: 'Heartwood Core',
      ringTier: 0,
      radius: 22,
      color: '#d4af37',
    });
  }

  filteredEntities.forEach((entity) => {
    const entityNodeId = `entity:${entity.id}`;
    addNode({
      id: entityNodeId,
      kind: 'limb',
      label: entity.name,
      subtitle: `${entity.type} · ${entity.status}`,
      ringTier: 1,
      radius: 13,
      color: ENTITY_TYPE_COLORS[entity.type] || '#d4af37',
      entity,
    });

    if (topology === 'canopy') {
      edges.push({
        id: `trunk->${entity.id}`,
        source: ROOT_ID,
        target: entityNodeId,
        kind: 'trunk',
        color: '#d4af37',
      });
    }
  });

  // 2. Document Bark Nodes (SourceDocuments + unique entity.sourceFiles citations)
  let documentCount = 0;
  if (layers.documents || topology === 'mesh') {
    const docMapByKey = new Map<
      string,
      {
        nodeId: string;
        label: string;
        doc?: SourceDocument;
        isVirtual: boolean;
        citingEntityIds: string[];
      }
    >();

    (archive.sourceDocuments || []).forEach((doc) => {
      const key = normalizeDocKey(doc.name);
      if (!key) return;
      if (!docMapByKey.has(key)) {
        docMapByKey.set(key, {
          nodeId: `doc:${doc.id}`,
          label: doc.name,
          doc,
          isVirtual: false,
          citingEntityIds: [],
        });
      }
    });

    filteredEntities.forEach((entity) => {
      (entity.sourceFiles || []).forEach((fileName) => {
        const cleanName = String(fileName || '').trim();
        const key = normalizeDocKey(cleanName);
        if (!key) return;
        let entry = docMapByKey.get(key);
        if (!entry) {
          entry = {
            nodeId: `doc-ref:${key}`,
            label: cleanName,
            isVirtual: true,
            citingEntityIds: [],
          };
          docMapByKey.set(key, entry);
        }
        if (!entry.citingEntityIds.includes(entity.id)) {
          entry.citingEntityIds.push(entity.id);
        }
      });
    });

    docMapByKey.forEach((entry) => {
      // If entity type filter is active in mesh mode, keep docs cited by visible entities or all if 'all'
      if (
        selectedType !== 'all' &&
        entry.citingEntityIds.length === 0 &&
        topology === 'mesh'
      ) {
        return;
      }
      documentCount += 1;
      addNode({
        id: entry.nodeId,
        kind: 'document',
        label: entry.label,
        subtitle: entry.doc?.origin
          ? `Doc · ${entry.doc.origin}`
          : entry.isVirtual
          ? 'Cited Source File'
          : 'Source Document',
        ringTier: 1.55,
        radius: 9,
        color: '#f59e0b',
        document: entry.doc,
        isVirtualDoc: entry.isVirtual,
        citingEntityIds: entry.citingEntityIds,
      });

      if (entry.citingEntityIds.length > 0) {
        entry.citingEntityIds.forEach((entId) => {
          edges.push({
            id: `cite:${entId}->${entry.nodeId}`,
            source: `entity:${entId}`,
            target: entry.nodeId,
            kind: 'cites',
            label: topology === 'mesh' ? 'cites' : undefined,
            color: '#f59e0b',
            dashed: true,
          });
        });
      } else if (topology === 'canopy') {
        edges.push({
          id: `root->${entry.nodeId}`,
          source: ROOT_ID,
          target: entry.nodeId,
          kind: 'cites',
          color: '#f59e0b',
          dashed: true,
        });
      }
    });
  }

  // 3. Cross-Entity Bridges / Relations
  let bridgeCount = 0;
  if (topology === 'mesh' || layers.bridges) {
    (archive.connections || []).forEach((conn: EntityConnection) => {
      if (!filteredEntityIds.has(conn.sourceId) || !filteredEntityIds.has(conn.targetId)) {
        return;
      }
      if (selectedRelation !== 'all' && conn.relationType !== selectedRelation) {
        return;
      }
      bridgeCount += 1;
      edges.push({
        id: `rel:${conn.id}`,
        source: `entity:${conn.sourceId}`,
        target: `entity:${conn.targetId}`,
        kind: 'relation',
        label: conn.relationType,
        relationType: conn.relationType,
        color: RELATION_COLORS[conn.relationType] || '#64748b',
        dashed: topology === 'canopy',
      });
    });
  }

  // 4. Living Canopy Branches, Task Leaves, and Scout Action Vines (only in 'canopy' topology)
  let branchCount = 0;
  let leafCount = 0;
  let vineCount = 0;

  if (topology === 'canopy') {
    const branchIdByEntityAndName = new Map<string, string>();

    if (layers.branches) {
      filteredEntities.forEach((entity) => {
        const entityNodeId = `entity:${entity.id}`;
        (entity.components || []).slice(0, 6).forEach((comp, idx) => {
          const branchId = `branch:comp:${entity.id}:${comp.id || idx}`;
          branchCount += 1;
          branchIdByEntityAndName.set(
            `${entity.id}::${normalizeDocKey(comp.name)}`,
            branchId
          );
          addNode({
            id: branchId,
            kind: 'branch',
            label: comp.name,
            subtitle: 'Component Branch',
            ringTier: 2,
            radius: 7,
            color: '#38bdf8',
            branchKind: 'component',
            branchDescription: comp.description,
            parentEntityId: entity.id,
          });
          edges.push({
            id: `b:${entity.id}->${branchId}`,
            source: entityNodeId,
            target: branchId,
            kind: 'branch_of',
            color: '#38bdf8',
          });
        });

        (entity.invariants || []).slice(0, 4).forEach((inv, idx) => {
          const branchId = `branch:inv:${entity.id}:${inv.id || idx}`;
          branchCount += 1;
          addNode({
            id: branchId,
            kind: 'branch',
            label: inv.name,
            subtitle: 'Taxonomy / Invariant',
            ringTier: 2,
            radius: 6.5,
            color: '#a78bfa',
            branchKind: 'invariant',
            branchDescription: inv.rule,
            parentEntityId: entity.id,
          });
          edges.push({
            id: `i:${entity.id}->${branchId}`,
            source: entityNodeId,
            target: branchId,
            kind: 'branch_of',
            color: '#a78bfa',
          });
        });
      });
    }

    // Match WorkItems to entity limbs (or fallback to root if 'all')
    const workItemNodeIdById = new Map<string, string>();
    const entityIdByName = new Map<string, string>();
    filteredEntities.forEach((e) => {
      entityIdByName.set(normalizeDocKey(e.name), e.id);
    });

    if (layers.leaves) {
      (archive.workItems || []).forEach((item) => {
        const resolvedEntityId = filteredEntityIds.has(item.entityId)
          ? item.entityId
          : entityIdByName.get(normalizeDocKey(item.entityName));

        if (!resolvedEntityId && selectedType !== 'all') {
          return;
        }

        const leafId = `leaf:${item.id}`;
        leafCount += 1;
        workItemNodeIdById.set(item.id, leafId);

        // Prefer attaching leaf under a matching component branch if one matches keywords, else entity limb, else root
        let parentNodeId = resolvedEntityId ? `entity:${resolvedEntityId}` : ROOT_ID;
        if (resolvedEntityId && layers.branches) {
          const titleLower = normalizeDocKey(item.title);
          const parentEntity = filteredEntities.find((e) => e.id === resolvedEntityId);
          const matchedComp = (parentEntity?.components || []).find((c) => {
            const cName = normalizeDocKey(c.name);
            return cName.length > 2 && titleLower.includes(cName);
          });
          if (matchedComp) {
            const candidateBranchId = branchIdByEntityAndName.get(
              `${resolvedEntityId}::${normalizeDocKey(matchedComp.name)}`
            );
            if (candidateBranchId && nodeIds.has(candidateBranchId)) {
              parentNodeId = candidateBranchId;
            }
          }
        }

        addNode({
          id: leafId,
          kind: 'leaf',
          label: item.title,
          subtitle: `${item.status} · ${Math.round(item.completionPct ?? 0)}%`,
          ringTier: 3,
          radius: 8,
          color: getWorkItemLeafColor(item),
          workItem: item,
          parentEntityId: resolvedEntityId,
        });

        edges.push({
          id: `leaf:${parentNodeId}->${leafId}`,
          source: parentNodeId,
          target: leafId,
          kind: 'leaf_of',
          color: getWorkItemLeafColor(item),
        });
      });
    }

    // 5. Granular Singular Action Vines (from Scout Agent Dossiers)
    if (layers.vines) {
      (archive.scoutGuides || []).forEach((dossier, dIdx) => {
        // Choose highest-specificity anchor: WorkItem Leaf > Component Branch > Entity Limb > Root
        let anchorId = ROOT_ID;
        if (dossier.linkedWorkItemId && workItemNodeIdById.has(dossier.linkedWorkItemId)) {
          anchorId = workItemNodeIdById.get(dossier.linkedWorkItemId)!;
        } else if (
          dossier.linkedEntityId &&
          dossier.linkedComponentName &&
          branchIdByEntityAndName.has(
            `${dossier.linkedEntityId}::${normalizeDocKey(dossier.linkedComponentName)}`
          )
        ) {
          anchorId = branchIdByEntityAndName.get(
            `${dossier.linkedEntityId}::${normalizeDocKey(dossier.linkedComponentName)}`
          )!;
        } else if (dossier.linkedEntityId && nodeIds.has(`entity:${dossier.linkedEntityId}`)) {
          anchorId = `entity:${dossier.linkedEntityId}`;
        } else if (selectedType !== 'all') {
          return;
        }

        let prevNodeId = anchorId;
        const steps = [...(dossier.steps || [])].sort(
          (a, b) => (a.stepNumber || 0) - (b.stepNumber || 0)
        );
        steps.forEach((step, sIdx) => {
          const vineNodeId = `vine:${dossier.id}:${step.id || sIdx}`;
          vineCount += 1;
          addNode({
            id: vineNodeId,
            kind: 'vine',
            label: `${step.stepNumber}. ${step.actionVerb} ${step.controlName}`,
            subtitle: step.isInSubMenu
              ? `Sub-Menu · ${step.subMenuPath || step.locationArea}`
              : step.locationArea,
            ringTier: 4 + sIdx * 0.45,
            radius: 6.5,
            color: '#2dd4bf',
            scoutDossier: dossier,
            scoutStep: step,
            parentEntityId: dossier.linkedEntityId,
          });

          edges.push({
            id: `vine-edge:${prevNodeId}->${vineNodeId}`,
            source: prevNodeId,
            target: vineNodeId,
            kind: 'vine_link',
            color: '#2dd4bf',
            curvature: ((dIdx + sIdx) % 2 === 0 ? 1 : -1) * 0.34,
          });
          prevNodeId = vineNodeId;
        });
      });
    }
  }

  return {
    nodes,
    edges,
    stats: {
      limbs: filteredEntities.length,
      documents: documentCount,
      branches: branchCount,
      leaves: leafCount,
      vines: vineCount,
      bridges: bridgeCount,
    },
  };
}
