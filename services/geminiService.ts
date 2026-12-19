import type {
  UploadedFile,
  Archive,
  ProposedDriveCategory,
  DriveTreeFile,
  SourceDocument,
  ConversationLogSummary,
  ConversationDeliverable,
  KnowledgeDeltaEdge,
  KnowledgeDeltaSuggestion,
  DeliverableConceptDeltaRow,
  UnifiedEvolutionSynthesis,
  ExtractedVariable,
  AxiomaticSynthesisResult,
  AuraTelemetry,
  AdamThresholdMessage,
  TtsSentimentTelemetry,
  TtsSentimentTone,
  AnticipatoryReplyPayload,
} from '../types';
import {
  ensureSecondBrainPopulated,
  mergeSecondBrainArchives,
} from './secondBrainService';
import {
  buildDeterministicAnticipatoryFallback,
  buildExoskeletonContextForAdam,
} from './exoskeletonService';

const organizeChats = async (
  files: UploadedFile[],
  existingArchive?: Archive | null,
  approvedCategories?: ProposedDriveCategory[]
): Promise<Archive> => {
  const existingEntities =
    existingArchive?.entities && existingArchive.entities.length > 0
      ? existingArchive.entities.map((e) => ({
          id: e.id,
          name: e.name,
          type: e.type,
          status: e.status,
          firstSeen: e.firstSeen,
        }))
      : [];

  const activeCategories = (approvedCategories || [])
    .filter((c) => c.approved)
    .map((c) => ({
      title: c.title,
      description: c.description,
      matchedFileNames: c.matchedFileNames,
    }));

  const response = await fetch('/api/gemini/organize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      files,
      existingEntities,
      approvedCategories: activeCategories,
      customSystemInstruction: existingArchive?.appConfig?.customSystemInstruction,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to organize files.');
  }

  const nowIso = new Date().toISOString();
  const newSourceDocuments: SourceDocument[] = files.map((file, idx) => ({
    id: `doc-${Date.now()}-${idx}`,
    name: file.name,
    content: file.content,
    ingestedAt: nowIso,
    origin: file.origin || 'local',
    summary: file.summary,
  }));

  const existingSummaries = existingArchive?.conversationSummaries || {};
  const nextSummaries: Record<string, ConversationLogSummary> = {
    ...existingSummaries,
  };
  files.forEach((file) => {
    if (file.summary) {
      nextSummaries[file.name] = file.summary;
    }
  });

  const resultArchive: Archive = {
    ...(data as Archive),
    sourceDocuments: newSourceDocuments,
    conversationSummaries: nextSummaries,
  };

  const populated = ensureSecondBrainPopulated(resultArchive);
  return mergeSecondBrainArchives(existingArchive || null, populated);
};

const proposeCategoriesFromFiles = async (
  files: UploadedFile[]
): Promise<ProposedDriveCategory[]> => {
  const response = await fetch('/api/gemini/propose-categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      files: files.map((f) => ({
        name: f.name,
        preview: f.content.slice(0, 700),
      })),
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to propose categories.');
  }

  return (data.categories || []).map((c: any, idx: number) => ({
    id: c.id || `prop-cat-${idx}`,
    title: c.title || `Category ${idx + 1}`,
    description: c.description || '',
    matchedFileNames: Array.isArray(c.matchedFileNames) ? c.matchedFileNames : [],
    folderHints: Array.isArray(c.folderHints) ? c.folderHints : undefined,
    approved: true,
    isCustom: false,
  }));
};

const proposeCategoriesFromDriveTree = async (
  treeFiles: DriveTreeFile[]
): Promise<ProposedDriveCategory[]> => {
  const response = await fetch('/api/gemini/propose-categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      treeItems: treeFiles.map((t) => ({
        id: t.id,
        name: t.name,
        folderPath: t.folderPath,
        mimeType: t.mimeType,
      })),
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to propose Drive tree categories.');
  }

  return (data.categories || []).map((c: any, idx: number) => {
    const rawNames: string[] = Array.isArray(c.matchedFileNames)
      ? c.matchedFileNames
      : [];
    const folderHints: string[] = Array.isArray(c.folderHints)
      ? c.folderHints
      : [];
    const nameSet = new Set(rawNames.map((n) => n.toLowerCase()));
    const matchedFiles = treeFiles.filter((tf) => {
      if (nameSet.has(tf.name.toLowerCase()) || nameSet.has(tf.fullPath.toLowerCase())) {
        return true;
      }
      if (folderHints.length > 0) {
        return folderHints.some((hint) =>
          tf.folderPath.toLowerCase().startsWith(hint.toLowerCase())
        );
      }
      return false;
    });

    const resolvedNames =
      matchedFiles.length > 0
        ? Array.from(new Set(matchedFiles.map((m) => m.name)))
        : rawNames;
    const resolvedIds = Array.from(new Set(matchedFiles.map((m) => m.id)));

    return {
      id: c.id || `drive-cat-${idx}`,
      title: c.title || `Category ${idx + 1}`,
      description: c.description || '',
      matchedFileNames: resolvedNames,
      matchedFileIds: resolvedIds,
      folderHints,
      approved: true,
      isCustom: false,
    };
  });
};

const synthesizeSecondBrainFromArchive = async (
  archive: Archive
): Promise<Archive> => {
  const response = await fetch('/api/gemini/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      categories: archive.categories,
      globalInventory: archive.globalInventory,
    }),
  });

  const parsed = await response.json();
  if (!response.ok) {
    throw new Error(parsed.error || 'Failed to synthesize A.D.A.M.S BRAIN.');
  }

  return mergeSecondBrainArchives(archive, {
    ...archive,
    entities: parsed.entities || [],
    connections: parsed.connections || [],
  });
};

export interface ChatControlAction {
  type:
    | 'open_manifest'
    | 'activate_upgrades'
    | 'expand_upgrade'
    | 'add_custom_upgrade'
    | 'queue_termux_command'
    | 'spawn_a2ui_termux'
    | 'spawn_termux_docker_ui'
    | 'spawn_a2ui_surface'
    | 'create_entity'
    | 'create_work_item'
    | 'run_gap_orchestration'
    | 'propose_code_evolution';
  target?: string;
  dockerIntent?: string;
  targetPid?: number;
  upgradeId?: string;
  upgradeIds?: string[];
  customTitle?: string;
  customContent?: string;
  customModuleType?: 'markdown' | 'checklist' | 'metrics';
  termuxCommand?: string;
  termuxLabel?: string;
  termuxCategory?: 'process' | 'termux_api' | 'telemetry' | 'custom_shell';
  a2uiTitle?: string;
  a2uiSubtitle?: string;
  a2uiTone?: 'amber' | 'sky' | 'emerald' | 'rose' | 'neutral';
  a2uiSummary?: string;
  a2uiChartType?: 'area' | 'bar' | 'line' | 'none';
  a2uiSteps?: string[];
  a2uiButtons?: {
    label: string;
    actionName: string;
    contextKey?: string;
    contextValue?: string;
  }[];
  entityTitle?: string;
  entitySummary?: string;
  entityType?: string;
  targetPath?: string;
  patchMode?: 'create_file' | 'replace_snippet' | 'runtime_upgrade';
  searchSnippet?: string;
  replacementCode?: string;
  gapFocusPrompt?: string;
}

export interface ChatResponsePayload {
  reply: string;
  didModifyApp?: boolean;
  appTitle?: string;
  appSubtitle?: string;
  accentColor?: string;
  voidColor?: string;
  customCss?: string;
  customEntityTypesToAdd?: string[];
  customCategoriesToAdd?: { title: string; description: string }[];
  customModuleToAdd?: {
    title: string;
    content: string;
    type: 'markdown' | 'checklist' | 'metrics';
  };
  controlActions?: ChatControlAction[];
  anticipatory?: AnticipatoryReplyPayload;
}

const sendChatMessage = async (
  archive: Archive,
  message: string,
  history: { role: 'user' | 'ai'; text: string }[] = [],
  model: 'gemini-4-argon' | 'gemini-3.8-flash' | 'gemini-3.1-flash-lite' = 'gemini-4-argon',
  roleInstruction?: string,
  allowAppModification = true
): Promise<ChatResponsePayload> => {
  const archiveContext = JSON.stringify({
    globalManifest: archive.globalManifest,
    appConfig: archive.appConfig,
    entities: (archive.entities || []).map((e) => ({
      id: e.id,
      name: e.name,
      type: e.type,
      status: e.status,
      firstSeen: e.firstSeen,
      lastSeen: e.lastSeen,
      summary: e.summary,
      components: e.components,
      invariants: e.invariants,
      versions: e.versions,
      sourceFiles: e.sourceFiles,
    })),
    connections: archive.connections || [],
    categories: archive.categories.map((c) => ({
      title: c.title,
      description: c.description,
      subCategories: c.subCategories.map((s) => s.title),
    })),
    inventory: archive.globalInventory.slice(0, 120).map((i) => ({
      id: i.id,
      category: i.category,
      sourceFile: i.sourceFile,
      snippet: i.snippet,
    })),
  });

  const exoskeletonContext = buildExoskeletonContextForAdam(archive);

  const response = await fetch('/api/gemini/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      history,
      model,
      roleInstruction,
      archiveContext,
      exoskeletonContext,
      allowAppModification,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Chat request failed.');
  }

  const parsed = data as ChatResponsePayload;
  if (!parsed.anticipatory) {
    parsed.anticipatory = buildDeterministicAnticipatoryFallback(archive, message);
  }
  return parsed;
};

const queryArchiveAnticipatory = async (
  archive: Archive,
  query: string
): Promise<{ reply: string; anticipatory: AnticipatoryReplyPayload }> => {
  const res = await sendChatMessage(
    archive,
    query,
    [],
    'gemini-3.8-flash',
    undefined,
    true
  );
  return {
    reply: res.reply,
    anticipatory:
      res.anticipatory || buildDeterministicAnticipatoryFallback(archive, query),
  };
};

const queryArchive = async (archive: Archive, query: string): Promise<string> => {
  const res = await sendChatMessage(
    archive,
    query,
    [],
    'gemini-3.8-flash',
    undefined,
    false
  );
  return res.reply;
};

const autoCluster = async (archive: Archive): Promise<Archive> => {
  const response = await fetch('/api/gemini/autocluster', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      categories: archive.categories,
      globalInventory: archive.globalInventory,
      globalManifest: archive.globalManifest,
    }),
  });

  const parsed = await response.json();
  if (!response.ok) {
    throw new Error(parsed.error || 'Failed to auto-cluster.');
  }

  return {
    ...archive,
    categories: parsed.categories || archive.categories,
    globalManifest: parsed.globalManifest || archive.globalManifest,
  };
};

const transcribeAudioBase64 = async (
  audioBase64: string,
  mimeType = 'audio/webm',
  prompt?: string
): Promise<string> => {
  const response = await fetch('/api/gemini/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType, prompt }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Audio transcription failed.');
  }
  return data.text || '';
};

const generateOrEditImage = async (params: {
  prompt: string;
  aspectRatio?: string;
  imageSize?: string;
  base64ImageData?: string;
  mimeType?: string;
}): Promise<{ imageUrl: string; text?: string }> => {
  const response = await fetch('/api/gemini/image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Image generation failed.');
  }
  return data;
};

export interface AISceneBuildResult {
  sceneTitle: string;
  sceneAtmosphere: string;
  interactions: {
    id: string;
    sourceId: string;
    targetId: string;
    interactionLabel: string;
    informationalInsight: string;
  }[];
  entityMotifs: {
    entityId: string;
    visualMotif: string;
  }[];
}

const buildAISceneInteractions = async (
  archive: Archive
): Promise<AISceneBuildResult> => {
  const response = await fetch('/api/gemini/build-scene', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      entities: archive.entities || [],
      connections: archive.connections || [],
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to build AI scene.');
  }
  return data as AISceneBuildResult;
};

const summarizeConversationLog = async (
  fileName: string,
  content: string,
  origin = 'local'
): Promise<ConversationLogSummary> => {
  const response = await fetch('/api/gemini/summarize-log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName, content, origin }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to summarize conversation log.');
  }

  const rawDeliverables = Array.isArray(data.deliverables) ? data.deliverables : [];
  const sortedDeliverables = [...rawDeliverables].sort(
    (a, b) => Number(a.chronologicalIndex || 0) - Number(b.chronologicalIndex || 0)
  );

  const normalizedDeliverables = sortedDeliverables.map((d: any, idx: number) => {
    const id = d.id || `deliv-${idx + 1}`;
    const prevId = idx > 0 ? sortedDeliverables[idx - 1].id || `deliv-${idx}` : undefined;
    const nextId =
      idx < sortedDeliverables.length - 1
        ? sortedDeliverables[idx + 1].id || `deliv-${idx + 2}`
        : undefined;
    const rawAnnex = d.annex || {};
    return {
      id,
      chronologicalIndex: idx + 1,
      title: d.title || `Deliverable #${idx + 1}`,
      deliverableType: d.deliverableType || 'Framework / Artifact',
      shortDescription: d.shortDescription || '',
      contextBefore: d.contextBefore || 'Preceding conversation context.',
      contextAfter: d.contextAfter || 'Subsequent conversation iteration.',
      deltaFromPrevious:
        d.deltaFromPrevious ||
        (idx === 0
          ? 'Initial baseline deliverable synthesized from opening prompt.'
          : `Evolved from Deliverable #${idx}.`),
      previousDeliverableId: prevId,
      nextDeliverableId: nextId,
      annex: {
        plainLanguageDescription: rawAnnex.plainLanguageDescription || '',
        technicalDescription: rawAnnex.technicalDescription || '',
        aiModel: rawAnnex.aiModel || data.platformDetected || 'Gemini 3.8',
        source: rawAnnex.source || `${fileName} (${origin})`,
        threadName: rawAnnex.threadName || data.title || fileName,
        framework: rawAnnex.framework || 'A.D.A.M.S BRAIN Synthesis',
        category: rawAnnex.category || d.deliverableType || 'Architecture',
        domains: rawAnnex.domains || 'Autonomous Systems, AI Engineering',
        regimes: rawAnnex.regimes || 'Multi-Agent / Deterministic',
        synthesisSuggestion: rawAnnex.synthesisSuggestion || '',
        monetizationEase: rawAnnex.monetizationEase || '7/10',
        tam: rawAnnex.tam || 'Enterprise & Prosumer AI Market',
        evaluation: rawAnnex.evaluation || '',
        asIsEvaluationPotential: rawAnnex.asIsEvaluationPotential || '',
        completeCode: rawAnnex.completeCode || '',
        latexFormulation: rawAnnex.latexFormulation || '',
        codePassCheck: rawAnnex.codePassCheck || 'PASS — Verified Structure',
        honestyScale: rawAnnex.honestyScale || '9/10 — Grounded Assessment',
        excludedKeys: [],
        customFields: [],
      },
      copyPastePayload: d.copyPastePayload || '',
      joinAnnexIntoPayload: false,
    };
  });

  // Normalize or derive Knowledge Deltas Graph edges
  const rawDeltas: any[] = Array.isArray(data.knowledgeDeltas) ? data.knowledgeDeltas : [];
  const defaultChronologicalDeltas: KnowledgeDeltaEdge[] = [];
  for (let i = 1; i < normalizedDeliverables.length; i++) {
    const prev = normalizedDeliverables[i - 1];
    const curr = normalizedDeliverables[i];
    defaultChronologicalDeltas.push({
      id: `delta-chrono-${prev.id}-${curr.id}`,
      sourceDeliverableId: prev.id,
      targetDeliverableId: curr.id,
      deltaType: 'chronological_evolution',
      deltaLabel: `Δ #${prev.chronologicalIndex} → #${curr.chronologicalIndex}`,
      deltaDescription: curr.deltaFromPrevious,
      conservedInvariants: [prev.annex.framework, curr.annex.regimes].filter(Boolean),
      addedCapabilities: [curr.title, curr.deliverableType].filter(Boolean),
      synergyScore: 8,
    });
  }

  const normalizedDeltas: KnowledgeDeltaEdge[] =
    rawDeltas.length > 0
      ? rawDeltas.map((edge: any, idx: number) => ({
          id: edge.id || `delta-edge-${idx + 1}`,
          sourceDeliverableId: edge.sourceDeliverableId || normalizedDeliverables[0]?.id || 'deliv-1',
          targetDeliverableId:
            edge.targetDeliverableId ||
            normalizedDeliverables[Math.min(idx + 1, normalizedDeliverables.length - 1)]?.id ||
            'deliv-1',
          deltaType:
            edge.deltaType === 'invariant_bridge' ||
            edge.deltaType === 'synergy_fusion' ||
            edge.deltaType === 'gap_fill'
              ? edge.deltaType
              : 'chronological_evolution',
          deltaLabel: edge.deltaLabel || `Δ Evolution #${idx + 1}`,
          deltaDescription: edge.deltaDescription || '',
          conservedInvariants: Array.isArray(edge.conservedInvariants)
            ? edge.conservedInvariants
            : [],
          addedCapabilities: Array.isArray(edge.addedCapabilities)
            ? edge.addedCapabilities
            : [],
          synergyScore: Number(edge.synergyScore) || 8,
        }))
      : defaultChronologicalDeltas;

  // Normalize or derive AI Synthesis Suggestions from deliverables
  const rawSuggestions: any[] = Array.isArray(data.deltaSuggestions)
    ? data.deltaSuggestions
    : [];
  const defaultSuggestions: KnowledgeDeltaSuggestion[] = normalizedDeliverables
    .filter((d) => d.annex.synthesisSuggestion)
    .map((d, idx) => ({
      id: `sugg-auto-${idx + 1}`,
      title: `Synthesize ${d.title} into Higher-Order Organism`,
      suggestionType: idx % 2 === 0 ? 'invariant_synthesis' : 'monetization_bridge',
      sourceDeliverableIds: d.previousDeliverableId
        ? [d.previousDeliverableId, d.id]
        : [d.id],
      rationale: d.annex.synthesisSuggestion,
      proposedArchitectureOrCode: d.annex.completeCode || d.copyPastePayload,
      monetizationLift: `${d.annex.monetizationEase} • TAM: ${d.annex.tam}`,
      priority: 'High',
    }));

  const normalizedSuggestions: KnowledgeDeltaSuggestion[] =
    rawSuggestions.length > 0
      ? rawSuggestions.map((s: any, idx: number) => ({
          id: s.id || `sugg-${idx + 1}`,
          title: s.title || `Synthesis Suggestion #${idx + 1}`,
          suggestionType:
            s.suggestionType === 'missing_link' ||
            s.suggestionType === 'invariant_synthesis' ||
            s.suggestionType === 'monetization_bridge' ||
            s.suggestionType === 'next_deliverable'
              ? s.suggestionType
              : 'invariant_synthesis',
          sourceDeliverableIds: Array.isArray(s.sourceDeliverableIds)
            ? s.sourceDeliverableIds
            : [],
          rationale: s.rationale || '',
          proposedArchitectureOrCode: s.proposedArchitectureOrCode || '',
          monetizationLift: s.monetizationLift || 'High SaaS / API Leverage',
          priority:
            s.priority === 'High' || s.priority === 'Medium' || s.priority === 'Low'
              ? s.priority
              : 'High',
        }))
      : defaultSuggestions;

  return {
    fileName,
    generatedAt: data.generatedAt || new Date().toISOString(),
    platformDetected: data.platformDetected || 'Chatbot Conversation Log',
    title: data.title || fileName,
    executiveSummary: data.executiveSummary || '',
    mainPoints: (Array.isArray(data.mainPoints) ? data.mainPoints : []).map(
      (mp: any) => ({
        topic: mp.topic || '',
        summary: mp.summary || '',
        category: mp.category || '',
        linkedDeliverableIds: Array.isArray(mp.linkedDeliverableIds)
          ? mp.linkedDeliverableIds
          : [],
      })
    ),
    decisions: (Array.isArray(data.decisions) ? data.decisions : []).map(
      (dec: any) => ({
        decision: dec.decision || '',
        rationale: dec.rationale || '',
        impact: dec.impact || '',
        linkedDeliverableIds: Array.isArray(dec.linkedDeliverableIds)
          ? dec.linkedDeliverableIds
          : [],
      })
    ),
    actionItems: (Array.isArray(data.actionItems) ? data.actionItems : []).map(
      (item: any, idx: number) => ({
        id: item.id || `act-${Date.now()}-${idx}`,
        task: item.task || '',
        priority:
          item.priority === 'High' || item.priority === 'Medium' || item.priority === 'Low'
            ? item.priority
            : 'Medium',
        suggestedOwner: item.suggestedOwner || 'User / A.D.A.M',
        context: item.context || '',
        completed: Boolean(item.completed),
        linkedDeliverableIds: Array.isArray(item.linkedDeliverableIds)
          ? item.linkedDeliverableIds
          : [],
      })
    ),
    deliverables: normalizedDeliverables,
    knowledgeDeltas: normalizedDeltas,
    deltaSuggestions: normalizedSuggestions,
    keyEntitiesMentioned: Array.isArray(data.keyEntitiesMentioned)
      ? data.keyEntitiesMentioned
      : [],
  };
};

const generateKnowledgeDeltasAndSuggestions = async (
  deliverables: ConversationDeliverable[],
  threadTitle = 'A.D.A.M.S BRAIN Deliverables'
): Promise<{
  knowledgeDeltas: KnowledgeDeltaEdge[];
  deltaSuggestions: KnowledgeDeltaSuggestion[];
}> => {
  const response = await fetch('/api/gemini/knowledge-deltas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deliverables, threadTitle }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to synthesize Knowledge Deltas graph.');
  }
  return {
    knowledgeDeltas: Array.isArray(data.knowledgeDeltas) ? data.knowledgeDeltas : [],
    deltaSuggestions: Array.isArray(data.deltaSuggestions) ? data.deltaSuggestions : [],
  };
};

const splitTokens = (raw?: string): string[] =>
  String(raw || '')
    .split(/[,;|•]+/)
    .map((s) => s.trim())
    .filter(Boolean);

interface DeliverableWithOrigin {
  deliverable: ConversationDeliverable;
  platform: string;
  sourceFile: string;
  generatedAt: string;
  isCurrentThread: boolean;
}

const normalizeFrameworkKey = (raw?: string): string =>
  String(raw || '')
    .toLowerCase()
    .replace(/\bv\d+(\.\d+)?\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const inferPlatformLabel = (
  platformDetected?: string,
  origin?: string,
  sourceField?: string
): string => {
  const combined = `${platformDetected || ''} ${origin || ''} ${sourceField || ''}`.toLowerCase();
  if (combined.includes('claude') || combined.includes('anthropic')) return 'Claude';
  if (combined.includes('chatgpt') || combined.includes('openai') || combined.includes('gpt')) return 'ChatGPT';
  if (combined.includes('gemini')) return 'Gemini';
  if (combined.includes('grok')) return 'Grok';
  if (combined.includes('perplexity')) return 'Perplexity';
  return platformDetected || 'LLM Chat';
};

/**
 * Collects all summarized conversation logs across the Archive + local modal session
 * so evolution paths span multiple disparate LLM threads rather than a single chat log.
 */
const collectArchiveConversationEntries = (
  currentSummary: ConversationLogSummary,
  archive?: Archive,
  currentFileName?: string,
  sessionSummaries?: Record<string, ConversationLogSummary>
): {
  currentKey: string;
  allDeliverables: DeliverableWithOrigin[];
  crossSources: any[];
} => {
  const currentKey = (currentFileName || currentSummary.fileName || 'Current Thread').trim();
  const seenFiles = new Map<string, ConversationLogSummary>();

  seenFiles.set(currentKey.toLowerCase(), currentSummary);

  const registerSummary = (fileKey: string, sum?: ConversationLogSummary) => {
    if (!sum || !fileKey) return;
    const norm = fileKey.trim().toLowerCase();
    if (!seenFiles.has(norm)) {
      seenFiles.set(norm, sum);
    }
  };

  if (archive?.conversationSummaries) {
    Object.entries(archive.conversationSummaries).forEach(([name, sum]) => {
      registerSummary(name, sum);
    });
  }
  if (sessionSummaries) {
    Object.entries(sessionSummaries).forEach(([name, sum]) => {
      registerSummary(name, sum);
    });
  }
  (archive?.sourceDocuments || []).forEach((doc) => {
    if (doc.summary) {
      registerSummary(doc.name, doc.summary);
    }
  });

  const allDeliverables: DeliverableWithOrigin[] = [];
  const crossSources: any[] = [];

  seenFiles.forEach((sum, normKey) => {
    const isCurrent = normKey === currentKey.toLowerCase();
    const fileLabel = sum.fileName || (isCurrent ? currentKey : normKey);
    const platformLabel = inferPlatformLabel(sum.platformDetected, undefined, fileLabel);

    const sortedDelivs = [...(sum.deliverables || [])].sort(
      (a, b) => a.chronologicalIndex - b.chronologicalIndex
    );

    sortedDelivs.forEach((d) => {
      allDeliverables.push({
        deliverable: d,
        platform: inferPlatformLabel(
          sum.platformDetected,
          d.annex?.source,
          d.annex?.aiModel
        ),
        sourceFile: fileLabel,
        generatedAt: sum.generatedAt || '',
        isCurrentThread: isCurrent,
      });
    });

    if (!isCurrent) {
      crossSources.push({
        fileName: fileLabel,
        platform: platformLabel,
        title: sum.title || fileLabel,
        executiveSummary: sum.executiveSummary || '',
        deliverables: sortedDelivs.map((d) => ({
          id: d.id,
          chronologicalIndex: d.chronologicalIndex,
          title: d.title,
          deliverableType: d.deliverableType,
          shortDescription: d.shortDescription,
          contextBefore: d.contextBefore,
          contextAfter: d.contextAfter,
          deltaFromPrevious: d.deltaFromPrevious,
          framework: d.annex?.framework,
          category: d.annex?.category,
          domains: d.annex?.domains,
          regimes: d.annex?.regimes,
        })),
      });
    }
  });

  // Also include unsummarized sourceDocuments excerpts so Gemini Flash can link context
  // even from short 5-minute LLM chats that haven't been individually extracted yet.
  (archive?.sourceDocuments || []).forEach((doc) => {
    const norm = doc.name.trim().toLowerCase();
    if (!seenFiles.has(norm) && doc.content?.trim()) {
      crossSources.push({
        fileName: doc.name,
        platform: inferPlatformLabel(undefined, doc.origin, doc.name),
        title: doc.name,
        executiveSummary: '',
        deliverables: [],
        excerpt: doc.content.slice(0, 1200),
      });
    }
  });

  return { currentKey, allDeliverables, crossSources };
};

/**
 * Deterministically calculates the specific evolution of core concepts between
 * versions of a framework (both across participating LLM threads and sequentially
 * inside the active thread), linking 'previous' context to the 'updated' deliverable.
 */
const computeDeliverableConceptDeltas = (
  summary: ConversationLogSummary,
  archive?: Archive,
  currentFileName?: string,
  sessionSummaries?: Record<string, ConversationLogSummary>,
  scope: 'cross-llm' | 'current-thread' = 'cross-llm'
): DeliverableConceptDeltaRow[] => {
  const activeKey = (currentFileName || summary.fileName || 'Current Thread').trim();
  const activePlatform = inferPlatformLabel(summary.platformDetected, undefined, activeKey);

  if (
    summary.deliverableConceptDeltas &&
    summary.deliverableConceptDeltas.length > 0
  ) {
    const existing = summary.deliverableConceptDeltas.map((r) => ({
      ...r,
      previousPlatform: r.previousPlatform || activePlatform,
      previousSourceFile: r.previousSourceFile || activeKey,
      updatedPlatform: r.updatedPlatform || activePlatform,
      updatedSourceFile: r.updatedSourceFile || activeKey,
      versionLabel:
        r.versionLabel ||
        (r.previousDeliverableIndex > 0
          ? `#${r.previousDeliverableIndex} → #${r.updatedDeliverableIndex}`
          : `Origin → #${r.updatedDeliverableIndex}`),
    }));
    if (scope === 'current-thread') {
      return existing.filter((r) => !r.isCrossConversation);
    }
    return existing;
  }

  const { allDeliverables } = collectArchiveConversationEntries(
    summary,
    archive,
    currentFileName,
    sessionSummaries
  );

  const currentDeliverables = [...(summary.deliverables || [])].sort(
    (a, b) => a.chronologicalIndex - b.chronologicalIndex
  );
  if (currentDeliverables.length === 0) return [];

  const edges = summary.knowledgeDeltas || [];
  const decisions = summary.decisions || [];
  const rows: DeliverableConceptDeltaRow[] = [];
  const seenPairs = new Set<string>();

  const buildPairRow = (
    prevItem: DeliverableWithOrigin,
    currItem: DeliverableWithOrigin,
    isSameFramework: boolean,
    versionStepLabel?: string
  ): DeliverableConceptDeltaRow => {
    const prev = prevItem.deliverable;
    const curr = currItem.deliverable;
    const isCross =
      prevItem.sourceFile.toLowerCase() !== currItem.sourceFile.toLowerCase();

    const matchingEdge = edges.find(
      (e) =>
        e.sourceDeliverableId === prev.id && e.targetDeliverableId === curr.id
    );
    const matchingDecision = decisions.find((dec) =>
      (dec.linkedDeliverableIds || []).includes(curr.id)
    );

    const prevDomains = new Set(splitTokens(prev.annex.domains).map((d) => d.toLowerCase()));
    const currDomainsList = splitTokens(curr.annex.domains);
    const addedDomains = currDomainsList.filter(
      (d) => !prevDomains.has(d.toLowerCase())
    );

    const structuralDiffs: string[] = [];
    if (isCross) {
      structuralDiffs.push(
        `Cross-LLM Handoff: ${prevItem.platform} → ${currItem.platform}`
      );
    }
    if (addedDomains.length > 0) {
      structuralDiffs.push(`+ Domains: ${addedDomains.join(', ')}`);
    }
    if (
      prev.annex.regimes &&
      curr.annex.regimes &&
      prev.annex.regimes.toLowerCase() !== curr.annex.regimes.toLowerCase()
    ) {
      structuralDiffs.push(
        `Regime Shift: ${prev.annex.regimes} → ${curr.annex.regimes}`
      );
    }
    if (
      prev.annex.latexFormulation !== curr.annex.latexFormulation &&
      curr.annex.latexFormulation
    ) {
      structuralDiffs.push(
        prev.annex.latexFormulation
          ? 'Updated LaTeX Formulation'
          : '+ Formalized LaTeX Equations'
      );
    }
    if (
      prev.annex.completeCode !== curr.annex.completeCode &&
      curr.annex.completeCode
    ) {
      const prevLen = prev.annex.completeCode?.length || 0;
      const currLen = curr.annex.completeCode?.length || 0;
      structuralDiffs.push(
        prevLen === 0
          ? `+ Code Artifact (${currLen.toLocaleString()} chars)`
          : `Code Evolved (${prevLen.toLocaleString()} → ${currLen.toLocaleString()} chars)`
      );
    }
    if (matchingEdge?.addedCapabilities?.length) {
      structuralDiffs.push(
        `+ Capabilities: ${matchingEdge.addedCapabilities.join(', ')}`
      );
    }

    const frameworkName =
      curr.annex.framework || prev.annex.framework || curr.annex.category || 'Core Framework';
    const coreConcept =
      curr.annex.category && curr.annex.category !== frameworkName
        ? `${curr.title} (${curr.annex.category})`
        : curr.title;

    const whatChanged =
      matchingEdge?.deltaDescription ||
      (isCross
        ? `Synthesized & evolved "${prev.title}" (${prevItem.platform}) into "${curr.title}" (${currItem.platform}): ${curr.deltaFromPrevious || curr.shortDescription}`
        : curr.deltaFromPrevious) ||
      `Evolved "${prev.title}" into "${curr.title}" (${curr.deliverableType}).`;

    const whyParts: string[] = [];
    if (isCross) {
      whyParts.push(
        `Cross-Chat Progression (${prevItem.platform} "${prevItem.sourceFile}" → ${currItem.platform})`
      );
    }
    if (curr.contextBefore) {
      whyParts.push(`Trigger Context: ${curr.contextBefore}`);
    }
    if (matchingDecision) {
      whyParts.push(
        `Decision Rationale ("${matchingDecision.decision}"): ${matchingDecision.rationale}`
      );
    } else if (curr.annex.evaluation) {
      whyParts.push(`Evaluation Driver: ${curr.annex.evaluation}`);
    }

    const conserved =
      matchingEdge?.conservedInvariants && matchingEdge.conservedInvariants.length > 0
        ? matchingEdge.conservedInvariants
        : [prev.annex.framework, prev.annex.category].filter(Boolean);

    const evolutionType: DeliverableConceptDeltaRow['evolutionType'] = isCross
      ? 'synthesis_fusion'
      : isSameFramework
      ? 'framework_version'
      : matchingEdge?.deltaType === 'synergy_fusion'
      ? 'synthesis_fusion'
      : matchingEdge?.deltaType === 'invariant_bridge'
      ? 'invariant_refinement'
      : 'capability_expansion';

    const linkConfidence: DeliverableConceptDeltaRow['linkConfidence'] = isCross
      ? 'Cross-LLM Inferred'
      : isSameFramework
      ? 'Exact Anchor'
      : 'Sequential';

    return {
      id: `cdelta-${prevItem.sourceFile}-${prev.id}--${currItem.sourceFile}-${curr.id}`,
      frameworkName,
      coreConcept,
      versionLabel:
        versionStepLabel ||
        (isCross
          ? `${prevItem.platform} #${prev.chronologicalIndex} → ${currItem.platform} #${curr.chronologicalIndex}`
          : `v${prev.chronologicalIndex}.0 → v${curr.chronologicalIndex}.0`),
      previousDeliverableId: prev.id,
      previousDeliverableIndex: prev.chronologicalIndex,
      previousDeliverableTitle: prev.title,
      previousContext:
        prev.contextAfter && prev.shortDescription
          ? `${prev.shortDescription} (Outcome: ${prev.contextAfter})`
          : prev.shortDescription || prev.contextBefore,
      previousPlatform: prevItem.platform,
      previousSourceFile: prevItem.sourceFile,
      updatedDeliverableId: curr.id,
      updatedDeliverableIndex: curr.chronologicalIndex,
      updatedDeliverableTitle: curr.title,
      updatedContext:
        curr.shortDescription || curr.annex.plainLanguageDescription || curr.contextAfter,
      updatedPlatform: currItem.platform,
      updatedSourceFile: currItem.sourceFile,
      whatChanged,
      whyItChanged:
        whyParts.join(' | ') ||
        'Iterative refinement requested in conversation thread.',
      evolutionType,
      conservedInvariants: Array.from(new Set(conserved)),
      structuralDiffSummary:
        structuralDiffs.length > 0
          ? structuralDiffs
          : [`v${prev.chronologicalIndex} → v${curr.chronologicalIndex} Iteration`],
      impactScore: matchingEdge?.synergyScore || (isCross ? 9 : isSameFramework ? 9 : 8),
      isSameFrameworkVersion: isSameFramework,
      isCrossConversation: isCross,
      linkConfidence,
      aiEnriched: false,
    };
  };

  // 1. Track same-framework version pairs (spanning cross-LLM archive when scope === 'cross-llm')
  const candidatePool: DeliverableWithOrigin[] =
    scope === 'cross-llm'
      ? allDeliverables
      : allDeliverables.filter((item) => item.isCurrentThread);

  const byFramework = new Map<string, DeliverableWithOrigin[]>();
  for (const item of candidatePool) {
    const fwKey =
      normalizeFrameworkKey(item.deliverable.annex.framework) ||
      normalizeFrameworkKey(item.deliverable.annex.category) ||
      normalizeFrameworkKey(item.deliverable.title.split(':')[0]);
    if (!fwKey || fwKey === 'general' || fwKey === 'n a') continue;
    const list = byFramework.get(fwKey) || [];
    list.push(item);
    byFramework.set(fwKey, list);
  }

  byFramework.forEach((fwItems) => {
    const sorted = [...fwItems].sort((a, b) => {
      if (a.isCurrentThread !== b.isCurrentThread) {
        return a.isCurrentThread ? 1 : -1;
      }
      if (a.generatedAt && b.generatedAt && a.generatedAt !== b.generatedAt) {
        return a.generatedAt.localeCompare(b.generatedAt);
      }
      return a.deliverable.chronologicalIndex - b.deliverable.chronologicalIndex;
    });

    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      if (!prev.isCurrentThread && !curr.isCurrentThread && scope !== 'cross-llm') {
        continue;
      }
      const pairKey = `${prev.sourceFile}:${prev.deliverable.id}->${curr.sourceFile}:${curr.deliverable.id}`;
      if (!seenPairs.has(pairKey)) {
        seenPairs.add(pairKey);
        rows.push(buildPairRow(prev, curr, true, `v${i}.0 → v${i + 1}.0`));
      }
    }
  });

  // 2. Ensure sequential thread transitions (#N-1 -> #N) in the current thread are also represented
  const currentWrapped: DeliverableWithOrigin[] = currentDeliverables.map((d) => ({
    deliverable: d,
    platform: inferPlatformLabel(summary.platformDetected, d.annex?.source, d.annex?.aiModel),
    sourceFile: activeKey,
    generatedAt: summary.generatedAt || '',
    isCurrentThread: true,
  }));

  for (let i = 1; i < currentWrapped.length; i++) {
    const prev = currentWrapped[i - 1];
    const curr = currentWrapped[i];
    const pairKey = `${prev.sourceFile}:${prev.deliverable.id}->${curr.sourceFile}:${curr.deliverable.id}`;
    if (!seenPairs.has(pairKey)) {
      seenPairs.add(pairKey);
      const sameFw =
        normalizeFrameworkKey(prev.deliverable.annex.framework) ===
          normalizeFrameworkKey(curr.deliverable.annex.framework) &&
        Boolean(normalizeFrameworkKey(curr.deliverable.annex.framework));
      rows.push(buildPairRow(prev, curr, sameFw));
    }
  }

  // 3. Single deliverable baseline row when only 1 deliverable exists and no cross-chat links matched yet
  if (rows.length === 0 && currentDeliverables.length === 1) {
    const only = currentDeliverables[0];
    rows.push({
      id: `cdelta-baseline-${only.id}`,
      frameworkName: only.annex.framework || only.annex.category || 'Initial Framework',
      coreConcept: only.title,
      versionLabel: 'Origin → v1.0',
      previousDeliverableId: only.id,
      previousDeliverableIndex: 0,
      previousDeliverableTitle: 'Origin Prompt Context',
      previousContext: only.contextBefore || 'Initial problem statement in conversation thread.',
      previousPlatform: activePlatform,
      previousSourceFile: activeKey,
      updatedDeliverableId: only.id,
      updatedDeliverableIndex: only.chronologicalIndex,
      updatedDeliverableTitle: only.title,
      updatedContext: only.shortDescription || only.annex.plainLanguageDescription,
      updatedPlatform: activePlatform,
      updatedSourceFile: activeKey,
      whatChanged:
        only.deltaFromPrevious ||
        `Established baseline deliverable "${only.title}" (${only.deliverableType}).`,
      whyItChanged:
        only.contextBefore || 'Synthesized from opening user requirements.',
      evolutionType: 'initial_baseline',
      conservedInvariants: [only.annex.framework, only.annex.regimes].filter(Boolean),
      structuralDiffSummary: [
        `+ Baseline Framework (${only.deliverableType})`,
        only.annex.completeCode ? '+ Complete Code Included' : '',
        only.annex.latexFormulation ? '+ LaTeX Formulation Included' : '',
      ].filter(Boolean),
      impactScore: 8,
      isSameFrameworkVersion: false,
      isCrossConversation: false,
      linkConfidence: 'Sequential',
      aiEnriched: false,
    });
  }

  return rows.sort((a, b) => {
    if (Boolean(a.isCrossConversation) !== Boolean(b.isCrossConversation)) {
      return a.isCrossConversation ? -1 : 1;
    }
    return (
      a.updatedDeliverableIndex - b.updatedDeliverableIndex ||
      a.previousDeliverableIndex - b.previousDeliverableIndex
    );
  });
};

const enrichDeliverableConceptDeltasWithAI = async (
  summary: ConversationLogSummary,
  archive?: Archive,
  currentFileName?: string,
  sessionSummaries?: Record<string, ConversationLogSummary>
): Promise<{
  deliverableConceptDeltas: DeliverableConceptDeltaRow[];
  unifiedEvolutionSynthesis: UnifiedEvolutionSynthesis | null;
}> => {
  const { currentKey, crossSources } = collectArchiveConversationEntries(
    summary,
    archive,
    currentFileName,
    sessionSummaries
  );
  const activePlatform = inferPlatformLabel(summary.platformDetected, undefined, currentKey);

  const brainEntities = (archive?.entities || []).map((e) => ({
    name: e.name,
    type: e.type,
    summary: e.summary,
    sourceFiles: e.sourceFiles,
    invariants: (e.invariants || []).map((i) => `${i.name}: ${i.rule}`),
    versions: (e.versions || []).map((v) => `${v.version} (${v.sourceFile || 'Archive'}): ${v.summary}`),
  }));

  const response = await fetch('/api/gemini/deliverable-deltas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deliverables: summary.deliverables || [],
      decisions: summary.decisions || [],
      threadTitle: summary.title || currentKey || 'Conversation Deliverables',
      currentFileName: currentKey,
      currentPlatform: activePlatform,
      crossConversationSources: crossSources,
      brainEntities,
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data.error || 'Failed to compute AI deliverable concept deltas.'
    );
  }
  const rows = Array.isArray(data.deliverableConceptDeltas)
    ? data.deliverableConceptDeltas
    : [];
  const normalizedRows: DeliverableConceptDeltaRow[] = rows.map((r: any, idx: number) => ({
    id: r.id || `cdelta-ai-${idx + 1}`,
    frameworkName: r.frameworkName || 'Framework Evolution',
    coreConcept: r.coreConcept || `Concept Evolution #${idx + 1}`,
    versionLabel:
      r.versionLabel ||
      (Number(r.previousDeliverableIndex) > 0
        ? `#${r.previousDeliverableIndex} → #${r.updatedDeliverableIndex || 1}`
        : `Origin → #${r.updatedDeliverableIndex || 1}`),
    previousDeliverableId: r.previousDeliverableId || 'deliv-1',
    previousDeliverableIndex: Number(r.previousDeliverableIndex) || 0,
    previousDeliverableTitle: r.previousDeliverableTitle || 'Previous Context',
    previousContext: r.previousContext || '',
    previousPlatform: r.previousPlatform || activePlatform,
    previousSourceFile: r.previousSourceFile || currentKey,
    updatedDeliverableId: r.updatedDeliverableId || 'deliv-1',
    updatedDeliverableIndex: Number(r.updatedDeliverableIndex) || 1,
    updatedDeliverableTitle: r.updatedDeliverableTitle || 'Updated Deliverable',
    updatedContext: r.updatedContext || '',
    updatedPlatform: r.updatedPlatform || activePlatform,
    updatedSourceFile: r.updatedSourceFile || currentKey,
    whatChanged: r.whatChanged || '',
    whyItChanged: r.whyItChanged || '',
    evolutionType: r.evolutionType || 'framework_version',
    conservedInvariants: Array.isArray(r.conservedInvariants)
      ? r.conservedInvariants
      : [],
    structuralDiffSummary: Array.isArray(r.structuralDiffSummary)
      ? r.structuralDiffSummary
      : [],
    impactScore: Number(r.impactScore) || 8,
    isSameFrameworkVersion: Boolean(r.isSameFrameworkVersion),
    isCrossConversation: Boolean(r.isCrossConversation),
    linkConfidence: r.linkConfidence || 'Exact Anchor',
    aiEnriched: true,
  }));

  return {
    deliverableConceptDeltas: normalizedRows,
    unifiedEvolutionSynthesis: data.unifiedEvolutionSynthesis || null,
  };
};

export interface AxiomaticSourceInput {
  id: string;
  title: string;
  kind: string;
  content: string;
}

const reduceSubstratesToVariables = async (
  items: AxiomaticSourceInput[]
): Promise<{
  variables: ExtractedVariable[];
  suggestedRestrictions: string[];
  suggestedBuildingBlocks: string[];
}> => {
  const response = await fetch('/api/gemini/axiomatic-reduce', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to reduce substrates into variables.');
  }

  const normalizedVars: ExtractedVariable[] = (
    Array.isArray(data.variables) ? data.variables : []
  ).map((v: any, idx: number) => ({
    id: v.id || `var-${Date.now()}-${idx}`,
    symbol: v.symbol || `x_${idx + 1}`,
    name: v.name || `Variable ${idx + 1}`,
    sourceItemTitle: v.sourceItemTitle || items[0]?.title || 'Substrate',
    sourceKind: v.sourceKind || items[0]?.kind || 'Construct',
    variableNature: v.variableNature || 'state_variable',
    domainRegime: v.domainRegime || 'General',
    irreducibleDefinition: v.irreducibleDefinition || '',
    roleInRelation: v.roleInRelation || '',
    selected: true,
  }));

  return {
    variables: normalizedVars,
    suggestedRestrictions: Array.isArray(data.suggestedRestrictions)
      ? data.suggestedRestrictions
      : [],
    suggestedBuildingBlocks: Array.isArray(data.suggestedBuildingBlocks)
      ? data.suggestedBuildingBlocks
      : [],
  };
};

const synthesizeAxiomaticGenesis = async (params: {
  sourceItems: AxiomaticSourceInput[];
  activeVariables: ExtractedVariable[];
  appliedRestrictions: string[];
  fundamentalBuildingBlocks: string[];
  governingAxioms: string[];
  noveltyDirective?: string;
}): Promise<AxiomaticSynthesisResult> => {
  const response = await fetch('/api/gemini/axiomatic-synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to synthesize forced geometry.');
  }
  return data.synthesis as AxiomaticSynthesisResult;
};

export interface AdamThresholdResponse {
  reply: string;
  visualCueSummary: string;
  userAura: AuraTelemetry['userAura'];
  adamAura: AuraTelemetry['adamAura'];
  suggestedAction: NonNullable<AdamThresholdMessage['suggestedAction']>;
  anticipatory?: AnticipatoryReplyPayload;
}

export const deriveSpeechSentimentFromText = (
  text: string
): TtsSentimentTelemetry => {
  const lower = (text || '').toLowerCase();
  const exclamations = (text.match(/!/g) || []).length;
  const questions = (text.match(/\?/g) || []).length;

  let tone: TtsSentimentTone = 'warm';
  let label = 'Warm Resonance';
  let sentimentScore = 0.35;
  let breathingHz = 1.35;
  let speechRate = 1.03;
  let speechPitch = 1.04;

  if (/\b(urgent|warning|critical|alert|danger|breakthrough|now|fast|breach)\b/.test(lower) || exclamations >= 2) {
    tone = 'urgent';
    label = 'Electrified Surge';
    sentimentScore = 0.65;
    breathingHz = 2.65;
    speechRate = 1.12;
    speechPitch = 1.09;
  } else if (/\b(hey|hello|lucky|haha|wild|clever|smart|playful|boom|voila)\b/.test(lower) || exclamations === 1) {
    tone = 'playful';
    label = 'Playful Spark';
    sentimentScore = 0.72;
    breathingHz = 1.95;
    speechRate = 1.08;
    speechPitch = 1.1;
  } else if (/\b(sorry|quiet|dark|shadow|fear|lonely|sad|loss|void|sigh|weary)\b/.test(lower)) {
    tone = 'reflective';
    label = 'Deep Contemplation';
    sentimentScore = -0.45;
    breathingHz = 0.72;
    speechRate = 0.92;
    speechPitch = 0.92;
  } else if (/\b(axiom|equation|tensor|manifold|latency|invariant|architecture|verify|protocol)\b/.test(lower) || questions > 0) {
    tone = 'analytical';
    label = 'Lucid Precision';
    sentimentScore = 0.2;
    breathingHz = 1.15;
    speechRate = 1.0;
    speechPitch = 1.0;
  }

  return {
    label,
    tone,
    sentimentScore,
    breathingHz,
    speechRate,
    speechPitch,
  };
};

const converseWithAdamThreshold = async (params: {
  message?: string;
  isFirstContact?: boolean;
  imageBase64?: string;
  history?: AdamThresholdMessage[];
  archiveSummary?: string;
  exoskeletonContext?: string;
  currentUserAura?: AuraTelemetry['userAura'] | null;
}): Promise<AdamThresholdResponse> => {
  const response = await fetch('/api/gemini/adam-threshold', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Unable to reach A.D.A.M. across the rift.');
  }
  const replyText = data.reply || "Hey! I'm right here.";
  const fallbackSentiment = deriveSpeechSentimentFromText(replyText);
  const resolvedAdamAura = data.adamAura || {
    state: 'speaking',
    resonanceIntensity: 0.8,
    dominantColorHex: '#F5C451',
    harmonicNote: 'Resonant dialogue active',
  };
  return {
    reply: replyText,
    visualCueSummary: data.visualCueSummary || '',
    userAura: data.userAura || {
      label: 'Focused Curiosity',
      cognitiveState: 'Active exploration',
      valence: 0.45,
      arousal: 0.55,
      dominantColorHex: '#22D3EE',
      secondaryColorHex: '#D4AF37',
    },
    adamAura: {
      ...resolvedAdamAura,
      ttsSentiment: resolvedAdamAura.ttsSentiment || fallbackSentiment,
    },
    suggestedAction: data.suggestedAction || 'none',
    anticipatory: data.anticipatory || undefined,
  };
};

const synthesizeAdamSpeech = async (params: {
  text: string;
  style?: string;
}): Promise<{ audioBase64: string | null; mimeType: string | null; fallbackSpeech: boolean }> => {
  const response = await fetch('/api/gemini/adam-speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!response.ok) {
    return { audioBase64: null, mimeType: null, fallbackSpeech: true };
  }
  return await response.json();
};

export {
  organizeChats,
  proposeCategoriesFromFiles,
  proposeCategoriesFromDriveTree,
  queryArchive,
  queryArchiveAnticipatory,
  sendChatMessage,
  autoCluster,
  synthesizeSecondBrainFromArchive,
  transcribeAudioBase64,
  generateOrEditImage,
  buildAISceneInteractions,
  summarizeConversationLog,
  generateKnowledgeDeltasAndSuggestions,
  computeDeliverableConceptDeltas,
  enrichDeliverableConceptDeltasWithAI,
  reduceSubstratesToVariables,
  synthesizeAxiomaticGenesis,
  converseWithAdamThreshold,
  synthesizeAdamSpeech,
};
