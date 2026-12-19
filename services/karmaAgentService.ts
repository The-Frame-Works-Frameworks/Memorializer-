import type {
  Archive,
  BrainEntity,
  IntermediaryVerdictRecord,
  KarmaTicketRecord,
  SkillBenchmarkResult,
  SynthesizedAgentSkill,
  TaskCardRecord,
  TaskCompletionProof,
  WorkClaimLogEntry,
  WorkItem,
} from '../types';
import { DEFAULT_STARTER_SKILLS } from './masterPrompt';
import { computeWorkItemScores } from './agentHarnessService';

export function getSearchableSkillRoster(archive: Archive): SynthesizedAgentSkill[] {
  const userSkills = archive.synthesizedSkills || [];
  const merged = [...userSkills, ...DEFAULT_STARTER_SKILLS];
  const seen = new Set<string>();
  return merged.filter((sk) => {
    const key = sk.id || sk.name;
    if (!sk || !sk.name || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function modifySkillInPlainLanguage(params: {
  skill: SynthesizedAgentSkill | null;
  instruction: string;
}): Promise<{ skill: SynthesizedAgentSkill; routerUsed?: string }> {
  const res = await fetch('/api/skills/modify-plain-language', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.skill) {
    throw new Error(data?.error || 'Failed to rewrite skill boilerplate.');
  }
  return {
    skill: data.skill as SynthesizedAgentSkill,
    routerUsed: data.routerUsed,
  };
}

export async function runSkillBenchmarkReplay(params: {
  skill: SynthesizedAgentSkill;
  taskCards: TaskCardRecord[];
}): Promise<SkillBenchmarkResult> {
  const res = await fetch('/api/skills/benchmark-replay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.benchmark) {
    throw new Error(data?.error || 'Skill benchmark replay failed.');
  }
  return data.benchmark as SkillBenchmarkResult;
}

export async function escalateTaskCardToKarma(params: {
  taskCard: TaskCardRecord;
  obstacleNote: string;
  preferPaidTier?: boolean;
}): Promise<{
  ticket: KarmaTicketRecord;
  updatedTaskCard: TaskCardRecord;
  karmaSkills: SynthesizedAgentSkill[];
}> {
  const res = await fetch('/api/karma/escalate-card', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.ticket) {
    throw new Error(data?.error || 'Karma Help Desk escalation failed.');
  }
  return {
    ticket: data.ticket as KarmaTicketRecord,
    updatedTaskCard: data.updatedTaskCard as TaskCardRecord,
    karmaSkills: (data.karmaSkills || []) as SynthesizedAgentSkill[],
  };
}

export async function verifyDeliverableWithIntermediary(params: {
  taskCard: TaskCardRecord;
  deliverableTitle: string;
  deliverableSummary: string;
  deliverableCode: string;
  priorConstraints?: string[];
}): Promise<IntermediaryVerdictRecord> {
  const res = await fetch('/api/intermediary/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.verdict) {
    throw new Error(data?.error || 'Independent verification intermediary failed.');
  }
  return data.verdict as IntermediaryVerdictRecord;
}

export async function executeModernTaskCompletion(params: {
  workItem: Pick<WorkItem, 'id' | 'title' | 'nextAction' | 'suggestedAgent'>;
  entity?: BrainEntity | null;
  archive: Archive;
  preferPaidTier?: boolean;
  enableBestOf3TieBreaker?: boolean;
  runId?: string;
}): Promise<TaskCompletionProof> {
  const res = await fetch('/api/tasks/modern-complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workItem: params.workItem,
      entity: params.entity || null,
      synthesizedSkills: params.archive.synthesizedSkills || [],
      learnedLessons: (params.archive.learnedLessons || []).slice(0, 8),
      preferPaidTier: params.preferPaidTier ?? true,
      enableBestOf3TieBreaker: params.enableBestOf3TieBreaker ?? true,
      runId: params.runId,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.proof) {
    throw new Error(data?.error || 'Frontier task completion failed.');
  }
  return data.proof as TaskCompletionProof;
}

export function applyModernTaskCompletionToArchive(
  archive: Archive,
  workItemId: string,
  proof: TaskCompletionProof,
  actorName?: string
): Archive {
  const verifiedAt = proof.verifiedAt || new Date().toISOString();
  const targetItem = (archive.workItems || []).find((w) => w.id === workItemId);

  const nextWorkItems = (archive.workItems || []).map((w) => {
    if (w.id !== workItemId) return w;
    const { moneyScore, priority } = computeWorkItemScores({
      marketFit: w.marketFit,
      readiness: w.readiness,
      effort: w.effort,
      leverage: w.leverage,
      completionPct: 100,
      recency: w.recency,
      blocked: false,
      claimed: false,
    });
    return {
      ...w,
      status: 'Done' as const,
      taskState: 'DONE' as const,
      completionPct: 100,
      blocked: false,
      blockedReason: undefined,
      moneyScore,
      priority,
      claimedByAgentId: null,
      claimedByAgentName: null,
      claimedAt: null,
      claimExpiresAt: null,
      completionProof: proof,
      updatedAt: verifiedAt,
    };
  });

  const nextAgents = (archive.agents || []).map((a) =>
    a.currentClaimId === workItemId
      ? {
          ...a,
          currentClaimId: null,
          currentClaimTitle: null,
          status: 'IDLE' as const,
          tokensToday: (a.tokensToday || 0) + (proof.tokensUsed || 0),
        }
      : a
  );

  const existingCards = archive.taskCards || [];
  const nextTaskCards =
    proof.taskCard && !existingCards.some((c) => c.cardId === proof.taskCard!.cardId)
      ? [proof.taskCard, ...existingCards].slice(0, 120)
      : existingCards;

  const existingTickets = archive.karmaTickets || [];
  const incomingTickets = proof.karmaTickets || [];
  const nextKarmaTickets = [
    ...incomingTickets.filter((kt) => !existingTickets.some((e) => e.ticketId === kt.ticketId)),
    ...existingTickets,
  ].slice(0, 120);

  const existingVerdicts = archive.intermediaryVerdicts || [];
  const nextVerdicts =
    proof.intermediaryVerdict &&
    !existingVerdicts.some((v) => v.verdictId === proof.intermediaryVerdict!.verdictId)
      ? [proof.intermediaryVerdict, ...existingVerdicts].slice(0, 120)
      : existingVerdicts;

  const existingSkills = archive.synthesizedSkills || [];
  const nextSkills =
    proof.promotedSkill &&
    !existingSkills.some(
      (s) =>
        s.id === proof.promotedSkill!.id ||
        (proof.promotedSkill!.sourceTaskCardId &&
          s.sourceTaskCardId === proof.promotedSkill!.sourceTaskCardId)
    )
      ? [proof.promotedSkill, ...existingSkills].slice(0, 80)
      : existingSkills;

  const logEntry: WorkClaimLogEntry = {
    id: `claim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    workItemId,
    workItemTitle: targetItem?.title || proof.deliverableTitle || workItemId,
    agentId: targetItem?.claimedByAgentId || 'agent-speculative-solver',
    agentName:
      actorName ||
      targetItem?.claimedByAgentName ||
      targetItem?.suggestedAgent ||
      'Frontier Speculative Solver',
    action: 'COMPLETED',
    timestamp: verifiedAt,
  };

  return {
    ...archive,
    workItems: nextWorkItems,
    agents: nextAgents,
    taskCards: nextTaskCards,
    karmaTickets: nextKarmaTickets,
    intermediaryVerdicts: nextVerdicts,
    synthesizedSkills: nextSkills,
    claimLog: [logEntry, ...(archive.claimLog || [])].slice(0, 500),
  };
}

export function promoteTaskCardToSkill(card: TaskCardRecord): SynthesizedAgentSkill {
  const skillId = card.promotedSkillId || `skill-card-${card.cardId}`;
  const cleanTitle = card.title.replace(/^Parallel Track \d+:\s*/i, '').slice(0, 64);
  const stepsText = (card.stepsReport || [])
    .map((s) => `${s.stepNumber}. [${s.phase}] ${s.action} -> ${s.outcome}`)
    .join('\n');

  return {
    id: skillId,
    name: `${cleanTitle} Skill`,
    description:
      card.outputSummary?.slice(0, 160) ||
      `Promoted verified Task Card workflow for "${card.title}"`,
    appliedToAgentIds: ['agent-orchestrator', 'agent-builder'],
    createdByAgentName: 'Task Card Auto-Promoter',
    sourceCycleId: card.runId,
    createdAt: new Date().toISOString(),
    useCaseId: card.useCaseId,
    personaSection:
      card.karmaAmendedPersona ||
      card.writtenPersona ||
      `PERSONA MODULE [${cleanTitle}]: Execute "${card.inferredTrueIntent}" cleanly with full tool usage and zero regressions.`,
    boilerplateTemplate:
      stepsText ||
      `1. Inspect prerequisites: ${(card.preparationsTaken || []).join('; ')}\n2. Execute workflow using: ${(card.toolsUtilized || []).join(', ')}\n3. Verify true intent & Whole-Build invariants.`,
    howToActOverlay: card.engagedMasterPromptSummary,
    triggerConditions: [card.title, ...(card.priorWorkflowConstraints || []).slice(0, 2)],
    toolSequence: card.toolsUtilized || [],
    karmaWorkarounds: (card.obstaclesEncountered || []).map((o) => o.description),
    sourceTaskCardId: card.cardId,
    searchKeywords: Array.from(
      new Set([
        card.useCaseId,
        ...cleanTitle
          .toLowerCase()
          .split(/\W+/)
          .filter((w) => w.length > 2),
      ])
    ).slice(0, 8),
    autoApply: true,
    isKarmaAssigned: (card.karmaCustomSkills || []).length > 0,
  };
}
