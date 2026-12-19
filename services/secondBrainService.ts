import type {
  Archive,
  BrainEntity,
  Category,
  ConversationSnippet,
  EntityComponent,
  EntityConnection,
  EntityInvariant,
  EntityStatus,
  EntityType,
  EntityVersion,
  RelationType,
  SubCategory,
} from '../types';
import { ensureAgentsAndWorkQueuePopulated } from './agentHarnessService';
import { ensureHopfManifoldSynchronized } from './hopfManifoldService';

export const ENTITY_TYPES: EntityType[] = [
  'Framework',
  'Product',
  'Build',
  'Plan',
  'Goal',
  'Theory',
  'Tool',
  'Insight',
  'Business Idea',
  'Organism',
];

export const ENTITY_STATUSES: EntityStatus[] = [
  'idea',
  'in progress',
  'paused',
  'done',
];

export const RELATION_TYPES: RelationType[] = [
  'builds on',
  'part of',
  'uses',
  'evolved into',
  'shares invariant with',
];

export const normalizeKey = (str: string): string =>
  str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const mapSnippetCategoryToEntityType = (
  cat: ConversationSnippet['category']
): EntityType => {
  switch (cat) {
    case 'framework':
    case 'construct':
      return 'Framework';
    case 'app':
      return 'Product';
    case 'code':
    case 'database':
    case 'graph':
      return 'Build';
    case 'project':
    case 'timeline':
      return 'Plan';
    case 'prompt':
      return 'Goal';
    case 'theory':
    case 'white_paper':
      return 'Theory';
    case 'tool':
      return 'Tool';
    case 'business_idea':
      return 'Business Idea';
    case 'insight':
    case 'response':
    default:
      return 'Insight';
  }
};

const extractTitleFromSnippet = (snippet: string, fallback: string): string => {
  const firstLine = snippet
    .split('\n')
    .map((l) => l.replace(/^[#*>-]+\s*/, '').trim())
    .find((l) => l.length > 3);
  if (!firstLine) return fallback;
  const cleaned = firstLine.replace(/^["']|["']$/g, '');
  return cleaned.length > 64 ? `${cleaned.slice(0, 61)}...` : cleaned;
};

/**
 * Ensures any Archive (including legacy archives loaded from Firestore or localStorage)
 * has a populated Second Brain (`entities` and `connections`) derived from its inventory
 * and categories if none exist yet, and resolves cross-entity component links.
 */
export const ensureSecondBrainPopulated = (archive: Archive): Archive => {
  const today = new Date().toISOString().split('T')[0];
  let entities: BrainEntity[] = Array.isArray(archive.entities)
    ? [...archive.entities]
    : [];
  let connections: EntityConnection[] = Array.isArray(archive.connections)
    ? [...archive.connections]
    : [];

  if (entities.length === 0 && archive.globalInventory?.length > 0) {
    const entityMap = new Map<string, BrainEntity>();

    // First create entities from Categories & SubCategories as higher-level Frameworks/Plans/Products
    archive.categories.forEach((cat, cIdx) => {
      if (cat.readOnly || cat.id === 'cat-squid-reference') return;
      const catEntityId = `entity-cat-${cat.id || cIdx}`;
      const catSourceSnippets = archive.globalInventory.filter((s) =>
        cat.items.includes(s.id)
      );
      const sourceFiles = Array.from(
        new Set(catSourceSnippets.map((s) => s.sourceFile).filter(Boolean))
      );

      const subComponents: EntityComponent[] = cat.subCategories.map((sub) => ({
        id: `comp-sub-${sub.id}`,
        name: sub.title,
        description: sub.description || sub.manifest.slice(0, 140),
        status: 'in progress',
        firstSeen: today,
      }));

      const catEntity: BrainEntity = {
        id: catEntityId,
        name: cat.title,
        type: 'Framework',
        summary: cat.description || cat.manifest.slice(0, 240),
        status: 'in progress',
        firstSeen: today,
        lastSeen: today,
        sourceFiles: sourceFiles.length > 0 ? sourceFiles : ['Archive Cluster'],
        sourceSnippetIds: [...cat.items],
        components: subComponents,
        invariants: [
          {
            id: `inv-${catEntityId}-1`,
            name: `${cat.title} Core Principle`,
            rule: cat.description || `Maintains thematic coherence across ${cat.title}.`,
            kind: 'principle',
          },
        ],
        versions: [
          {
            version: 'v1.0',
            date: today,
            summary: `Initial synthesis of ${cat.title}`,
            changes: [`Clustered ${cat.items.length} direct items and ${cat.subCategories.length} sub-clusters.`],
            sourceFile: sourceFiles[0] || 'Archive',
          },
        ],
      };
      entityMap.set(normalizeKey(catEntity.name), catEntity);
    });

    // Next create or merge entities from globalInventory snippets
    archive.globalInventory.forEach((snip, idx) => {
      if (snip.readOnly || snip.id.startsWith('snip-squid-')) return;
      const rawName = extractTitleFromSnippet(
        snip.snippet,
        `${snip.category.replace('_', ' ')} #${idx + 1}`
      );
      const key = normalizeKey(rawName);
      const existing = entityMap.get(key);

      if (existing) {
        if (!existing.sourceFiles.includes(snip.sourceFile)) {
          existing.sourceFiles.push(snip.sourceFile);
        }
        if (!existing.sourceSnippetIds.includes(snip.id)) {
          existing.sourceSnippetIds.push(snip.id);
        }
        if (snip.previousVersions && snip.previousVersions.length > 0) {
          snip.previousVersions.forEach((pv, vIdx) => {
            existing.versions.push({
              version: `v1.${existing.versions.length + vIdx}`,
              date: today,
              summary: pv.slice(0, 160),
              changes: ['Iterative refinement recorded in chat logs'],
              sourceFile: snip.sourceFile,
            });
          });
        }
      } else {
        const entityId = `entity-snip-${snip.id || idx}`;
        const versions: EntityVersion[] = [];
        if (snip.previousVersions && snip.previousVersions.length > 0) {
          snip.previousVersions.forEach((pv, pvIdx) => {
            versions.push({
              version: `v0.${pvIdx + 1}`,
              date: today,
              summary: pv.slice(0, 180),
              changes: ['Earlier version extracted from source logs'],
              sourceFile: snip.sourceFile,
            });
          });
        }
        versions.push({
          version: `v${versions.length + 1}.0`,
          date: today,
          summary: snip.snippet.slice(0, 200),
          changes: ['Current consolidated specification'],
          sourceFile: snip.sourceFile,
        });

        const newEntity: BrainEntity = {
          id: entityId,
          name: rawName,
          type: mapSnippetCategoryToEntityType(snip.category),
          summary: snip.snippet,
          status: snip.category === 'business_idea' || snip.category === 'prompt' ? 'idea' : 'in progress',
          firstSeen: snip.timestamp || today,
          lastSeen: snip.timestamp || today,
          sourceFiles: [snip.sourceFile],
          sourceSnippetIds: [snip.id],
          components: [],
          invariants: [
            {
              id: `inv-${entityId}-1`,
              name: 'Source Fidelity',
              rule: `Preserves core logic from ${snip.sourceFile}`,
              kind: 'rule',
            },
          ],
          versions,
        };
        entityMap.set(key, newEntity);
      }
    });

    entities = Array.from(entityMap.values());

    // Build initial connections from category membership
    archive.categories.forEach((cat) => {
      const parentEntity = entities.find(
        (e) => normalizeKey(e.name) === normalizeKey(cat.title)
      );
      if (!parentEntity) return;

      const allCatSnippetIds = new Set<string>([
        ...cat.items,
        ...cat.subCategories.flatMap((s) => s.items),
      ]);

      entities.forEach((ent) => {
        if (ent.id === parentEntity.id) return;
        if (ent.sourceSnippetIds.some((id) => allCatSnippetIds.has(id))) {
          connections.push({
            id: `conn-${ent.id}-${parentEntity.id}`,
            sourceId: ent.id,
            targetId: parentEntity.id,
            relationType: 'part of',
            description: `${ent.name} is cataloged within ${parentEntity.name}`,
          });
          if (!parentEntity.components.some((c) => c.entityId === ent.id || normalizeKey(c.name) === normalizeKey(ent.name))) {
            parentEntity.components.push({
              id: `comp-link-${ent.id}`,
              name: ent.name,
              description: ent.summary.slice(0, 140),
              entityId: ent.id,
              status: ent.status,
              firstSeen: ent.firstSeen,
            });
          }
        }
      });
    });
  }

  return enrichCrossReferences({
    ...archive,
    entities,
    connections,
  });
};

/**
 * Resolves component->entity links by matching names, and auto-discovers
 * `part of`, `uses`, and `shares invariant with` connections.
 */
export const enrichCrossReferences = (archive: Archive): Archive => {
  const entities = archive.entities || [];
  const entityByKey = new Map<string, BrainEntity>();
  const entityById = new Map<string, BrainEntity>();

  entities.forEach((e) => {
    entityByKey.set(normalizeKey(e.name), e);
    entityById.set(e.id, e);
  });

  const linkComponentsRecursive = (
    comps: EntityComponent[],
    ownerId: string
  ): EntityComponent[] => {
    return comps.map((c) => {
      const matched =
        (c.entityId && entityById.get(c.entityId)) ||
        entityByKey.get(normalizeKey(c.name));
      const linkedEntityId =
        matched && matched.id !== ownerId ? matched.id : c.entityId;
      return {
        ...c,
        entityId: linkedEntityId,
        status: c.status || matched?.status,
        firstSeen: c.firstSeen || matched?.firstSeen,
        subComponents: c.subComponents
          ? linkComponentsRecursive(c.subComponents, ownerId)
          : undefined,
      };
    });
  };

  const updatedEntities = entities.map((ent) => ({
    ...ent,
    components: linkComponentsRecursive(ent.components || [], ent.id),
    invariants: ent.invariants || [],
    versions:
      ent.versions && ent.versions.length > 0
        ? ent.versions
        : [
            {
              version: 'v1.0',
              date: ent.firstSeen || new Date().toISOString().split('T')[0],
              summary: ent.summary,
              changes: ['Initial captured state'],
              sourceFile: ent.sourceFiles?.[0],
            },
          ],
  }));

  const connMap = new Map<string, EntityConnection>();
  (archive.connections || []).forEach((c) => {
    if (entityById.has(c.sourceId) && entityById.has(c.targetId) && c.sourceId !== c.targetId) {
      const key = `${c.sourceId}::${c.targetId}::${c.relationType}`;
      connMap.set(key, c);
    }
  });

  // Ensure every component that links to another entity also has a `part of` or `uses` connection
  updatedEntities.forEach((ent) => {
    ent.components.forEach((comp) => {
      if (comp.entityId && entityById.has(comp.entityId) && comp.entityId !== ent.id) {
        const key = `${comp.entityId}::${ent.id}::part of`;
        const reverseUsesKey = `${ent.id}::${comp.entityId}::uses`;
        if (!connMap.has(key) && !connMap.has(reverseUsesKey)) {
          connMap.set(key, {
            id: `conn-part-${comp.entityId}-${ent.id}`,
            sourceId: comp.entityId,
            targetId: ent.id,
            relationType: 'part of',
            description: `${comp.name} is a component of ${ent.name}`,
          });
        }
      }
    });
  });

  // Discover shared invariants across entities
  const invariantOwners = new Map<string, { entityId: string; invName: string }[]>();
  updatedEntities.forEach((ent) => {
    ent.invariants.forEach((inv) => {
      const invKey = normalizeKey(inv.name);
      if (invKey.length < 4 || invKey === 'source fidelity') return;
      const list = invariantOwners.get(invKey) || [];
      list.push({ entityId: ent.id, invName: inv.name });
      invariantOwners.set(invKey, list);
    });
  });

  invariantOwners.forEach((owners) => {
    if (owners.length > 1) {
      for (let i = 0; i < owners.length; i++) {
        for (let j = i + 1; j < owners.length; j++) {
          const a = owners[i];
          const b = owners[j];
          if (a.entityId === b.entityId) continue;
          // Meaning 3 (SQUID Magnetometry) is unrelated to Meanings 1 & 2 and must never auto-link to them
          const involvesM3 =
            a.entityId === 'ent-squid-magnetometry-physics' ||
            b.entityId === 'ent-squid-magnetometry-physics';
          const involvesM1OrM2 =
            a.entityId === 'ent-squid-spatial-query-index' ||
            b.entityId === 'ent-squid-spatial-query-index' ||
            a.entityId === 'ent-squid-proxy-termux-gate' ||
            b.entityId === 'ent-squid-proxy-termux-gate';
          if (involvesM3 && involvesM1OrM2) continue;

          const k1 = `${a.entityId}::${b.entityId}::shares invariant with`;
          const k2 = `${b.entityId}::${a.entityId}::shares invariant with`;
          if (!connMap.has(k1) && !connMap.has(k2)) {
            connMap.set(k1, {
              id: `conn-inv-${a.entityId}-${b.entityId}`,
              sourceId: a.entityId,
              targetId: b.entityId,
              relationType: 'shares invariant with',
              sharedInvariant: a.invName,
              description: `Shares invariant: ${a.invName}`,
            });
          }
        }
      }
    }
  });

  return ensureHopfManifoldSynchronized(
    ensureAgentsAndWorkQueuePopulated({
      ...archive,
      entities: updatedEntities,
      connections: Array.from(connMap.values()),
    })
  );
};

const pickEarliestDate = (a: string, b: string): string => {
  if (!a) return b;
  if (!b) return a;
  return a <= b ? a : b;
};

const pickLatestDate = (a: string, b: string): string => {
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
};

/**
 * Merges a newly extracted Archive into an existing Second Brain Archive so knowledge
 * accumulates over time instead of starting over.
 * Deduplicates entities across sources, merges components, invariants, versions,
 * source files, and updates connections.
 */
export const mergeSecondBrainArchives = (
  existingRaw: Archive | null,
  incomingRaw: Archive
): Archive => {
  const incoming = ensureSecondBrainPopulated(incomingRaw);
  if (!existingRaw) {
    return incoming;
  }

  const existing = ensureSecondBrainPopulated(existingRaw);

  // 1. Merge Global Inventory
  const snippetIdMap = new Map<string, string>();
  const mergedInventory: ConversationSnippet[] = [...existing.globalInventory];

  incoming.globalInventory.forEach((incSnip) => {
    const dup = mergedInventory.find(
      (ex) =>
        normalizeKey(ex.snippet) === normalizeKey(incSnip.snippet) &&
        ex.sourceFile === incSnip.sourceFile
    );
    if (dup) {
      snippetIdMap.set(incSnip.id, dup.id);
      if (incSnip.previousVersions?.length) {
        dup.previousVersions = Array.from(
          new Set([...(dup.previousVersions || []), ...incSnip.previousVersions])
        );
      }
    } else {
      const newId = mergedInventory.some((s) => s.id === incSnip.id)
        ? `${incSnip.id}-${Date.now().toString(36)}`
        : incSnip.id;
      snippetIdMap.set(incSnip.id, newId);
      mergedInventory.push({ ...incSnip, id: newId });
    }
  });

  // 2. Merge Categories & SubCategories
  const mergedCategories: Category[] = existing.categories.map((c) => ({
    ...c,
    items: [...c.items],
    subCategories: c.subCategories.map((s) => ({ ...s, items: [...s.items] })),
  }));

  incoming.categories.forEach((incCat) => {
    const mappedCatItems = incCat.items.map((id) => snippetIdMap.get(id) || id);
    const existingCat = mergedCategories.find(
      (c) => normalizeKey(c.title) === normalizeKey(incCat.title)
    );

    if (existingCat) {
      existingCat.items = Array.from(new Set([...existingCat.items, ...mappedCatItems]));
      if (incCat.manifest && !existingCat.manifest.includes(incCat.manifest)) {
        existingCat.manifest = `${existingCat.manifest}\n\n---\n\n${incCat.manifest}`;
      }
      incCat.subCategories.forEach((incSub) => {
        const mappedSubItems = incSub.items.map((id) => snippetIdMap.get(id) || id);
        const existingSub = existingCat.subCategories.find(
          (s) => normalizeKey(s.title) === normalizeKey(incSub.title)
        );
        if (existingSub) {
          existingSub.items = Array.from(
            new Set([...existingSub.items, ...mappedSubItems])
          );
        } else {
          existingCat.subCategories.push({
            ...incSub,
            id: `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            items: mappedSubItems,
          });
        }
      });
    } else {
      mergedCategories.push({
        ...incCat,
        id: mergedCategories.some((c) => c.id === incCat.id)
          ? `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
          : incCat.id,
        items: mappedCatItems,
        subCategories: incCat.subCategories.map((sub) => ({
          ...sub,
          items: sub.items.map((id) => snippetIdMap.get(id) || id),
        })),
      });
    }
  });

  // 3. Merge Entities (Deduplicate by normalized name)
  const entityIdMap = new Map<string, string>();
  const mergedEntities: BrainEntity[] = existing.entities.map((e) => ({
    ...e,
    sourceFiles: [...e.sourceFiles],
    sourceSnippetIds: [...e.sourceSnippetIds],
    components: [...e.components],
    invariants: [...e.invariants],
    versions: [...e.versions],
  }));

  incoming.entities.forEach((incEnt) => {
    const key = normalizeKey(incEnt.name);
    const match = mergedEntities.find((ex) => normalizeKey(ex.name) === key);
    const mappedSnipIds = (incEnt.sourceSnippetIds || []).map(
      (id) => snippetIdMap.get(id) || id
    );

    if (match) {
      entityIdMap.set(incEnt.id, match.id);
      match.firstSeen = pickEarliestDate(match.firstSeen, incEnt.firstSeen);
      match.lastSeen = pickLatestDate(match.lastSeen, incEnt.lastSeen);
      match.sourceFiles = Array.from(
        new Set([...match.sourceFiles, ...(incEnt.sourceFiles || [])])
      );
      match.sourceSnippetIds = Array.from(
        new Set([...match.sourceSnippetIds, ...mappedSnipIds])
      );
      if (incEnt.summary && incEnt.summary.length > match.summary.length) {
        match.summary = incEnt.summary;
      }
      match.status = incEnt.status || match.status;

      // Merge components
      (incEnt.components || []).forEach((incComp) => {
        const exComp = match.components.find(
          (c) => normalizeKey(c.name) === normalizeKey(incComp.name)
        );
        if (exComp) {
          if (incComp.description.length > exComp.description.length) {
            exComp.description = incComp.description;
          }
          if (incComp.subComponents?.length) {
            const existingSubs = exComp.subComponents || [];
            incComp.subComponents.forEach((sc) => {
              if (!existingSubs.some((es) => normalizeKey(es.name) === normalizeKey(sc.name))) {
                existingSubs.push(sc);
              }
            });
            exComp.subComponents = existingSubs;
          }
        } else {
          match.components.push(incComp);
        }
      });

      // Merge invariants
      (incEnt.invariants || []).forEach((incInv) => {
        const exInv = match.invariants.find(
          (inv) =>
            normalizeKey(inv.name) === normalizeKey(incInv.name) ||
            normalizeKey(inv.rule) === normalizeKey(incInv.rule)
        );
        if (!exInv) {
          match.invariants.push(incInv);
        }
      });

      // Merge versions chronologically
      (incEnt.versions || []).forEach((incVer) => {
        const alreadyHas = match.versions.some(
          (v) => normalizeKey(v.summary) === normalizeKey(incVer.summary)
        );
        if (!alreadyHas) {
          match.versions.push({
            ...incVer,
            version: `v${match.versions.length + 1}.0`,
          });
        }
      });
    } else {
      const newEntId = mergedEntities.some((e) => e.id === incEnt.id)
        ? `ent-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        : incEnt.id;
      entityIdMap.set(incEnt.id, newEntId);
      mergedEntities.push({
        ...incEnt,
        id: newEntId,
        sourceSnippetIds: mappedSnipIds,
      });
    }
  });

  // 4. Merge Connections (remapping entity IDs)
  const mergedConnections: EntityConnection[] = [...existing.connections];
  incoming.connections.forEach((incConn) => {
    const sourceId = entityIdMap.get(incConn.sourceId) || incConn.sourceId;
    const targetId = entityIdMap.get(incConn.targetId) || incConn.targetId;
    if (sourceId === targetId) return;
    const existsConn = mergedConnections.some(
      (c) =>
        c.sourceId === sourceId &&
        c.targetId === targetId &&
        c.relationType === incConn.relationType
    );
    if (!existsConn) {
      mergedConnections.push({
        ...incConn,
        id: `conn-${sourceId}-${targetId}-${incConn.relationType.replace(/\s+/g, '-')}`,
        sourceId,
        targetId,
      });
    }
  });

  const combinedManifest = existing.globalManifest
    ? `${existing.globalManifest}\n\n---\n\n### Incremental A.D.A.M.S BRAIN Update (${new Date().toISOString().split('T')[0]})\n${incoming.globalManifest}`
    : incoming.globalManifest;

  // 5. Merge Source Documents (deduplicating by normalized name)
  const docMap = new Map<string, NonNullable<Archive['sourceDocuments']>[number]>();
  (existing.sourceDocuments || []).forEach((doc) => {
    docMap.set(normalizeKey(doc.name), doc);
  });
  (incoming.sourceDocuments || []).forEach((doc) => {
    const key = normalizeKey(doc.name);
    const prev = docMap.get(key);
    if (!prev || doc.content.length >= prev.content.length) {
      docMap.set(key, doc);
    }
  });

  // 6. Merge Generated Images
  const existingImages = existing.generatedImages || [];
  const incomingImages = incoming.generatedImages || [];
  const mergedImages = [
    ...incomingImages,
    ...existingImages.filter((ex) => !incomingImages.some((inc) => inc.id === ex.id)),
  ];

  return enrichCrossReferences({
    categories: mergedCategories,
    globalInventory: mergedInventory,
    globalManifest: combinedManifest,
    entities: mergedEntities,
    connections: mergedConnections,
    sourceDocuments: Array.from(docMap.values()),
    appConfig: incoming.appConfig || existing.appConfig,
    generatedImages: mergedImages,
    workItems: existing.workItems,
    claimLog: existing.claimLog,
    agents: existing.agents,
    retrievalAgents: existing.retrievalAgents,
    hiveActivity: existing.hiveActivity,
    playbooks: existing.playbooks,
    approvals: existing.approvals,
    runs: existing.runs,
    holonNodes: existing.holonNodes,
    holonHistory: existing.holonHistory,
    holonReceipts: existing.holonReceipts,
    vaultSecrets: existing.vaultSecrets,
    learnedLessons: existing.learnedLessons,
    conversationSummaries: {
      ...(existing.conversationSummaries || {}),
      ...(incoming.conversationSummaries || {}),
    },
    axiomaticSyntheses: incoming.axiomaticSyntheses || existing.axiomaticSyntheses,
    auraTelemetry: incoming.auraTelemetry || existing.auraTelemetry,
    thresholdHistory: incoming.thresholdHistory || existing.thresholdHistory,
    hopfIndex: {
      ...(existing.hopfIndex || {}),
      ...(incoming.hopfIndex || {}),
    },
    mathCheckReports: {
      ...(existing.mathCheckReports || {}),
      ...(incoming.mathCheckReports || {}),
    },
    paradoxJunctions: incoming.paradoxJunctions || existing.paradoxJunctions,
    adamTurnState: incoming.adamTurnState || existing.adamTurnState,
    streamEvents: incoming.streamEvents || existing.streamEvents,
    connectorItems: incoming.connectorItems || existing.connectorItems,
    discoveredApis: incoming.discoveredApis || existing.discoveredApis,
    termuxTelemetry: incoming.termuxTelemetry || existing.termuxTelemetry,
    termuxCommands: incoming.termuxCommands || existing.termuxCommands,
    termuxContainers: incoming.termuxContainers || existing.termuxContainers,
    codeEvolutions: incoming.codeEvolutions || existing.codeEvolutions,
  });
};

/**
 * Calculates a synergy matrix between all entities in the brain based on shared invariants,
 * components, and source file overlaps. Used to prioritize synthesis by A.D.A.M.
 */
export const computeBrainSynergyMatrix = (archive: Archive) => {
  const entities = archive.entities || [];
  if (entities.length < 2) return [];

  const matrix: { sourceId: string; targetId: string; score: number; reason: string }[] = [];

  for (let i = 0; i < entities.length; i++) {
    for (let j = i + 1; j < entities.length; j++) {
      const e1 = entities[i];
      const e2 = entities[j];

      let score = 0;
      const overlaps: string[] = [];

      // 1. Invariant Overlap (High weight)
      const inv1 = new Set(e1.invariants.map((v) => normalizeKey(v.name)));
      const inv2 = new Set(e2.invariants.map((v) => normalizeKey(v.name)));
      const sharedInvs = [...inv1].filter((v) => inv2.has(v));
      if (sharedInvs.length > 0) {
        score += sharedInvs.length * 25;
        overlaps.push(`${sharedInvs.length} shared invariants`);
      }

      // 2. Component/Entity Link Overlap
      const comp1 = new Set(e1.components.map((c) => c.entityId).filter(Boolean));
      const comp2 = new Set(e2.components.map((c) => c.entityId).filter(Boolean));
      const sharedComps = [...comp1].filter((c) => comp2.has(c));
      if (sharedComps.length > 0) {
        score += sharedComps.length * 15;
        overlaps.push(`${sharedComps.length} shared components`);
      }

      // 3. Source File Overlap
      const src1 = new Set(e1.sourceFiles);
      const src2 = new Set(e2.sourceFiles);
      const sharedSrcs = [...src1].filter((s) => src2.has(s));
      if (sharedSrcs.length > 0) {
        score += sharedSrcs.length * 10;
        overlaps.push(`Linked via ${sharedSrcs[0]}`);
      }

      if (score > 0) {
        matrix.push({
          sourceId: e1.id,
          targetId: e2.id,
          score: Math.min(100, score),
          reason: overlaps.join(', '),
        });
      }
    }
  }

  return matrix.sort((a, b) => b.score - a.score);
};
