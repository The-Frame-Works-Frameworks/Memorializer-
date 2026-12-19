import type {
  Archive,
  BrainEntity,
  BusinessCanvas,
  EntityConnection,
  HolonNode,
  HolonTreeSnapshot,
  LearnedLesson,
  WorkItem,
} from '../types';
import {
  computeBrainSynergyMatrix,
  normalizeKey,
} from './secondBrainService';

export interface UpgradeCatalogItem {
  id: string;
  title: string;
  description: string;
  impact: 'High' | 'Medium' | 'Low';
  complexity: 'Simple' | 'Modular' | 'Architectural';
  category: 'Governance' | 'Synthesis' | 'UX' | 'Security' | 'Autonomous';
  defaultActive?: boolean;
  actionLabel: string;
}

export const UPGRADE_CATALOG: UpgradeCatalogItem[] = [
  {
    id: 'genealogy-map',
    title: 'Invariant Genealogy Map',
    description:
      'Visualizes how invariants flow from source frameworks into organisms and tracks the evolution of core logic.',
    impact: 'High',
    complexity: 'Architectural',
    category: 'Synthesis',
    actionLabel: 'Inspect Genealogy',
  },
  {
    id: 'monetization-oracle',
    title: 'Monetization Oracle',
    description:
      'Dynamically calculates Monetization Score, market fit, and TAM leverage across frameworks, organisms, and queued tasks.',
    impact: 'High',
    complexity: 'Modular',
    category: 'Autonomous',
    actionLabel: 'Run Oracle Scoring',
  },
  {
    id: 'recursive-holons',
    title: 'Recursive Sub-Holon Spawning',
    description:
      'Enables nesting holons deeper than 2 layers, spawning specialized micro-teams for invariant extraction.',
    impact: 'Medium',
    complexity: 'Architectural',
    category: 'Governance',
    actionLabel: 'Spawn Sub-Holon',
  },
  {
    id: 'conflict-resolver',
    title: 'Epistemic Conflict Resolver',
    description:
      'Mediates between Analyst and Builder assertions when invariant checks fail or Paradox Junctions stall.',
    impact: 'Medium',
    complexity: 'Modular',
    category: 'Autonomous',
    actionLabel: 'Resolve Conflicts',
  },
  {
    id: 'playbook-evolution',
    title: 'Autonomous Playbook Evolution',
    description:
      'Updates playbook markdown based on completed runs, accepted verdicts, and distilled learned lessons.',
    impact: 'High',
    complexity: 'Simple',
    category: 'Autonomous',
    actionLabel: 'Evolve Playbooks',
  },
  {
    id: 'vector-retrieval',
    title: 'Contextual Vector Retrieval',
    description:
      'Uses semantic embeddings & Hopf-T2 resonance to pull relevant snippets into planning and synthesis.',
    impact: 'High',
    complexity: 'Architectural',
    category: 'Autonomous',
    actionLabel: 'Semantic Probe',
  },
  {
    id: 'dynamic-scaling',
    title: 'Dynamic Charter Scaling',
    description:
      'Automatically adjusts token and USD spend limits on holon charters based on active Work Queue priorities.',
    impact: 'Medium',
    complexity: 'Simple',
    category: 'Governance',
    actionLabel: 'Auto-Scale Charters',
  },
  {
    id: 'holographic-render',
    title: 'Holographic Organism Renderer',
    description:
      'Three.js 3D topological geometry projection for synthesized organisms, entities, and structural invariants.',
    impact: 'Low',
    complexity: 'Architectural',
    category: 'UX',
    actionLabel: 'Open 3D Hologram',
  },
  {
    id: 'api-sandbox',
    title: 'External API Sandbox',
    description:
      'Vault-linked sandbox verifying API keys against real-world endpoints under T0-T3 Critical Gate policy.',
    impact: 'High',
    complexity: 'Modular',
    category: 'Security',
    actionLabel: 'Open API Sandbox',
  },
  {
    id: 'synergy-heatmap',
    title: 'Synergy Heatmap Dashboard',
    description:
      'Interactive matrix showing synthesis potential and invariant overlap across every entity in the brain.',
    impact: 'Medium',
    complexity: 'Simple',
    category: 'UX',
    defaultActive: true,
    actionLabel: 'Inspect Heatmap',
  },
  {
    id: 'canvas-generator',
    title: 'Business Canvas Generator',
    description:
      'Generates 9-block Lean Business Canvases and launch tasks for every synthesized Organism and Framework.',
    impact: 'High',
    complexity: 'Modular',
    category: 'Synthesis',
    actionLabel: 'Generate Canvas',
  },
  {
    id: 'self-healing-infra',
    title: 'Self-Healing Provider Logic',
    description:
      'Automatic failover between Vertex AI and Gemini API keys plus provider health telemetry.',
    impact: 'Medium',
    complexity: 'Simple',
    category: 'Security',
    defaultActive: true,
    actionLabel: 'Check Failover',
  },
  {
    id: 'filter-hardening',
    title: 'Filter Hardening',
    description:
      'Content-scanning hygiene guard inspecting ingested docs and snippets for sensitive/law docs and exposed keys.',
    impact: 'Low',
    complexity: 'Simple',
    category: 'Security',
    actionLabel: 'Run Hygiene Scan',
  },
  {
    id: 'gov-transparency',
    title: 'Governance Transparency Ledger',
    description:
      'Unified audit log covering holon evolution snapshots, receipts, vault decisions, and phone pager challenges.',
    impact: 'Low',
    complexity: 'Simple',
    category: 'Governance',
    actionLabel: 'Open Ledger',
  },
  {
    id: 'multimodal-resonance',
    title: 'Multi-Modal Resonance Analyzer',
    description:
      'Analyzes images, audio, and screenshots inside Multimodal Studio for extractable architectural insights.',
    impact: 'Medium',
    complexity: 'Architectural',
    category: 'Autonomous',
    actionLabel: 'Launch Studio',
  },
  {
    id: 'dream-cycle',
    title: 'Agent "Dream" Cycle',
    description:
      'Associative discovery cycle that detects emergent cross-entity links and stages high-leverage fusion tasks.',
    impact: 'Medium',
    complexity: 'Modular',
    category: 'Autonomous',
    actionLabel: 'Run Dream Cycle',
  },
  {
    id: 'vault-injection',
    title: 'Vault-to-Environment Injection',
    description:
      'Passes scoped Vault policy handles into agent system prompts while sealing raw secrets server-side.',
    impact: 'High',
    complexity: 'Simple',
    category: 'Security',
    defaultActive: true,
    actionLabel: 'Inspect Scopes',
  },
  {
    id: 'mobile-capture',
    title: 'Mobile Capture PWA',
    description:
      'Installable PWA manifest, offline shell service worker, and Web Share Target for instant capture.',
    impact: 'Medium',
    complexity: 'Simple',
    category: 'UX',
    actionLabel: 'PWA & Capture Link',
  },
  {
    id: 'white-paper-export',
    title: 'White Paper PDF Export',
    description:
      'Generates formatted print-ready PDF / HTML and Markdown white papers for frameworks and organisms.',
    impact: 'Low',
    complexity: 'Simple',
    category: 'UX',
    actionLabel: 'Export White Paper',
  },
  {
    id: 'charter-editor',
    title: 'Interactive Charter Editor',
    description:
      'Fine-tune any holon’s token ceiling, USD spend caps, external tool access, and expansion permissions.',
    impact: 'Medium',
    complexity: 'Simple',
    category: 'Governance',
    actionLabel: 'Edit Charters',
  },
];

export const getEnabledUpgradeSet = (archive: Archive): Set<string> => {
  const base = new Set<string>(
    UPGRADE_CATALOG.filter((u) => u.defaultActive).map((u) => u.id)
  );
  (archive.enabledUpgrades || []).forEach((id) => base.add(id));
  return base;
};

export const markUpgradeActive = (archive: Archive, upgradeId: string): Archive => {
  const current = Array.from(new Set([...getEnabledUpgradeSet(archive), upgradeId]));
  const prevFlags = archive.appConfig?.featureFlags || {};
  const nextFlags = {
    ...prevFlags,
    ...(upgradeId === 'vector-retrieval' ? { enableHopfRetrieval: true } : {}),
    ...(upgradeId === 'self-healing-infra' ? { enableSelfHealingFailover: true } : {}),
    ...(upgradeId === 'filter-hardening' ? { enableContentFilterHardening: true } : {}),
    ...(upgradeId === 'recursive-holons' ? { enableRecursiveHolons: true } : {}),
    ...(upgradeId === 'dream-cycle' ? { enableDreamCycle: true } : {}),
  };

  return {
    ...archive,
    enabledUpgrades: current,
    appConfig: archive.appConfig
      ? { ...archive.appConfig, featureFlags: nextFlags }
      : {
          appTitle: 'A.D.A.M.S BRAIN',
          appSubtitle: 'Dynamic Knowledge System',
          accentColor: '#d4af37',
          voidColor: '#050507',
          customEntityTypes: [],
          customCategories: [],
          customSystemInstruction: '',
          customCss: '',
          customModules: [],
          featureFlags: nextFlags,
        },
  };
};

// ----------------------------------------------------------------------------
// 1. MONETIZATION ORACLE
// ----------------------------------------------------------------------------
export function computeEntityMonetizationScore(entity: BrainEntity): {
  score: number;
  tamTier: string;
  rationale: string;
} {
  const text = `${entity.name} ${entity.summary} ${(entity.invariants || [])
    .map((i) => `${i.name} ${i.rule}`)
    .join(' ')}`.toLowerCase();
  let score = 48;
  if (entity.type === 'Product' || entity.type === 'Organism' || entity.type === 'Business Idea') {
    score += 22;
  } else if (entity.type === 'Framework' || entity.type === 'Build') {
    score += 14;
  }
  const highSignalKeywords = [
    'api',
    'saas',
    'agent',
    'workflow',
    'automation',
    'enterprise',
    'security',
    'vault',
    'marketplace',
    'analytics',
    'platform',
    'b2b',
    'sdk',
    'deploy',
    'revenue',
    'monetiz',
  ];
  const matches = highSignalKeywords.filter((kw) => text.includes(kw));
  score += Math.min(24, matches.length * 4);
  if ((entity.components || []).length >= 2) score += 6;
  score = Math.min(99, Math.max(20, score));

  const tamTier =
    score >= 85
      ? '$50M+ Enterprise / Platform Wedge'
      : score >= 70
      ? '$10M–$50M B2B Prosumer SaaS'
      : '$1M–$10M Specialized Tooling';
  const rationale =
    matches.length > 0
      ? `Matched commercial signals: ${matches.slice(0, 4).join(', ')}`
      : `${entity.type} structure with ${(entity.components || []).length} components`;
  return { score, tamTier, rationale };
}

export function runMonetizationOracle(archive: Archive): {
  archive: Archive;
  scoredCount: number;
  topTargets: { entity: BrainEntity; score: number; tamTier: string; rationale: string }[];
  summary: string;
} {
  const entities = (archive.entities || []).filter((e) => !e.readOnly);
  const scoredEntities = entities
    .map((entity) => ({ entity, ...computeEntityMonetizationScore(entity) }))
    .sort((a, b) => b.score - a.score);

  const entityScoreMap = new Map(scoredEntities.map((s) => [s.entity.id, s.score]));

  const nextWorkItems: WorkItem[] = (archive.workItems || []).map((wi) => {
    const entScore = entityScoreMap.get(wi.entityId);
    if (entScore === undefined) return wi;
    const nextMoneyScore = Math.round((wi.moneyScore + entScore) / 2);
    const nextMarketFit = Number(Math.min(0.99, Math.max(wi.marketFit || 0.5, entScore / 100)).toFixed(2));
    return {
      ...wi,
      moneyScore: nextMoneyScore,
      marketFit: nextMarketFit,
      priority: Math.max(wi.priority, nextMoneyScore),
      updatedAt: new Date().toISOString(),
    };
  });

  const next = markUpgradeActive(
    {
      ...archive,
      workItems: nextWorkItems,
    },
    'monetization-oracle'
  );

  const top = scoredEntities[0];
  const summary = top
    ? `Scored ${scoredEntities.length} entities and updated ${nextWorkItems.length} queue items. Top wedge: "${top.entity.name}" (${top.score}/100 · ${top.tamTier}).`
    : `Monetization Oracle enabled across ${nextWorkItems.length} work items.`;

  return {
    archive: next,
    scoredCount: scoredEntities.length,
    topTargets: scoredEntities.slice(0, 8),
    summary,
  };
}

// ----------------------------------------------------------------------------
// 2. RECURSIVE SUB-HOLON SPAWNING (Layer 3+)
// ----------------------------------------------------------------------------
export function spawnRecursiveSubHolon(
  archive: Archive,
  parentId: string = 'holon-workers',
  specialtyName?: string
): { archive: Archive; spawned: HolonNode; summary: string } {
  const nodes = [...(archive.holonNodes || [])];
  const parent = nodes.find((n) => n.id === parentId) || nodes[0];
  const cleanName =
    (specialtyName || '').trim() ||
    `Invariant Micro-Cell #${nodes.filter((n) => !n.archived).length + 1}`;
  const existingChildId = `holon-sub-${normalizeKey(cleanName).replace(/\s+/g, '-')}`;

  const updatedNodes = nodes.map((n) =>
    n.id === parent?.id
      ? {
          ...n,
          kind: 'composite' as const,
          charter: {
            ...n.charter,
            canSpawnOrExpandChildren: true,
          },
        }
      : n
  );

  const already = updatedNodes.find((n) => n.id === existingChildId && !n.archived);
  const nowIso = new Date().toISOString();
  const newNode: HolonNode = already || {
    id: existingChildId,
    name: cleanName,
    kind: 'agent',
    parentId: parent?.id || 'holon-workers',
    roleLabel: 'Recursive Cell',
    contract: `Recursive Layer-3+ cell under ${parent?.name || 'Workers'} extracting conserved invariants & deliverables.`,
    charter: {
      maxSpendUsdPerTask: 0.75,
      maxSpendUsdPerDay: 4.5,
      maxTokensPerTask: 24000,
      maxTokensPerDay: 120000,
      allowedTools: [
        'search_brain',
        'read_entity',
        'add_component',
        'add_connection',
        'synthesize_organism',
        'calculate_synergy',
      ],
      canDelete: false,
      canTouchExternal: false,
      canSpawnOrExpandChildren: true,
    },
    organs: {
      proposer: 'gemini-3.1-flash-lite',
      checker: 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-pro-preview',
    },
    tasksSinceRotation: 0,
    rotationEveryTasks: 5,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    lastResultSummary: 'Spawned via Recursive Sub-Holon upgrade',
  };

  const finalNodes = already ? updatedNodes : [...updatedNodes, newNode];
  const snapshot: HolonTreeSnapshot = {
    snapshotNumber: (archive.holonHistory?.length || 0) + 1,
    id: `snap-nest-${Date.now()}`,
    timestamp: nowIso,
    actor: 'UpgradeNexus:RecursiveHolons',
    actionType: 'NEST',
    reason: `Enabled Layer 3+ nesting and spawned "${newNode.name}" under "${parent?.name || 'Root'}".`,
    nodes: finalNodes,
  };

  const next = markUpgradeActive(
    {
      ...archive,
      holonNodes: finalNodes,
      holonHistory: [...(archive.holonHistory || []), snapshot].slice(-30),
    },
    'recursive-holons'
  );

  return {
    archive: next,
    spawned: newNode,
    summary: snapshot.reason,
  };
}

// ----------------------------------------------------------------------------
// 3. EPISTEMIC CONFLICT RESOLVER
// ----------------------------------------------------------------------------
export function runEpistemicConflictResolver(archive: Archive): {
  archive: Archive;
  resolvedJunctions: number;
  createdMediationTasks: number;
  summary: string;
} {
  const blockedRuns = (archive.runs || []).filter(
    (r) =>
      r.state === 'BLOCKED' ||
      r.state === 'FAILED' ||
      r.events.some((ev) => (ev.verdicts || []).some((v) => !v.accepted))
  );
  const openJunctions = (archive.paradoxJunctions || []).filter(
    (j) => j.status === 'detected'
  );

  let resolvedJunctions = 0;
  const nextJunctions = (archive.paradoxJunctions || []).map((j) => {
    if (j.status !== 'detected') return j;
    resolvedJunctions++;
    return {
      ...j,
      status: 'lifted' as const,
      liftDimensionNote: `${j.liftDimensionNote} [Mediated via Epistemic Conflict Resolver: conserved invariant "${j.sharedInvariantCandidate}"]`,
    };
  });

  const existingTitles = new Set(
    (archive.workItems || []).map((w) => w.title.trim().toLowerCase())
  );
  const newTasks: WorkItem[] = [];
  const nowIso = new Date().toISOString();

  blockedRuns.slice(0, 3).forEach((run, idx) => {
    const title = `Mediate Conflict: ${run.workItemTitle}`;
    if (existingTitles.has(title.toLowerCase())) return;
    existingTitles.add(title.toLowerCase());
    newTasks.push({
      id: `work-conflict-${Date.now()}-${idx}`,
      entityId: run.holon_id || archive.entities?.[0]?.id || 'brain-conflict',
      entityName: run.workItemTitle,
      title,
      nextAction: `Reconcile Analyst invariant rejection with Builder draft from run ${run.id}.`,
      suggestedAgent: 'Epistemic Mediator (Director)',
      status: 'Ready',
      taskState: 'PENDING',
      priority: 86,
      moneyScore: 74,
      recency: 100,
      blocked: false,
      completionPct: 10,
      marketFit: 0.78,
      readiness: 0.9,
      effort: 2,
      leverage: 0.85,
      updatedAt: nowIso,
    });
  });

  const lesson: LearnedLesson = {
    id: `lesson-conflict-${Date.now()}`,
    topic: 'Conflict Mediation Sweep',
    lesson: `Lifted ${resolvedJunctions} Paradox Junction(s) and staged ${newTasks.length} Analyst-Builder mediation task(s) from ${blockedRuns.length} conflicted run(s).`,
    timestamp: nowIso,
  };

  const next = markUpgradeActive(
    {
      ...archive,
      paradoxJunctions: nextJunctions,
      workItems: [...newTasks, ...(archive.workItems || [])],
      learnedLessons: [lesson, ...(archive.learnedLessons || [])].slice(0, 80),
    },
    'conflict-resolver'
  );

  return {
    archive: next,
    resolvedJunctions,
    createdMediationTasks: newTasks.length,
    summary: lesson.lesson,
  };
}

// ----------------------------------------------------------------------------
// 4. AUTONOMOUS PLAYBOOK EVOLUTION
// ----------------------------------------------------------------------------
export function runAutonomousPlaybookEvolution(archive: Archive): {
  archive: Archive;
  evolvedCount: number;
  summary: string;
} {
  const lessons = archive.learnedLessons || [];
  const completedRuns = (archive.runs || []).filter((r) => r.state === 'DONE');
  const today = new Date().toISOString().slice(0, 10);

  const distilledBullets = [
    ...lessons.slice(0, 5).map((l) => `- [Lesson] ${l.lesson}`),
    ...completedRuns
      .slice(0, 3)
      .map(
        (r) =>
          `- [Run Provenance] "${r.workItemTitle}" passed in ${r.totalSteps} steps (${r.model}).`
      ),
  ];

  if (distilledBullets.length === 0) {
    distilledBullets.push(
      '- [Baseline Invariant] Always verify conserved invariants and cross-section auditor receipts before marking work Done.'
    );
  }

  let evolvedCount = 0;
  const playbooks = (archive.playbooks || []).map((pb) => {
    const missing = distilledBullets.filter((b) => !pb.markdown.includes(b));
    if (missing.length === 0) return pb;
    evolvedCount++;
    const header = `\n\n### Autonomous Evolution (${today})\n`;
    const nextMd = `${pb.markdown.trim()}${header}${missing.join('\n')}`.trim();
    return {
      ...pb,
      markdown: nextMd,
      updatedAt: today,
    };
  });

  const next = markUpgradeActive(
    {
      ...archive,
      playbooks,
    },
    'playbook-evolution'
  );

  return {
    archive: next,
    evolvedCount,
    summary: `Evolved ${evolvedCount} playbook(s) with ${distilledBullets.length} verified execution heuristic(s).`,
  };
}

// ----------------------------------------------------------------------------
// 5. DYNAMIC CHARTER SCALING
// ----------------------------------------------------------------------------
export function runDynamicCharterScaling(archive: Archive): {
  archive: Archive;
  scaledNodesCount: number;
  peakPriority: number;
  summary: string;
} {
  const readyWork = (archive.workItems || []).filter((w) => w.status !== 'Done');
  const peakPriority = readyWork.reduce((acc, w) => Math.max(acc, w.priority || 0), 50);
  const multiplier = peakPriority >= 90 ? 1.5 : peakPriority >= 75 ? 1.25 : 1.0;

  let scaledNodesCount = 0;
  const nextNodes = (archive.holonNodes || []).map((node) => {
    if (node.archived) return node;
    const baseTokens = Math.max(12000, node.charter.maxTokensPerTask || 16000);
    const scaledTokens = Math.min(128000, Math.round((baseTokens * multiplier) / 1000) * 1000);
    const scaledSpendTask = Number(
      Math.min(5.0, Math.max(0.25, (node.charter.maxSpendUsdPerTask || 0.5) * multiplier)).toFixed(2)
    );
    const scaledSpendDay = Number(
      Math.min(25.0, Math.max(1.5, (node.charter.maxSpendUsdPerDay || 2.0) * multiplier)).toFixed(2)
    );
    if (
      scaledTokens !== node.charter.maxTokensPerTask ||
      scaledSpendTask !== node.charter.maxSpendUsdPerTask
    ) {
      scaledNodesCount++;
    }
    return {
      ...node,
      charter: {
        ...node.charter,
        maxTokensPerTask: scaledTokens,
        maxSpendUsdPerTask: scaledSpendTask,
        maxSpendUsdPerDay: scaledSpendDay,
      },
    };
  });

  const snapshot: HolonTreeSnapshot = {
    snapshotNumber: (archive.holonHistory?.length || 0) + 1,
    id: `snap-scale-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: 'UpgradeNexus:DynamicCharterScaling',
    actionType: 'CHARTER_EDIT',
    reason: `Scaled ${scaledNodesCount} holon charter(s) by ${multiplier.toFixed(2)}x for peak queue priority P:${Math.round(peakPriority)}.`,
    nodes: nextNodes,
  };

  const next = markUpgradeActive(
    {
      ...archive,
      holonNodes: nextNodes,
      holonHistory: [...(archive.holonHistory || []), snapshot].slice(-30),
    },
    'dynamic-scaling'
  );

  return {
    archive: next,
    scaledNodesCount,
    peakPriority,
    summary: snapshot.reason,
  };
}

// ----------------------------------------------------------------------------
// 6. BUSINESS CANVAS GENERATOR
// ----------------------------------------------------------------------------
export function buildLeanCanvasForEntity(entity: BrainEntity): BusinessCanvas {
  const { score, tamTier } = computeEntityMonetizationScore(entity);
  const compNames = (entity.components || []).map((c) => c.name);
  const invRules = (entity.invariants || []).map((i) => `${i.name} (${i.rule})`);

  return {
    id: `canvas-${entity.id}`,
    entityId: entity.id,
    entityName: entity.name,
    title: `${entity.name} — Lean Business Canvas`,
    problem: `Fragmented tooling and high coordination overhead across ${entity.type.toLowerCase()} workflows described in ${(entity.sourceFiles || ['source logs'])[0]}.`,
    solution:
      entity.summary.slice(0, 260) ||
      `Modular execution combining ${compNames.slice(0, 3).join(', ') || entity.name}.`,
    uniqueValueProp: `Deterministic guarantee via ${(entity.invariants?.[0]?.name || 'conserved core invariants')} with autonomous agent leverage.`,
    unfairAdvantage:
      invRules.slice(0, 2).join(' · ') ||
      `Cross-linked A.D.A.M.S BRAIN provenance (${(entity.versions || []).length} tracked evolutions).`,
    customerSegments: `${tamTier}; Technical founders, operators, and AI-native teams.`,
    channels: 'Direct SaaS onboarding, Chrome Extension / API webhooks, technical walkthroughs.',
    revenueStreams: 'Usage-tiered seat + API compute metering + enterprise Vault/Audit governance tier.',
    costStructure: 'Vertex/Gemini inference tokens, Firestore storage, webhook execution runtime.',
    keyMetrics: `Monetization Score ${score}/100 · Completion ${entity.completionPct ?? 40}% · Active components: ${compNames.length}`,
    monetizationScore: score,
    createdAt: new Date().toISOString(),
  };
}

export function generateAndSaveBusinessCanvas(
  archive: Archive,
  entityId?: string
): { archive: Archive; canvas: BusinessCanvas | null; summary: string } {
  const candidates = (archive.entities || []).filter((e) => !e.readOnly);
  const target =
    candidates.find((e) => e.id === entityId) ||
    candidates.find((e) => e.type === 'Organism' || e.type === 'Product' || e.type === 'Framework') ||
    candidates[0];

  if (!target) {
    return {
      archive: markUpgradeActive(archive, 'canvas-generator'),
      canvas: null,
      summary: 'Business Canvas Generator activated (add an entity to generate a canvas).',
    };
  }

  const canvas = buildLeanCanvasForEntity(target);
  const existing = archive.businessCanvases || [];
  const nextCanvases = [canvas, ...existing.filter((c) => c.entityId !== target.id)];

  const next = markUpgradeActive(
    {
      ...archive,
      businessCanvases: nextCanvases,
    },
    'canvas-generator'
  );

  return {
    archive: next,
    canvas,
    summary: `Generated Lean Business Canvas for "${target.name}" (${canvas.monetizationScore}/100 monetization fit).`,
  };
}

// ----------------------------------------------------------------------------
// 7. FILTER HARDENING SCANNER
// ----------------------------------------------------------------------------
const SECRET_REGEX = /\b(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}|ghp_[0-9A-Za-z]{20,}|xox[baprs]-[0-9A-Za-z-]{10,})\b/g;

export function runContentFilterHardeningScan(archive: Archive): {
  archive: Archive;
  flaggedDocs: string[];
  redactedSnippets: number;
  summary: string;
} {
  const flaggedDocs: string[] = [];
  let redactedSnippets = 0;

  const nextDocs = (archive.sourceDocuments || []).map((doc) => {
    const hasSensitiveLaw = /\blaw\b/i.test(doc.name) || /\battorney-client\b/i.test(doc.content);
    const hasSecret = SECRET_REGEX.test(doc.content);
    SECRET_REGEX.lastIndex = 0;
    if (hasSensitiveLaw || hasSecret) {
      flaggedDocs.push(doc.name);
    }
    if (!hasSecret) return doc;
    return {
      ...doc,
      content: doc.content.replace(SECRET_REGEX, '[REDACTED_SECRET_TOKEN]'),
    };
  });

  const nextInventory = archive.globalInventory.map((snip) => {
    if (!SECRET_REGEX.test(snip.snippet)) {
      SECRET_REGEX.lastIndex = 0;
      return snip;
    }
    SECRET_REGEX.lastIndex = 0;
    redactedSnippets++;
    return {
      ...snip,
      snippet: snip.snippet.replace(SECRET_REGEX, '[REDACTED_SECRET_TOKEN]'),
    };
  });

  const next = markUpgradeActive(
    {
      ...archive,
      sourceDocuments: nextDocs,
      globalInventory: nextInventory,
    },
    'filter-hardening'
  );

  return {
    archive: next,
    flaggedDocs,
    redactedSnippets,
    summary: `Scanned ${nextDocs.length} document(s) and ${nextInventory.length} snippet(s): flagged ${flaggedDocs.length} sensitive source(s), redacted ${redactedSnippets} token string(s).`,
  };
}

// ----------------------------------------------------------------------------
// 8. AGENT "DREAM" CYCLE (Emergent Cross-Entity Discovery)
// ----------------------------------------------------------------------------
export function runAgentDreamCycle(archive: Archive): {
  archive: Archive;
  addedConnections: number;
  createdWorkItems: number;
  summary: string;
} {
  const matrix = computeBrainSynergyMatrix(archive);
  const existingConns = [...(archive.connections || [])];
  const entitiesById = new Map((archive.entities || []).map((e) => [e.id, e]));
  let addedConnections = 0;

  const newWorkItems: WorkItem[] = [];
  const existingTitles = new Set(
    (archive.workItems || []).map((w) => w.title.trim().toLowerCase())
  );

  matrix.slice(0, 6).forEach((pair, idx) => {
    const alreadyConnected = existingConns.some(
      (c) =>
        (c.sourceId === pair.sourceId && c.targetId === pair.targetId) ||
        (c.sourceId === pair.targetId && c.targetId === pair.sourceId)
    );
    if (!alreadyConnected) {
      addedConnections++;
      existingConns.push({
        id: `dream-conn-${pair.sourceId}-${pair.targetId}-${Date.now()}`,
        sourceId: pair.sourceId,
        targetId: pair.targetId,
        relationType: 'shares invariant with',
        description: `Dream Cycle resonance (${pair.score}%): ${pair.reason}`,
      });
    }

    if (idx < 2 && pair.score >= 25) {
      const e1 = entitiesById.get(pair.sourceId);
      const e2 = entitiesById.get(pair.targetId);
      if (e1 && e2) {
        const title = `Dream Fusion: ${e1.name} + ${e2.name}`;
        if (!existingTitles.has(title.toLowerCase())) {
          existingTitles.add(title.toLowerCase());
          newWorkItems.push({
            id: `work-dream-${Date.now()}-${idx}`,
            entityId: e1.id,
            entityName: `${e1.name} × ${e2.name}`,
            title,
            nextAction: `Synthesize unified Organism from shared invariants (${pair.reason}).`,
            suggestedAgent: 'A.D.A.M (Governor)',
            status: 'Ready',
            taskState: 'PENDING',
            priority: Math.min(95, 65 + Math.round(pair.score * 0.25)),
            moneyScore: Math.min(92, 60 + Math.round(pair.score * 0.25)),
            recency: 100,
            blocked: false,
            completionPct: 5,
            marketFit: 0.82,
            readiness: 0.85,
            effort: 3,
            leverage: 0.9,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }
  });

  const next = markUpgradeActive(
    {
      ...archive,
      connections: existingConns,
      workItems: [...newWorkItems, ...(archive.workItems || [])],
    },
    'dream-cycle'
  );

  return {
    archive: next,
    addedConnections,
    createdWorkItems: newWorkItems.length,
    summary: `Dream Cycle linked ${addedConnections} emergent connection(s) and staged ${newWorkItems.length} synthesis opportunity task(s).`,
  };
}

// ----------------------------------------------------------------------------
// 9. WHITE PAPER MARKDOWN & PRINT-TO-PDF HTML GENERATOR
// ----------------------------------------------------------------------------
export function buildWhitePaperContent(
  archive: Archive,
  entityId?: string
): { title: string; markdown: string; html: string } {
  const target = (archive.entities || []).find((e) => e.id === entityId);
  const subjects = target
    ? [target]
    : (archive.entities || []).filter((e) => !e.readOnly).slice(0, 6);
  const title = target
    ? `${target.name} — Architectural White Paper`
    : `${archive.appConfig?.appTitle || 'A.D.A.M.S BRAIN'} — Unified Technical White Paper`;

  const mdSections = subjects.map((ent, idx) => {
    const canvas = (archive.businessCanvases || []).find((c) => c.entityId === ent.id);
    const invs =
      (ent.invariants || []).map((i) => `- **${i.name}** (${i.kind}): ${i.rule}`).join('\n') ||
      '- Core domain consistency invariant';
    const comps =
      (ent.components || []).map((c) => `- **${c.name}** [${c.status}]: ${c.description}`).join('\n') ||
      '- Modular execution core';

    return `## ${idx + 1}. ${ent.name} (${ent.type} · ${ent.status})

${ent.summary}

### Conserved Invariants
${invs}

### Architectural Components
${comps}

${
  canvas
    ? `### Commercial Architecture (Monetization Score: ${canvas.monetizationScore}/100)
- **Value Proposition**: ${canvas.uniqueValueProp}
- **Unfair Advantage**: ${canvas.unfairAdvantage}
- **Revenue Streams**: ${canvas.revenueStreams}`
    : ''
}

*Sources: ${(ent.sourceFiles || ['Archive']).join(', ')}*`;
  });

  const markdown = `# ${title}\n\n*Generated ${new Date().toISOString().slice(0, 10)}*\n\n${mdSections.join('\n\n---\n\n')}`;

  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: 'Georgia', serif; max-width: 820px; margin: 40px auto; padding: 0 24px; color: #111827; line-height: 1.6; }
  h1 { font-size: 28px; border-bottom: 2px solid #b45309; padding-bottom: 8px; margin-bottom: 8px; }
  h2 { font-size: 20px; margin-top: 28px; color: #1f2937; }
  h3 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.08em; color: #92400e; margin-top: 16px; }
  .meta { font-family: monospace; font-size: 12px; color: #4b5563; margin-bottom: 28px; }
  section { margin-bottom: 28px; padding-bottom: 20px; border-bottom: 1px solid #e5e7eb; }
  ul { padding-left: 20px; }
  li { margin-bottom: 6px; }
  @media print { body { margin: 20px; } }
</style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">Generated ${new Date().toISOString().slice(0, 10)} · ${subjects.length} Subject(s)</div>
  ${subjects
    .map((ent, idx) => {
      const canvas = (archive.businessCanvases || []).find((c) => c.entityId === ent.id);
      return `<section>
        <h2>${idx + 1}. ${escapeHtml(ent.name)} (${escapeHtml(ent.type)} · ${escapeHtml(ent.status)})</h2>
        <p>${escapeHtml(ent.summary)}</p>
        <h3>Conserved Invariants</h3>
        <ul>${
          (ent.invariants || []).length > 0
            ? ent.invariants
                .map((i) => `<li><strong>${escapeHtml(i.name)}</strong>: ${escapeHtml(i.rule)}</li>`)
                .join('')
            : '<li>Core domain consistency invariant</li>'
        }</ul>
        <h3>Architectural Components</h3>
        <ul>${
          (ent.components || []).length > 0
            ? ent.components
                .map((c) => `<li><strong>${escapeHtml(c.name)}</strong> (${escapeHtml(c.status)}): ${escapeHtml(c.description)}</li>`)
                .join('')
            : '<li>Modular execution core</li>'
        }</ul>
        ${
          canvas
            ? `<h3>Lean Commercial Canvas (${canvas.monetizationScore}/100)</h3>
               <ul>
                 <li><strong>Value Proposition:</strong> ${escapeHtml(canvas.uniqueValueProp)}</li>
                 <li><strong>Unfair Advantage:</strong> ${escapeHtml(canvas.unfairAdvantage)}</li>
                 <li><strong>Revenue Streams:</strong> ${escapeHtml(canvas.revenueStreams)}</li>
               </ul>`
            : ''
        }
        <div class="meta">Provenance: ${escapeHtml((ent.sourceFiles || ['Archive']).join(', '))}</div>
      </section>`;
    })
    .join('')}
</body>
</html>`;

  return { title, markdown, html };
}

// ----------------------------------------------------------------------------
// 10. BATCH INSTANTIATE ALL UPGRADES AT ONCE
// ----------------------------------------------------------------------------
export function instantiateAllUpgrades(archive: Archive): {
  archive: Archive;
  reportLines: string[];
} {
  let next = archive;
  const reportLines: string[] = [];

  const oracle = runMonetizationOracle(next);
  next = oracle.archive;
  reportLines.push(`Monetization Oracle: ${oracle.summary}`);

  const scaling = runDynamicCharterScaling(next);
  next = scaling.archive;
  reportLines.push(`Dynamic Charter Scaling: ${scaling.summary}`);

  const playbooks = runAutonomousPlaybookEvolution(next);
  next = playbooks.archive;
  reportLines.push(`Playbook Evolution: ${playbooks.summary}`);

  const conflict = runEpistemicConflictResolver(next);
  next = conflict.archive;
  reportLines.push(`Epistemic Conflict Resolver: ${conflict.summary}`);

  const dream = runAgentDreamCycle(next);
  next = dream.archive;
  reportLines.push(`Agent Dream Cycle: ${dream.summary}`);

  const canvas = generateAndSaveBusinessCanvas(next);
  next = canvas.archive;
  reportLines.push(`Business Canvas Generator: ${canvas.summary}`);

  const hygiene = runContentFilterHardeningScan(next);
  next = hygiene.archive;
  reportLines.push(`Filter Hardening: ${hygiene.summary}`);

  // Ensure Layer-3+ recursive holon capability is enabled without spamming duplicate children
  const hasLayer3 = (next.holonNodes || []).some(
    (n) => n.parentId && n.parentId !== 'holon-root' && n.parentId !== 'holon-workers' && !n.archived
  );
  if (!hasLayer3) {
    const rec = spawnRecursiveSubHolon(next, 'holon-workers', 'Invariant Synthesis Cell');
    next = rec.archive;
    reportLines.push(`Recursive Sub-Holons: ${rec.summary}`);
  } else {
    next = markUpgradeActive(next, 'recursive-holons');
    reportLines.push('Recursive Sub-Holons: Deep Layer 3+ nesting enabled.');
  }

  // Activate all remaining catalog flags cleanly
  const allIds = UPGRADE_CATALOG.map((u) => u.id);
  const existingFlags = next.appConfig?.featureFlags || {};
  next = {
    ...next,
    enabledUpgrades: Array.from(new Set([...(next.enabledUpgrades || []), ...allIds])),
    appConfig: next.appConfig
      ? {
          ...next.appConfig,
          featureFlags: {
            ...existingFlags,
            enableHopfRetrieval: true,
            enableMathCheckGuard: true,
            enableParadoxJunctions: true,
            enableLiveStreamIngest: true,
            enablePlatformConnectors: true,
            enableSelfHealingFailover: true,
            enableContentFilterHardening: true,
            enableRecursiveHolons: true,
            enableDreamCycle: true,
          },
        }
      : {
          appTitle: 'A.D.A.M.S BRAIN',
          appSubtitle: 'Dynamic Knowledge System',
          accentColor: '#d4af37',
          voidColor: '#050507',
          customEntityTypes: [],
          customCategories: [],
          customSystemInstruction: '',
          customCss: '',
          customModules: [],
          featureFlags: {
            enableHopfRetrieval: true,
            enableMathCheckGuard: true,
            enableParadoxJunctions: true,
            enableLiveStreamIngest: true,
            enablePlatformConnectors: true,
            enableSelfHealingFailover: true,
            enableContentFilterHardening: true,
            enableRecursiveHolons: true,
            enableDreamCycle: true,
          },
        },
  };

  return { archive: next, reportLines };
}
