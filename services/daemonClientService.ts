import type {
  Archive,
  AutonomousEvolutionCycle,
  CodeEvolutionProposal,
  DaemonFunctionConfig,
  DaemonFunctionId,
  DaemonSnapshotPayload,
  FreeCodingRouterEntry,
  LearnedLesson,
  SynthesizedAgentSkill,
  WorkItem,
} from '../types';
import { getEnabledUpgradeSet } from './upgradeNexusEngine';
import { mergeGapOrchestrationIntoArchive } from './gapOrchestratorService';

export async function fetchDaemonState(): Promise<DaemonSnapshotPayload> {
  const res = await fetch('/api/daemon/state');
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.state) {
    throw new Error(data?.error || 'Failed to fetch daemon state.');
  }
  return data.state as DaemonSnapshotPayload;
}

export async function syncDaemonWorkspaceContext(
  archive: Archive
): Promise<DaemonSnapshotPayload | null> {
  const enabledUpgrades = Array.from(getEnabledUpgradeSet(archive));
  const res = await fetch('/api/daemon/context', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      entities: (archive.entities || []).slice(0, 32),
      workItems: (archive.workItems || []).slice(0, 32),
      sourceDocuments: (archive.sourceDocuments || []).slice(0, 14).map((d) => ({
        name: d.name,
        origin: d.origin || 'local',
        content: String(d.content || '').slice(0, 600),
      })),
      learnedLessons: (archive.learnedLessons || []).slice(0, 20),
      agents: (archive.agents || []).slice(0, 18),
      synthesizedSkills: (archive.synthesizedSkills || []).slice(0, 35).map((s) => ({
        id: s.id,
        name: s.name,
        description: String(s.description || '').slice(0, 220),
        useCaseId: s.useCaseId,
        personaSection: String(s.personaSection || '').slice(0, 500),
        boilerplateTemplate: String(s.boilerplateTemplate || '').slice(0, 700),
        triggerConditions: (s.triggerConditions || []).slice(0, 5),
        toolSequence: (s.toolSequence || []).slice(0, 5),
        searchKeywords: (s.searchKeywords || []).slice(0, 8),
        autoApply: s.autoApply ?? true,
        isKarmaAssigned: Boolean(s.isKarmaAssigned),
        sourceTaskCardId: s.sourceTaskCardId,
      })),
      enabledUpgrades,
    }),
  });
  const data = await res.json();
  return data?.state || null;
}

export async function updateDaemonFunctionConfig(
  functionId: DaemonFunctionId,
  patch: Partial<
    Pick<
      DaemonFunctionConfig,
      'enabled' | 'apexInstructionsEnabled' | 'autoSpawnEnabled' | 'maxParallelWorkers' | 'cadenceMs'
    >
  >
): Promise<DaemonSnapshotPayload> {
  const res = await fetch(`/api/daemon/functions/${encodeURIComponent(functionId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.state) {
    throw new Error(data?.error || 'Failed to update daemon function configuration.');
  }
  return data.state as DaemonSnapshotPayload;
}

export async function triggerDaemonFunction(
  functionId: DaemonFunctionId
): Promise<DaemonSnapshotPayload> {
  const res = await fetch('/api/daemon/trigger', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ functionId }),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.state) {
    throw new Error(data?.error || 'Failed to trigger daemon function.');
  }
  return data.state as DaemonSnapshotPayload;
}

export async function toggleDaemonKillSwitch(
  active: boolean
): Promise<DaemonSnapshotPayload> {
  const res = await fetch('/api/daemon/kill-switch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active }),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.state) {
    throw new Error(data?.error || 'Failed to update daemon kill switch.');
  }
  return data.state as DaemonSnapshotPayload;
}

export async function updateFreeCodingRouter(params: {
  routerId: string;
  enabled?: boolean;
  priority?: number;
  resetCooldown?: boolean;
}): Promise<{ routers: FreeCodingRouterEntry[]; state: DaemonSnapshotPayload }> {
  const res = await fetch('/api/daemon/routers/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Failed to update router.');
  }
  return { routers: data.routers, state: data.state };
}

export async function addFreeCodingRouter(params: {
  label: string;
  model: string;
  endpointUrl: string;
  apiKey?: string;
}): Promise<{ routers: FreeCodingRouterEntry[]; state: DaemonSnapshotPayload }> {
  const res = await fetch('/api/daemon/routers/add', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Failed to add free coding router.');
  }
  return { routers: data.routers, state: data.state };
}

export async function testRouterFailover(): Promise<{
  routerUsed: string;
  modelUsed: string;
  failoverCount: number;
  state: DaemonSnapshotPayload;
}> {
  const res = await fetch('/api/daemon/routers/test-failover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await res.json();
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Router failover test failed.');
  }
  return {
    routerUsed: data.routerUsed,
    modelUsed: data.modelUsed,
    failoverCount: data.failoverCount,
    state: data.state,
  };
}

export function applySynthesizedSkillsToArchive(
  archive: Archive,
  skills: SynthesizedAgentSkill[]
): Archive {
  if (!skills || skills.length === 0) return archive;
  const existingSkills = archive.synthesizedSkills || [];
  const existingIds = new Set(existingSkills.map((s) => s.id));
  const unseen = skills.filter((s) => !existingIds.has(s.id));
  if (unseen.length === 0) return archive;

  const updatedAgents = (archive.agents || []).map((ag) => {
    const matched = unseen.filter(
      (sk) =>
        sk.appliedToAgentIds.includes(ag.id) ||
        sk.createdByAgentName === ag.name
    );
    if (matched.length === 0) return ag;
    const mergedSkills = Array.from(
      new Set([...(ag.skills || []), ...matched.map((m) => m.name)])
    ).slice(0, 18);
    return {
      ...ag,
      skills: mergedSkills,
    };
  });

  return {
    ...archive,
    agents: updatedAgents,
    synthesizedSkills: [...unseen, ...existingSkills].slice(0, 80),
  };
}

/**
 * Idempotently merges a completed server autonomous cycle into the user's Archive.
 * - Runtime upgrades (skills, custom modules, learned lessons, agent instruction patches, work items) auto-apply live.
 * - Workspace TypeScript file patches stage cleanly as PENDING_REVIEW CodeEvolutionProposal items.
 */
export function mergeAutonomousCycleIntoArchive(
  archive: Archive,
  cycle: AutonomousEvolutionCycle
): Archive {
  if (!cycle || !cycle.id) return archive;
  const existingCycles = archive.autonomousEvolutionCycles || [];
  if (existingCycles.some((c) => c.id === cycle.id)) {
    return archive;
  }

  let nextArchive: Archive = {
    ...archive,
    autonomousEvolutionCycles: [cycle, ...existingCycles].slice(0, 40),
  };

  if (cycle.gapRun) {
    nextArchive = mergeGapOrchestrationIntoArchive(nextArchive, cycle.gapRun);
  }

  // Merge newly synthesized skills into agents & archive index
  if (cycle.synthesizedSkills?.length) {
    nextArchive = applySynthesizedSkillsToArchive(nextArchive, cycle.synthesizedSkills);
  }

  // Auto-apply runtime upgrades for lightweight autonomous lanes (when not already merged by gapRun)
  const upg = cycle.appliedRuntimeUpgrades || {};
  if (!cycle.gapRun && upg.moduleTitle && upg.moduleContent) {
    const baseCfg = nextArchive.appConfig || {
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
    const modId = `mod-cycle-${cycle.id}`;
    const existingMods = baseCfg.customModules || [];
    if (!existingMods.some((m) => m.id === modId)) {
      nextArchive = {
        ...nextArchive,
        appConfig: {
          ...baseCfg,
          customModules: [
            {
              id: modId,
              title: upg.moduleTitle,
              content: upg.moduleContent,
              type: upg.moduleType || 'markdown',
              createdBy: 'ai' as const,
            },
            ...existingMods,
          ].slice(0, 35),
        },
      };
    }
  }

  if (upg.lessonTopic && upg.lessonText) {
    const lessonId = `lesson-cycle-${cycle.id}`;
    const existingLessons = nextArchive.learnedLessons || [];
    if (!existingLessons.some((l) => l.id === lessonId)) {
      const lesson: LearnedLesson = {
        id: lessonId,
        topic: upg.lessonTopic,
        lesson: upg.lessonText,
        sourceRunId: cycle.id,
        timestamp: cycle.completedAt,
      };
      nextArchive = {
        ...nextArchive,
        learnedLessons: [lesson, ...existingLessons].slice(0, 120),
      };
    }
  }

  if (upg.agentInstructionPatches && upg.agentInstructionPatches.length > 0) {
    const patchMap = new Map(
      upg.agentInstructionPatches.map((p) => [p.agentId, p.directive])
    );
    nextArchive = {
      ...nextArchive,
      agents: (nextArchive.agents || []).map((ag) => {
        const directive = patchMap.get(ag.id);
        if (!directive) return ag;
        const currentDesc = ag.description || '';
        if (currentDesc.includes(directive)) return ag;
        return {
          ...ag,
          description: `${currentDesc} | APEX Directive: ${directive}`.slice(0, 420),
        };
      }),
    };
  }

  if (upg.workItemCreated && !(nextArchive.workItems || []).some((w) => w.id === upg.workItemCreated!.id)) {
    const newItem: WorkItem = {
      id: upg.workItemCreated.id,
      entityId: nextArchive.entities?.[0]?.id || 'autonomous-swarm',
      entityName: cycle.mode,
      title: upg.workItemCreated.title,
      nextAction: upg.workItemCreated.nextAction,
      suggestedAgent: cycle.spawnedWorkerNames?.[0] || 'A.D.A.M. — Sovereign Meta-Orchestrator',
      status: 'Ready',
      taskState: 'PENDING',
      priority: upg.workItemCreated.priority || 86,
      moneyScore: 80,
      recency: 100,
      blocked: false,
      completionPct: 10,
      marketFit: 0.85,
      readiness: 0.88,
      effort: 2,
      leverage: 0.9,
      updatedAt: cycle.completedAt,
    };
    nextArchive = {
      ...nextArchive,
      workItems: [newItem, ...(nextArchive.workItems || [])].slice(0, 120),
    };
  }

  if (!cycle.gapRun && cycle.codePatch) {
    const propId = `prop-cycle-${cycle.id}`;
    const existingProps = nextArchive.codeEvolutions || [];
    if (!existingProps.some((p) => p.id === propId)) {
      const proposal: CodeEvolutionProposal = {
        id: propId,
        title: cycle.codePatch.title,
        description: cycle.codePatch.description,
        targetPath: cycle.codePatch.targetPath,
        patchMode: cycle.codePatch.patchMode,
        searchSnippet: cycle.codePatch.searchSnippet,
        replacementCode: cycle.codePatch.replacementCode,
        limitationNote: 'Staged by Always-On Autonomy Daemon; apply with 1-click from Swarm Studio.',
        status: 'PENDING_REVIEW',
        createdAt: cycle.completedAt,
      };
      nextArchive = {
        ...nextArchive,
        codeEvolutions: [proposal, ...existingProps].slice(0, 40),
      };
    }
  }

  return nextArchive;
}
