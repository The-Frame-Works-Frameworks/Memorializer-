import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import Markdown from 'react-markdown';
import {
  Plus,
  X,
  ArrowUpRight,
  ChevronRight,
  CheckCircle2,
  Circle,
  Loader2,
  FolderPlus,
  Sprout,
  Compass,
  Upload,
} from 'lucide-react';
import type {
  AnticipatoryReplyPayload,
  Archive,
  BrainEntity,
  EntityStatus,
  ExoskeletonManifestTarget,
  ModelLayerStatus,
  SourceDocument,
  UploadedFile,
  WorkItem,
  ScoutGuideDossier,
} from '../types';
import { organizeChats, queryArchiveAnticipatory } from '../services/geminiService';
import { enrichCrossReferences } from '../services/secondBrainService';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { DocumentFullTextSearchPanel } from './DocumentFullTextSearchPanel';
import {
  parseSearchTokens,
  searchSourceDocuments,
  splitHighlightSegments,
  type DocumentSearchHit,
} from '../services/documentSearchService';
import { LivingRiftPortal } from './LivingRiftPortal';
import { FloatingInputBox } from './FloatingInputBox';
import { NetworkGraph } from './NetworkGraph';
import { ScoutLauncherModal } from './ScoutVinePanel';
import { AgentsView } from './AgentsView';
import { WorkQueueView } from './WorkQueueView';
import { VaultView } from './VaultView';
import { WebAgentPagerView } from './WebAgentPagerView';
import { ConnectorsHubView } from './ConnectorsHubView';
import { AxiomaticSynthesisView } from './AxiomaticSynthesisView';
import { RecursiveTimeline } from './RecursiveTimeline';
import { HopfManifoldConsole } from './HopfManifoldConsole';
import { DashboardView } from './DashboardView';
import { UpgradeNexusView } from './UpgradeNexusView';
import { RiftMemoryLatticeView } from './RiftMemoryLatticeView';
import { ThreeKnowledgeScene } from './ThreeKnowledgeScene';
import { ArchiveGrowthChartWidget } from './ArchiveGrowthChartWidget';
import { ApiKeyScoutPanel } from './ApiKeyScoutPanel';
import { TermuxControlView } from './TermuxControlView';
import { GapOrchestratorView } from './GapOrchestratorView';
import { ExoskeletonNervousSystemView } from './ExoskeletonNervousSystemView';
import { PropagationStudioView } from './PropagationStudioView';
import { NormalizedExportsAndAndroidHub } from './NormalizedExportsAndAndroidHub';
import { AnticipatoryActionStrip } from './AnticipatoryActionStrip';
import { instantiateAllUpgrades } from '../services/upgradeNexusEngine';
import { extractFilesFromLocalList } from '../services/intakeExtractionService';
import { buildScoutA2uiMessages } from '../services/a2uiEngine';
import {
  buildDeterministicAnticipatoryFallback,
  morphTaskCardIslandToSkill,
  recordEtherObservation,
} from '../services/exoskeletonService';
import {
  applyModernTaskCompletionToArchive,
  executeModernTaskCompletion,
} from '../services/karmaAgentService';

export type DynamicManifestId =
  | 'exoskeleton'
  | 'propagation'
  | 'export-normalizer'
  | 'input'
  | 'documents'
  | 'agents'
  | 'gap-orchestrator'
  | 'api-scout'
  | 'termux'
  | 'work-queue'
  | 'graph'
  | 'scout'
  | 'vault'
  | 'web-agent'
  | 'connectors'
  | 'axiomatic'
  | 'timeline'
  | 'manifold'
  | 'dashboard'
  | 'growth'
  | 'upgrades'
  | 'lattice'
  | '3d';

interface ManifestAnswerItem {
  id: string;
  query: string;
  answer: string;
  matchedEntities: BrainEntity[];
  matchedDocs: SourceDocument[];
  anticipatory?: AnticipatoryReplyPayload;
  createdAt: string;
}

interface DynamicWorkspaceViewProps {
  archive: Archive;
  userId?: string | null;
  modelStatus: ModelLayerStatus | null;
  onRefreshModelStatus: () => void;
  onUpdateArchive: (next: Archive) => void;
  onInspectEntity: (entity: BrainEntity) => void;
  onOpenFullDoc: (
    fileName?: string,
    initialTab?: 'raw' | 'markdown' | 'summary' | 'deliverables',
    searchTerm?: string
  ) => void;
  onOpenFullIngest?: () => void;
  onOpenPlainJsonApi?: () => void;
  onOpenRiftThreshold?: () => void;
  onOpenMultimodalStudio?: () => void;
  onOpenChat?: () => void;
  onNavigateClassicView?: (
    view: '3d' | 'graph' | 'lattice' | 'work-queue' | 'agents' | 'vault'
  ) => void;
  requestedManifestSignal?: { id: DynamicManifestId; nonce: number } | null;
  belowFoldToolbar?: React.ReactNode;
}

type FeedTab = 'projects' | 'tasks' | 'documents' | 'archive';

type FeedEntry =
  | { kind: 'entity'; id: string; entity: BrainEntity; sortWeight: number }
  | { kind: 'task'; id: string; workItem: WorkItem; sortWeight: number }
  | { kind: 'document'; id: string; doc: SourceDocument; searchHit?: DocumentSearchHit; sortWeight: number }
  | { kind: 'vine'; id: string; dossier: ScoutGuideDossier; sortWeight: number };

const INTERNAL_SCAFFOLD_ENTITY_IDS = new Set(['ent-tower-ultimate-prime']);
const INTERNAL_SCAFFOLD_WORK_IDS = new Set([
  'work-squid-wake-index',
  'work-tower-ultimate-prime',
]);

const MANIFEST_META: Record<
  DynamicManifestId,
  { label: string; subtitle: string }
> = {
  exoskeleton: {
    label: 'ADHD Exoskeleton Nervous System',
    subtitle: 'E.T.H.E.R. -> GOD -> SPINDLE -> SPOOLS, Task Card Islands -> Skills, Latent Buffer & 24/7 Virtual Screens',
  },
  propagation: {
    label: '4D Propagation & Assimilation Studio',
    subtitle: '4D Body (Ingest -> Discombobulate -> Absorb -> Synthesize -> Assimilate) · Main Code Sealed · Adam Retroactive Veto',
  },
  'export-normalizer': {
    label: 'Unified Export Normalizer & Android Agent Bridge',
    subtitle: 'Normalize ChatGPT, Gemini & AI Studio JSON into one searchable schema + dispatch agents across Android & external apps',
  },
  input: {
    label: 'Input & Import',
    subtitle: 'Drop files, paste notes, or merge external chats into Projects',
  },
  documents: {
    label: 'Documents',
    subtitle: 'Raw files, AI summaries, deliverables & reference docs',
  },
  agents: {
    label: 'Thinking Agents',
    subtitle: 'Autonomous roster, harness runs & approvals',
  },
  'gap-orchestrator': {
    label: 'Autonomous Gap-Fill Swarm',
    subtitle: 'Priority gap scanner, parallel agent dispatch, reroute cycles, deliberation & emergent deliverable',
  },
  'api-scout': {
    label: 'API & Key Scout',
    subtitle: 'Auto-find free APIs, test endpoints & AES-256-GCM seal keys',
  },
  termux: {
    label: 'Termux Processes & Termux:API',
    subtitle: 'Live Android telemetry charts, PID inspector & bidirectional Termux:API controls',
  },
  'work-queue': {
    label: 'Work Queue',
    subtitle: 'Prioritized actionable tasks & assignments',
  },
  graph: {
    label: 'Living Tree',
    subtitle: 'D3 force-directed projects, branches, leaves & Scout vines',
  },
  scout: {
    label: 'Scout Pathfinder',
    subtitle: 'Step-by-step UI walkthroughs synthesized from docs & Reddit',
  },
  vault: {
    label: 'Vault',
    subtitle: 'Scoped agent credentials, rules & critical gate',
  },
  'web-agent': {
    label: 'Web Agent & Pager',
    subtitle: 'Chromium dialogue injector & phone daemon',
  },
  connectors: {
    label: 'Connectors',
    subtitle: 'GitHub, Drive, Notion, Calendar & Sheets integrations',
  },
  axiomatic: {
    label: 'Synthesis Lab',
    subtitle: 'Axiomatic variable reduction & structural fusion',
  },
  timeline: {
    label: 'Timeline',
    subtitle: 'Version history across projects',
  },
  manifold: {
    label: 'Manifold & Stream',
    subtitle: 'Resonance & live stream ingestion',
  },
  dashboard: {
    label: 'Entities Matrix',
    subtitle: 'Structured overview of all archive entities',
  },
  upgrades: {
    label: 'Upgrade Nexus (20 Live Modules)',
    subtitle:
      'Synergy heatmap, lean canvas, dream cycle, monetization oracle, filter & PWA',
  },
  lattice: {
    label: 'Rift Memory Lattice',
    subtitle: '8-region memory schematic mapped to live Brain records',
  },
  '3d': {
    label: 'Holographic 3D Organism',
    subtitle: 'Interactive Three.js spatial constellation of entities & links',
  },
  growth: {
    label: 'Archive Growth & Document Density',
    subtitle: 'Recharts analytics of entity count and document density over time',
  },
};

export const DynamicWorkspaceView: React.FC<DynamicWorkspaceViewProps> = ({
  archive,
  userId,
  modelStatus,
  onRefreshModelStatus,
  onUpdateArchive,
  onInspectEntity,
  onOpenFullDoc,
  onOpenFullIngest,
  onOpenPlainJsonApi,
  onOpenRiftThreshold,
  onOpenMultimodalStudio,
  onOpenChat,
  onNavigateClassicView,
  requestedManifestSignal,
  belowFoldToolbar,
}) => {
  const {
    isThinking,
    setIntakeStatus,
    recordSystemEvent,
    ensureAudioUnlocked,
    sendThresholdTurn,
    dispatchA2uiMessages,
    manifestA2uiFromPrompt,
    isGeneratingA2ui,
    setCorpusSynthesisState,
  } = useAdamRiftSession();

  // Dynamic panels ONLY exist when summoned
  const [manifests, setManifests] = useState<DynamicManifestId[]>([]);
  const [answers, setAnswers] = useState<ManifestAnswerItem[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [busyParallelAnswer, setBusyParallelAnswer] = useState(false);

  // Inline Quick Input panel state
  const [pasteText, setPasteText] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');
  const [isIngestingInput, setIsIngestingInput] = useState(false);
  const [inputFeedback, setInputFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline New Project quick creator
  const [showNewProjectForm, setShowNewProjectForm] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjSummary, setNewProjSummary] = useState('');
  const [newProjStep, setNewProjStep] = useState('');

  // Inline Add Step per Project card
  const [addingStepEntityId, setAddingStepEntityId] = useState<string | null>(null);
  const [stepDraft, setStepDraft] = useState('');

  // Clean Home Feed Filter: defaults strictly to real user 'projects'
  const [feedTab, setFeedTab] = useState<FeedTab>('projects');
  const [feedSearch, setFeedSearch] = useState('');
  const debouncedFeedSearch = useDebouncedValue(feedSearch, 220);
  const [visibleCount, setVisibleCount] = useState(14);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const manifestModule = useCallback((id: DynamicManifestId) => {
    setManifests((prev) => [id, ...prev.filter((m) => m !== id)]);
  }, []);

  const dismissModule = useCallback((id: DynamicManifestId) => {
    setManifests((prev) => prev.filter((m) => m !== id));
  }, []);

  useEffect(() => {
    if (requestedManifestSignal) {
      manifestModule(requestedManifestSignal.id);
    }
  }, [requestedManifestSignal, manifestModule]);

  // Separate real user projects from internal reference scaffolding
  const isInternalReferenceEntity = useCallback((ent: BrainEntity) => {
    return Boolean(ent.readOnly) || INTERNAL_SCAFFOLD_ENTITY_IDS.has(ent.id);
  }, []);

  const readOnlyEntityIds = useMemo(() => {
    const s = new Set<string>(INTERNAL_SCAFFOLD_ENTITY_IDS);
    (archive.entities || []).forEach((e) => {
      if (e.readOnly) s.add(e.id);
    });
    return s;
  }, [archive.entities]);

  const userProjects = useMemo(
    () => (archive.entities || []).filter((e) => !isInternalReferenceEntity(e)),
    [archive.entities, isInternalReferenceEntity]
  );

  const userWorkItems = useMemo(
    () =>
      (archive.workItems || []).filter(
        (wi) =>
          !INTERNAL_SCAFFOLD_WORK_IDS.has(wi.id) &&
          !readOnlyEntityIds.has(wi.entityId)
      ),
    [archive.workItems, readOnlyEntityIds]
  );

  const userDocuments = useMemo(
    () =>
      (archive.sourceDocuments || []).filter(
        (d) =>
          !d.id.startsWith('doc-squid-') &&
          !d.name.startsWith('SQUID/') &&
          !/^[123]_(spatial_query|squid_)/.test(d.name)
      ),
    [archive.sourceDocuments]
  );

  // Create real Project cleanly
  const handleCreateProject = useCallback(
    (params: { title: string; summary: string; firstStep?: string }) => {
      const today = new Date().toISOString().slice(0, 10);
      const cleanTitle = params.title.trim() || 'Untitled Project';
      const cleanSummary =
        params.summary.trim() || `Working project: ${cleanTitle}`;
      const entId = `proj-${Date.now()}`;

      const components = params.firstStep?.trim()
        ? [
            {
              id: `comp-${Date.now()}`,
              name: params.firstStep.trim(),
              description: 'Initial working milestone',
              status: 'in progress' as EntityStatus,
              firstSeen: today,
            },
          ]
        : [];

      const newEntity: BrainEntity = {
        id: entId,
        name: cleanTitle,
        type: 'Product',
        summary: cleanSummary,
        status: 'in progress',
        firstSeen: today,
        lastSeen: today,
        sourceFiles: [],
        sourceSnippetIds: [],
        completionPct: components.length > 0 ? 15 : 0,
        components,
        invariants: [],
        versions: [
          {
            version: 'v1.0',
            date: today,
            summary: 'Project initialized',
            changes: [cleanSummary],
          },
        ],
      };

      const newWorkItem: WorkItem | null = params.firstStep?.trim()
        ? {
            id: `work-${entId}`,
            entityId: entId,
            entityName: cleanTitle,
            title: params.firstStep.trim(),
            nextAction: params.firstStep.trim(),
            suggestedAgent: 'A.D.A.M. — Sovereign Meta-Orchestrator',
            status: 'Ready',
            taskState: 'PENDING',
            priority: 90,
            moneyScore: 85,
            recency: 100,
            blocked: false,
            completionPct: 10,
            marketFit: 0.85,
            readiness: 0.85,
            effort: 3,
            leverage: 0.85,
            updatedAt: new Date().toISOString(),
          }
        : null;

      const nextArchive = enrichCrossReferences({
        ...archive,
        entities: [newEntity, ...(archive.entities || [])],
        workItems: newWorkItem
          ? [newWorkItem, ...(archive.workItems || [])]
          : archive.workItems || [],
      });

      onUpdateArchive(nextArchive);
      recordSystemEvent('task', `Created project "${cleanTitle}"`);
      setFeedTab('projects');
    },
    [archive, onUpdateArchive, recordSystemEvent]
  );

  // Project status / progress quick updates directly on cards
  const handleAdvanceProjectProgress = useCallback(
    (entity: BrainEntity) => {
      const currentPct = entity.completionPct ?? (entity.status === 'done' ? 100 : 25);
      const nextPct = currentPct >= 100 ? 0 : Math.min(100, currentPct + 25);
      const nextStatus: EntityStatus =
        nextPct >= 100 ? 'done' : nextPct === 0 ? 'idea' : 'in progress';

      const updated = (archive.entities || []).map((e) =>
        e.id === entity.id
          ? {
              ...e,
              completionPct: nextPct,
              status: nextStatus,
              lastSeen: new Date().toISOString().slice(0, 10),
            }
          : e
      );

      onUpdateArchive(
        enrichCrossReferences({
          ...archive,
          entities: updated,
        })
      );
    },
    [archive, onUpdateArchive]
  );

  const handleCycleProjectStatus = useCallback(
    (entity: BrainEntity) => {
      const order: EntityStatus[] = ['idea', 'in progress', 'paused', 'done'];
      const idx = order.indexOf(entity.status);
      const nextStatus = order[(idx + 1) % order.length];
      const nextPct =
        nextStatus === 'done'
          ? 100
          : nextStatus === 'idea'
          ? 0
          : Math.max(20, Math.min(85, entity.completionPct ?? 35));

      const updated = (archive.entities || []).map((e) =>
        e.id === entity.id
          ? {
              ...e,
              status: nextStatus,
              completionPct: nextPct,
              lastSeen: new Date().toISOString().slice(0, 10),
            }
          : e
      );

      onUpdateArchive(
        enrichCrossReferences({
          ...archive,
          entities: updated,
        })
      );
    },
    [archive, onUpdateArchive]
  );

  const handleAddStepToProject = useCallback(
    (entity: BrainEntity, stepTitle: string) => {
      const clean = stepTitle.trim();
      if (!clean) return;
      const today = new Date().toISOString().slice(0, 10);
      const compId = `comp-${Date.now()}`;

      const updatedEntities = (archive.entities || []).map((e) =>
        e.id === entity.id
          ? {
              ...e,
              status: e.status === 'idea' ? ('in progress' as EntityStatus) : e.status,
              lastSeen: today,
              components: [
                ...(e.components || []),
                {
                  id: compId,
                  name: clean,
                  description: `Actionable step for ${entity.name}`,
                  status: 'in progress' as EntityStatus,
                  firstSeen: today,
                },
              ],
            }
          : e
      );

      const newTask: WorkItem = {
        id: `work-${Date.now()}`,
        entityId: entity.id,
        entityName: entity.name,
        title: clean,
        nextAction: clean,
        suggestedAgent: 'A.D.A.M. — Sovereign Meta-Orchestrator',
        status: 'Ready',
        taskState: 'PENDING',
        priority: 90,
        moneyScore: 84,
        recency: 100,
        blocked: false,
        completionPct: 0,
        marketFit: 0.85,
        readiness: 0.85,
        effort: 2,
        leverage: 0.85,
        updatedAt: new Date().toISOString(),
      };

      onUpdateArchive(
        enrichCrossReferences({
          ...archive,
          entities: updatedEntities,
          workItems: [newTask, ...(archive.workItems || [])],
        })
      );
      setStepDraft('');
      setAddingStepEntityId(null);
    },
    [archive, onUpdateArchive]
  );

  const handleToggleTaskDone = useCallback(
    (wi: WorkItem) => {
      const isDone = wi.status === 'Done';
      const updatedWork = (archive.workItems || []).map((item) =>
        item.id === wi.id
          ? {
              ...item,
              status: (isDone ? 'Ready' : 'Done') as WorkItem['status'],
              taskState: (isDone ? 'PENDING' : 'DONE') as WorkItem['taskState'],
              completionPct: isDone ? 25 : 100,
              updatedAt: new Date().toISOString(),
            }
          : item
      );
      onUpdateArchive({
        ...archive,
        workItems: updatedWork,
      });
    },
    [archive, onUpdateArchive]
  );

  // Hybrid command & AI ask dispatcher (callable from FloatingInputBox too!)
  const handleAskOrManifest = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q || isAsking) return;
      const lower = q.toLowerCase();

      if (
        /\b(instantiate|activate|enable)\s+all\s+upgrades\b/.test(lower)
      ) {
        const res = instantiateAllUpgrades(archive);
        onUpdateArchive(res.archive);
        manifestModule('upgrades');
        setAnswers((prev) => [
          {
            id: `ans-upgrades-${Date.now()}`,
            query: q,
            answer: `### All 20 Upgrade Nexus Modules Instantiated\n${res.reportLines
              .map((l) => `- ${l}`)
              .join('\n')}`,
            matchedEntities: [],
            matchedDocs: [],
            createdAt: new Date().toISOString(),
          },
          ...prev.slice(0, 5),
        ]);
        return;
      }

      const matchedTools: DynamicManifestId[] = [];
      if (/\b(exoskeleton|adhd|hud|excursion|spindle|spools?|ether|god|latent|archivist|digital\s*twin|virtual\s*screen|provenance|vibration)\b/.test(lower)) {
        matchedTools.push('exoskeleton');
      }
      if (/\b(propagat|deliverables?\s*index|discombobulat|assimilat|absorb|4d|genesis|actualiz|herring|veto)\b/.test(lower)) {
        matchedTools.push('propagation');
      }
      if (/\b(normaliz|export|chatgpt|gemini|ai\s*studio|takeout|unified\s*schema|cross.?app|other\s*apps?|intent)\b/.test(lower)) {
        matchedTools.push('export-normalizer');
      }
      if (/\b(doc|docs|document|documents|summary|summaries|deliverable)\b/.test(lower)) {
        matchedTools.push('documents');
      }
      if (/\b(input|upload|ingest|paste|import|add note|drop)\b/.test(lower)) {
        matchedTools.push('input');
      }
      if (/\b(agent|agents|roster|harness|bot)\b/.test(lower)) {
        matchedTools.push('agents');
      }
      if (/\b(gap|gap fill|gap-fill|orchestrate|swarm|deliverable)\b/.test(lower)) {
        matchedTools.push('gap-orchestrator');
      }
      if (/\b(queue|work item|todo|task list)\b/.test(lower)) {
        matchedTools.push('work-queue');
      }
      if (/\b(tree|graph|d3|canopy|vine|network|map)\b/.test(lower)) {
        matchedTools.push('graph');
      }
      if (/\b(scout|walkthrough|button|reddit|help doc)\b/.test(lower)) {
        matchedTools.push('scout');
      }
      if (/\b(api|apis|keymaster|free api|endpoint|endpoints|token|env)\b/.test(lower)) {
        matchedTools.push('api-scout');
      }
      if (/\b(termux|trimax|turmex|android|phone|battery|process|processes|ps|top)\b/.test(lower)) {
        matchedTools.push('termux');
      }
      if (/\b(vault|secret|api key|credential|password)\b/.test(lower)) {
        matchedTools.push('vault');
      }
      if (/\b(web agent|extension|chromium|pager|phone)\b/.test(lower)) {
        matchedTools.push('web-agent');
      }
      if (/\b(connector|github|drive|notion|calendar|sheets)\b/.test(lower)) {
        matchedTools.push('connectors');
      }
      if (/\b(synth|synthesis|axiomatic|tesseract)\b/.test(lower)) {
        matchedTools.push('axiomatic');
      }
      if (/\b(timeline|history)\b/.test(lower)) {
        matchedTools.push('timeline');
      }
      if (
        /\b(upgrade|upgrades|nexus|synergy|heatmap|canvas|white paper|whitepaper|dream cycle|pwa|oracle|playbook|playbooks)\b/.test(
          lower
        )
      ) {
        matchedTools.push('upgrades');
      }
      if (/\b(lattice|aether|spindle|kmnaps)\b/.test(lower)) {
        matchedTools.push('lattice');
      }
      if (/\b(manifold|antarclyn|anvil|z42|z_42|korselt|spallation|orientation capsule|jerk-needle|96-wheel)\b/.test(lower)) {
        matchedTools.push('manifold');
      }
      if (/\b(3d|hologram|holographic|spatial)\b/.test(lower)) {
        matchedTools.push('3d');
      }
      if (/\b(growth|chart|density|analytics|metrics|recharts)\b/.test(lower)) {
        matchedTools.push('growth');
      }
      if (/^(a2ui|surface|render ui)\b/i.test(lower)) {
        await manifestA2uiFromPrompt(q.replace(/^(a2ui|surface|render ui)\s*:?\s*/i, '') || q);
        return;
      }
      if (/\b(chat|chatbox|chat box)\b/.test(lower) && onOpenChat) {
        onOpenChat();
        return;
      }
      if (/\b(rift|voice|camera|aura)\b/.test(lower) && onOpenRiftThreshold) {
        onOpenRiftThreshold();
        return;
      }
      if (lower === 'clear' || lower === 'close all' || lower === 'reset canvas') {
        setManifests([]);
        setAnswers([]);
        return;
      }

      const wordCount = q.split(/\s+/).length;
      if (matchedTools.length > 0 && wordCount <= 3 && !q.endsWith('?')) {
        matchedTools.forEach((id) => manifestModule(id));
        return;
      }

      matchedTools.forEach((id) => manifestModule(id));
      setIsAsking(true);
      try {
        const res = await queryArchiveAnticipatory(archive, q);
        const qLower = lower;
        const matchedEntities = userProjects
          .filter(
            (ent) =>
              ent.name.toLowerCase().includes(qLower) ||
              qLower.includes(ent.name.toLowerCase()) ||
              ent.summary.toLowerCase().includes(qLower)
          )
          .slice(0, 4);
        const matchedDocs = (archive.sourceDocuments || [])
          .filter(
            (d) =>
              d.name.toLowerCase().includes(qLower) ||
              d.content.toLowerCase().includes(qLower)
          )
          .slice(0, 4);

        const nextObserved = recordEtherObservation(archive, {
          source: 'ask',
          title: q.slice(0, 56),
          summary: `Ask Q: ${q} | Reply: ${res.reply.slice(0, 260)}`,
          manifestId: matchedTools[0] || 'exoskeleton',
          createTaskCardIsland: Boolean(res.anticipatory?.handoffSuggestion?.defaultArmed),
        });
        onUpdateArchive(nextObserved);

        setAnswers((prev) => [
          {
            id: `ans-${Date.now()}`,
            query: q,
            answer: res.reply,
            matchedEntities,
            matchedDocs,
            anticipatory: res.anticipatory,
            createdAt: new Date().toISOString(),
          },
          ...prev.slice(0, 5),
        ]);
      } catch (err: any) {
        setAnswers((prev) => [
          {
            id: `ans-err-${Date.now()}`,
            query: q,
            answer: `Unable to query Brain: ${err?.message || 'Error'}`,
            matchedEntities: [],
            matchedDocs: [],
            anticipatory: buildDeterministicAnticipatoryFallback(archive, q),
            createdAt: new Date().toISOString(),
          },
          ...prev.slice(0, 5),
        ]);
      } finally {
        setIsAsking(false);
      }
    },
    [archive, isAsking, manifestModule, manifestA2uiFromPrompt, onOpenChat, onOpenRiftThreshold, onUpdateArchive, userProjects]
  );

  // Save Note / Quick Input
  const handleQuickNoteSave = useCallback(
    async (params: { title: string; text: string }) => {
      const clean = params.text.trim();
      if (!clean) return;
      const docName =
        params.title.trim() ||
        clean
          .split('\n')[0]
          .replace(/^[#*\-\s]+/, '')
          .slice(0, 48) ||
        `Note ${new Date().toLocaleTimeString()}`;

      const newDoc: SourceDocument = {
        id: `doc-${Date.now()}`,
        name: docName,
        content: clean,
        ingestedAt: new Date().toISOString(),
        origin: 'paste',
      };
      const newEntity: BrainEntity = {
        id: `ent-${Date.now()}`,
        name: docName,
        type: 'Plan',
        summary: clean.slice(0, 420),
        status: 'in progress',
        firstSeen: new Date().toISOString().slice(0, 10),
        lastSeen: new Date().toISOString().slice(0, 10),
        sourceFiles: [docName],
        sourceSnippetIds: [],
        completionPct: 10,
        components: [],
        invariants: [],
        versions: [
          {
            version: 'v1.0',
            date: new Date().toISOString().slice(0, 10),
            summary: 'Captured via Input',
            changes: [clean.slice(0, 200)],
            sourceFile: docName,
          },
        ],
      };

      const next = enrichCrossReferences({
        ...archive,
        sourceDocuments: [newDoc, ...(archive.sourceDocuments || [])],
        entities: [newEntity, ...(archive.entities || [])],
      });
      onUpdateArchive(next);
      setIntakeStatus({
        state: 'ready',
        message: `Saved "${docName}"`,
        lastUploadedNames: [docName],
        lastUploadedAt: new Date().toISOString(),
      });
      recordSystemEvent('upload', `Saved note/document "${docName}"`);
    },
    [archive, onUpdateArchive, recordSystemEvent, setIntakeStatus]
  );

  const handleQuickTextIngest = async () => {
    const clean = pasteText.trim();
    if (!clean || isIngestingInput) return;
    setIsIngestingInput(true);
    setInputFeedback(null);
    try {
      await handleQuickNoteSave({ title: pasteTitle, text: clean });
      setPasteText('');
      setPasteTitle('');
      setInputFeedback('Saved as Project & Document.');
    } finally {
      setIsIngestingInput(false);
    }
  };

  const handleDirectFileUpload = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      setIsIngestingInput(true);
      setInputFeedback(null);
      setIntakeStatus({
        state: 'reading',
        message: `Reading ${fileList.length} local file(s)...`,
        lastUploadedNames: [],
      });
      try {
        const uploaded = await extractFilesFromLocalList(
          Array.from(fileList).slice(0, 12),
          (msg) => setIntakeStatus((prev) => ({ ...prev, state: 'reading', message: msg }))
        );
        if (uploaded.length === 0) {
          setInputFeedback('No supported files selected.');
          setIntakeStatus({ state: 'idle', message: 'No supported files', lastUploadedNames: [] });
          return;
        }
        const names = uploaded.map((u) => u.name);
        setIntakeStatus({
          state: 'organizing',
          message: `Organizing ${uploaded.length} file(s)...`,
          lastUploadedNames: names,
        });
        setCorpusSynthesisState({
          active: true,
          phase: 'ingesting',
          progressPct: 18,
          statusText: `Feeding ${uploaded.length} file(s) into mechanical-digital loom...`,
          fileNames: names,
          taskLabels: ['Extracting tasks', 'Resolving invariants', 'Growing tree limbs'],
          branchLabels: names.slice(0, 8),
          filesProcessed: 1,
          totalFiles: uploaded.length,
          entitiesDiscovered: 1,
          tasksDiscovered: 1,
          branchesGrown: 1,
          startedAt: Date.now(),
        });
        manifestModule('graph');

        const updated = await organizeChats(uploaded, archive, []);
        onUpdateArchive(updated);
        setCorpusSynthesisState({
          active: true,
          phase: 'transmuting',
          progressPct: 94,
          statusText: `Butterflies transporting ${updated.workItems?.length || 4} task items onto Living Tree branches...`,
          fileNames: names,
          taskLabels: (updated.workItems || []).map((w) => w.title).slice(0, 16),
          branchLabels: (updated.entities || []).map((e) => e.name).slice(0, 16),
          filesProcessed: uploaded.length,
          totalFiles: uploaded.length,
          entitiesDiscovered: updated.entities?.length || 1,
          tasksDiscovered: updated.workItems?.length || 0,
          branchesGrown: Math.min(18, updated.entities?.length || 3),
        });
        window.setTimeout(() => {
          setCorpusSynthesisState((prev) =>
            prev.phase === 'transmuting'
              ? {
                  ...prev,
                  phase: 'complete',
                  progressPct: 100,
                  statusText: `Wove ${uploaded.length} file(s) into ${updated.entities?.length || 0} Living Tree limbs.`,
                  completedAt: Date.now(),
                }
              : prev
          );
        }, 4000);

        setIntakeStatus({
          state: 'ready',
          message: `Ingested ${uploaded.length} file(s)`,
          lastUploadedNames: names,
          lastUploadedAt: new Date().toISOString(),
        });
        recordSystemEvent('upload', `Uploaded ${uploaded.length} file(s): ${names.slice(0, 3).join(', ')}`);
        setInputFeedback(`Imported ${uploaded.length} file(s) into Living Tree & Projects.`);
      } catch (err: any) {
        setCorpusSynthesisState((prev) => ({
          ...prev,
          active: true,
          phase: 'error',
          statusText: err?.message || 'File organization failed.',
          errorMessage: err?.message || 'File organization failed.',
        }));
        setIntakeStatus({
          state: 'error',
          message: err?.message || 'File organization failed.',
          lastUploadedNames: [],
        });
        setInputFeedback(err?.message || 'File organization failed.');
      } finally {
        setIsIngestingInput(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [archive, onUpdateArchive, recordSystemEvent, setIntakeStatus, setCorpusSynthesisState]
  );

  const debouncedFeedTokens = useMemo(
    () => parseSearchTokens(debouncedFeedSearch),
    [debouncedFeedSearch]
  );

  // Home Infinite-Scroll Feed (Real Projects by default; Archive tab holds everything)
  const unifiedFeed = useMemo<FeedEntry[]>(() => {
    const items: FeedEntry[] = [];
    const q = debouncedFeedSearch.trim().toLowerCase();

    if (feedTab === 'projects' || feedTab === 'archive') {
      const sourceEntities =
        feedTab === 'archive' ? archive.entities || [] : userProjects;
      sourceEntities.forEach((entity, idx) => {
        if (
          q &&
          !entity.name.toLowerCase().includes(q) &&
          !entity.summary.toLowerCase().includes(q) &&
          !entity.type.toLowerCase().includes(q)
        ) {
          return;
        }
        items.push({
          kind: 'entity',
          id: `e-${entity.id}`,
          entity,
          sortWeight: 1000 - idx,
        });
      });
    }

    if (feedTab === 'tasks' || feedTab === 'archive') {
      const sourceTasks =
        feedTab === 'archive' ? archive.workItems || [] : userWorkItems;
      sourceTasks.forEach((workItem) => {
        if (
          q &&
          !workItem.title.toLowerCase().includes(q) &&
          !(workItem.nextAction || '').toLowerCase().includes(q) &&
          !(workItem.entityName || '').toLowerCase().includes(q)
        ) {
          return;
        }
        items.push({
          kind: 'task',
          id: `t-${workItem.id}`,
          workItem,
          sortWeight: 950 + (workItem.priority || 0) * 0.1,
        });
      });
    }

    if (feedTab === 'documents' || feedTab === 'archive') {
      const sourceDocs =
        feedTab === 'archive' ? archive.sourceDocuments || [] : userDocuments;
      const docHits = searchSourceDocuments(sourceDocs, debouncedFeedSearch, {
        maxExcerptsPerDoc: 2,
      });
      docHits.forEach((hit, idx) => {
        items.push({
          kind: 'document',
          id: `d-${hit.doc.id}`,
          doc: hit.doc,
          searchHit: q ? hit : undefined,
          sortWeight: q ? 920 + Math.min(80, hit.score) : 920 - idx,
        });
      });
    }

    if (feedTab === 'archive') {
      (archive.scoutGuides || []).forEach((dossier, idx) => {
        if (
          q &&
          !dossier.targetProduct.toLowerCase().includes(q) &&
          !dossier.targetGoal.toLowerCase().includes(q)
        ) {
          return;
        }
        items.push({
          kind: 'vine',
          id: `v-${dossier.id}`,
          dossier,
          sortWeight: 980 - idx,
        });
      });
    }

    return items.sort((a, b) => b.sortWeight - a.sortWeight);
  }, [
    archive.entities,
    archive.workItems,
    archive.sourceDocuments,
    archive.scoutGuides,
    userProjects,
    userWorkItems,
    userDocuments,
    feedTab,
    debouncedFeedSearch,
  ]);

  useEffect(() => {
    setVisibleCount(14);
  }, [feedTab, debouncedFeedSearch]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || visibleCount >= unifiedFeed.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(unifiedFeed.length, prev + 14));
        }
      },
      { rootMargin: '220px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [visibleCount, unifiedFeed.length]);

  const visibleFeed = unifiedFeed.slice(0, visibleCount);

  const hasActiveStageContent = manifests.length > 0 || answers.length > 0;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-28">
      {/* 1. CLEAN OPENING SCREEN: ONLY LIVING RIFT + START PROCEDURE + SCAN/UPLOAD */}
      <div
        className={
          hasActiveStageContent
            ? 'pt-2 pb-4'
            : 'min-h-[calc(100vh-5.5rem)] flex flex-col items-center justify-start pt-4 pb-24'
        }
      >
        <div className="w-full flex flex-col items-center">
          <LivingRiftPortal
            archive={archive}
            onUpdateArchive={onUpdateArchive}
            onSummonManifest={(id) => manifestModule(id)}
            onOpenDriveIngest={onOpenFullIngest}
            onLaunchScoutGoal={() => manifestModule('scout')}
            onCreateProject={({ title, summary }) =>
              handleCreateProject({ title, summary })
            }
            onOpenChat={() => onOpenChat?.()}
          />
        </div>

        {!hasActiveStageContent && (
          <div className="mt-8 pt-2 text-[11px] font-mono text-slate-500 tracking-wide">
            Scroll down for Projects, Tasks, Chat Logs &amp; Tools ↓
          </div>
        )}
      </div>

      {/* 2. DYNAMICALLY MANIFESTED ANSWERS (Only appear when queried) */}
      {answers.map((ans) => (
        <section
          key={ans.id}
          className="bg-charcoal border border-amber-400/35 rounded-lg p-4 space-y-3 animate-fade-in"
        >
          <div className="flex items-start justify-between gap-3 pb-2 border-b border-white/10">
            <div>
              <div className="text-[11px] font-mono text-amber-300 uppercase tracking-wider">
                Answer
              </div>
              <h3 className="text-base font-semibold text-parchment">
                {ans.query}
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                setAnswers((prev) => prev.filter((a) => a.id !== ans.id))
              }
              aria-label="Dismiss answer"
              className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="prose prose-invert prose-sm max-w-none text-slate-200">
            <Markdown>{ans.answer}</Markdown>
          </div>
          {ans.anticipatory && (
            <AnticipatoryActionStrip
              anticipatory={ans.anticipatory}
              busyParallel={busyParallelAnswer}
              onJumpManifest={(manifestId: ExoskeletonManifestTarget, opts) => {
                if (opts?.docName) {
                  onOpenFullDoc(opts.docName, 'raw');
                  return;
                }
                if (opts?.entityId) {
                  const found = (archive.entities || []).find(
                    (e) => e.id === opts.entityId
                  );
                  if (found) {
                    onInspectEntity(found);
                    return;
                  }
                }
                if (manifestId !== 'feed') {
                  manifestModule(manifestId as DynamicManifestId);
                }
              }}
              onSelectOption={(opt) => {
                handleAskOrManifest(opt.actionPrompt);
              }}
              onRunParallelHandoff={async (taskTitle) => {
                if (busyParallelAnswer) return;
                setBusyParallelAnswer(true);
                try {
                  const targetWork: WorkItem = (archive.workItems || []).find(
                    (w) =>
                      w.status !== 'Done' &&
                      w.title.toLowerCase().includes(taskTitle.toLowerCase().slice(0, 14))
                  ) || {
                    id: `work-ask-${Date.now()}`,
                    entityId: archive.entities?.[0]?.id || 'exo-ask',
                    entityName: archive.entities?.[0]?.name || 'Exoskeleton',
                    title: taskTitle,
                    nextAction: taskTitle,
                    suggestedAgent: 'A.D.A.M. — Sovereign Meta-Orchestrator',
                    status: 'Ready',
                    taskState: 'PENDING',
                    priority: 95,
                    moneyScore: 90,
                    recency: 100,
                    blocked: false,
                    completionPct: 10,
                    marketFit: 0.9,
                    readiness: 0.9,
                    effort: 2,
                    leverage: 0.9,
                    updatedAt: new Date().toISOString(),
                  };
                  const baseArch = archive.workItems?.some((w) => w.id === targetWork.id)
                    ? archive
                    : { ...archive, workItems: [targetWork, ...(archive.workItems || [])] };
                  const proof = await executeModernTaskCompletion({
                    workItem: targetWork,
                    entity:
                      (baseArch.entities || []).find((e) => e.id === targetWork.entityId) || null,
                    archive: baseArch,
                    preferPaidTier: true,
                    enableBestOf3TieBreaker: true,
                    runId: `exo-ask-${Date.now().toString(36)}`,
                  });
                  let updated = applyModernTaskCompletionToArchive(
                    baseArch,
                    targetWork.id,
                    proof,
                    targetWork.suggestedAgent
                  );
                  const activeIsland = (updated.taskCards || []).find(
                    (c) => c.islandStatus === 'active'
                  );
                  if (activeIsland) {
                    updated = morphTaskCardIslandToSkill(updated, activeIsland.cardId, [
                      `Ask Parallel Proof: ${proof.confidenceScore}%`,
                    ]).archive;
                  }
                  onUpdateArchive(updated);
                  recordSystemEvent(
                    'agent',
                    `Parallel worker finished "${taskTitle}" (${proof.confidenceScore}%) & morphed Task Card Island into a Skill.`
                  );
                } finally {
                  setBusyParallelAnswer(false);
                }
              }}
            />
          )}
          {(ans.matchedEntities.length > 0 || ans.matchedDocs.length > 0) && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
              {ans.matchedEntities.map((ent) => (
                <button
                  key={ent.id}
                  type="button"
                  onClick={() => onInspectEntity(ent)}
                  className="px-2.5 py-1 bg-void border border-white/15 hover:border-amber-400/50 text-xs text-slate-200 rounded cursor-pointer"
                >
                  {ent.name}
                </button>
              ))}
              {ans.matchedDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenFullDoc(doc.name, 'raw')}
                  className="px-2.5 py-1 bg-void border border-white/15 hover:border-amber-400/50 text-xs font-mono text-amber-200 rounded cursor-pointer"
                >
                  {doc.name}
                </button>
              ))}
            </div>
          )}
        </section>
      ))}

      {/* 3. DYNAMICALLY MANIFESTED PANELS ("Exists when summoned, gone when dismissed") */}
      {manifests.map((id) => {
        const meta = MANIFEST_META[id];
        return (
          <section
            key={id}
            className="bg-charcoal border border-white/15 rounded-lg overflow-hidden animate-fade-in"
          >
            <div className="px-4 py-3 bg-[#131823] border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-parchment">
                  {meta.label}
                </h3>
                <p className="text-xs text-slate-400">{meta.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissModule(id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-400 hover:text-white bg-void border border-white/10 hover:border-white/25 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Dismiss
              </button>
            </div>

            <div className="p-4">
              {id === 'exoskeleton' && (
                <ExoskeletonNervousSystemView
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                  onJumpManifest={(target, opts) => {
                    if (opts?.docName) {
                      onOpenFullDoc(opts.docName, 'raw');
                      return;
                    }
                    if (opts?.entityId) {
                      const found = (archive.entities || []).find(
                        (e) => e.id === opts.entityId
                      );
                      if (found) {
                        onInspectEntity(found);
                        return;
                      }
                    }
                    if (target !== 'feed') {
                      manifestModule(target as DynamicManifestId);
                    }
                  }}
                  onFeedReportToAdam={(reportText) => {
                    ensureAudioUnlocked();
                    sendThresholdTurn({
                      userMessage: `Archivist Exoskeleton Synthesis:\n${reportText}`,
                      reason: 'chat',
                    });
                  }}
                />
              )}
              {id === 'propagation' && (
                <PropagationStudioView
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                  onJumpManifest={(target) => {
                    if (target !== 'feed') {
                      manifestModule(target as DynamicManifestId);
                    }
                  }}
                  onFeedToAdam={(seedText) => {
                    ensureAudioUnlocked();
                    sendThresholdTurn({
                      userMessage: seedText,
                      reason: 'chat',
                    });
                  }}
                />
              )}
              {id === 'export-normalizer' && (
                <NormalizedExportsAndAndroidHub
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                  onOpenTermux={() => manifestModule('termux')}
                />
              )}
              {id === 'input' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2 space-y-2.5">
                      <input
                        type="text"
                        value={pasteTitle}
                        onChange={(e) => setPasteTitle(e.target.value)}
                        placeholder="Title or topic (optional)"
                        className="w-full bg-void border border-white/15 rounded-md px-3 py-2 text-xs text-parchment focus:border-amber-400/60 focus:outline-none"
                      />
                      <textarea
                        rows={4}
                        value={pasteText}
                        onChange={(e) => setPasteText(e.target.value)}
                        placeholder="Paste raw chat thread, notes, code spec, or chaotic ideas here..."
                        className="w-full bg-void border border-white/15 rounded-md px-3 py-2 text-xs text-slate-200 focus:border-amber-400/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isIngestingInput || !pasteText.trim()}
                        onClick={handleQuickTextIngest}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-200 text-xs font-medium rounded-md disabled:opacity-40 cursor-pointer"
                      >
                        {isIngestingInput ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        Save to Projects &amp; Docs
                      </button>
                    </div>

                    <div className="p-4 bg-void border border-dashed border-white/20 rounded-md flex flex-col items-center justify-center text-center gap-3">
                      <Upload className="w-6 h-6 text-slate-400" />
                      <div className="text-xs text-slate-300">
                        Drop or select `.txt`, `.md`, `.json`, `.zip` exports
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        onChange={(e) => handleDirectFileUpload(e.target.files)}
                        className="hidden"
                      />
                      <div className="flex flex-col w-full gap-2">
                        <button
                          type="button"
                          disabled={isIngestingInput}
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full py-1.5 px-3 bg-charcoal hover:bg-white/5 border border-white/15 text-xs text-parchment rounded-md cursor-pointer"
                        >
                          Select Local Files
                        </button>
                        {onOpenFullIngest && (
                          <button
                            type="button"
                            onClick={onOpenFullIngest}
                            className="w-full py-2 px-3 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-xs font-medium text-amber-200 rounded-md cursor-pointer"
                          >
                            Scan Google Drive Tree &amp; Upload →
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  {inputFeedback && (
                    <div className="px-3 py-2 bg-emerald-950/40 border border-emerald-500/35 text-xs text-emerald-200 rounded-md">
                      {inputFeedback}
                    </div>
                  )}
                </div>
              )}

              {id === 'documents' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenFullDoc('', 'summary')}
                      className="px-3 py-1.5 bg-void hover:bg-white/5 border border-white/15 text-xs text-slate-200 rounded-md cursor-pointer"
                    >
                      Summarize Logs
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFullDoc('', 'deliverables')}
                      className="px-3 py-1.5 bg-void hover:bg-white/5 border border-white/15 text-xs text-amber-200 rounded-md cursor-pointer"
                    >
                      Deliverables &amp; Annex
                    </button>
                  </div>

                  <DocumentFullTextSearchPanel
                    compact
                    sourceDocuments={archive.sourceDocuments || []}
                    onOpenDocument={(fileName, tab, query) =>
                      onOpenFullDoc(fileName, tab, query)
                    }
                    title="Source Documents Full-Text Search"
                  />
                </div>
              )}

              {id === 'agents' && (
                <AgentsView
                  archive={archive}
                  userId={userId}
                  modelStatus={modelStatus}
                  onRefreshModelStatus={onRefreshModelStatus}
                  onUpdateArchive={onUpdateArchive}
                  onOpenVault={() => manifestModule('vault')}
                  onOpenGapOrchestrator={() => manifestModule('gap-orchestrator')}
                />
              )}

              {id === 'gap-orchestrator' && (
                <GapOrchestratorView
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                  onOpenFullDoc={onOpenFullDoc}
                  onInspectEntity={onInspectEntity}
                />
              )}

              {id === 'api-scout' && (
                <ApiKeyScoutPanel
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                  onOpenVault={() => manifestModule('vault')}
                />
              )}

              {id === 'termux' && (
                <TermuxControlView
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                />
              )}

              {id === 'work-queue' && (
                <WorkQueueView
                  archive={archive}
                  userId={userId}
                  onUpdateArchive={onUpdateArchive}
                  onInspectEntity={onInspectEntity}
                  onNavigateAgents={() => manifestModule('agents')}
                  onOpenPlainJsonApi={onOpenPlainJsonApi}
                />
              )}

              {id === 'graph' && (
                <NetworkGraph
                  archive={archive}
                  onInspectEntity={onInspectEntity}
                  onUpdateArchive={onUpdateArchive}
                  onOpenFullDoc={(fileName) => onOpenFullDoc(fileName, 'raw')}
                />
              )}

              {id === 'scout' && (
                <ScoutLauncherModal
                  archive={archive}
                  onClose={() => dismissModule('scout')}
                  onSaveDossier={(dossier) => {
                    onUpdateArchive({
                      ...archive,
                      scoutGuides: [
                        dossier,
                        ...(archive.scoutGuides || []),
                      ].slice(0, 30),
                    });
                    dispatchA2uiMessages(buildScoutA2uiMessages(dossier));
                    dismissModule('scout');
                    manifestModule('graph');
                  }}
                />
              )}

              {id === 'vault' && (
                <VaultView
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                  modelStatus={modelStatus}
                  onOpenApiScout={() => manifestModule('api-scout')}
                />
              )}

              {id === 'web-agent' && (
                <WebAgentPagerView
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                />
              )}

              {id === 'connectors' && (
                <ConnectorsHubView
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                  onOpenDrivePicker={onOpenFullIngest}
                />
              )}

              {id === 'axiomatic' && (
                <AxiomaticSynthesisView
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                  onInspectEntity={onInspectEntity}
                />
              )}

              {id === 'timeline' && (
                <RecursiveTimeline
                  archive={archive}
                  onInspectEntity={onInspectEntity}
                />
              )}

              {id === 'manifold' && (
                <HopfManifoldConsole
                  archive={archive}
                  onUpdateArchive={onUpdateArchive}
                  onInspectEntity={onInspectEntity}
                  onNavigateAxiomatic={() => manifestModule('axiomatic')}
                />
              )}

              {id === 'dashboard' && (
                <DashboardView
                  archive={archive}
                  modelStatus={modelStatus}
                  onInspectEntity={onInspectEntity}
                  onUpdateEntity={(ent) =>
                    onUpdateArchive({
                      ...archive,
                      entities: (archive.entities || []).map((e) =>
                        e.id === ent.id ? ent : e
                      ),
                    })
                  }
                  onCreateEntity={(ent) =>
                    onUpdateArchive({
                      ...archive,
                      entities: [ent, ...(archive.entities || [])],
                    })
                  }
                  onUpdateArchive={onUpdateArchive}
                  onNavigateView={(target) => {
                    if (target === 'agents' || target === 'approvals')
                      manifestModule('agents');
                    else if (target === 'work-queue')
                      manifestModule('work-queue');
                    else if (target === 'graph') manifestModule('graph');
                    else if (target === 'timeline') manifestModule('timeline');
                  }}
                  onOpenIngest={() => manifestModule('input')}
                  onSynthesizeAI={async () => {}}
                  isSynthesizing={false}
                  onOpenFullDoc={(fileName) => onOpenFullDoc(fileName, 'raw')}
                />
              )}

              {id === 'upgrades' && (
                <UpgradeNexusView
                  archive={archive}
                  modelStatus={modelStatus}
                  onUpdateArchive={onUpdateArchive}
                  onInspectEntity={onInspectEntity}
                  onOpenMultimodalStudio={onOpenMultimodalStudio}
                  onNavigateView={(target) => {
                    if (target === '3d') manifestModule('3d');
                    else if (target === 'lattice') manifestModule('lattice');
                    else if (target === 'graph') manifestModule('graph');
                    else if (target === 'work-queue') manifestModule('work-queue');
                    else if (target === 'agents') manifestModule('agents');
                    else if (target === 'vault') manifestModule('vault');
                    else if (onNavigateClassicView) onNavigateClassicView(target);
                  }}
                />
              )}

              {id === 'lattice' && (
                <RiftMemoryLatticeView
                  archive={archive}
                  onInspectEntity={onInspectEntity}
                  onNavigateTab={(tab) => {
                    if (tab === 'dashboard') manifestModule('dashboard');
                    else if (tab === 'timeline') manifestModule('timeline');
                    else if (tab === 'graph') manifestModule('graph');
                    else if (tab === 'axiomatic') manifestModule('axiomatic');
                    else if (tab === 'vault') manifestModule('vault');
                    else if (onNavigateClassicView) onNavigateClassicView('lattice');
                  }}
                  onOpenFullDoc={(fileName, initialTab = 'summary') =>
                    onOpenFullDoc(fileName, initialTab)
                  }
                  onOpenExoskeleton={() => manifestModule('exoskeleton')}
                />
              )}

              {id === '3d' && (
                <div className="h-[620px] w-full rounded-lg overflow-hidden border border-white/10">
                  <ThreeKnowledgeScene
                    archive={archive}
                    onInspectEntity={onInspectEntity}
                    onOpenFullDoc={(fileName) => onOpenFullDoc(fileName, 'raw')}
                  />
                </div>
              )}

              {id === 'growth' && (
                <ArchiveGrowthChartWidget archive={archive} />
              )}
            </div>
          </section>
        );
      })}

      {/* 4. REAL PROJECTS, LOGS & WORKSPACE TOOLS (Farther Down Below the Fold) */}
      <section className="space-y-4 mt-28 pt-12 border-t border-white/10">
        {belowFoldToolbar}

        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/10">
          {/* Clean Segmented Tabs inspired by minimal mobile console */}
          <div className="inline-flex items-center bg-charcoal border border-white/10 rounded-lg p-1 gap-1">
            {(
              [
                { key: 'projects', label: `Projects (${userProjects.length})` },
                {
                  key: 'tasks',
                  label: `Tasks (${userWorkItems.filter((w) => w.status !== 'Done').length})`,
                },
                { key: 'documents', label: `Docs (${userDocuments.length})` },
                { key: 'archive', label: 'Archive' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFeedTab(tab.key)}
                className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  feedTab === tab.key
                    ? 'bg-amber-400/15 border border-amber-400/40 text-amber-100 font-medium'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="text"
              value={feedSearch}
              onChange={(e) => setFeedSearch(e.target.value)}
              placeholder={
                feedTab === 'documents'
                  ? 'Full-text search chat logs...'
                  : 'Filter...'
              }
              className="bg-charcoal border border-white/10 rounded-lg px-3 py-1.5 text-xs text-parchment w-40 sm:w-52 focus:border-amber-400/50 focus:outline-none"
            />
            <button
              type="button"
              onClick={() =>
                manifests.includes('export-normalizer')
                  ? dismissModule('export-normalizer')
                  : manifestModule('export-normalizer')
              }
              className={`px-3 py-1.5 border text-xs font-medium rounded-lg cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                manifests.includes('export-normalizer')
                  ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                  : 'bg-charcoal border-white/15 hover:border-cyan-400/40 text-slate-200'
              }`}
            >
              Export Normalizer &amp; Android
            </button>
            <button
              type="button"
              onClick={() =>
                manifests.includes('propagation')
                  ? dismissModule('propagation')
                  : manifestModule('propagation')
              }
              className={`px-3 py-1.5 border text-xs font-medium rounded-lg cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                manifests.includes('propagation')
                  ? 'bg-gold/15 border-gold/50 text-gold'
                  : 'bg-charcoal border-white/15 hover:border-gold/40 text-slate-200'
              }`}
            >
              Living Tree &amp; 4D Loop
            </button>
            <button
              type="button"
              onClick={() =>
                manifests.includes('growth')
                  ? dismissModule('growth')
                  : manifestModule('growth')
              }
              className={`px-3 py-1.5 border text-xs font-medium rounded-lg cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                manifests.includes('growth')
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  : 'bg-charcoal border-white/15 hover:border-emerald-400/40 text-slate-200'
              }`}
            >
              Growth Chart
            </button>
            <button
              type="button"
              onClick={() => setShowNewProjectForm((v) => !v)}
              className="px-3 py-1.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-100 text-xs font-medium rounded-lg cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              New Project
            </button>
          </div>
        </div>

        {/* Inline Quick Project Creator (only exists when toggled open) */}
        {showNewProjectForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newProjName.trim() && !newProjSummary.trim()) return;
              handleCreateProject({
                title: newProjName || newProjSummary.slice(0, 48),
                summary: newProjSummary,
                firstStep: newProjStep,
              });
              setNewProjName('');
              setNewProjSummary('');
              setNewProjStep('');
              setShowNewProjectForm(false);
            }}
            className="p-4 bg-charcoal border border-amber-400/35 rounded-lg space-y-3 animate-fade-in"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-parchment">
                Start a Working Project
              </span>
              <button
                type="button"
                onClick={() => setShowNewProjectForm(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <input
              type="text"
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="Project name (e.g., Chromium Web Agent v2, Tax Automation, Mobile App)"
              className="w-full bg-void border border-white/15 focus:border-amber-400/50 rounded-md px-3 py-2 text-xs text-parchment focus:outline-none"
            />
            <textarea
              rows={2}
              value={newProjSummary}
              onChange={(e) => setNewProjSummary(e.target.value)}
              placeholder="What are you building or solving?"
              className="w-full bg-void border border-white/15 focus:border-amber-400/50 rounded-md px-3 py-2 text-xs text-slate-200 focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newProjStep}
                onChange={(e) => setNewProjStep(e.target.value)}
                placeholder="First concrete step (optional)"
                className="flex-1 min-w-[200px] bg-void border border-white/15 focus:border-amber-400/50 rounded-md px-3 py-2 text-xs text-parchment focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newProjName.trim() && !newProjSummary.trim()}
                className="px-4 py-2 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-100 text-xs font-medium rounded-md disabled:opacity-40 cursor-pointer"
              >
                Create Project
              </button>
            </div>
          </form>
        )}

        {visibleFeed.length === 0 ? (
          <div className="p-10 bg-charcoal border border-white/10 rounded-lg text-center space-y-3">
            <h3 className="text-base font-semibold text-parchment">
              {feedTab === 'projects'
                ? 'Projects appear here automatically after Step 1'
                : 'No items match this filter'}
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Start by scanning your Google Drive above to auto-build projects and
              your Living Tree — or add a manual project or upload files below.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  onOpenFullIngest ? onOpenFullIngest() : manifestModule('input')
                }
                className="px-3.5 py-2 bg-amber-400/15 border border-amber-400/50 text-amber-100 text-xs font-medium rounded-lg cursor-pointer"
              >
                Scan Google Drive (Step 1)
              </button>
              <button
                type="button"
                onClick={() => setShowNewProjectForm(true)}
                className="px-3.5 py-2 bg-void border border-white/15 text-slate-200 text-xs font-medium rounded-lg cursor-pointer inline-flex items-center gap-1.5"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Manual Project
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleFeed.map((entry) => {
              if (entry.kind === 'entity') {
                const e = entry.entity;
                const pct =
                  e.completionPct ??
                  (e.status === 'done'
                    ? 100
                    : e.status === 'in progress'
                    ? 40
                    : e.status === 'paused'
                    ? 25
                    : 0);
                const linkedTasks = (archive.workItems || []).filter(
                  (wi) => wi.entityId === e.id && wi.status !== 'Done'
                );

                return (
                  <article
                    key={entry.id}
                    className="p-4 bg-charcoal border border-white/10 hover:border-white/25 rounded-lg transition-colors space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                          <span className="text-amber-300 font-medium">
                            {e.type}
                          </span>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={() => handleCycleProjectStatus(e)}
                            title="Click to cycle project status"
                            className="px-1.5 py-0.5 bg-void border border-white/10 hover:border-amber-400/40 rounded text-slate-200 cursor-pointer"
                          >
                            {e.status}
                          </button>
                          <span>·</span>
                          <span>{pct}%</span>
                          {e.components?.length > 0 && (
                            <>
                              <span>·</span>
                              <span>{e.components.length} steps</span>
                            </>
                          )}
                        </div>
                        <h4
                          onClick={() => onInspectEntity(e)}
                          className="text-base font-semibold text-parchment hover:text-amber-200 cursor-pointer truncate"
                        >
                          {e.name}
                        </h4>
                        <p className="text-xs text-slate-400 line-clamp-2">
                          {e.summary}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleAdvanceProjectProgress(e)}
                          className="px-2.5 py-1.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-xs text-amber-100 rounded-md cursor-pointer"
                        >
                          {pct >= 100 ? 'Reopen' : '+25% Work'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAddingStepEntityId((cur) =>
                              cur === e.id ? null : e.id
                            )
                          }
                          className="px-2.5 py-1.5 bg-void hover:bg-white/5 border border-white/15 text-xs text-slate-200 rounded-md cursor-pointer inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          Step
                        </button>
                        <button
                          type="button"
                          onClick={() => onInspectEntity(e)}
                          className="px-2.5 py-1.5 bg-void hover:bg-white/5 border border-white/15 text-xs text-parchment rounded-md cursor-pointer inline-flex items-center gap-1"
                        >
                          Open <ArrowUpRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => manifestModule('graph')}
                          title="Open in Living Tree"
                          className="p-1.5 bg-void hover:bg-white/5 border border-white/10 text-slate-300 rounded-md cursor-pointer"
                        >
                          <Sprout className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => manifestModule('scout')}
                          title="Run Scout Pathfinder"
                          className="p-1.5 bg-void hover:bg-white/5 border border-white/10 text-slate-300 rounded-md cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Crisp 1px-track progress bar */}
                    <div className="h-1 w-full bg-void rounded-full overflow-hidden border border-white/5">
                      <div
                        className="h-full bg-amber-400/80 transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                      />
                    </div>

                    {/* Active next tasks preview for this project */}
                    {linkedTasks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                        {linkedTasks.slice(0, 3).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleToggleTaskDone(t)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-void hover:bg-white/5 border border-white/10 rounded-md text-slate-300 cursor-pointer"
                          >
                            <Circle className="w-3 h-3 text-amber-300" />
                            <span className="truncate max-w-[220px]">
                              {t.title}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Inline Step Adder */}
                    {addingStepEntityId === e.id && (
                      <form
                        onSubmit={(ev) => {
                          ev.preventDefault();
                          handleAddStepToProject(e, stepDraft);
                        }}
                        className="flex items-center gap-2 pt-1"
                      >
                        <input
                          type="text"
                          value={stepDraft}
                          onChange={(ev) => setStepDraft(ev.target.value)}
                          placeholder={`Next concrete action for ${e.name}...`}
                          className="flex-1 bg-void border border-white/15 focus:border-amber-400/50 rounded-md px-3 py-1.5 text-xs text-parchment focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!stepDraft.trim()}
                          className="px-3 py-1.5 bg-amber-400/15 border border-amber-400/45 text-amber-100 text-xs rounded-md disabled:opacity-40 cursor-pointer"
                        >
                          Add Step
                        </button>
                      </form>
                    )}
                  </article>
                );
              }

              if (entry.kind === 'task') {
                const wi = entry.workItem;
                const isDone = wi.status === 'Done';
                return (
                  <article
                    key={entry.id}
                    className="p-4 bg-charcoal border border-white/10 hover:border-white/25 rounded-lg transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                        <span className="text-emerald-300 font-medium">TASK</span>
                        <span>·</span>
                        <span>{wi.status}</span>
                        {wi.entityName && (
                          <>
                            <span>·</span>
                            <span className="text-slate-300">{wi.entityName}</span>
                          </>
                        )}
                      </div>
                      <h4
                        className={`text-sm font-semibold truncate ${
                          isDone
                            ? 'text-slate-500 line-through'
                            : 'text-parchment'
                        }`}
                      >
                        {wi.title}
                      </h4>
                      <p className="text-xs text-slate-400 line-clamp-1">
                        {wi.nextAction}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleTaskDone(wi)}
                        className="px-2.5 py-1.5 bg-void hover:bg-white/5 border border-white/15 text-xs text-parchment rounded-md cursor-pointer inline-flex items-center gap-1"
                      >
                        {isDone ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            Done
                          </>
                        ) : (
                          <>
                            <Circle className="w-3.5 h-3.5 text-amber-300" />
                            Complete
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => manifestModule('agents')}
                        className="px-2.5 py-1.5 bg-void hover:bg-white/5 border border-white/10 text-xs text-slate-300 rounded-md cursor-pointer"
                      >
                        Delegate
                      </button>
                    </div>
                  </article>
                );
              }

              if (entry.kind === 'document') {
                const d = entry.doc;
                const hit = entry.searchHit;
                const activeQuery = debouncedFeedSearch.trim() || undefined;
                return (
                  <article
                    key={entry.id}
                    className="p-4 bg-charcoal border border-white/10 hover:border-white/25 rounded-lg transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                        <span className="text-amber-300 font-medium">DOC</span>
                        <span>·</span>
                        <span>{d.origin || 'local'}</span>
                        <span>·</span>
                        <span>{d.ingestedAt.slice(0, 10)}</span>
                        {hit && hit.totalMatchCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                              {hit.totalMatchCount} hit
                              {hit.totalMatchCount === 1 ? '' : 's'}
                            </span>
                          </>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold text-parchment truncate">
                        {splitHighlightSegments(d.name, debouncedFeedTokens).map(
                          (seg, i) =>
                            seg.matched ? (
                              <mark
                                key={i}
                                className="bg-amber-400/35 text-amber-100 px-0.5 rounded-sm"
                              >
                                {seg.text}
                              </mark>
                            ) : (
                              <React.Fragment key={i}>{seg.text}</React.Fragment>
                            )
                        )}
                      </h4>
                      {hit && hit.excerpts.length > 0 ? (
                        <div className="space-y-1">
                          {hit.excerpts.map((ex) => (
                            <p
                              key={ex.id}
                              className="text-xs font-mono text-slate-300 bg-void/70 border border-white/5 rounded px-2 py-1 leading-relaxed"
                            >
                              <span className="text-slate-500 mr-1.5">
                                {ex.field === 'summary'
                                  ? '[Summary]'
                                  : `L${ex.lineNumber}:`}
                              </span>
                              {splitHighlightSegments(
                                ex.text,
                                debouncedFeedTokens
                              ).map((seg, i) =>
                                seg.matched ? (
                                  <mark
                                    key={i}
                                    className="bg-amber-400/35 text-amber-100 px-0.5 rounded-sm font-semibold"
                                  >
                                    {seg.text}
                                  </mark>
                                ) : (
                                  <React.Fragment key={i}>
                                    {seg.text}
                                  </React.Fragment>
                                )
                              )}
                            </p>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 line-clamp-1">
                          {d.summary?.executiveSummary || d.content.slice(0, 160)}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenFullDoc(d.name, 'raw', activeQuery)}
                        className="px-2.5 py-1.5 bg-void hover:bg-white/5 border border-white/15 text-xs text-parchment rounded-md cursor-pointer"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenFullDoc(d.name, 'summary', activeQuery)
                        }
                        className="px-2.5 py-1.5 bg-void hover:bg-white/5 border border-white/10 text-xs text-amber-200 rounded-md cursor-pointer"
                      >
                        Summary
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenFullDoc(d.name, 'deliverables', activeQuery)
                        }
                        className="px-2.5 py-1.5 bg-void hover:bg-white/5 border border-white/10 text-xs text-emerald-300 rounded-md cursor-pointer"
                      >
                        Deliverables
                      </button>
                    </div>
                  </article>
                );
              }

              const dossier = entry.dossier;
              return (
                <article
                  key={entry.id}
                  className="p-4 bg-charcoal border border-teal-500/25 hover:border-teal-400/50 rounded-lg transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-teal-300">
                      <span>SCOUT VINE</span>
                      <span>·</span>
                      <span>{dossier.steps.length} singular steps</span>
                    </div>
                    <h4 className="text-sm font-semibold text-parchment truncate">
                      {dossier.targetProduct} — {dossier.targetGoal}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => manifestModule('graph')}
                    className="px-2.5 py-1.5 bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/45 text-xs text-teal-200 rounded-md cursor-pointer inline-flex items-center gap-1 shrink-0"
                  >
                    View on Tree <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </article>
              );
            })}

            {visibleCount < unifiedFeed.length && (
              <div
                ref={sentinelRef}
                className="py-6 flex items-center justify-center"
              >
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) =>
                      Math.min(unifiedFeed.length, prev + 14)
                    )
                  }
                  className="px-4 py-2 bg-charcoal border border-white/15 hover:border-white/30 text-xs font-mono text-slate-300 rounded-lg cursor-pointer"
                >
                  Load more ({unifiedFeed.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Workspace Modules & Quick Tools Strip (moved far below the fold) */}
        <div className="pt-8 mt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
            Workspace Tools &amp; Modules
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'propagation', label: 'Propagation & Actualization' },
                { id: 'exoskeleton', label: 'Exoskeleton Nervous System' },
                { id: 'graph', label: 'Living Tree' },
                { id: 'manifold', label: 'Manifold & Antarclyn' },
                { id: 'gap-orchestrator', label: 'Gap-Fill Swarm' },
                { id: 'termux', label: 'Termux Studio' },
                { id: 'upgrades', label: 'All Upgrades' },
                { id: 'api-scout', label: 'API & Key Scout' },
                { id: 'timeline', label: 'Timeline' },
              ] as const
            ).map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => manifestModule(tool.id)}
                className="px-2.5 py-1.5 rounded-md bg-charcoal hover:bg-white/5 border border-white/12 hover:border-amber-400/45 text-[11px] font-mono text-slate-300 hover:text-amber-200 cursor-pointer transition-colors"
              >
                {tool.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* PERSISTENT FLOATING INPUT BOX (Moveable, Expandable, Reduceable to Scroll Button) */}
      <FloatingInputBox
        isBusy={isAsking || isIngestingInput || isThinking || isGeneratingA2ui}
        onAskOrManifest={handleAskOrManifest}
        onCreateProject={handleCreateProject}
        onSaveQuickNote={handleQuickNoteSave}
        onSpeakToAdam={async (message) => {
          ensureAudioUnlocked();
          await sendThresholdTurn({ userMessage: message, reason: 'chat' });
        }}
        onUploadFiles={handleDirectFileUpload}
      />
    </div>
  );
};
