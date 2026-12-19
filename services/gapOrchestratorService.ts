import type {
  A2uiEnvelopeMessage,
  Archive,
  AxiomaticSynthesisResult,
  BrainEntity,
  CodeEvolutionProposal,
  ConversationDeliverable,
  ConversationLogSummary,
  GapOrchestrationRun,
  LearnedLesson,
  WorkItem,
} from '../types';
import { getEnabledUpgradeSet } from './upgradeNexusEngine';

export interface RunGapOrchestrationResult {
  run: GapOrchestrationRun;
  archive: Archive;
  messages: A2uiEnvelopeMessage[];
}

export function mergeGapOrchestrationIntoArchive(
  archive: Archive,
  run: GapOrchestrationRun
): Archive {
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = run.completedAt || new Date().toISOString();

  const existingRuns = archive.gapOrchestrations || [];
  if (existingRuns.some((r) => r.id === run.id)) {
    return archive;
  }

  // 1. Store run history
  const nextOrchestrations = [
    run,
    ...existingRuns.filter((r) => r.id !== run.id),
  ].slice(0, 20);

  // 2. Deliver into conversationSummaries['autonomous-gap-deliverables']
  const existingThread = archive.conversationSummaries?.['autonomous-gap-deliverables'];
  const existingDeliverables = existingThread?.deliverables || [];
  const nextDeliverable: ConversationDeliverable = {
    ...run.deliverable,
    chronologicalIndex: existingDeliverables.length + 1,
    previousDeliverableId: existingDeliverables[0]?.id,
  };

  const nextDeliverableThread: ConversationLogSummary = {
    fileName: 'Autonomous Gap-Fill Swarm Deliverables',
    platformDetected: 'A.D.A.M.S Parallel Swarm',
    title: 'Autonomous Corpus Gap-Fill & Emergent Deliverables',
    executiveSummary:
      `Delivered ${existingDeliverables.length + 1} autonomous corpus gap-fill artifact(s). Latest: "${nextDeliverable.title}" (${run.emergentVariable.symbol}: ${run.emergentVariable.variableName}).`,
    mainPoints: [
      ...(existingThread?.mainPoints || []),
      {
        topic: run.selectedGap.title,
        summary: run.selectedGap.targetIntention,
        category: 'Gap Fill Deliverable',
        linkedDeliverableIds: [nextDeliverable.id],
      },
    ].slice(0, 40),
    decisions: [
      ...(existingThread?.decisions || []),
      ...run.replanCycles.map((rc) => ({
        decision: `${rc.actionTaken}: ${rc.fromAgentName || 'Agent'} → ${rc.toAgentName || 'Updated Scope'}`,
        rationale: rc.triggerReason,
        impact: rc.resolutionSummary,
        linkedDeliverableIds: [nextDeliverable.id],
      })),
    ].slice(0, 40),
    actionItems: [
      {
        id: `act-${run.id}`,
        task: `Operate & verify "${run.emergentVariable.secondarySynthesisTitle}"`,
        priority: 'High' as const,
        suggestedOwner: 'A.D.A.M. — Sovereign Meta-Orchestrator',
        context: run.emergentVariable.secondarySynthesisSummary,
        completed: false,
        linkedDeliverableIds: [nextDeliverable.id],
      },
      ...(existingThread?.actionItems || []),
    ].slice(0, 40),
    deliverables: [nextDeliverable, ...existingDeliverables].slice(0, 30),
    keyEntitiesMentioned: Array.from(
      new Set([
        ...(existingThread?.keyEntitiesMentioned || []),
        run.selectedGap.sourceEntityName || run.selectedGap.title,
        run.emergentVariable.secondarySynthesisTitle,
      ].filter(Boolean))
    ),
    generatedAt: nowIso,
  };

  // 3. Gather all learned lessons into Archive
  const newLessons: LearnedLesson[] = (run.emergentVariable.lessonsGathered || []).map(
    (lessonText, idx) => ({
      id: `lesson-${run.id}-${idx}`,
      topic: `${run.selectedGap.title} (${run.emergentVariable.symbol})`,
      lesson: lessonText,
      sourceRunId: run.id,
      timestamp: nowIso,
    })
  );
  const nextLessons = [...newLessons, ...(archive.learnedLessons || [])].slice(0, 120);

  // 4. Create/upgrade target BrainEntity so the gap is visibly closed in the Workspace
  const targetEntityId = run.selectedGap.sourceEntityId;
  const featureComponents = (run.verifiedFeatures || []).map((vf, idx) => ({
    id: `comp-${run.id}-${idx}`,
    name: vf.featureName,
    description: `${vf.describedIntention} — Verify: ${vf.howToRunOrVerify}`,
    status: 'done' as const,
    firstSeen: today,
  }));

  let didUpdateExisting = false;
  let nextEntities = (archive.entities || []).map((ent) => {
    if (
      targetEntityId &&
      (ent.id === targetEntityId ||
        ent.name.toLowerCase() === (run.selectedGap.sourceEntityName || '').toLowerCase())
    ) {
      didUpdateExisting = true;
      return {
        ...ent,
        status: 'done' as const,
        completionPct: 100,
        lastSeen: today,
        completionEvidence: `Fulfilled via Swarm Run ${run.id}: ${run.deliverable.title}`,
        components: [...featureComponents, ...(ent.components || [])].slice(0, 20),
        versions: [
          {
            version: `v${(ent.versions?.length || 0) + 1}.0`,
            date: today,
            summary: `Swarm Gap-Fill Deliverable: ${run.deliverable.title}`,
            changes: [
              ...run.verifiedFeatures.map((f) => `${f.featureName} (${f.workingStatus})`),
              `Emergent ${run.emergentVariable.symbol}: ${run.emergentVariable.secondarySynthesisTitle}`,
            ],
            sourceFile: 'Autonomous Gap Orchestrator',
          },
          ...(ent.versions || []),
        ],
      };
    }
    return ent;
  });

  if (!didUpdateExisting) {
    const manifestedEntity: BrainEntity = {
      id: `ent-gap-${run.id}`,
      name: run.deliverable.title,
      type: 'Product',
      summary: `${run.selectedGap.targetIntention} Verified via ${run.granularTasks.length} swarm tasks & ${run.replanCycles.length} rework/reroute cycles.`,
      status: 'done',
      firstSeen: today,
      lastSeen: today,
      sourceFiles: ['Autonomous Gap Orchestrator'],
      sourceSnippetIds: [],
      completionPct: 100,
      completionEvidence: `Manifested deliverable + emergent creation "${run.emergentVariable.secondarySynthesisTitle}"`,
      components: featureComponents,
      invariants: [
        {
          id: `inv-${run.id}`,
          name: `${run.emergentVariable.symbol} (${run.emergentVariable.variableName})`,
          rule: run.emergentVariable.definition,
          kind: 'quantity',
        },
      ],
      versions: [
        {
          version: 'v1.0',
          date: today,
          summary: run.deliverable.shortDescription,
          changes: run.verifiedFeatures.map((f) => f.featureName),
          sourceFile: 'Autonomous Gap Orchestrator',
        },
      ],
    };
    nextEntities = [manifestedEntity, ...nextEntities];
  }

  // Secondary synthesized artifact entity
  const secondaryEntity: BrainEntity = {
    id: `ent-synth-${run.id}`,
    name: run.emergentVariable.secondarySynthesisTitle,
    type: 'Framework',
    summary: `${run.emergentVariable.secondarySynthesisSummary} (Emerged from ${run.emergentVariable.symbol} = ${run.emergentVariable.variableName})`,
    status: 'in progress',
    firstSeen: today,
    lastSeen: today,
    sourceFiles: ['Emergent Variable Synthesizer'],
    sourceSnippetIds: [],
    completionPct: 75,
    components: [
      {
        id: `comp-synth-${run.id}`,
        name: `${run.emergentVariable.symbol} Kernel`,
        description: run.emergentVariable.definition,
        status: 'in progress',
        firstSeen: today,
      },
    ],
    invariants: [
      {
        id: `inv-synth-${run.id}`,
        name: run.emergentVariable.variableName,
        rule: run.emergentVariable.whyItEmerged,
        kind: 'principle',
      },
    ],
    versions: [
      {
        version: 'v1.0',
        date: today,
        summary: 'Synthesized from cross-agent gap lessons learned.',
        changes: run.emergentVariable.lessonsGathered.slice(0, 4),
      },
    ],
  };
  nextEntities = [secondaryEntity, ...nextEntities];

  // 5. Granular WorkItems (completed) + next ready WorkItem for Secondary Creation
  const swarmWorkItems: WorkItem[] = [
    {
      id: `work-synth-${run.id}`,
      entityId: secondaryEntity.id,
      entityName: secondaryEntity.name,
      title: `Deploy & Extend Emergent Creation: ${run.emergentVariable.secondarySynthesisTitle}`,
      nextAction: run.emergentVariable.secondarySynthesisSummary,
      suggestedAgent: 'A.D.A.M. — Sovereign Meta-Orchestrator',
      status: 'Ready',
      taskState: 'PENDING',
      priority: 94,
      moneyScore: 88,
      recency: 100,
      blocked: false,
      completionPct: 75,
      marketFit: 0.9,
      readiness: 0.92,
      effort: 2,
      leverage: 0.95,
      updatedAt: nowIso,
    },
    ...run.granularTasks.map((t) => ({
      id: `work-${run.id}-${t.id}`,
      entityId: targetEntityId || `ent-gap-${run.id}`,
      entityName: run.deliverable.title,
      title: t.title,
      nextAction: t.agentOutputSummary || t.objective,
      suggestedAgent: t.assignedAgentName,
      status: 'Done' as const,
      taskState: 'DONE' as const,
      priority: 92,
      moneyScore: 85,
      recency: 100,
      blocked: false,
      completionPct: 100,
      marketFit: 0.9,
      readiness: 1.0,
      effort: 1,
      leverage: 0.9,
      updatedAt: nowIso,
    })),
  ];

  const nextWorkItems = [...swarmWorkItems, ...(archive.workItems || [])].slice(0, 120);

  // 6. Save emergent synthesis in axiomaticSyntheses
  const emergentSynthesis: AxiomaticSynthesisResult = {
    id: `ax-${run.id}`,
    title: run.emergentVariable.secondarySynthesisTitle,
    novelEntityKind: 'Emergent Swarm Synthesis',
    essence: run.emergentVariable.secondarySynthesisSummary,
    whyNotMereCombination: run.emergentVariable.whyItEmerged,
    sourceItemTitles: [run.selectedGap.title, ...run.granularTasks.map((t) => t.title)],
    activeVariables: [
      {
        id: `var-${run.id}`,
        symbol: run.emergentVariable.symbol,
        name: run.emergentVariable.variableName,
        sourceItemTitle: run.deliverable.title,
        sourceKind: 'Swarm Quorum Synthesis',
        variableNature: 'coupling_parameter',
        domainRegime: run.selectedGap.recommendedFocusArea,
        irreducibleDefinition: run.emergentVariable.definition,
        roleInRelation: 'Couples multi-agent deliverables with newly discovered corpus dynamics',
        selected: true,
      },
    ],
    appliedRestrictions: run.granularTasks.map((t) => t.verificationCriteria),
    fundamentalBuildingBlocks: run.verifiedFeatures.map((f) => f.featureName),
    governingAxioms: run.emergentVariable.lessonsGathered.slice(0, 4),
    forcingGeometry: {
      manifoldShape: 'Multi-Agent Deliberation & Feedback Torus',
      symmetryAndInvariance: run.emergentVariable.definition,
      dimensionalityAnalysis: `${run.granularTasks.length} tasks × ${Math.max(1, run.replanCycles.length)} refinement cycles`,
      whyForcedToBe: run.emergentVariable.whyItEmerged,
      eliminatedFailureModes: run.replanCycles.map((rc) => rc.triggerReason),
    },
    variableMappings: [
      {
        variableSymbol: run.emergentVariable.symbol,
        variableName: run.emergentVariable.variableName,
        geometricRole: 'Global Coupling Invariant',
        forcedConstraintInteraction: run.emergentVariable.secondarySynthesisSummary,
      },
    ],
    governingEquationsLatex: run.deliverable.annex.latexFormulation || `${run.emergentVariable.symbol} = \\oint \\text{Swarm} \\, d\\mathcal{L}`,
    axiomaticProofTrace: run.deliberationLog.slice(0, 4).map((d, idx) => ({
      stepNumber: idx + 1,
      premiseType: idx === 0 ? 'variable' : idx === 3 ? 'geometric_necessity' : 'axiom',
      statement: `[${d.kind}] ${d.fromAgentName}: ${d.message}`,
      eliminatedPossibility: 'Silently broken or unverified feature stub',
    })),
    realWorldManifestation: run.deliverable.annex.plainLanguageDescription,
    prototypeBlueprintOrCode: run.emergentVariable.secondaryArtifactCodeOrBlueprint,
    honestyScaleAndCaveats: run.deliverable.annex.honestyScale,
    generatedAt: nowIso,
  };

  // 7. Install Custom Module immediately if provided
  const baseCfg = archive.appConfig || {
    appTitle: 'A.D.A.M.S BRAIN',
    appSubtitle: 'Dynamic Knowledge System',
    accentColor: '#d4af37',
    voidColor: '#050507',
    customEntityTypes: [],
    customCategories: [],
    customSystemInstruction: '',
    customCss: '',
    customModules: [],
  };

  const nextCustomModules = run.customModule
    ? [
        {
          id: `mod-gap-${run.id}`,
          title: run.customModule.title,
          content: run.customModule.content,
          type: run.customModule.type,
          createdBy: 'ai' as const,
        },
        ...(baseCfg.customModules || []),
      ].slice(0, 30)
    : baseCfg.customModules || [];

  // 8. Stage Code Evolution Proposal if present
  let nextEvolutions = archive.codeEvolutions || [];
  if (run.codePatch) {
    const proposal: CodeEvolutionProposal = {
      id: `prop-gap-${run.id}`,
      title: run.codePatch.title,
      description: run.codePatch.description,
      targetPath: run.codePatch.targetPath,
      patchMode: run.codePatch.patchMode,
      searchSnippet: run.codePatch.searchSnippet,
      replacementCode: run.codePatch.replacementCode,
      limitationNote:
        'Generated by Autonomous Gap Swarm; click Apply Workspace Upgrade in Gap Swarm Studio to write to source.',
      status: 'PENDING_REVIEW',
      createdAt: nowIso,
    };
    nextEvolutions = [proposal, ...nextEvolutions].slice(0, 40);
  }

  const synthesized = run.synthesizedSkills || [];
  const existingSynthesizedIds = new Set((archive.synthesizedSkills || []).map((s) => s.id));
  const existingSourceCardIds = new Set(
    (archive.synthesizedSkills || []).map((s) => s.sourceTaskCardId).filter(Boolean)
  );
  const newSynthesized = synthesized.filter(
    (s) =>
      !existingSynthesizedIds.has(s.id) &&
      (!s.sourceTaskCardId || !existingSourceCardIds.has(s.sourceTaskCardId))
  );
  const updatedAgents =
    newSynthesized.length > 0
      ? (archive.agents || []).map((ag) => {
          const matched = newSynthesized.filter(
            (s) => s.appliedToAgentIds.includes(ag.id) || s.createdByAgentName === ag.name
          );
          if (matched.length === 0) return ag;
          return {
            ...ag,
            skills: Array.from(new Set([...(ag.skills || []), ...matched.map((m) => m.name)])).slice(0, 18),
          };
        })
      : archive.agents;

  return {
    ...archive,
    agents: updatedAgents,
    synthesizedSkills:
      newSynthesized.length > 0
        ? [...newSynthesized, ...(archive.synthesizedSkills || [])].slice(0, 80)
        : archive.synthesizedSkills,
    taskCards: run.taskCards?.length
      ? [
          ...run.taskCards,
          ...(archive.taskCards || []).filter(
            (existing) => !run.taskCards!.some((nc) => nc.cardId === existing.cardId)
          ),
        ].slice(0, 120)
      : archive.taskCards,
    karmaTickets: run.karmaTickets?.length
      ? [
          ...run.karmaTickets,
          ...(archive.karmaTickets || []).filter(
            (existing) => !run.karmaTickets!.some((nt) => nt.ticketId === existing.ticketId)
          ),
        ].slice(0, 80)
      : archive.karmaTickets,
    intermediaryVerdicts: run.intermediaryVerdict
      ? [
          run.intermediaryVerdict,
          ...(archive.intermediaryVerdicts || []).filter(
            (existing) => existing.verdictId !== run.intermediaryVerdict!.verdictId
          ),
        ].slice(0, 80)
      : archive.intermediaryVerdicts,
    entities: nextEntities,
    workItems: nextWorkItems,
    learnedLessons: nextLessons,
    gapOrchestrations: nextOrchestrations,
    axiomaticSyntheses: [emergentSynthesis, ...(archive.axiomaticSyntheses || [])].slice(0, 30),
    codeEvolutions: nextEvolutions,
    conversationSummaries: {
      ...(archive.conversationSummaries || {}),
      'autonomous-gap-deliverables': nextDeliverableThread,
    },
    appConfig: {
      ...baseCfg,
      howToActEngaged: baseCfg.howToActEngaged ?? true,
      protectWholeBuild: baseCfg.protectWholeBuild ?? true,
      honorIntentOverRestraint: baseCfg.honorIntentOverRestraint ?? true,
      paidApiEscalationEnabled: baseCfg.paidApiEscalationEnabled ?? true,
      customModules: nextCustomModules,
    },
  };
}

export async function runCorpusGapOrchestration(params: {
  archive: Archive;
  focusPrompt?: string;
  apexEnabled?: boolean;
  autoSpawnEnabled?: boolean;
  maxParallelWorkers?: number;
}): Promise<RunGapOrchestrationResult> {
  const {
    archive,
    focusPrompt = '',
    apexEnabled = true,
    autoSpawnEnabled = true,
    maxParallelWorkers = 6,
  } = params;
  const enabledUpgrades = Array.from(getEnabledUpgradeSet(archive));

  const res = await fetch('/api/orchestrator/run-gap-fill', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      focusPrompt: focusPrompt.trim(),
      entities: archive.entities || [],
      workItems: archive.workItems || [],
      sourceDocuments: archive.sourceDocuments || [],
      learnedLessons: archive.learnedLessons || [],
      enabledUpgrades,
      agents: archive.agents || [],
      synthesizedSkills: archive.synthesizedSkills || [],
      apexEnabled,
      autoSpawnEnabled,
      maxParallelWorkers,
      paidApiEscalationEnabled: archive.appConfig?.paidApiEscalationEnabled ?? true,
    }),
  });

  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.run) {
    throw new Error(data?.error || 'Autonomous gap orchestration request failed.');
  }

  const run = data.run as GapOrchestrationRun;
  const nextArchive = mergeGapOrchestrationIntoArchive(archive, run);

  return {
    run,
    archive: nextArchive,
    messages: (data.messages || []) as A2uiEnvelopeMessage[],
  };
}
