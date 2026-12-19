import React, { useMemo, useState } from 'react';
import type {
  Archive,
  AxiomaticSynthesisResult,
  BrainEntity,
  EntityConnection,
  ExtractedVariable,
} from '../types';
import {
  reduceSubstratesToVariables,
  synthesizeAxiomaticGenesis,
  type AxiomaticSourceInput,
} from '../services/geminiService';
import {
  ensureHopfManifoldSynchronized,
  evaluateMathCheck,
  projectVectorToHopfT2Signature,
  syncAdamTurnState,
} from '../services/hopfManifoldService';
import { retrieveHybridHopfContext } from '../services/hybridRetrievalService';
import {
  SparklesIcon,
  LayersIcon,
  ZapIcon,
  CpuIcon,
  RefreshCwIcon,
  PlusIcon,
  CheckIcon,
  DownloadIcon,
  SearchIcon,
  NetworkIcon,
} from './Icons';

interface AxiomaticSynthesisViewProps {
  archive: Archive;
  onUpdateArchive: (updated: Archive) => void;
  onInspectEntity?: (entity: BrainEntity) => void;
}

const ACCESSIBLE_RESTRICTION_POOL: string[] = [
  'Zero trusted third-party intermediary permitted',
  'Strictly local-first operation (zero continuous cloud round-trips)',
  'Marginal compute or capital cost bounded near O(1) per node',
  'Single-pass irreducible verification (no iterative trust polling)',
  'Hard irreversible state transitions (thermodynamic / economic finality)',
  'Sparse observation ceiling (system only observes 10% of state vector)',
  'Adversarial participants assumed by default (Byzantine rationality)',
  'Strict human cognitive ceiling (max 3 decisions surfaced per cycle)',
  'Sub-50ms deterministic settlement latency budget',
  'Bijective reversibility required for every state mutation prior to commit',
  'Zero raw payload leakage (verify invariants without inspecting internals)',
  'Asynchronous partition tolerance without global clock synchronization',
];

const FUNDAMENTAL_BUILDING_BLOCK_POOL: string[] = [
  'Negative Feedback Proportional-Integral Stabilizer',
  'Cryptographic Hash & Merkle Commitment Accumulator',
  'Two-Sided Sealed-Bid Clearinghouse Auction',
  'Local-First Join-Semilattice (CRDT) State Manifold',
  'Resonant Coupled Phase Oscillator Network',
  'Sparse Bipartite Tensor Projection Operator',
  'Zero-Knowledge Proof Constraint Gate',
  'Threshold Secret-Sharing Quorum Splitter',
  'Hierarchical Invariant Cache with Decay Half-Life',
  'Dual-Variable Lagrange Multiplier Controller',
  'Reversible Conservative Cellular Automaton Rule',
  'Directed Acyclic Causal Dependency Ledger',
];

const RELATIONAL_AXIOM_POOL: string[] = [
  'Gauge Invariance: meaningful relations depend solely on relative potential gradients, never absolute coordinates',
  'Conservation of Invariant Charge: total conserved capacity transforms across dual forms but cannot be created ex nihilo',
  'Minimal Action Geodesic: every realized state trajectory minimizes cumulative constraint violation integrated over time',
  'Duality Reciprocity: every primal restriction induces a dual scarcity price governing exchange rates',
  'Adversarial Equilibrium: no agent can increase expected payoff through unilateral deviation from honest signaling',
  'Compositional Closure: gluing two valid sub-manifolds along shared boundary invariants preserves global validity',
  'Symmetry Breaking Threshold: structured order emerges spontaneously only when coupling exceeds dissipation rate',
  'Monotonic Information Preservation: dimensionality reduction discards accidental noise while keeping mutual information intact',
];

const sampleRandom = <T,>(arr: T[], count: number): T[] => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
};

const VARIABLE_NATURE_LABELS: Record<ExtractedVariable['variableNature'], string> = {
  conserved_quantity: 'Conserved Quantity',
  degree_of_freedom: 'Degree of Freedom',
  boundary_operator: 'Boundary Operator',
  state_variable: 'State Variable',
  coupling_parameter: 'Coupling Parameter',
};

export const AxiomaticSynthesisView: React.FC<AxiomaticSynthesisViewProps> = ({
  archive,
  onUpdateArchive,
  onInspectEntity,
}) => {
  // Catalog of all substrates available in Archive
  const catalogItems = useMemo<AxiomaticSourceInput[]>(() => {
    const items: AxiomaticSourceInput[] = [];
    const seenTitles = new Set<string>();

    (archive.entities || []).forEach((e) => {
      const key = e.name.trim().toLowerCase();
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        const invText = (e.invariants || [])
          .map((i) => `${i.name}: ${i.rule}`)
          .join('; ');
        const compText = (e.components || [])
          .map((c) => `${c.name}: ${c.description}`)
          .join('; ');
        items.push({
          id: `ent-${e.id}`,
          title: e.name,
          kind: e.type,
          content: [e.summary, invText && `Invariants: ${invText}`, compText && `Components: ${compText}`]
            .filter(Boolean)
            .join('\n'),
        });
      }
    });

    const summaryEntries = Object.values(archive.conversationSummaries || {});
    summaryEntries.forEach((sum) => {
      (sum.deliverables || []).forEach((d) => {
        const key = d.title.trim().toLowerCase();
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          items.push({
            id: `deliv-${d.id}`,
            title: d.title,
            kind: d.deliverableType || 'Deliverable',
            content: [
              d.shortDescription,
              d.annex?.technicalDescription,
              d.annex?.latexFormulation,
              d.annex?.framework && `Framework: ${d.annex.framework}`,
            ]
              .filter(Boolean)
              .join('\n'),
          });
        }
      });
    });

    (archive.sourceDocuments || []).forEach((doc) => {
      const displayTitle = doc.summary?.title || doc.name;
      const key = displayTitle.trim().toLowerCase();
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        const lower = `${doc.name} ${displayTitle}`.toLowerCase();
        const inferredKind =
          lower.includes('whitepaper') || lower.includes('paper') || lower.endsWith('.pdf')
            ? 'Whitepaper'
            : lower.includes('framework')
              ? 'Framework'
              : lower.includes('concept') || lower.includes('theory')
                ? 'Concept'
                : 'Whitepaper / Doc';
        const snippetBody = doc.summary?.executiveSummary
          ? `${doc.summary.executiveSummary}\n${(doc.summary.mainPoints || [])
              .slice(0, 4)
              .map((m) => `- ${m.topic}: ${m.summary}`)
              .join('\n')}`
          : doc.content.slice(0, 1800);
        items.push({
          id: `doc-${doc.id}`,
          title: displayTitle,
          kind: inferredKind,
          content: snippetBody,
        });
      }
    });

    (archive.globalInventory || [])
      .filter((s) =>
        ['white_paper', 'construct', 'theory', 'framework', 'business_idea', 'tool', 'app', 'insight'].includes(
          s.category
        )
      )
      .slice(0, 30)
      .forEach((s) => {
        const title = `${s.category.replace('_', ' ').toUpperCase()}: ${s.sourceFile}`;
        const key = `${title}-${s.id}`.toLowerCase();
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          items.push({
            id: `snip-${s.id}`,
            title: s.snippet.slice(0, 68) + (s.snippet.length > 68 ? '...' : ''),
            kind: s.category.replace('_', ' '),
            content: s.snippet,
          });
        }
      });

    return items;
  }, [archive]);

  const [customSubstrates, setCustomSubstrates] = useState<AxiomaticSourceInput[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    catalogItems.slice(0, 3).forEach((item) => initial.add(item.id));
    return initial;
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'whitepaper' | 'concept' | 'framework' | 'deliverable'>('all');

  // Custom Substrate composer
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customKind, setCustomKind] = useState('Whitepaper');
  const [customContent, setCustomContent] = useState('');

  // Stage 2: Irreducible Variables
  const [variables, setVariables] = useState<ExtractedVariable[]>([]);
  const [isReducing, setIsReducing] = useState(false);
  const [reduceError, setReduceError] = useState<string | null>(null);
  const [customVarSymbol, setCustomVarSymbol] = useState('');
  const [customVarName, setCustomVarName] = useState('');
  const [customVarDef, setCustomVarDef] = useState('');

  // Stage 3: Accessible Restrictions, Fundamental Building Blocks, Governing Axioms
  const [selectedRestrictions, setSelectedRestrictions] = useState<string[]>(() =>
    sampleRandom(ACCESSIBLE_RESTRICTION_POOL, 3)
  );
  const [aiSuggestedRestrictions, setAiSuggestedRestrictions] = useState<string[]>([]);
  const [customRestrictionInput, setCustomRestrictionInput] = useState('');

  const [selectedBuildingBlocks, setSelectedBuildingBlocks] = useState<string[]>(() =>
    sampleRandom(FUNDAMENTAL_BUILDING_BLOCK_POOL, 3)
  );
  const [aiSuggestedBlocks, setAiSuggestedBlocks] = useState<string[]>([]);
  const [customBlockInput, setCustomBlockInput] = useState('');

  const [selectedAxioms, setSelectedAxioms] = useState<string[]>(() =>
    sampleRandom(RELATIONAL_AXIOM_POOL, 2)
  );
  const [customAxiomInput, setCustomAxiomInput] = useState('');

  const [noveltyDirective, setNoveltyDirective] = useState('');

  // Stage 4: Geometric Synthesis Output & History
  const [activeSynthesis, setActiveSynthesis] = useState<AxiomaticSynthesisResult | null>(
    () => (archive.axiomaticSyntheses && archive.axiomaticSyntheses[0]) || null
  );
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthError, setSynthError] = useState<string | null>(null);
  const [focusedGeoNode, setFocusedGeoNode] = useState<string | null>(null);
  const [copiedSpec, setCopiedSpec] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [promotedEntityId, setPromotedEntityId] = useState<string | null>(null);

  const combinedSubstrates = useMemo(
    () => [...customSubstrates, ...catalogItems],
    [customSubstrates, catalogItems]
  );

  const filteredSubstrates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedSubstrates.filter((item) => {
      const kindLower = item.kind.toLowerCase();
      const matchesKind =
        kindFilter === 'all' ||
        (kindFilter === 'whitepaper' && (kindLower.includes('white') || kindLower.includes('paper') || kindLower.includes('doc'))) ||
        (kindFilter === 'concept' && (kindLower.includes('concept') || kindLower.includes('theory') || kindLower.includes('insight') || kindLower.includes('construct') || kindLower.includes('idea'))) ||
        (kindFilter === 'framework' && (kindLower.includes('framework') || kindLower.includes('tool') || kindLower.includes('build') || kindLower.includes('product') || kindLower.includes('app'))) ||
        (kindFilter === 'deliverable' && item.id.startsWith('deliv-'));
      if (!matchesKind) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        kindLower.includes(q) ||
        item.content.toLowerCase().includes(q)
      );
    });
  }, [combinedSubstrates, searchQuery, kindFilter]);

  const selectedSubstrates = useMemo(
    () => combinedSubstrates.filter((item) => selectedIds.has(item.id)),
    [combinedSubstrates, selectedIds]
  );

  const activeVariables = useMemo(
    () => variables.filter((v) => v.selected),
    [variables]
  );

  const toggleSubstrate = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddCustomSubstrate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim() || !customContent.trim()) return;
    const newItem: AxiomaticSourceInput = {
      id: `custom-sub-${Date.now()}`,
      title: customTitle.trim(),
      kind: customKind,
      content: customContent.trim(),
    };
    setCustomSubstrates((prev) => [newItem, ...prev]);
    setSelectedIds((prev) => new Set(prev).add(newItem.id));
    setCustomTitle('');
    setCustomContent('');
    setShowCustomForm(false);
  };

  const handleReduceToVariables = async () => {
    if (selectedSubstrates.length === 0) return;
    setIsReducing(true);
    setReduceError(null);
    try {
      const result = await reduceSubstratesToVariables(selectedSubstrates);
      setVariables(result.variables);
      setAiSuggestedRestrictions(result.suggestedRestrictions);
      if (result.suggestedRestrictions.length > 0) {
        setSelectedRestrictions((prev) =>
          Array.from(new Set([...result.suggestedRestrictions, ...prev]))
        );
      }
      setAiSuggestedBlocks(result.suggestedBuildingBlocks);
    } catch (err: any) {
      setReduceError(err?.message || 'Unable to extract variables & constraints from selected items.');
    } finally {
      setIsReducing(false);
    }
  };

  const toggleVariable = (id: string) => {
    setVariables((prev) =>
      prev.map((v) => (v.id === id ? { ...v, selected: !v.selected } : v))
    );
  };

  const selectVariablePreset = (mode: 'all' | 'few' | 'half' | 'none') => {
    if (variables.length === 0) return;
    if (mode === 'all') {
      setVariables((prev) => prev.map((v) => ({ ...v, selected: true })));
      return;
    }
    if (mode === 'none') {
      setVariables((prev) => prev.map((v) => ({ ...v, selected: false })));
      return;
    }
    const targetCount =
      mode === 'few'
        ? Math.min(3, Math.max(2, variables.length))
        : Math.max(2, Math.ceil(variables.length / 2));
    const chosenIds = new Set(
      sampleRandom(variables, targetCount).map((v) => v.id)
    );
    setVariables((prev) =>
      prev.map((v) => ({ ...v, selected: chosenIds.has(v.id) }))
    );
  };

  const handleAddCustomVariable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customVarName.trim()) return;
    const newVar: ExtractedVariable = {
      id: `var-custom-${Date.now()}`,
      symbol: customVarSymbol.trim() || `v_${variables.length + 1}`,
      name: customVarName.trim(),
      sourceItemTitle: 'User Injection',
      sourceKind: 'Custom Variable',
      variableNature: 'degree_of_freedom',
      domainRegime: 'Universal',
      irreducibleDefinition:
        customVarDef.trim() || 'User-defined irreducible coordinate.',
      roleInRelation: 'Couples across active geometric manifold',
      selected: true,
    };
    setVariables((prev) => [newVar, ...prev]);
    setCustomVarSymbol('');
    setCustomVarName('');
    setCustomVarDef('');
  };

  const toggleListEntry = (
    item: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleFullStochasticRoll = () => {
    if (variables.length > 0) {
      const k = Math.max(
        2,
        Math.min(
          variables.length,
          Math.floor(Math.random() * Math.max(2, variables.length - 1)) + 2
        )
      );
      const chosen = new Set(sampleRandom(variables, k).map((v) => v.id));
      setVariables((prev) =>
        prev.map((v) => ({ ...v, selected: chosen.has(v.id) }))
      );
    }
    const combinedRestrictions = Array.from(
      new Set([...aiSuggestedRestrictions, ...ACCESSIBLE_RESTRICTION_POOL])
    );
    const combinedBlocks = Array.from(
      new Set([...aiSuggestedBlocks, ...FUNDAMENTAL_BUILDING_BLOCK_POOL])
    );
    setSelectedRestrictions(sampleRandom(combinedRestrictions, 3));
    setSelectedBuildingBlocks(sampleRandom(combinedBlocks, 3));
    setSelectedAxioms(sampleRandom(RELATIONAL_AXIOM_POOL, 2));
  };

  const [isAutoSelectingResonance, setIsAutoSelectingResonance] = useState(false);

  const handleResonanceAutoSelect = async () => {
    setIsAutoSelectingResonance(true);
    try {
      const seedQuery =
        noveltyDirective.trim() ||
        selectedSubstrates.map((s) => s.title).join(' ') ||
        'invariance conservation hopf manifold synthesis';
      const retrieved = await retrieveHybridHopfContext(archive, seedQuery, {
        topK: 4,
        maxGraphHops: 2,
        useRemoteEmbedding: false,
      });
      const matchedIds = new Set<string>();
      retrieved.hits.forEach((h) => {
        const entId = `ent-${h.targetId}`;
        if (combinedSubstrates.some((c) => c.id === entId)) matchedIds.add(entId);
        else {
          const byTitle = combinedSubstrates.find(
            (c) => c.title.toLowerCase() === h.title.toLowerCase()
          );
          if (byTitle) matchedIds.add(byTitle.id);
        }
      });
      if (matchedIds.size > 0) setSelectedIds(matchedIds);
    } finally {
      setIsAutoSelectingResonance(false);
    }
  };

  const handleLoadParadoxJunction = () => {
    const synced = ensureHopfManifoldSynchronized(archive);
    const junc = synced.paradoxJunctions?.[0];
    if (!junc) return;
    const ids = new Set<string>();
    [junc.sourceIdA, junc.sourceIdB].forEach((sid) => {
      if (combinedSubstrates.some((c) => c.id === `ent-${sid}`)) ids.add(`ent-${sid}`);
    });
    if (ids.size > 0) setSelectedIds(ids);
    setNoveltyDirective(
      `Resolve bifurcation junction between "${junc.titleA}" and "${junc.titleB}" along conserved candidate invariant: ${junc.sharedInvariantCandidate}. ${junc.liftDimensionNote}`
    );
  };

  const handleSynthesizeGenesis = async () => {
    if (activeVariables.length === 0) return;
    setIsSynthesizing(true);
    setSynthError(null);
    setPromotedEntityId(null);
    try {
      const synthesis = await synthesizeAxiomaticGenesis({
        sourceItems: selectedSubstrates,
        activeVariables,
        appliedRestrictions:
          selectedRestrictions.length > 0
            ? selectedRestrictions
            : sampleRandom(ACCESSIBLE_RESTRICTION_POOL, 2),
        fundamentalBuildingBlocks:
          selectedBuildingBlocks.length > 0
            ? selectedBuildingBlocks
            : sampleRandom(FUNDAMENTAL_BUILDING_BLOCK_POOL, 2),
        governingAxioms:
          selectedAxioms.length > 0
            ? selectedAxioms
            : sampleRandom(RELATIONAL_AXIOM_POOL, 2),
        noveltyDirective: noveltyDirective.trim() || undefined,
      });

      setActiveSynthesis(synthesis);
      setFocusedGeoNode(null);

      const synSig = projectVectorToHopfT2Signature({
        targetId: synthesis.id,
        targetKind: 'synthesis',
        title: synthesis.title,
        sourcePlatform: 'Axiomatic Synthesis',
        fallbackText: [synthesis.title, synthesis.essence, synthesis.governingEquationsLatex, ...synthesis.governingAxioms].join(' | '),
      });
      const synCheck = evaluateMathCheck({
        targetId: synthesis.id,
        targetTitle: synthesis.title,
        signature: synSig,
        equationsOrRules: [synthesis.governingEquationsLatex, ...synthesis.governingAxioms],
      });

      const nextArchive = ensureHopfManifoldSynchronized({
        ...archive,
        axiomaticSyntheses: [
          synthesis,
          ...(archive.axiomaticSyntheses || []).filter((s) => s.id !== synthesis.id),
        ],
        hopfIndex: { ...(archive.hopfIndex || {}), [synthesis.id]: synSig },
        mathCheckReports: { ...(archive.mathCheckReports || {}), [synthesis.id]: synCheck },
      });

      onUpdateArchive({
        ...nextArchive,
        adamTurnState: syncAdamTurnState(
          nextArchive,
          'synthesis',
          `Synthesized "${synthesis.title}" (Math Check: ${synCheck.passed ? 'CLOSED' : 'RESIDUAL'})`
        ),
      });
    } catch (err: any) {
      setSynthError(err?.message || 'Failed to synthesize novel forced geometry.');
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handlePromoteToBrain = () => {
    if (!activeSynthesis) return;
    const today = new Date().toISOString().slice(0, 10);
    const newId = `entity-axiomatic-${Date.now()}`;

    const newEntity: BrainEntity = {
      id: newId,
      name: activeSynthesis.title,
      type: 'Organism',
      summary: `[${activeSynthesis.novelEntityKind}] ${activeSynthesis.essence} Forced Geometry: ${activeSynthesis.forcingGeometry.manifoldShape}.`,
      status: 'idea',
      firstSeen: today,
      lastSeen: today,
      sourceFiles: [
        'Axiomatic Geometry & Novelty Lab',
        ...activeSynthesis.sourceItemTitles,
      ],
      sourceSnippetIds: [],
      components: activeSynthesis.fundamentalBuildingBlocks.map((b, i) => ({
        id: `comp-${newId}-${i}`,
        name: b,
        description: `Fundamental building block operating within ${activeSynthesis.forcingGeometry.manifoldShape}.`,
        status: 'idea',
        firstSeen: today,
      })),
      invariants: activeSynthesis.governingAxioms.map((ax, i) => ({
        id: `inv-${newId}-${i}`,
        name: `Relational Axiom ${i + 1}`,
        rule: ax,
        kind: 'principle',
      })),
      versions: [
        {
          version: 'v1.0',
          date: today,
          summary: `Born from ${activeSynthesis.activeVariables.length} reduced variables under ${activeSynthesis.appliedRestrictions.length} restrictions.`,
          changes: activeSynthesis.axiomaticProofTrace.map((s) => s.statement),
          sourceFile: 'Axiomatic Geometry & Novelty Lab',
        },
      ],
    };

    const sourceEntityConnections: EntityConnection[] = (archive.entities || [])
      .filter((e) => activeSynthesis.sourceItemTitles.includes(e.name))
      .map((src) => ({
        id: `conn-ax-${src.id}-${newId}`,
        sourceId: src.id,
        targetId: newId,
        relationType: 'shares invariant with',
        description: `Reduced variables from "${src.name}" forced new geometry "${activeSynthesis.title}".`,
        sharedInvariant: activeSynthesis.forcingGeometry.symmetryAndInvariance,
      }));

    onUpdateArchive({
      ...archive,
      entities: [newEntity, ...(archive.entities || [])],
      connections: [...(archive.connections || []), ...sourceEntityConnections],
    });
    setPromotedEntityId(newId);
    if (onInspectEntity) {
      onInspectEntity(newEntity);
    }
  };

  const handleCopyFullSpec = () => {
    if (!activeSynthesis) return;
    const md = [
      `# ${activeSynthesis.title} (${activeSynthesis.novelEntityKind})`,
      ``,
      `## Essence`,
      activeSynthesis.essence,
      ``,
      `## Why Not a Mere Product Combination`,
      activeSynthesis.whyNotMereCombination,
      ``,
      `## Forcing Geometry`,
      `- **Manifold Shape**: ${activeSynthesis.forcingGeometry.manifoldShape}`,
      `- **Symmetry & Invariance**: ${activeSynthesis.forcingGeometry.symmetryAndInvariance}`,
      `- **Dimensionality Analysis**: ${activeSynthesis.forcingGeometry.dimensionalityAnalysis}`,
      `- **Why Forced to Be**: ${activeSynthesis.forcingGeometry.whyForcedToBe}`,
      ``,
      `## Active Reduced Variables (${activeSynthesis.activeVariables.length})`,
      ...activeSynthesis.variableMappings.map(
        (m) => `- **${m.variableSymbol} (${m.variableName})**: ${m.geometricRole} — ${m.forcedConstraintInteraction}`
      ),
      ``,
      `## Governing Equations (LaTeX)`,
      activeSynthesis.governingEquationsLatex,
      ``,
      `## Real-World Manifestation`,
      activeSynthesis.realWorldManifestation,
      ``,
      `## Reference Prototype Kernel`,
      '```',
      activeSynthesis.prototypeBlueprintOrCode,
      '```',
      ``,
      `## Epistemic Honesty & Caveats`,
      activeSynthesis.honestyScaleAndCaveats,
    ].join('\n');
    navigator.clipboard?.writeText(md);
    setCopiedSpec(true);
    setTimeout(() => setCopiedSpec(false), 2000);
  };

  // Dynamic Geometry SVG coordinates derived from active variables, restrictions & axioms
  const svgGeometryData = useMemo(() => {
    const varsList = activeSynthesis
      ? activeSynthesis.activeVariables
      : activeVariables;
    const restrList = activeSynthesis
      ? activeSynthesis.appliedRestrictions
      : selectedRestrictions;
    const blocksList = activeSynthesis
      ? activeSynthesis.fundamentalBuildingBlocks
      : selectedBuildingBlocks;

    const cx = 220;
    const cy = 165;
    const vCount = Math.max(3, varsList.length);
    const varPoints = varsList.map((v, i) => {
      const angle = (Math.PI * 2 * i) / varsList.length - Math.PI / 2;
      const r = 74 + ((i * 19) % 24);
      return {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
        label: v.symbol,
        title: `${v.symbol}: ${v.name}`,
        kind: 'variable',
      };
    });

    const outerSides = Math.max(3, Math.min(8, restrList.length || 4));
    const restrictionPolygon = Array.from({ length: outerSides })
      .map((_, i) => {
        const angle = (Math.PI * 2 * i) / outerSides - Math.PI / 2;
        const r = 132;
        return `${cx + Math.cos(angle) * r},${cy + Math.sin(angle) * r}`;
      })
      .join(' ');

    const innerPolygon =
      varPoints.length >= 3
        ? varPoints.map((p) => `${p.x},${p.y}`).join(' ')
        : Array.from({ length: vCount })
            .map((_, i) => {
              const angle = (Math.PI * 2 * i) / vCount - Math.PI / 2;
              return `${cx + Math.cos(angle) * 65},${cy + Math.sin(angle) * 65}`;
            })
            .join(' ');

    const blockNodes = blocksList.map((b, i) => {
      const angle = (Math.PI * 2 * i) / Math.max(1, blocksList.length) + Math.PI / 6;
      const r = 108;
      return {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
        label: `B${i + 1}`,
        title: b,
        kind: 'block',
      };
    });

    return { cx, cy, varPoints, restrictionPolygon, innerPolygon, blockNodes };
  }, [activeSynthesis, activeVariables, selectedRestrictions, selectedBuildingBlocks]);

  const savedSyntheses = archive.axiomaticSyntheses || [];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* TOP INSTRUMENT RIBBON */}
      <div className="p-4 sm:p-5 bg-charcoal/80 border border-gold/30 rounded-sm flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-gold">
            Synthesis Lab · Variable &amp; Constraint Extraction + Gemini Genesis
          </div>
          <h3 className="text-xl sm:text-2xl font-display uppercase tracking-wide text-parchment">
            Novel Synthesis from Archive Concepts, Whitepapers &amp; Frameworks
          </h3>
          <p className="text-xs font-mono text-slate-300 leading-relaxed">
            Select multiple concepts, whitepapers, or frameworks from your archive, extract their fundamental variables and constraints, and let Gemini synthesize a novel construct governed by those constraints, building blocks, and relational axioms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleFullStochasticRoll}
            className="px-3.5 py-2 text-xs font-mono bg-void border border-sky-500/40 text-sky-300 hover:border-sky-400 hover:bg-sky-950/40 rounded-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <RefreshCwIcon className="w-3.5 h-3.5" />
            Roll Random Constraints
          </button>
          <button
            type="button"
            onClick={handleSynthesizeGenesis}
            disabled={isSynthesizing || activeVariables.length === 0}
            className="px-4 py-2 text-xs font-mono font-semibold bg-gold/20 border border-gold text-gold hover:bg-gold/30 disabled:opacity-40 rounded-sm flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <SparklesIcon
              className={`w-4 h-4 ${isSynthesizing ? 'animate-spin' : ''}`}
            />
            {isSynthesizing
              ? 'Generating Novel Synthesis...'
              : `Generate Novel Synthesis (${activeVariables.length} Vars)`}
          </button>
        </div>
      </div>

      {/* LIVE TELEMETRY STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono tabular-nums">
        <div className="p-3 bg-charcoal/50 border border-white/10 rounded-sm">
          <div className="text-[10px] uppercase text-slate-400">Substrates Selected</div>
          <div className="text-xl font-bold text-parchment mt-0.5">
            {selectedSubstrates.length}
          </div>
        </div>
        <div className="p-3 bg-charcoal/50 border border-white/10 rounded-sm">
          <div className="text-[10px] uppercase text-slate-400">Active Variables</div>
          <div className="text-xl font-bold text-gold mt-0.5">
            {activeVariables.length}{' '}
            <span className="text-xs font-normal text-slate-500">/ {variables.length}</span>
          </div>
        </div>
        <div className="p-3 bg-charcoal/50 border border-white/10 rounded-sm">
          <div className="text-[10px] uppercase text-slate-400">Restrictions</div>
          <div className="text-xl font-bold text-rose-300 mt-0.5">
            {selectedRestrictions.length}
          </div>
        </div>
        <div className="p-3 bg-charcoal/50 border border-white/10 rounded-sm">
          <div className="text-[10px] uppercase text-slate-400">Building Blocks</div>
          <div className="text-xl font-bold text-sky-300 mt-0.5">
            {selectedBuildingBlocks.length}
          </div>
        </div>
        <div className="p-3 bg-charcoal/50 border border-white/10 rounded-sm">
          <div className="text-[10px] uppercase text-slate-400">Relational Axioms</div>
          <div className="text-xl font-bold text-emerald-300 mt-0.5">
            {selectedAxioms.length}
          </div>
        </div>
      </div>

      {/* STAGE 1 & STAGE 2: SPLIT WORKBENCH (SUBSTRATES -> IRREDUCIBLE VARIABLES) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT COLUMN (5 cols): SUBSTRATE POOL */}
        <div className="lg:col-span-5 bg-charcoal/50 border border-white/15 rounded-sm flex flex-col overflow-hidden">
          <div className="p-4 bg-void/80 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-gold">
                01. Input Substrates (Any Amount)
              </div>
              <h4 className="text-sm font-display uppercase text-parchment">
                Whitepapers, Constructs, Concepts &amp; Frameworks
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setShowCustomForm(!showCustomForm)}
              className="px-2.5 py-1 text-[10px] font-mono bg-gold/15 border border-gold/40 text-gold hover:bg-gold/25 rounded-sm flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PlusIcon className="w-3 h-3" />
              Add Custom
            </button>
          </div>

          {showCustomForm && (
            <form
              onSubmit={handleAddCustomSubstrate}
              className="p-3.5 bg-void border-b border-gold/30 space-y-2.5 text-xs font-mono"
            >
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Title (e.g., Nash Bargaining Paper / Holographic Ledger)..."
                  className="flex-1 bg-charcoal border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment focus:outline-none focus:border-gold"
                />
                <select
                  value={customKind}
                  onChange={(e) => setCustomKind(e.target.value)}
                  className="bg-charcoal border border-white/15 rounded-sm px-2 py-1.5 text-gold focus:outline-none"
                >
                  <option value="Whitepaper">Whitepaper</option>
                  <option value="Construct">Construct</option>
                  <option value="Concept">Concept</option>
                  <option value="Invention">Invention</option>
                  <option value="Framework">Framework</option>
                  <option value="Idea">Idea</option>
                </select>
              </div>
              <textarea
                value={customContent}
                onChange={(e) => setCustomContent(e.target.value)}
                rows={3}
                placeholder="Paste abstract, mechanism, equations, or core premise..."
                className="w-full bg-charcoal border border-white/15 rounded-sm p-2.5 text-slate-200 focus:outline-none focus:border-gold"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="px-2.5 py-1 text-[10px] text-slate-400 hover:text-parchment cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 text-[10px] bg-gold/20 border border-gold text-gold rounded-sm cursor-pointer"
                >
                  Add &amp; Select
                </button>
              </div>
            </form>
          )}

          {/* Filter & Quick Sample Bar */}
          <div className="p-3 border-b border-white/10 bg-charcoal/40 space-y-2">
            <div className="flex flex-wrap gap-1 text-[10px] font-mono">
              {(
                [
                  ['all', 'All'],
                  ['whitepaper', 'Whitepapers'],
                  ['concept', 'Concepts'],
                  ['framework', 'Frameworks'],
                  ['deliverable', 'Deliverables'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setKindFilter(key)}
                  className={`px-2 py-0.5 rounded-sm border cursor-pointer transition-colors ${
                    kindFilter === key
                      ? 'bg-gold/15 border-gold text-gold'
                      : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative">
              <SearchIcon className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter entities, deliverables, whitepapers..."
                className="w-full bg-void border border-white/10 rounded-sm pl-8 pr-3 py-1.5 text-[11px] font-mono text-parchment focus:outline-none focus:border-gold/50"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      new Set(sampleRandom(combinedSubstrates, 2).map((x) => x.id))
                    )
                  }
                  className="px-2 py-1 bg-void border border-white/15 text-slate-300 hover:text-gold hover:border-gold/40 rounded-sm cursor-pointer"
                >
                  Pick 2 Random
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      new Set(sampleRandom(combinedSubstrates, 4).map((x) => x.id))
                    )
                  }
                  className="px-2 py-1 bg-void border border-white/15 text-slate-300 hover:text-gold hover:border-gold/40 rounded-sm cursor-pointer"
                >
                  Pick 4 Random
                </button>
                <button
                  type="button"
                  onClick={handleResonanceAutoSelect}
                  disabled={isAutoSelectingResonance}
                  className="px-2 py-1 bg-cyan-950/40 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-900/40 rounded-sm cursor-pointer disabled:opacity-40"
                >
                  {isAutoSelectingResonance ? 'Resonating...' : 'Resonance Auto-Select (Hopf-T²)'}
                </button>
                <button
                  type="button"
                  onClick={handleLoadParadoxJunction}
                  className="px-2 py-1 bg-amber-950/40 border border-amber-500/40 text-amber-300 hover:bg-amber-900/40 rounded-sm cursor-pointer"
                >
                  Load Paradox Junction
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="px-2 py-1 bg-void border border-white/10 text-slate-400 hover:text-parchment rounded-sm cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <span className="text-gold tabular-nums">
                {selectedSubstrates.length} selected
              </span>
            </div>
          </div>

          {/* Scrollable List of Substrates */}
          <div className="flex-1 max-h-[340px] overflow-y-auto divide-y divide-white/10">
            {filteredSubstrates.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-slate-400">
                No substrates match. Click &ldquo;Add Custom&rdquo; above to enter a construct, whitepaper, or concept.
              </div>
            ) : (
              filteredSubstrates.map((item) => {
                const isSelected = selectedIds.has(item.id);
                return (
                  <label
                    key={item.id}
                    className={`p-3 flex items-start gap-2.5 cursor-pointer transition-colors ${
                      isSelected ? 'bg-gold/10' : 'hover:bg-void/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSubstrate(item.id)}
                      className="mt-1 accent-amber-400 cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-mono text-parchment font-semibold leading-snug">
                        {item.title}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {item.kind}
                        <span aria-hidden="true"> · </span>
                        <span className="line-clamp-1">{item.content}</span>
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          <div className="p-3 bg-void/90 border-t border-white/10">
            <button
              type="button"
              onClick={handleReduceToVariables}
              disabled={isReducing || selectedSubstrates.length === 0}
              className="w-full py-2.5 px-4 bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/50 text-emerald-300 text-xs font-mono uppercase tracking-wider rounded-sm flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer transition-colors"
            >
              <LayersIcon className={`w-4 h-4 ${isReducing ? 'animate-spin' : ''}`} />
              {isReducing
                ? 'Extracting Variables & Constraints...'
                : `Extract Variables & Constraints (${selectedSubstrates.length} Selected)`}
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): REDUCED IRREDUCIBLE VARIABLES (SELECT MANY OR FEW) */}
        <div className="lg:col-span-7 bg-charcoal/50 border border-white/15 rounded-sm flex flex-col overflow-hidden">
          <div className="p-4 bg-void/80 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                02. Irreducible Variable Manifold (Use As Many Or As Few)
              </div>
              <h4 className="text-sm font-display uppercase text-parchment">
                Extracted Fundamental Variables ({activeVariables.length} Active / {variables.length} Extracted)
              </h4>
            </div>

            {variables.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => selectVariablePreset('few')}
                  className="px-2.5 py-1 bg-void border border-white/15 text-slate-200 hover:border-gold/50 hover:text-gold rounded-sm cursor-pointer"
                >
                  Few (2–3 Random)
                </button>
                <button
                  type="button"
                  onClick={() => selectVariablePreset('half')}
                  className="px-2.5 py-1 bg-void border border-white/15 text-slate-200 hover:border-gold/50 hover:text-gold rounded-sm cursor-pointer"
                >
                  Half Sample
                </button>
                <button
                  type="button"
                  onClick={() => selectVariablePreset('all')}
                  className="px-2.5 py-1 bg-void border border-white/15 text-emerald-300 hover:border-emerald-400 rounded-sm cursor-pointer"
                >
                  Use All
                </button>
                <button
                  type="button"
                  onClick={() => selectVariablePreset('none')}
                  className="px-2.5 py-1 bg-void border border-white/10 text-slate-400 hover:text-parchment rounded-sm cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {reduceError && (
            <div className="m-3 p-3 bg-rose-950/40 border border-rose-500/40 rounded-sm text-xs font-mono text-rose-300">
              {reduceError}
            </div>
          )}

          <div className="flex-1 max-h-[340px] overflow-y-auto p-3 space-y-2">
            {isReducing ? (
              <div className="p-10 text-center space-y-3 text-xs font-mono text-gold">
                <SparklesIcon className="w-6 h-6 animate-spin mx-auto" />
                <p>
                  Stripping accidental implementation details and reducing substrates to conserved quantities, degrees of freedom, and operators...
                </p>
              </div>
            ) : variables.length === 0 ? (
              <div className="p-10 text-center space-y-3 text-xs font-mono text-slate-400">
                <p>
                  Select one or more whitepapers, constructs, concepts, or frameworks on the left and click{' '}
                  <span className="text-emerald-300">Reduce to Variables</span>, or inject a custom variable below.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {variables.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => toggleVariable(v.id)}
                    className={`p-3 rounded-sm border text-left transition-colors cursor-pointer ${
                      v.selected
                        ? 'bg-gold/10 border-gold/60 text-parchment'
                        : 'bg-void/60 border-white/10 text-slate-400 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-gold tabular-nums">
                        {v.symbol} · {v.name}
                      </span>
                      <span className="text-[10px] font-mono text-emerald-300">
                        {v.selected ? 'Active' : 'Excluded'}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-1">
                      {VARIABLE_NATURE_LABELS[v.variableNature]}
                      <span aria-hidden="true"> · </span>
                      <span>From: {v.sourceItemTitle}</span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-300 mt-1.5 leading-relaxed">
                      {v.irreducibleDefinition}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Manual Variable Injection Bar */}
          <form
            onSubmit={handleAddCustomVariable}
            className="p-3 bg-void/90 border-t border-white/10 flex flex-wrap gap-2 text-xs font-mono"
          >
            <input
              type="text"
              value={customVarSymbol}
              onChange={(e) => setCustomVarSymbol(e.target.value)}
              placeholder="Symbol (λ)"
              className="w-24 bg-charcoal border border-white/15 rounded-sm px-2 py-1.5 text-gold focus:outline-none focus:border-gold"
            />
            <input
              type="text"
              value={customVarName}
              onChange={(e) => setCustomVarName(e.target.value)}
              placeholder="Add custom variable name..."
              className="flex-1 min-w-[140px] bg-charcoal border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment focus:outline-none focus:border-gold"
            />
            <input
              type="text"
              value={customVarDef}
              onChange={(e) => setCustomVarDef(e.target.value)}
              placeholder="Definition / role..."
              className="flex-1 min-w-[160px] bg-charcoal border border-white/15 rounded-sm px-2.5 py-1.5 text-slate-300 focus:outline-none focus:border-gold"
            />
            <button
              type="submit"
              className="px-3 py-1.5 bg-gold/15 border border-gold/40 text-gold hover:bg-gold/25 rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              + Inject Variable
            </button>
          </form>
        </div>
      </div>

      {/* STAGE 3: ACCESSIBLE RESTRICTIONS · FUNDAMENTAL BUILDING BLOCKS · AXIOMS OF RELATION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* A. ACCESSIBLE RESTRICTIONS */}
        <div className="bg-charcoal/50 border border-white/15 rounded-sm flex flex-col overflow-hidden">
          <div className="p-3.5 bg-void/80 border-b border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase text-rose-300">
                03A. Extracted Constraints &amp; Restrictions ({selectedRestrictions.length})
              </div>
              <div className="text-xs font-mono text-slate-400">
                Extracted from archive items + boundary walls
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setSelectedRestrictions(
                  sampleRandom(
                    Array.from(
                      new Set([...aiSuggestedRestrictions, ...ACCESSIBLE_RESTRICTION_POOL])
                    ),
                    3
                  )
                )
              }
              className="px-2.5 py-1 text-[10px] font-mono bg-void border border-rose-500/40 text-rose-300 hover:bg-rose-950/40 rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              Randomize (3)
            </button>
          </div>
          <div className="p-3 space-y-1.5 max-h-[240px] overflow-y-auto text-[11px] font-mono flex-1">
            {Array.from(
              new Set([
                ...selectedRestrictions,
                ...aiSuggestedRestrictions,
                ...ACCESSIBLE_RESTRICTION_POOL,
              ])
            ).map((r) => {
              const active = selectedRestrictions.includes(r);
              const isExtracted = aiSuggestedRestrictions.includes(r);
              return (
                <label
                  key={r}
                  className={`p-2 rounded-sm border flex items-start gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-rose-950/30 border-rose-400/50 text-parchment'
                      : 'bg-void/50 border-white/10 text-slate-400 hover:border-white/25'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleListEntry(r, setSelectedRestrictions)}
                    className="mt-0.5 accent-rose-400 cursor-pointer"
                  />
                  <span className="leading-snug flex-1">
                    {isExtracted && (
                      <span className="text-[10px] text-emerald-300 mr-1.5">[Extracted]</span>
                    )}
                    {r}
                  </span>
                </label>
              );
            })}
          </div>
          <div className="p-2.5 bg-void/90 border-t border-white/10 flex gap-2 text-xs font-mono">
            <input
              type="text"
              value={customRestrictionInput}
              onChange={(e) => setCustomRestrictionInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customRestrictionInput.trim()) {
                  e.preventDefault();
                  setSelectedRestrictions((p) => [customRestrictionInput.trim(), ...p]);
                  setCustomRestrictionInput('');
                }
              }}
              placeholder="Add custom restriction..."
              className="flex-1 bg-charcoal border border-white/15 rounded-sm px-2.5 py-1 text-parchment focus:outline-none focus:border-rose-400"
            />
            <button
              type="button"
              onClick={() => {
                if (!customRestrictionInput.trim()) return;
                setSelectedRestrictions((p) => [customRestrictionInput.trim(), ...p]);
                setCustomRestrictionInput('');
              }}
              className="px-2.5 py-1 bg-rose-950/40 border border-rose-500/40 text-rose-300 rounded-sm cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>

        {/* B. FUNDAMENTAL BUILDING BLOCKS */}
        <div className="bg-charcoal/50 border border-white/15 rounded-sm flex flex-col overflow-hidden">
          <div className="p-3.5 bg-void/80 border-b border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase text-sky-300">
                03B. Fundamental Building Blocks ({selectedBuildingBlocks.length})
              </div>
              <div className="text-xs font-mono text-slate-400">
                Permitted atomic structural primitives
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setSelectedBuildingBlocks(
                  sampleRandom(
                    Array.from(
                      new Set([...aiSuggestedBlocks, ...FUNDAMENTAL_BUILDING_BLOCK_POOL])
                    ),
                    3
                  )
                )
              }
              className="px-2.5 py-1 text-[10px] font-mono bg-void border border-sky-500/40 text-sky-300 hover:bg-sky-950/40 rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              Randomize (3)
            </button>
          </div>
          <div className="p-3 space-y-1.5 max-h-[240px] overflow-y-auto text-[11px] font-mono flex-1">
            {Array.from(
              new Set([
                ...selectedBuildingBlocks,
                ...aiSuggestedBlocks,
                ...FUNDAMENTAL_BUILDING_BLOCK_POOL,
              ])
            ).map((b) => {
              const active = selectedBuildingBlocks.includes(b);
              return (
                <label
                  key={b}
                  className={`p-2 rounded-sm border flex items-start gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-sky-950/30 border-sky-400/50 text-parchment'
                      : 'bg-void/50 border-white/10 text-slate-400 hover:border-white/25'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleListEntry(b, setSelectedBuildingBlocks)}
                    className="mt-0.5 accent-sky-400 cursor-pointer"
                  />
                  <span className="leading-snug">{b}</span>
                </label>
              );
            })}
          </div>
          <div className="p-2.5 bg-void/90 border-t border-white/10 flex gap-2 text-xs font-mono">
            <input
              type="text"
              value={customBlockInput}
              onChange={(e) => setCustomBlockInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customBlockInput.trim()) {
                  e.preventDefault();
                  setSelectedBuildingBlocks((p) => [customBlockInput.trim(), ...p]);
                  setCustomBlockInput('');
                }
              }}
              placeholder="Add custom building block..."
              className="flex-1 bg-charcoal border border-white/15 rounded-sm px-2.5 py-1 text-parchment focus:outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={() => {
                if (!customBlockInput.trim()) return;
                setSelectedBuildingBlocks((p) => [customBlockInput.trim(), ...p]);
                setCustomBlockInput('');
              }}
              className="px-2.5 py-1 bg-sky-950/40 border border-sky-500/40 text-sky-300 rounded-sm cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>

        {/* C. AXIOMS GOVERNING MEANINGFUL RELATION */}
        <div className="bg-charcoal/50 border border-white/15 rounded-sm flex flex-col overflow-hidden">
          <div className="p-3.5 bg-void/80 border-b border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase text-emerald-300">
                03C. Axioms of Meaningful Relation ({selectedAxioms.length})
              </div>
              <div className="text-xs font-mono text-slate-400">
                Invariant laws governing coupling &amp; form
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAxioms(sampleRandom(RELATIONAL_AXIOM_POOL, 2))}
              className="px-2.5 py-1 text-[10px] font-mono bg-void border border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/40 rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              Randomize (2)
            </button>
          </div>
          <div className="p-3 space-y-1.5 max-h-[240px] overflow-y-auto text-[11px] font-mono flex-1">
            {Array.from(new Set([...selectedAxioms, ...RELATIONAL_AXIOM_POOL])).map((ax) => {
              const active = selectedAxioms.includes(ax);
              return (
                <label
                  key={ax}
                  className={`p-2 rounded-sm border flex items-start gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-950/30 border-emerald-400/50 text-parchment'
                      : 'bg-void/50 border-white/10 text-slate-400 hover:border-white/25'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleListEntry(ax, setSelectedAxioms)}
                    className="mt-0.5 accent-emerald-400 cursor-pointer"
                  />
                  <span className="leading-snug">{ax}</span>
                </label>
              );
            })}
          </div>
          <div className="p-2.5 bg-void/90 border-t border-white/10 flex gap-2 text-xs font-mono">
            <input
              type="text"
              value={customAxiomInput}
              onChange={(e) => setCustomAxiomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customAxiomInput.trim()) {
                  e.preventDefault();
                  setSelectedAxioms((p) => [customAxiomInput.trim(), ...p]);
                  setCustomAxiomInput('');
                }
              }}
              placeholder="Add relational axiom..."
              className="flex-1 bg-charcoal border border-white/15 rounded-sm px-2.5 py-1 text-parchment focus:outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              onClick={() => {
                if (!customAxiomInput.trim()) return;
                setSelectedAxioms((p) => [customAxiomInput.trim(), ...p]);
                setCustomAxiomInput('');
              }}
              className="px-2.5 py-1 bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 rounded-sm cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>
      </div>

      {/* OPTIONAL TARGET REGIME & SYNTHESIS TRIGGER BAR */}
      <div className="p-3.5 bg-void/90 border border-gold/30 rounded-sm flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={noveltyDirective}
          onChange={(e) => setNoveltyDirective(e.target.value)}
          placeholder="Optional synthesis directive (e.g., Force an autonomous physical transducer, coordination protocol, or zero-marginal-cost market)..."
          className="flex-1 min-w-[260px] bg-charcoal border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment focus:outline-none focus:border-gold"
        />
        <button
          type="button"
          onClick={handleSynthesizeGenesis}
          disabled={isSynthesizing || activeVariables.length === 0}
          className="px-5 py-2 bg-gold/20 border border-gold text-gold hover:bg-gold/30 disabled:opacity-40 text-xs font-mono font-semibold uppercase tracking-wider rounded-sm flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <ZapIcon className={`w-4 h-4 ${isSynthesizing ? 'animate-spin' : ''}`} />
          {isSynthesizing
            ? 'Calculating Geometric Necessity...'
            : 'Force Novel Geometry & Synthesize'}
        </button>
      </div>

      {synthError && (
        <div className="p-4 bg-rose-950/40 border border-rose-500/40 rounded-sm text-xs font-mono text-rose-300">
          {synthError}
        </div>
      )}

      {/* STAGE 4: FORCED CONSTRAINT GEOMETRY CANVAS + SYNTHESIS DOSSIER */}
      {(activeSynthesis || activeVariables.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* LEFT: INTERACTIVE CONSTRAINT GEOMETRY MANIFOLD SVG */}
          <div className="lg:col-span-5 bg-charcoal/60 border border-gold/30 rounded-sm p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-gold">
                  04. Constraint Manifold Topology
                </div>
                <div className="text-xs font-mono text-slate-300">
                  {activeSynthesis
                    ? activeSynthesis.forcingGeometry.manifoldShape
                    : 'Live Pre-Synthesis Constraint Envelope'}
                </div>
              </div>
              <span className="text-[10px] font-mono tabular-nums text-emerald-300">
                DOF: {activeVariables.length} → Constrained
              </span>
            </div>

            <div className="my-3 bg-void border border-white/10 rounded-sm p-2 flex flex-col items-center">
              <svg
                viewBox="0 0 440 330"
                className="w-full max-w-[440px] h-auto select-none cursor-crosshair"
              >
                {/* Blueprint Grid */}
                <defs>
                  <pattern
                    id="axiomatic-grid"
                    width="22"
                    height="22"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 22 0 L 0 0 0 22"
                      fill="none"
                      stroke="rgba(255,255,255,0.04)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
                <rect width="440" height="330" fill="url(#axiomatic-grid)" />

                {/* Outer Restriction Boundary Polygon */}
                <polygon
                  points={svgGeometryData.restrictionPolygon}
                  fill="rgba(244,63,94,0.05)"
                  stroke="rgba(251,113,133,0.55)"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
                <circle
                  cx={svgGeometryData.cx}
                  cy={svgGeometryData.cy}
                  r="108"
                  fill="none"
                  stroke="rgba(56,189,248,0.22)"
                  strokeWidth="1"
                />

                {/* Central Emergent Forced Manifold */}
                <polygon
                  points={svgGeometryData.innerPolygon}
                  fill="rgba(212,175,55,0.12)"
                  stroke="#d4af37"
                  strokeWidth="1.75"
                />

                {/* Axiom Coupling Lines to Center */}
                {svgGeometryData.varPoints.map((vp, idx) => (
                  <line
                    key={`ax-line-${idx}`}
                    x1={svgGeometryData.cx}
                    y1={svgGeometryData.cy}
                    x2={vp.x}
                    y2={vp.y}
                    stroke="rgba(16,185,129,0.45)"
                    strokeWidth="1"
                  />
                ))}

                {/* Building Block Nodes */}
                {svgGeometryData.blockNodes.map((bn, idx) => (
                  <g
                    key={`bn-${idx}`}
                    onClick={() => setFocusedGeoNode(bn.title)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={bn.x - 10}
                      y={bn.y - 10}
                      width="20"
                      height="20"
                      rx="2"
                      fill="#0c192c"
                      stroke="#38bdf8"
                      strokeWidth="1.2"
                    />
                    <text
                      x={bn.x}
                      y={bn.y + 3}
                      textAnchor="middle"
                      fill="#7dd3fc"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {bn.label}
                    </text>
                  </g>
                ))}

                {/* Variable Vertices */}
                {svgGeometryData.varPoints.map((vp, idx) => (
                  <g
                    key={`vp-${idx}`}
                    onClick={() => setFocusedGeoNode(vp.title)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={vp.x}
                      cy={vp.y}
                      r="14"
                      fill="#16161a"
                      stroke="#d4af37"
                      strokeWidth="1.5"
                    />
                    <text
                      x={vp.x}
                      y={vp.y + 3}
                      textAnchor="middle"
                      fill="#f5f0e6"
                      fontSize="9"
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {vp.label.slice(0, 5)}
                    </text>
                  </g>
                ))}

                {/* Center Forced Entity Core */}
                <circle
                  cx={svgGeometryData.cx}
                  cy={svgGeometryData.cy}
                  r="22"
                  fill="#09090b"
                  stroke="#10b981"
                  strokeWidth="2"
                />
                <text
                  x={svgGeometryData.cx}
                  y={svgGeometryData.cy + 3}
                  textAnchor="middle"
                  fill="#6ee7b7"
                  fontSize="8.5"
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  {activeSynthesis ? 'FORCED' : 'SPACE'}
                </text>
              </svg>
            </div>

            <div className="space-y-1.5 text-[11px] font-mono">
              <div className="text-slate-400">
                <span className="text-rose-300">Dashed Outer Wall</span>: Restrictions
                <span aria-hidden="true"> · </span>
                <span className="text-sky-300">B1..Bn</span>: Building Blocks
                <span aria-hidden="true"> · </span>
                <span className="text-gold">Gold Polygon</span>: Active Variables
              </div>
              {focusedGeoNode && (
                <div className="p-2 bg-void border border-gold/40 rounded-sm text-parchment">
                  Inspecting Vertex: {focusedGeoNode}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: FORCED NOVEL ENTITY DOSSIER */}
          <div className="lg:col-span-7 bg-charcoal/60 border border-emerald-500/35 rounded-sm flex flex-col overflow-hidden">
            {!activeSynthesis ? (
              <div className="p-10 flex-1 flex flex-col items-center justify-center text-center space-y-3 text-xs font-mono text-slate-400">
                <CpuIcon className="w-8 h-8 text-gold/60" />
                <h4 className="text-sm font-display uppercase text-parchment">
                  Awaiting Geometric Synthesis
                </h4>
                <p className="max-w-md leading-relaxed">
                  Adjust active variables, accessible restrictions, fundamental building blocks, and relational axioms—then click{' '}
                  <span className="text-gold">Synthesize Novel Entity</span> to derive what must exist under those constraints.
                </p>
              </div>
            ) : (
              <div className="flex flex-col h-full">
                {/* Result Header */}
                <div className="p-4 bg-void/90 border-b border-emerald-500/25 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-300">
                      {activeSynthesis.novelEntityKind}
                      <span aria-hidden="true"> · </span>
                      <span>
                        Born from {activeSynthesis.activeVariables.length} Variables &amp;{' '}
                        {activeSynthesis.appliedRestrictions.length} Restrictions
                      </span>
                    </div>
                    <h3 className="text-xl font-display uppercase text-parchment mt-0.5">
                      {activeSynthesis.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyFullSpec}
                      className="px-3 py-1.5 text-[10px] font-mono bg-void border border-white/15 text-slate-200 hover:border-gold/50 hover:text-gold rounded-sm flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      {copiedSpec ? (
                        <>
                          <CheckIcon className="w-3 h-3 text-emerald-400" />
                          <span>Copied Spec</span>
                        </>
                      ) : (
                        <>
                          <DownloadIcon className="w-3 h-3" />
                          <span>Copy Spec</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handlePromoteToBrain}
                      className="px-3 py-1.5 text-[10px] font-mono font-semibold bg-emerald-950/70 border border-emerald-400/60 text-emerald-300 hover:bg-emerald-900/60 rounded-sm flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <NetworkIcon className="w-3.5 h-3.5" />
                      {promotedEntityId ? 'Promoted to Brain!' : 'Promote to A.D.A.M.S BRAIN'}
                    </button>
                  </div>
                </div>

                {/* Result Scroll Body */}
                <div className="p-4 space-y-4 overflow-y-auto max-h-[540px] text-xs font-mono">
                  <div className="p-3.5 bg-void/80 border border-gold/30 rounded-sm space-y-2">
                    <div className="text-[10px] uppercase tracking-wider text-gold">
                      Essence &amp; Ontological Novelty
                    </div>
                    <p className="text-parchment leading-relaxed">
                      {activeSynthesis.essence}
                    </p>
                    <p className="text-emerald-200/90 text-[11px] leading-relaxed pt-2 border-t border-white/10">
                      <span className="text-emerald-400 font-semibold">
                        Why Not a Mere Product Blend:{' '}
                      </span>
                      {activeSynthesis.whyNotMereCombination}
                    </p>
                  </div>

                  {/* Forcing Geometry Derivation */}
                  <div className="p-3.5 bg-void/80 border border-white/10 rounded-sm space-y-2">
                    <div className="text-[10px] uppercase tracking-wider text-sky-300">
                      Geometry That Forces It to Be
                    </div>
                    <p className="text-slate-200 leading-relaxed">
                      {activeSynthesis.forcingGeometry.whyForcedToBe}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/10 text-[11px]">
                      <div>
                        <span className="text-slate-400">Manifold: </span>
                        <span className="text-parchment">
                          {activeSynthesis.forcingGeometry.manifoldShape}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400">Symmetry / Invariance: </span>
                        <span className="text-gold">
                          {activeSynthesis.forcingGeometry.symmetryAndInvariance}
                        </span>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      <span className="text-slate-400">Dimensionality Collapse: </span>
                      {activeSynthesis.forcingGeometry.dimensionalityAnalysis}
                    </div>
                    {activeSynthesis.forcingGeometry.eliminatedFailureModes.length > 0 && (
                      <div className="text-[11px] text-rose-300/90 pt-1">
                        <span className="text-rose-400 font-semibold">
                          Eliminated Naïve Designs:{' '}
                        </span>
                        {activeSynthesis.forcingGeometry.eliminatedFailureModes.join(' · ')}
                      </div>
                    )}
                  </div>

                  {/* Governing Equations */}
                  {activeSynthesis.governingEquationsLatex && (
                    <div className="p-3.5 bg-void border border-gold/25 rounded-sm space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wider text-gold">
                        Governing Equations &amp; Relational Invariants
                      </div>
                      <pre className="text-[11px] text-emerald-300 whitespace-pre-wrap overflow-x-auto">
                        {activeSynthesis.governingEquationsLatex}
                      </pre>
                    </div>
                  )}

                  {/* Variable Mappings Table */}
                  {activeSynthesis.variableMappings.length > 0 && (
                    <div className="border border-white/10 rounded-sm overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead>
                          <tr className="bg-void text-[10px] uppercase text-gold border-b border-white/10">
                            <th className="p-2.5">Variable</th>
                            <th className="p-2.5">Geometric Role</th>
                            <th className="p-2.5">Forced Constraint Interaction</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {activeSynthesis.variableMappings.map((vm, i) => (
                            <tr key={`vm-${i}`} className="bg-void/40">
                              <td className="p-2.5 text-gold font-semibold whitespace-nowrap tabular-nums">
                                {vm.variableSymbol} · {vm.variableName}
                              </td>
                              <td className="p-2.5 text-parchment">{vm.geometricRole}</td>
                              <td className="p-2.5 text-slate-300">
                                {vm.forcedConstraintInteraction}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Axiomatic Proof Trace */}
                  {activeSynthesis.axiomaticProofTrace.length > 0 && (
                    <div className="p-3.5 bg-void/80 border border-white/10 rounded-sm space-y-2">
                      <div className="text-[10px] uppercase tracking-wider text-emerald-300">
                        Axiomatic Proof Trace (Constraint Elimination Path)
                      </div>
                      <div className="space-y-2">
                        {activeSynthesis.axiomaticProofTrace.map((step) => (
                          <div
                            key={`step-${step.stepNumber}`}
                            className="p-2.5 bg-charcoal/50 border border-white/10 rounded-sm space-y-1 text-[11px]"
                          >
                            <div className="text-gold tabular-nums">
                              Step {step.stepNumber} · {step.premiseType.replace('_', ' ')}
                            </div>
                            <div className="text-parchment">{step.statement}</div>
                            <div className="text-rose-300/80 text-[10px]">
                              Eliminates: {step.eliminatedPossibility}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Real-World Manifestation & Reference Kernel */}
                  <div className="p-3.5 bg-void/80 border border-white/10 rounded-sm space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[10px] uppercase tracking-wider text-parchment">
                        Real-World Manifestation &amp; Prototype Kernel
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(
                            activeSynthesis.prototypeBlueprintOrCode
                          );
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 2000);
                        }}
                        className="px-2 py-0.5 text-[10px] bg-charcoal border border-white/15 text-slate-300 hover:text-gold rounded-sm cursor-pointer"
                      >
                        {copiedCode ? 'Copied Code' : 'Copy Kernel'}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-200 leading-relaxed">
                      {activeSynthesis.realWorldManifestation}
                    </p>
                    <pre className="p-3 bg-charcoal/80 border border-white/10 rounded-sm text-[11px] text-sky-200 overflow-x-auto whitespace-pre-wrap">
                      {activeSynthesis.prototypeBlueprintOrCode}
                    </pre>
                    <div className="pt-2 border-t border-white/10 text-[11px] text-amber-200/90">
                      <span className="text-amber-300 font-semibold">
                        Honesty Check &amp; Caveats:{' '}
                      </span>
                      {activeSynthesis.honestyScaleAndCaveats}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SAVED AXIOMATIC GENESIS ARCHIVE */}
      {savedSyntheses.length > 0 && (
        <div className="p-4 bg-charcoal/50 border border-white/10 rounded-sm space-y-2.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Saved Geometric Syntheses ({savedSyntheses.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {savedSyntheses.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setActiveSynthesis(s);
                  setFocusedGeoNode(null);
                }}
                className={`px-3 py-1.5 text-[11px] font-mono rounded-sm border transition-colors cursor-pointer ${
                  activeSynthesis?.id === s.id
                    ? 'bg-gold/20 border-gold text-gold'
                    : 'bg-void border-white/15 text-slate-300 hover:border-gold/40'
                }`}
              >
                {s.title} · {s.activeVariables.length} vars
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
