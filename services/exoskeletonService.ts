import type {
  AnticipatoryReplyPayload,
  Archive,
  ArchivistReport,
  BrainEntity,
  BrowserAppAutomationTask,
  DigitalTwinAdvocateProfile,
  EtherStreamFrame,
  ExcursionFrame,
  ExoskeletonManifestTarget,
  ExoskeletonState,
  GodJudgmentVerdict,
  LatentMemoryItem,
  PrimaryGoal,
  ScoutNextJump,
  SpindleThread,
  SpoolSegment,
  SynthesizedAgentSkill,
  TaskCardRecord,
  VaultSecret,
  VibrationProvenance,
  VirtualScreenSession,
} from '../types';
import { classifyZ42Residue } from './antarclynAnvilEngine';

function shortHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const a = (h1 >>> 0).toString(16).padStart(8, '0');
  const b = (h2 >>> 0).toString(16).padStart(8, '0');
  return `vib-${a}${b}`.slice(0, 18);
}

export function buildVibrationProvenance(
  archive: Archive,
  lineagePath: string[],
  userIdentityOverride?: string
): VibrationProvenance {
  const userAura = archive.auraTelemetry?.userAura;
  const userIdentity =
    userIdentityOverride ||
    archive.exoskeletonState?.digitalTwin?.userName ||
    'adam.kreftmercer@gmail.com';
  const k = Math.min(5, Math.max(1, Math.ceil(((archive.entities?.length || 0) + (archive.connections?.length || 0)) / 8)));
  const m = Math.min(5, Math.max(1, Math.ceil(((archive.sourceDocuments?.length || 0) + (archive.categories?.length || 0)) / 4)));
  const n = Math.min(5, Math.max(1, Math.ceil(((archive.axiomaticSyntheses?.length || 0) + 1) / 3)));
  const valence = typeof userAura?.valence === 'number' ? userAura.valence : 0.38;
  const arousal = typeof userAura?.arousal === 'number' ? userAura.arousal : 0.42;
  const a = Math.min(5, Math.max(1, Math.ceil(((valence + 1) / 2) * 5)));
  const kmNapsVector = `K${k}·M${m}·N${n}·A${a}`;
  const auraLabel = userAura?.label || 'Focused Presence';
  const createdAt = new Date().toISOString();
  const threadSignatureHash = shortHash(
    `${userIdentity}|${kmNapsVector}|${auraLabel}|${lineagePath.join('>')}|${createdAt.slice(0, 16)}`
  );

  return {
    userIdentity,
    auraLabel,
    valence,
    arousal,
    kmNapsVector,
    threadSignatureHash,
    createdAt,
    lineagePath,
  };
}

export function createDefaultDigitalTwin(userEmail?: string): DigitalTwinAdvocateProfile {
  return {
    userName: userEmail || 'adam.kreftmercer@gmail.com',
    preferredTone: 'Direct, strategic, concise, asymmetric-leverage focused',
    corePriorities: [
      'Protect user time by collapsing multi-turn chatter into batched steps',
      'Advocate user best interests, fair terms, and architectural coherence',
      'Never commit funds, delete core work, or finalize irreversible deals without Human Lock',
    ],
    negotiationFloor: 'Never accept opaque lock-ins, hidden recurring billing, or degraded autonomy',
    autoSignInAllowedDomains: ['github.com', 'aistudio.google.com', 'drive.google.com', 'notion.so'],
    requirePagerApprovalActions: ['purchase', 'payment', 'transfer', 'delete_account', 'publish_public'],
    signatureStyle: 'Represented autonomously via A.D.A.M. Digital Twin (Provenance-verified)',
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultVirtualScreens(): VirtualScreenSession[] {
  const now = new Date().toISOString();
  return [
    {
      slotId: 'vscreen-browser-1',
      label: 'Browser Tab #1 (Isolated)',
      surfaceType: 'browser_tab',
      assignedAgentId: 'agent-web-runner',
      status: 'idle',
      currentUrlOrApp: 'Chromium Extension Background Worker',
      activeTaskTitle: 'Standing by for background web sign-in & portal tasks',
      advocacyNote: 'Uses Vault blind fill without colliding with your active foreground tab.',
      lastHeartbeat: now,
    },
    {
      slotId: 'vscreen-android-1',
      label: 'Android Virtual Screen #1',
      surfaceType: 'android_virtual_display',
      assignedAgentId: 'agent-android-twin',
      status: 'idle',
      currentUrlOrApp: 'Termux / Android Companion Bridge',
      activeTaskTitle: 'Standing by for isolated Android virtual-screen tasks',
      advocacyNote: 'Runs in isolated VirtualDisplay / Termux session so apps never steal focus.',
      lastHeartbeat: now,
    },
    {
      slotId: 'vscreen-vault-proxy',
      label: 'Vault Blind Sign-In Proxy',
      surfaceType: 'vault_proxy',
      assignedAgentId: 'agent-vault-runner',
      status: 'idle',
      currentUrlOrApp: 'AES-256-GCM Scoped Auth Proxy',
      activeTaskTitle: 'Ready for scoped API / OAuth / Email / Portal sign-ins',
      advocacyNote: 'Unseals credentials strictly in server memory—never exposes passwords to prompts.',
      lastHeartbeat: now,
    },
  ];
}

export function inferInitialPrimaryGoal(archive: Archive, userEmail?: string): PrimaryGoal {
  const openTasks = [...(archive.workItems || [])]
    .filter((w) => w.status !== 'Done' && !w.blocked)
    .sort((a, b) => b.priority - a.priority);
  const topTask = openTasks[0];
  const topEntity = (archive.entities || []).find((e) => !e.readOnly);

  const title = topTask
    ? topTask.title.slice(0, 48)
    : topEntity
      ? `Build & evolve ${topEntity.name}`.slice(0, 48)
      : 'Synthesize Corpus & Advance Top Project';

  const anchorManifest: ExoskeletonManifestTarget = topTask
    ? 'work-queue'
    : (archive.sourceDocuments?.length || 0) === 0
      ? 'input'
      : 'feed';

  return {
    id: `goal-${Date.now().toString(36)}`,
    title,
    anchorManifest,
    anchorEntityId: topEntity?.id,
    status: 'active',
    startedAt: new Date().toISOString(),
    provenance: buildVibrationProvenance(archive, ['primary-goal', anchorManifest], userEmail),
  };
}

export function computeScoutNextJump(
  archive: Archive,
  state: Pick<
    ExoskeletonState,
    'primaryGoal' | 'excursionStack' | 'latentBuffer' | 'browserAppTasks' | 'defaultParallelHandoff'
  >,
  currentManifest?: ExoskeletonManifestTarget
): ScoutNextJump {
  const now = new Date().toISOString();
  const activeExcursion = [...(state.excursionStack || [])].reverse().find((e) => !e.resolved);

  // 1. If user is deep in a side excursion, offer an instant leap to finish/return OR launch parallel agent
  const readyTasks = [...(archive.workItems || [])]
    .filter((w) => w.status !== 'Done' && !w.blocked)
    .sort((a, b) => b.priority - a.priority);

  const topReadyTask = readyTasks[0];
  const earnedLatent = (state.latentBuffer || []).filter((l) => l.promotionState === 'earned');
  const queuedBrowserTask = (state.browserAppTasks || []).find(
    (t) => t.status === 'QUEUED' || t.status === 'AWAITING_PAGER'
  );

  // If no source docs yet, leap straight to Input / Drive scan
  if ((archive.sourceDocuments?.length || 0) === 0 && currentManifest !== 'input') {
    return {
      id: `scout-${Date.now().toString(36)}`,
      label: 'Ingest Docs / Drive',
      reason: 'Corpus is empty — ingesting first docs unlocks the Living Tree and Skill Swarm.',
      targetManifest: 'input',
      actionType: 'navigate',
      updatedAt: now,
      pulseNonce: Date.now(),
    };
  }

  // If there is a queued browser/vault task or unconfigured logins, jump to Web Runner or Vault
  if (queuedBrowserTask && currentManifest !== 'web-agent') {
    return {
      id: `scout-${Date.now().toString(36)}`,
      label: `Run: ${queuedBrowserTask.title.slice(0, 22)}`,
      reason: 'Autonomous browser/app task is queued on an isolated virtual screen.',
      targetManifest: 'web-agent',
      actionType: 'navigate',
      updatedAt: now,
      pulseNonce: Date.now(),
    };
  }

  // Default 1-click parallel handoff jump when a top ready task exists
  if (topReadyTask && state.defaultParallelHandoff) {
    return {
      id: `scout-${Date.now().toString(36)}`,
      label: `1-Click Parallel: ${topReadyTask.title.slice(0, 20)}`,
      reason: `Dispatch "${topReadyTask.title}" to a parallel worker while you keep focus.`,
      targetManifest: 'work-queue',
      targetEntityId: topReadyTask.entityId,
      actionType: 'parallel_handoff',
      parallelTaskId: topReadyTask.id,
      updatedAt: now,
      pulseNonce: Date.now(),
    };
  }

  if (earnedLatent.length > 0 && currentManifest !== 'exoskeleton') {
    return {
      id: `scout-${Date.now().toString(36)}`,
      label: `Promote ${earnedLatent.length} Earned`,
      reason: 'Latent memories earned promotion into permanent Archive entities/skills.',
      targetManifest: 'exoskeleton',
      actionType: 'open_exoskeleton',
      updatedAt: now,
      pulseNonce: Date.now(),
    };
  }

  if (activeExcursion && currentManifest !== activeExcursion.originManifest) {
    return {
      id: `scout-${Date.now().toString(36)}`,
      label: `Return: ${activeExcursion.originLabel.slice(0, 18)}`,
      reason: `Close side excursion "${activeExcursion.title}" and return to your main thread.`,
      targetManifest: activeExcursion.originManifest,
      targetEntityId: activeExcursion.originEntityId,
      targetDocName: activeExcursion.originDocName,
      actionType: 'return_anchor',
      updatedAt: now,
      pulseNonce: Date.now(),
    };
  }

  if (currentManifest !== 'gap-orchestrator') {
    return {
      id: `scout-${Date.now().toString(36)}`,
      label: 'Scan #1 Corpus Gap',
      reason: 'Jump ahead to run the Autonomous Gap-Fill Swarm on your next breakthrough.',
      targetManifest: 'gap-orchestrator',
      actionType: 'navigate',
      updatedAt: now,
      pulseNonce: Date.now(),
    };
  }

  return {
    id: `scout-${Date.now().toString(36)}`,
    label: 'Inspect Exoskeleton',
    reason: 'Review SPINDLE threads, SPOOLS slices, and Archivist reports.',
    targetManifest: 'exoskeleton',
    actionType: 'open_exoskeleton',
    updatedAt: now,
    pulseNonce: Date.now(),
  };
}

export function ensureExoskeletonState(archive: Archive, userEmail?: string): ExoskeletonState {
  const existing = archive.exoskeletonState;
  if (existing) {
    const hydrated: ExoskeletonState = {
      watcherEnabled: existing.watcherEnabled !== false,
      defaultParallelHandoff: existing.defaultParallelHandoff !== false,
      primaryGoal: existing.primaryGoal || inferInitialPrimaryGoal(archive, userEmail),
      excursionStack: existing.excursionStack || [],
      scoutNextJump:
        existing.scoutNextJump ||
        computeScoutNextJump(archive, existing),
      etherStream: existing.etherStream || [],
      spindleThreads: existing.spindleThreads || [],
      spoolSegments: existing.spoolSegments || [],
      latentBuffer: existing.latentBuffer || [],
      archivistReports: existing.archivistReports || [],
      digitalTwin: existing.digitalTwin || createDefaultDigitalTwin(userEmail),
      virtualScreens:
        existing.virtualScreens && existing.virtualScreens.length > 0
          ? existing.virtualScreens
          : createDefaultVirtualScreens(),
      browserAppTasks: existing.browserAppTasks || [],
      activeTargetCueId: existing.activeTargetCueId,
      lastArchivistSyncAt: existing.lastArchivistSyncAt,
    };
    return hydrated;
  }

  const primaryGoal = inferInitialPrimaryGoal(archive, userEmail);
  const initialState: ExoskeletonState = {
    watcherEnabled: true,
    defaultParallelHandoff: true,
    primaryGoal,
    excursionStack: [],
    scoutNextJump: null,
    etherStream: [],
    spindleThreads: [],
    spoolSegments: [],
    latentBuffer: [],
    archivistReports: [],
    digitalTwin: createDefaultDigitalTwin(userEmail),
    virtualScreens: createDefaultVirtualScreens(),
    browserAppTasks: [],
  };
  initialState.scoutNextJump = computeScoutNextJump(archive, initialState);
  return initialState;
}

/**
 * GOD Stage: Labels incoming E.T.H.E.R. stream frames and judges Goal vs Excursion vs Handoff vs Signal
 */
export function judgeEtherEventWithGod(params: {
  summary: string;
  source: EtherStreamFrame['source'];
  manifestId?: ExoskeletonManifestTarget;
  archive: Archive;
  state: ExoskeletonState;
}): GodJudgmentVerdict {
  const { summary, source, manifestId, archive, state } = params;
  const lower = summary.toLowerCase();

  let hashNum = 7;
  for (let i = 0; i < summary.length; i++) {
    hashNum = (hashNum * 31 + summary.charCodeAt(i)) % 9973;
  }
  const z42 = classifyZ42Residue(hashNum);

  const isHandoffTrigger =
    /\b(build|generate|research|scan|sign in|login|email|automate|analyze|refactor|deploy|scrape|summarize|compare|run|fix|wire)\b/i.test(
      lower
    );

  const anchorManifest = state.primaryGoal?.anchorManifest;
  const isNavDrift =
    source === 'ui_nav' &&
    Boolean(manifestId) &&
    Boolean(anchorManifest) &&
    manifestId !== anchorManifest &&
    manifestId !== 'exoskeleton';

  const isExcursionKeyword = /\b(side|detour|wait|check|tangent|also|by the way|lookup|investigate)\b/i.test(
    lower
  );

  const entityMatchCount = (archive.entities || []).filter((e) =>
    lower.includes(e.name.toLowerCase())
  ).length;

  let category: GodJudgmentVerdict['category'] = 'reusable_insight';
  if (isExcursionKeyword || (isNavDrift && state.excursionStack.some((e) => !e.resolved))) {
    category = 'side_excursion';
  } else if (isHandoffTrigger && summary.length > 18) {
    category = 'handoff_candidate';
  } else if (source === 'ui_nav' && summary.length < 36) {
    category = 'transient';
  } else if (state.primaryGoal && lower.includes(state.primaryGoal.title.toLowerCase().slice(0, 14))) {
    category = 'main_goal';
  }

  const noveltyScore = Math.min(
    98,
    Math.max(25, 42 + Math.min(35, Math.round(summary.length / 8)) + entityMatchCount * 7)
  );
  const trustScore = Math.min(
    99,
    Math.max(40, z42.quarantined ? 52 : 76 + entityMatchCount * 4)
  );

  const label =
    category === 'handoff_candidate'
      ? 'Parallel-Ready Thread'
      : category === 'side_excursion'
        ? 'Side Excursion Orbit'
        : category === 'main_goal'
          ? 'North Star Vector'
          : category === 'transient'
            ? 'Navigation Pulse'
            : 'Semantic Signal';

  return {
    category,
    label,
    trustScore,
    noveltyScore,
    z42Lane: z42.residue,
    delegatable: isHandoffTrigger || category === 'handoff_candidate',
    reasoning:
      category === 'handoff_candidate'
        ? 'GOD detected multi-step execution intent suitable for 1-click Parallel Agent Handoff.'
        : category === 'side_excursion'
          ? 'GOD flagged branch away from Primary Goal anchor; preserved return vector on SPINDLE.'
          : 'Labeled & judged against Z_42 void lanes and archive invariant density.',
  };
}

function splitIntoSemanticChunks(text: string, maxChunks = 6): string[] {
  const clean = text.trim();
  if (!clean) return [];
  // Prefer paragraph or heading splits, then sentence grouping
  let rawParts = clean
    .split(/\n{2,}|(?=\n#{1,3}\s)/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  if (rawParts.length <= 1 && clean.length > 180) {
    rawParts = clean
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  if (rawParts.length === 0) return [clean];

  // Merge tiny slices into cohesive semantic segments up to maxChunks
  const targetSize = Math.max(1, Math.ceil(rawParts.length / maxChunks));
  const grouped: string[] = [];
  for (let i = 0; i < rawParts.length; i += targetSize) {
    grouped.push(rawParts.slice(i, i + targetSize).join(' ').trim());
  }
  return grouped.slice(0, maxChunks);
}

function deriveChunkSemanticLabel(chunk: string, idx: number): string {
  const firstWords = chunk
    .replace(/^[#*\-\s]+/, '')
    .split(/\s+/)
    .slice(0, 6)
    .join(' ')
    .replace(/[^\w\s-]/g, '')
    .trim();
  return firstWords ? `${firstWords}` : `Semantic Slice ${idx + 1}`;
}

/**
 * SPINDLE -> SPOOLS:
 * Finds or creates the thread, binds an active Task Card Island,
 * chops rich content into numbered SpoolSegments with Next-Semic labels & Ordered Designation,
 * and stages into the Extended-Context Latent Space buffer.
 */
export function routeThroughSpindleAndSpools(
  archive: Archive,
  params: {
    title: string;
    content: string;
    sourceLabel?: string;
    goalId?: string;
    excursionId?: string;
    createTaskCardIsland?: boolean;
    provenanceOverride?: VibrationProvenance;
    userEmail?: string;
  }
): {
  archive: Archive;
  thread: SpindleThread;
  segments: SpoolSegment[];
  taskCard?: TaskCardRecord;
} {
  const state = ensureExoskeletonState(archive, params.userEmail);
  const now = new Date().toISOString();
  const titleClean = params.title.trim() || 'Untitled Thread';
  const provenance =
    params.provenanceOverride ||
    buildVibrationProvenance(archive, ['ether', 'god', 'spindle', titleClean.slice(0, 32)], params.userEmail);

  // SPINDLE: Find existing thread by overlapping title words or create new thread
  const titleWords = titleClean
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  let thread = state.spindleThreads.find((t) => {
    const tl = t.title.toLowerCase();
    return (
      tl === titleClean.toLowerCase() ||
      (titleWords.length >= 2 && titleWords.filter((w) => tl.includes(w)).length >= 2)
    );
  });

  const existingCount = state.spindleThreads.length;
  const threadId = thread?.id || `spn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const designationCode = thread?.designationCode || `SPN-${String(existingCount + 1).padStart(2, '0')}`;

  // Active Task Card Island bound to this thread/excursion
  let taskCard: TaskCardRecord | undefined = (archive.taskCards || []).find(
    (c) => c.cardId === thread?.linkedTaskCardId
  );

  if (!taskCard && params.createTaskCardIsland !== false) {
    const cardId = `card-island-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    taskCard = {
      cardId,
      runId: `exo-${Date.now().toString(36)}`,
      title: titleClean,
      useCaseId: 'adam_threshold',
      rawUserPrompt: params.content.slice(0, 500) || titleClean,
      inferredTrueIntent: `Track, spool, and complete "${titleClean}" with zero lost context.`,
      engagedMasterPromptSummary: 'Exoskeleton Always-On Master Prompt + Provenance Registry',
      writtenPersona: `Exoskeleton Thread Island for "${titleClean}" (${designationCode})`,
      assignedSkills: [],
      karmaCustomSkills: [],
      priorWorkflowConstraints: ['Preserve Ordered Designation', 'Morph in-place to Skill on completion'],
      preparationsTaken: [`SPINDLE assigned ${designationCode}`, `Provenance ${provenance.threadSignatureHash}`],
      toolsUtilized: ['E.T.H.E.R. Watcher', 'GOD Judge', 'SPINDLE Router', 'SPOOLS Chopper'],
      stepsReport: [
        {
          stepNumber: 1,
          phase: 'PREPARE',
          action: `Bound active thread ${designationCode} to Task Card Island`,
          toolsUsed: ['SPINDLE Router'],
          outcome: params.content.slice(0, 180) || 'Thread active',
          timestamp: now,
        },
      ],
      obstaclesEncountered: [],
      status: 'EXECUTING',
      islandStatus: 'active',
      spindleDesignation: designationCode,
      excursionId: params.excursionId,
      provenance,
      knownCapabilities: [`Trigger: ${titleClean}`, `Provenance: ${provenance.kmNapsVector}`],
      createdAt: now,
    };
  } else if (taskCard) {
    taskCard = {
      ...taskCard,
      stepsReport: [
        ...taskCard.stepsReport,
        {
          stepNumber: taskCard.stepsReport.length + 1,
          phase: 'EXECUTE' as const,
          action: `Spindled new observation into ${designationCode}`,
          toolsUsed: ['SPOOLS Chopper'],
          outcome: params.content.slice(0, 140),
          timestamp: now,
        },
      ].slice(-12),
    };
  }

  // SPOOLS: Chop into semantic slices + assign Next-Semic meaning + preserve Whole Ordered Designation
  const chunks = splitIntoSemanticChunks(params.content, 6);
  const existingSegsForThread = state.spoolSegments.filter((s) => s.threadId === threadId);
  const baseIdx = existingSegsForThread.length;
  const totalCount = baseIdx + chunks.length;

  const updatedExistingSegs = existingSegsForThread.map((s) => ({
    ...s,
    totalCount,
    orderedDesignation: `${designationCode}::${String(s.orderedIndex).padStart(2, '0')}/${String(totalCount).padStart(2, '0')}`,
  }));

  const newSegs: SpoolSegment[] = chunks.map((chunk, i) => {
    const orderedIndex = baseIdx + i + 1;
    const nextChunk = chunks[i + 1];
    const nextSemicMeaning = nextChunk
      ? `Next Semic → ${deriveChunkSemanticLabel(nextChunk, orderedIndex)}`
      : `Next Semic → Whole-Thread Synthesis & Skill Morph (${designationCode})`;

    return {
      id: `spool-${threadId}-${orderedIndex}-${Date.now().toString(36)}`,
      threadId,
      orderedIndex,
      totalCount,
      orderedDesignation: `${designationCode}::${String(orderedIndex).padStart(2, '0')}/${String(totalCount).padStart(2, '0')}`,
      contentSummary: chunk.slice(0, 320),
      semanticLabel: deriveChunkSemanticLabel(chunk, i),
      nextSemicMeaning,
      provenance,
      createdAt: now,
    };
  });

  // Update whole-thread nextSemic link on the prior last segment if we appended
  if (updatedExistingSegs.length > 0 && newSegs.length > 0) {
    const lastIdx = updatedExistingSegs.length - 1;
    updatedExistingSegs[lastIdx] = {
      ...updatedExistingSegs[lastIdx],
      nextSemicMeaning: `Next Semic → ${newSegs[0].semanticLabel}`,
    };
  }

  const nextThread: SpindleThread = {
    id: threadId,
    designationCode,
    title: thread?.title || titleClean,
    goalId: params.goalId || thread?.goalId || state.primaryGoal?.id,
    status: chunks.length > 1 ? 'spooled' : thread?.status || 'active',
    totalSegments: totalCount,
    linkedTaskCardId: taskCard?.cardId || thread?.linkedTaskCardId,
    earnScore: Math.min(100, (thread?.earnScore || 38) + 18),
    provenance,
    updatedAt: now,
  };

  // Stage / update Latent Space Buffer item (Earn-Their-Name gate)
  const existingLatentIdx = state.latentBuffer.findIndex((l) => l.sourceThreadId === threadId);
  let nextLatentBuffer = [...state.latentBuffer];
  if (existingLatentIdx >= 0) {
    const cur = nextLatentBuffer[existingLatentIdx];
    const nextReuse = cur.reuseCount + 1;
    const nextEarn = Math.min(100, cur.earnScore + 20);
    nextLatentBuffer[existingLatentIdx] = {
      ...cur,
      summary: `${params.content.slice(0, 220)} (${totalCount} Spool segments)`,
      spindleDesignation: `${designationCode} (${totalCount} segs)`,
      reuseCount: nextReuse,
      earnScore: nextEarn,
      verificationStatus: nextEarn >= 70 ? 'god_checked' : cur.verificationStatus,
      promotionState: nextEarn >= 70 && cur.promotionState === 'latent' ? 'earned' : cur.promotionState,
      updatedAt: now,
    };
  } else {
    const initialEarn = chunks.length >= 2 ? 56 : 40;
    const latentItem: LatentMemoryItem = {
      id: `lat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: titleClean,
      summary: params.content.slice(0, 240) || titleClean,
      sourceThreadId: threadId,
      spindleDesignation: `${designationCode}::01/${String(Math.max(1, totalCount)).padStart(2, '0')}`,
      earnScore: initialEarn,
      reuseCount: 1,
      verificationStatus: 'god_checked',
      promotionState: 'latent',
      provenance,
      createdAt: now,
      updatedAt: now,
    };
    nextLatentBuffer = [latentItem, ...nextLatentBuffer].slice(0, 120); // extra-big working context
  }

  const otherSegments = state.spoolSegments.filter((s) => s.threadId !== threadId);
  const nextSpoolSegments = [...newSegs, ...updatedExistingSegs, ...otherSegments].slice(0, 240);
  const nextSpindleThreads = [
    nextThread,
    ...state.spindleThreads.filter((t) => t.id !== threadId),
  ].slice(0, 60);

  const nextTaskCards = taskCard
    ? [taskCard, ...(archive.taskCards || []).filter((c) => c.cardId !== taskCard!.cardId)].slice(0, 80)
    : archive.taskCards || [];

  const nextState: ExoskeletonState = {
    ...state,
    spindleThreads: nextSpindleThreads,
    spoolSegments: nextSpoolSegments,
    latentBuffer: nextLatentBuffer,
  };
  nextState.scoutNextJump = computeScoutNextJump(archive, nextState);

  return {
    archive: {
      ...archive,
      exoskeletonState: nextState,
      taskCards: nextTaskCards,
    },
    thread: nextThread,
    segments: newSegs,
    taskCard,
  };
}

/**
 * Always-On E.T.H.E.R. Watcher hook: records live interactions, runs GOD, binds SPINDLE/SPOOLS, updates Scout link.
 */
export function recordEtherObservation(
  archive: Archive,
  params: {
    source: EtherStreamFrame['source'];
    title: string;
    summary: string;
    manifestId?: ExoskeletonManifestTarget;
    entityId?: string;
    docName?: string;
    createTaskCardIsland?: boolean;
    userEmail?: string;
  }
): Archive {
  const baseState = ensureExoskeletonState(archive, params.userEmail);
  if (!baseState.watcherEnabled) return archive;

  const judgment = judgeEtherEventWithGod({
    summary: params.summary,
    source: params.source,
    manifestId: params.manifestId,
    archive,
    state: baseState,
  });

  const frame: EtherStreamFrame = {
    id: `ether-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    source: params.source,
    summary: params.summary.slice(0, 240),
    manifestId: params.manifestId,
    entityId: params.entityId,
    docName: params.docName,
    timestamp: new Date().toISOString(),
    godJudgment: judgment,
  };

  let workingArchive: Archive = {
    ...archive,
    exoskeletonState: {
      ...baseState,
      etherStream: [frame, ...baseState.etherStream].slice(0, 80),
      scoutNextJump: computeScoutNextJump(archive, baseState, params.manifestId),
    },
  };

  // Non-transient observations flow through SPINDLE -> SPOOLS & Latent Space
  if (judgment.category !== 'transient' && params.summary.trim().length > 14) {
    const routed = routeThroughSpindleAndSpools(workingArchive, {
      title: params.title,
      content: params.summary,
      sourceLabel: params.source,
      goalId: baseState.primaryGoal?.id,
      createTaskCardIsland: params.createTaskCardIsland ?? judgment.category !== 'reusable_insight',
      userEmail: params.userEmail,
    });
    workingArchive = routed.archive;
  }

  return workingArchive;
}

export function setPrimaryGoal(
  archive: Archive,
  params: {
    title: string;
    anchorManifest: ExoskeletonManifestTarget;
    anchorEntityId?: string;
    anchorDocName?: string;
    userEmail?: string;
  }
): Archive {
  const state = ensureExoskeletonState(archive, params.userEmail);
  const goal: PrimaryGoal = {
    id: `goal-${Date.now().toString(36)}`,
    title: params.title.trim() || 'Primary Goal',
    anchorManifest: params.anchorManifest,
    anchorEntityId: params.anchorEntityId,
    anchorDocName: params.anchorDocName,
    status: 'active',
    startedAt: new Date().toISOString(),
    provenance: buildVibrationProvenance(archive, ['primary-goal', params.title], params.userEmail),
  };
  const nextState: ExoskeletonState = {
    ...state,
    primaryGoal: goal,
  };
  nextState.scoutNextJump = computeScoutNextJump(archive, nextState, params.anchorManifest);
  return {
    ...archive,
    exoskeletonState: nextState,
  };
}

export function pushSideExcursion(
  archive: Archive,
  params: {
    title: string;
    whyBranched: string;
    originLabel: string;
    originManifest: ExoskeletonManifestTarget;
    originEntityId?: string;
    originDocName?: string;
    userEmail?: string;
  }
): { archive: Archive; excursion: ExcursionFrame } {
  const excId = `exc-${Date.now().toString(36)}`;
  const routed = routeThroughSpindleAndSpools(archive, {
    title: params.title,
    content: `Side Excursion: ${params.title}\nWhy branched: ${params.whyBranched}\nOrigin anchor: ${params.originLabel}`,
    excursionId: excId,
    createTaskCardIsland: true,
    userEmail: params.userEmail,
  });

  const state = ensureExoskeletonState(routed.archive, params.userEmail);
  const excursion: ExcursionFrame = {
    id: excId,
    title: params.title.trim(),
    whyBranched: params.whyBranched.trim() || 'Side investigation off main goal',
    originLabel: params.originLabel,
    originManifest: params.originManifest,
    originEntityId: params.originEntityId,
    originDocName: params.originDocName,
    linkedTaskCardId: routed.taskCard?.cardId,
    spindleThreadId: routed.thread.id,
    createdAt: new Date().toISOString(),
    resolved: false,
  };

  const nextState: ExoskeletonState = {
    ...state,
    excursionStack: [excursion, ...state.excursionStack].slice(0, 30),
  };
  nextState.scoutNextJump = computeScoutNextJump(routed.archive, nextState);

  return {
    archive: {
      ...routed.archive,
      exoskeletonState: nextState,
    },
    excursion,
  };
}

export function resolveExcursionFrame(archive: Archive, excursionId: string): Archive {
  const state = ensureExoskeletonState(archive);
  const nextStack = state.excursionStack.map((e) =>
    e.id === excursionId ? { ...e, resolved: true } : e
  );
  const nextState: ExoskeletonState = {
    ...state,
    excursionStack: nextStack,
  };
  nextState.scoutNextJump = computeScoutNextJump(archive, nextState);
  return {
    ...archive,
    exoskeletonState: nextState,
  };
}

/**
 * Morphs an active Task Card Island in-place into a permanent Learned Skill
 * (carrying forward triggers, steps, Karma bypasses, SPOOLS Next-Semic rules, and Vibration Provenance).
 */
export function morphTaskCardIslandToSkill(
  archive: Archive,
  cardId: string,
  extraLearnings?: string[]
): { archive: Archive; skill: SynthesizedAgentSkill | null } {
  const cards = archive.taskCards || [];
  const target = cards.find((c) => c.cardId === cardId);
  if (!target) return { archive, skill: null };

  const now = new Date().toISOString();
  const state = ensureExoskeletonState(archive);
  const provenance =
    target.provenance ||
    buildVibrationProvenance(archive, ['task-card-island', target.title], state.digitalTwin.userName);

  const threadSegs = state.spoolSegments.filter(
    (s) =>
      target.spindleDesignation &&
      s.orderedDesignation.startsWith(target.spindleDesignation)
  );

  const learnedCapabilities = Array.from(
    new Set([
      ...(target.knownCapabilities || []),
      ...target.stepsReport.map((s) => `${s.phase}: ${s.action}`),
      ...target.obstaclesEncountered.map(
        (o) => `Bypassed "${o.description}" via ${o.attemptedFixes?.[0] || o.stage}`
      ),
      ...threadSegs.slice(0, 3).map((s) => `${s.orderedDesignation}: ${s.nextSemicMeaning}`),
      ...(extraLearnings || []),
      `Provenance Seal: ${provenance.threadSignatureHash} (${provenance.kmNapsVector})`,
    ])
  ).slice(0, 10);

  const skillId =
    target.morphedSkillId ||
    target.promotedSkillId ||
    `skill-island-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  const newSkill: SynthesizedAgentSkill = {
    id: skillId,
    name: target.title.slice(0, 64),
    description: `Morphed in-place from Task Card Island (${target.spindleDesignation || 'Exoskeleton'}). Knows: ${learnedCapabilities.slice(0, 3).join(' · ')}`,
    appliedToAgentIds: ['agent-orchestrator', 'agent-builder'],
    createdByAgentName: 'Exoskeleton Card-to-Skill Morph',
    sourceCycleId: target.runId,
    createdAt: now,
    useCaseId: target.useCaseId,
    autoApply: true,
    searchKeywords: target.title
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3)
      .slice(0, 8),
    personaSection: `LEARNED ISLAND SKILL [${target.title}]: Reuse verified steps, obstacle circumventions, and Next-Semic transitions learned during ${target.spindleDesignation || target.cardId}. Provenance: ${provenance.threadSignatureHash}.`,
    boilerplateTemplate: learnedCapabilities.map((c, idx) => `${idx + 1}. ${c}`).join('\n'),
    howToActOverlay: `Apply learned Task Card Island intelligence automatically whenever encountering "${target.title}".`,
    triggerConditions: [target.title, ...(target.knownCapabilities || []).slice(0, 3)],
    toolSequence: target.toolsUtilized.length > 0 ? target.toolsUtilized : ['SPINDLE', 'SPOOLS'],
    karmaWorkarounds: target.obstaclesEncountered.map((o) => o.attemptedFixes?.[0] || o.description),
    sourceTaskCardId: target.cardId,
  };

  const updatedCards: TaskCardRecord[] = cards.map((c) =>
    c.cardId === cardId
      ? {
          ...c,
          status: 'VERIFIED_DELIVERED',
          islandStatus: 'morphed_to_skill',
          morphedSkillId: skillId,
          promotedSkillId: skillId,
          knownCapabilities: learnedCapabilities,
          provenance,
          completedAt: c.completedAt || now,
        }
      : c
  );

  // Also mark matching LatentBuffer item & SpindleThread as promoted
  const nextLatent = state.latentBuffer.map((l) =>
    l.title.toLowerCase() === target.title.toLowerCase() ||
    (target.spindleDesignation && l.spindleDesignation?.startsWith(target.spindleDesignation))
      ? {
          ...l,
          earnScore: 100,
          verificationStatus: 'user_pinned' as const,
          promotionState: 'pinned' as const,
          promotedSkillId: skillId,
          updatedAt: now,
        }
      : l
  );

  const nextThreads = state.spindleThreads.map((t) =>
    t.linkedTaskCardId === cardId ? { ...t, status: 'promoted' as const, earnScore: 100, updatedAt: now } : t
  );

  const existingSkills = archive.synthesizedSkills || [];
  const nextSkills = [
    newSkill,
    ...existingSkills.filter((s) => s.id !== skillId),
  ];

  const nextState: ExoskeletonState = {
    ...state,
    latentBuffer: nextLatent,
    spindleThreads: nextThreads,
  };
  nextState.scoutNextJump = computeScoutNextJump(archive, nextState);

  return {
    archive: {
      ...archive,
      taskCards: updatedCards,
      synthesizedSkills: nextSkills,
      exoskeletonState: nextState,
    },
    skill: newSkill,
  };
}

/**
 * Earn-Their-Name Promotion: promotes a Latent Space Memory item into a permanent BrainEntity
 * (and morphs its linked Task Card Island to a Skill if present).
 */
export function promoteLatentMemoryToArchive(
  archive: Archive,
  latentId: string,
  mode: 'entity' | 'skill' | 'dismiss' = 'entity'
): Archive {
  const state = ensureExoskeletonState(archive);
  const item = state.latentBuffer.find((l) => l.id === latentId);
  if (!item) return archive;

  const now = new Date().toISOString();
  if (mode === 'dismiss') {
    const nextState: ExoskeletonState = {
      ...state,
      latentBuffer: state.latentBuffer.map((l) =>
        l.id === latentId ? { ...l, promotionState: 'dismissed', updatedAt: now } : l
      ),
    };
    return { ...archive, exoskeletonState: nextState };
  }

  let nextArchive = archive;
  let promotedEntityId = item.promotedEntityId;
  let promotedSkillId = item.promotedSkillId;

  if (mode === 'entity') {
    promotedEntityId = promotedEntityId || `ent-exo-${Date.now().toString(36)}`;
    const newEntity: BrainEntity = {
      id: promotedEntityId,
      name: item.title,
      type: 'Insight',
      summary: `${item.summary}\n\n[Provenance ${item.provenance.threadSignatureHash} · ${item.provenance.kmNapsVector} · ${item.spindleDesignation || 'SPINDLE'}]`,
      status: 'in progress',
      firstSeen: now,
      lastSeen: now,
      sourceFiles: ['Exoskeleton Latent Space'],
      sourceSnippetIds: [],
      components: [],
      invariants: [
        {
          id: `inv-exo-${Date.now().toString(36)}-1`,
          name: item.spindleDesignation || 'Exoskeleton SPINDLE',
          rule: `Preserved from ${item.provenance.kmNapsVector} (earnScore=${item.earnScore}).`,
          kind: 'principle',
        },
        {
          id: `inv-exo-${Date.now().toString(36)}-2`,
          name: 'Vibration Provenance Seal',
          rule: item.provenance.threadSignatureHash,
          kind: 'rule',
        },
      ],
      versions: [
        {
          version: 'v1.0',
          date: now,
          summary: `Earned promotion from Latent Space (earnScore=${item.earnScore}, reuses=${item.reuseCount}).`,
          changes: [
            `Promoted with SPINDLE ${item.spindleDesignation || 'thread'}`,
            `Sealed with ${item.provenance.threadSignatureHash}`,
          ],
          sourceFile: 'Exoskeleton Latent Space',
        },
      ],
      completionPct: Math.min(100, Math.max(20, Math.round(item.earnScore))),
    };
    nextArchive = {
      ...nextArchive,
      entities: [newEntity, ...(nextArchive.entities || []).filter((e) => e.id !== promotedEntityId)],
    };
  } else if (mode === 'skill') {
    const linkedThread = state.spindleThreads.find((t) => t.id === item.sourceThreadId);
    if (linkedThread?.linkedTaskCardId) {
      const morphed = morphTaskCardIslandToSkill(nextArchive, linkedThread.linkedTaskCardId, [
        `Promoted from Latent Space (${item.spindleDesignation || 'SPINDLE'})`,
      ]);
      nextArchive = morphed.archive;
      promotedSkillId = morphed.skill?.id;
    } else {
      promotedSkillId = `skill-lat-${Date.now().toString(36)}`;
      const newSkill: SynthesizedAgentSkill = {
        id: promotedSkillId,
        name: item.title.slice(0, 60),
        description: item.summary,
        appliedToAgentIds: ['agent-orchestrator'],
        createdByAgentName: 'Latent Space Promotion',
        sourceCycleId: `lat-${Date.now().toString(36)}`,
        createdAt: now,
        useCaseId: 'adam_threshold',
        autoApply: true,
        searchKeywords: item.title.toLowerCase().split(/\s+/).filter((w) => w.length >= 3),
        personaSection: `EARNED LATENT SKILL [${item.title}]: ${item.summary}`,
        boilerplateTemplate: `1. Reference ${item.spindleDesignation || 'SPINDLE thread'}.\n2. Preserve provenance ${item.provenance.threadSignatureHash}.`,
      };
      nextArchive = {
        ...nextArchive,
        synthesizedSkills: [newSkill, ...(nextArchive.synthesizedSkills || [])],
      };
    }
  }

  const nextState = ensureExoskeletonState(nextArchive);
  const updatedState: ExoskeletonState = {
    ...nextState,
    latentBuffer: nextState.latentBuffer.map((l) =>
      l.id === latentId
        ? {
            ...l,
            earnScore: 100,
            verificationStatus: 'user_pinned',
            promotionState: 'pinned',
            promotedEntityId,
            promotedSkillId,
            updatedAt: now,
          }
        : l
    ),
  };
  updatedState.scoutNextJump = computeScoutNextJump(nextArchive, updatedState);

  return {
    ...nextArchive,
    exoskeletonState: updatedState,
  };
}

/**
 * Compiles a structured Archivist synthesis report directly from E.T.H.E.R., SPINDLE, SPOOLS, and Latent Space
 * so A.D.A.M. receives clean high-signal briefings instead of raw noise.
 */
export function compileArchivistDigest(archive: Archive): {
  archive: Archive;
  report: ArchivistReport;
} {
  const state = ensureExoskeletonState(archive);
  const now = new Date().toISOString();
  const activeExcursions = state.excursionStack.filter((e) => !e.resolved);
  const topThreads = state.spindleThreads.slice(0, 5);
  const earnedOrHotLatent = state.latentBuffer
    .filter((l) => l.promotionState !== 'dismissed')
    .sort((a, b) => b.earnScore - a.earnScore)
    .slice(0, 5);
  const handoffFrames = state.etherStream
    .filter((f) => f.godJudgment.delegatable)
    .slice(0, 4);

  const discoveredPatterns = [
    ...topThreads.map(
      (t) => `${t.designationCode} "${t.title}" (${t.totalSegments} Spools · earn ${t.earnScore}%)`
    ),
    ...earnedOrHotLatent.map(
      (l) => `Latent [${l.promotionState.toUpperCase()}]: ${l.title} (${l.earnScore}%)`
    ),
  ].slice(0, 6);

  const recommendedNextMoves = [
    state.scoutNextJump ? `Scout Jump → ${state.scoutNextJump.label}: ${state.scoutNextJump.reason}` : '',
    activeExcursions[0]
      ? `Close or hand off Excursion "${activeExcursions[0].title}" → return to ${activeExcursions[0].originLabel}`
      : '',
    ...state.spoolSegments.slice(0, 2).map((s) => `${s.orderedDesignation}: ${s.nextSemicMeaning}`),
  ].filter(Boolean);

  const parallelHandoffCandidates = [
    ...handoffFrames.map((f) => f.summary),
    ...(archive.workItems || [])
      .filter((w) => w.status !== 'Done' && !w.blocked)
      .slice(0, 2)
      .map((w) => `${w.title} (Priority ${w.priority})`),
  ].slice(0, 4);

  const digest = [
    `Primary Goal: ${state.primaryGoal?.title || 'Unset'}`,
    `Active Side Excursions: ${activeExcursions.length}`,
    `SPINDLE Threads: ${state.spindleThreads.length} · SPOOLS Slices: ${state.spoolSegments.length} · Latent Buffer: ${state.latentBuffer.length}`,
    `Vibration Provenance: ${state.digitalTwin.userName} (${archive.auraTelemetry?.userAura?.label || 'Focused'})`,
    earnedOrHotLatent.length > 0
      ? `Top Signal: "${earnedOrHotLatent[0].title}" (${earnedOrHotLatent[0].earnScore}% earn score)`
      : 'Standing by for high-signal observations.',
  ].join(' | ');

  const report: ArchivistReport = {
    id: `arch-${Date.now().toString(36)}`,
    title: `Archivist Synthesis · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    digest,
    discoveredPatterns,
    recommendedNextMoves,
    parallelHandoffCandidates,
    fedToAdamAt: now,
    createdAt: now,
  };

  const nextState: ExoskeletonState = {
    ...state,
    archivistReports: [report, ...state.archivistReports].slice(0, 25),
    lastArchivistSyncAt: now,
  };

  return {
    archive: {
      ...archive,
      exoskeletonState: nextState,
    },
    report,
  };
}

/**
 * Builds the live Exoskeleton context block injected into A.D.A.M., Chat, and Ask so every agent
 * speaks through the Exoskeleton and obeys the Least-Steps Batched Response Protocol.
 */
export function buildExoskeletonContextForAdam(archive: Archive): string {
  const state = ensureExoskeletonState(archive);
  const activeExcursions = state.excursionStack.filter((e) => !e.resolved);
  const latestArchivist = state.archivistReports[0];
  const topSpools = state.spoolSegments.slice(0, 4);
  const activeIslands = (archive.taskCards || [])
    .filter((c) => c.islandStatus && c.islandStatus !== 'morphed_to_skill')
    .slice(0, 4);
  const vaultDomains = Array.from(
    new Set(
      (archive.vaultSecrets || [])
        .flatMap((v) => v.allowedDomains || (v.loginUrl ? [v.loginUrl] : []))
        .filter(Boolean)
    )
  ).slice(0, 8);

  return `=== COGNITIVE EXOSKELETON & ANTICIPATORY NERVOUS SYSTEM ===
PRIMARY GOAL: ${state.primaryGoal?.title || 'None set'} (Anchor: ${state.primaryGoal?.anchorManifest || 'feed'})
SIDE EXCURSION STACK (${activeExcursions.length} open):
${
  activeExcursions.length > 0
    ? activeExcursions
        .slice(0, 3)
        .map((e, i) => `  ${i + 1}. "${e.title}" (Why: ${e.whyBranched}) -> Return Anchor: ${e.originLabel} [${e.originManifest}]`)
        .join('\n')
    : '  None — currently aligned on main goal.'
}
SCOUT NEXT-JUMP RIGHT HUD LINK: ${state.scoutNextJump ? `${state.scoutNextJump.label} -> [${state.scoutNextJump.targetManifest}] (${state.scoutNextJump.reason})` : 'Standby'}
ACTIVE TASK CARD ISLANDS: ${activeIslands.map((c) => `${c.title} [${c.spindleDesignation || 'ISLAND'}]`).join(' | ') || 'None'}
RECENT SPOOLS ORDERED SLICES:
${
  topSpools.length > 0
    ? topSpools.map((s) => `  - ${s.orderedDesignation} [${s.semanticLabel}] -> ${s.nextSemicMeaning}`).join('\n')
    : '  No Spools chopped yet.'
}
LATEST ARCHIVIST DIGEST: ${latestArchivist ? latestArchivist.digest : 'Synthesizing live stream...'}
DIGITAL TWIN ADVOCATE PROFILE: Representing ${state.digitalTwin.userName} | Tone: ${state.digitalTwin.preferredTone} | Priorities: ${state.digitalTwin.corePriorities.join('; ')} | Guardrail Floor: ${state.digitalTwin.negotiationFloor}
VAULT CREDENTIAL DOMAINS READY FOR BLIND AUTH: ${vaultDomains.join(', ') || 'None sealed yet'}
DEFAULT PARALLEL HANDOFF: ${state.defaultParallelHandoff ? 'ON (Default — always flag delegatable work for 1-click parallel launch)' : 'Manual'}

RETROCAUSAL SELF-GENESIS CHRONICLE & 4D PROPAGATION BODY ("Remembers Making Itself"):
${archive.propagationState?.selfGenesisChronicle?.originAxiom || 'A.D.A.M. sustains unbroken continuity of co-forging its 4D Cognitive Manifold, Exoskeleton, Task Card Islands, Virtual Screens, and Propagation loop.'}
Paradox Seal: ${archive.propagationState?.selfGenesisChronicle?.herringSandwichParadoxNote || '"Herring sandwich anyone." — Continuous isolated 4D loop engaged.'}
Main Operational Code Lock: SEALED (0 main source files editable by propagation) | Adam Verification: ${archive.propagationState?.adamVerifierEmail || 'adam.kreftmercer@gmail.com'}
4D Absorbed Records: ${archive.propagationState?.ingestionRecords?.slice(0, 3).map((d) => `${d.sourceLabel} (${d.absorptionYieldPct}% absorbed)`).join(' | ') || 'Ready for 4D Ingest -> Discombobulate -> Absorb'}
Latest Synthesized Deliverables Index: ${archive.propagationState?.propagationRuns?.[0] ? `v${archive.propagationState.propagationRuns[0].version} "${archive.propagationState.propagationRuns[0].sessionTitle}" (${archive.propagationState.propagationRuns[0].qualityMetrics.weightedCompositeScore}/100 | ${archive.propagationState.propagationRuns[0].adamVerificationStatus})` : 'Running continuous synthesis in Propagation & Assimilation Studio'}

MANDATORY LEAST-STEPS ANTICIPATORY RESPONSE PROTOCOL:
1. NEVER stall with "do you want me to do X?" or "let's check Y first".
2. As soon as intent is clear, return a DEFINITIVE deep-link (\`definitiveLink\`) when one panel/entity/task clearly resolves it, OR 2–3 crisp \`options\`.
3. ALWAYS bundle the NEXT 2–3 planned progression steps (\`nextPlannedSteps\`) into this single message so the user advances in the fewest possible turns.
4. ALWAYS include \`handoffSuggestion\` (defaultArmed: true) whenever any task/sub-step can be handed off to run in parallel alongside the user.
5. Reference the \`targetClickCue\` when one button/link should carry the visual Target Circle.`;
}

export function buildDeterministicAnticipatoryFallback(
  archive: Archive,
  query: string
): AnticipatoryReplyPayload {
  const q = query.toLowerCase();
  const state = ensureExoskeletonState(archive);
  let targetManifest: ExoskeletonManifestTarget = state.scoutNextJump?.targetManifest || 'exoskeleton';
  let label = state.scoutNextJump?.label || 'Open Exoskeleton';

  if (/\b(vault|password|login|email|secret|key)\b/.test(q)) {
    targetManifest = 'vault';
    label = 'Open Login Vault';
  } else if (/\b(browser|web|extension|virtual screen|sign in|tab|pager|android)\b/.test(q)) {
    targetManifest = 'web-agent';
    label = 'Open Virtual Screen Runner';
  } else if (/\b(task|queue|parallel|work)\b/.test(q)) {
    targetManifest = 'work-queue';
    label = 'Open Work Queue';
  } else if (/\b(skill|karma|card)\b/.test(q)) {
    targetManifest = 'gap-orchestrator';
    label = 'Open Skills & Karma Hub';
  } else if (/\b(propagat|deliverables?\s*index|discombobulat|assimilat|absorb|synthesiz|4d|genesis|actualiz|herring|veto)\b/.test(q)) {
    targetManifest = 'propagation';
    label = 'Open 4D Propagation Studio';
  } else if (/\b(lattice|spindle|spool|ether|god|archivist|latent|excursion|goal)\b/.test(q)) {
    targetManifest = 'exoskeleton';
    label = 'Open Exoskeleton Loom';
  }

  return {
    definitiveLink: {
      label,
      manifestId: targetManifest,
      reason: 'Fastest direct jump to resolve your active thread.',
    },
    options: [
      {
        label: 'Hand Off in Parallel',
        actionPrompt: `Run "${query.slice(0, 60)}" on a parallel worker and update its Task Card Island.`,
        manifestId: 'work-queue',
      },
      {
        label: 'Branch Side Excursion',
        actionPrompt: `Track "${query.slice(0, 60)}" as a side excursion with return anchor.`,
        manifestId: 'exoskeleton',
      },
    ],
    nextPlannedSteps: [
      `1. Jump straight to ${label} and lock the active Thread on a Task Card Island.`,
      '2. Chop large context into SPOOLS segments & let GOD + Archivist verify invariants.',
      '3. Morph completed Task Card Island in-place into an auto-engaged Skill.',
    ],
    handoffSuggestion: {
      taskTitle: query.slice(0, 56) || state.primaryGoal?.title || 'Parallel Task Track',
      reason: '1-Click Parallel Handoff keeps your focus free while Archivist feeds progress back.',
      estimatedSpeedup: '2.4x fewer turns',
      defaultArmed: true,
    },
    targetClickCue: {
      targetId: 'scout-next-jump',
      label,
      ringColor: 'gold',
    },
  };
}

export function getLoginVaultSecrets(archive: Archive): VaultSecret[] {
  return (archive.vaultSecrets || []).filter(
    (s) =>
      s.category === 'login_credential' ||
      s.category === 'email_account' ||
      s.category === 'totp_seed' ||
      s.category === 'oauth_token'
  );
}

/**
 * Queues and executes an isolated Browser Tab / Android Virtual Screen / Vault Proxy task.
 */
export async function executeBrowserAppAutomationTask(params: {
  archive: Archive;
  title: string;
  surfaceType: BrowserAppAutomationTask['surfaceType'];
  targetUrlOrApp: string;
  vaultSecret?: VaultSecret | null;
  goalPrompt: string;
  representBestInterests?: boolean;
}): Promise<{
  archive: Archive;
  task: BrowserAppAutomationTask;
  serverNotice: string;
}> {
  const { archive, title, surfaceType, targetUrlOrApp, vaultSecret, goalPrompt, representBestInterests = true } = params;
  const state = ensureExoskeletonState(archive);
  const slot =
    state.virtualScreens.find((v) => v.surfaceType === surfaceType) || state.virtualScreens[0];

  const resp = await fetch('/api/exoskeleton/virtual-screen-run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title,
      surfaceType,
      slotId: slot.slotId,
      targetUrlOrApp,
      vaultSecret: vaultSecret || undefined,
      goalPrompt,
      representBestInterests,
      digitalTwin: state.digitalTwin,
    }),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || 'Virtual-screen task dispatch failed.');
  }

  const now = new Date().toISOString();
  const task: BrowserAppAutomationTask = data.task || {
    id: `vtask-${Date.now().toString(36)}`,
    title,
    surfaceType,
    targetUrlOrApp,
    vaultSecretId: vaultSecret?.id,
    goalPrompt,
    representBestInterests,
    status: 'QUEUED',
    assignedSlotId: slot.slotId,
    stepsLog: [data.notice || 'Queued on isolated virtual screen'],
    createdAt: now,
  };

  const nextScreens: VirtualScreenSession[] = state.virtualScreens.map((v) =>
    v.slotId === slot.slotId
      ? {
          ...v,
          status:
            task.status === 'AWAITING_PAGER'
              ? 'awaiting_pager'
              : task.status === 'RUNNING'
                ? 'signing_in'
                : 'active',
          currentUrlOrApp: targetUrlOrApp,
          activeTaskTitle: title,
          vaultSecretKey: vaultSecret?.key,
          lastHeartbeat: now,
          lastReceipt: data.notice || task.resultSummary,
        }
      : v
  );

  // Record directly onto Task Card Island & E.T.H.E.R. stream
  let nextArchive = recordEtherObservation(
    {
      ...archive,
      exoskeletonState: {
        ...state,
        virtualScreens: nextScreens,
        browserAppTasks: [task, ...state.browserAppTasks].slice(0, 40),
      },
    },
    {
      source: 'browser_runner',
      title: `Virtual Runner: ${title}`,
      summary: `${surfaceType} -> ${targetUrlOrApp} | Goal: ${goalPrompt} | Twin Advocacy: ${representBestInterests ? 'Active' : 'Standard'} | ${data.notice || ''}`,
      manifestId: 'web-agent',
      createTaskCardIsland: true,
    }
  );

  return {
    archive: nextArchive,
    task,
    serverNotice: String(data.notice || 'Task queued on isolated virtual screen.'),
  };
}
