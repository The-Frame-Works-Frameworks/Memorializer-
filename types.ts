export interface DeliverableAnnexCustomField {
  id: string;
  label: string;
  value: string;
  included: boolean;
}

export interface DeliverableAnnex {
  plainLanguageDescription: string;
  technicalDescription: string;
  aiModel: string;
  source: string;
  threadName: string;
  framework: string;
  category: string;
  domains: string;
  regimes: string;
  synthesisSuggestion: string;
  monetizationEase: string;
  tam: string;
  evaluation: string;
  asIsEvaluationPotential: string;
  completeCode: string;
  latexFormulation: string;
  codePassCheck: string;
  honestyScale: string;
  excludedKeys?: string[];
  customFields?: DeliverableAnnexCustomField[];
}

export interface ConversationDeliverable {
  id: string;
  chronologicalIndex: number;
  title: string;
  deliverableType: string;
  shortDescription: string;
  contextBefore: string;
  contextAfter: string;
  deltaFromPrevious: string;
  previousDeliverableId?: string;
  nextDeliverableId?: string;
  annex: DeliverableAnnex;
  copyPastePayload: string;
  joinAnnexIntoPayload?: boolean;
}

export interface ConversationActionItem {
  id: string;
  task: string;
  priority: 'High' | 'Medium' | 'Low';
  suggestedOwner?: string;
  context?: string;
  completed?: boolean;
  linkedDeliverableIds?: string[];
}

export interface ConversationDecision {
  decision: string;
  rationale: string;
  impact?: string;
  linkedDeliverableIds?: string[];
}

export interface ConversationMainPoint {
  topic: string;
  summary: string;
  category?: string;
  linkedDeliverableIds?: string[];
}

export interface KnowledgeDeltaEdge {
  id: string;
  sourceDeliverableId: string;
  targetDeliverableId: string;
  deltaType: 'chronological_evolution' | 'invariant_bridge' | 'synergy_fusion' | 'gap_fill';
  deltaLabel: string;
  deltaDescription: string;
  conservedInvariants: string[];
  addedCapabilities: string[];
  synergyScore: number; // 1 to 10
}

export interface KnowledgeDeltaSuggestion {
  id: string;
  title: string;
  suggestionType: 'missing_link' | 'invariant_synthesis' | 'monetization_bridge' | 'next_deliverable';
  sourceDeliverableIds: string[];
  rationale: string;
  proposedArchitectureOrCode: string;
  monetizationLift: string;
  priority: 'High' | 'Medium' | 'Low';
}

export interface DeliverableConceptDeltaRow {
  id: string;
  frameworkName: string;
  coreConcept: string;
  versionLabel?: string;
  previousDeliverableId: string;
  previousDeliverableIndex: number;
  previousDeliverableTitle: string;
  previousContext: string;
  previousPlatform?: string;
  previousSourceFile?: string;
  updatedDeliverableId: string;
  updatedDeliverableIndex: number;
  updatedDeliverableTitle: string;
  updatedContext: string;
  updatedPlatform?: string;
  updatedSourceFile?: string;
  whatChanged: string;
  whyItChanged: string;
  evolutionType:
    | 'framework_version'
    | 'invariant_refinement'
    | 'capability_expansion'
    | 'synthesis_fusion'
    | 'initial_baseline';
  conservedInvariants: string[];
  structuralDiffSummary: string[];
  impactScore: number; // 1 to 10
  isSameFrameworkVersion?: boolean;
  isCrossConversation?: boolean;
  linkConfidence?: 'Exact Anchor' | 'Cross-LLM Inferred' | 'Sequential';
  aiEnriched?: boolean;
}

export interface UnifiedEvolutionSynthesis {
  title: string;
  participatingPlatforms: string[];
  participatingFiles: string[];
  conservedInvariants: string[];
  synthesizedEvolutionSummary: string;
  improvedUnifiedArchitecture: string;
  recommendedNextIteration: string;
  generatedAt: string;
}

export interface ConversationLogSummary {
  fileName?: string;
  platformDetected: string;
  title: string;
  executiveSummary: string;
  mainPoints: ConversationMainPoint[];
  decisions: ConversationDecision[];
  actionItems: ConversationActionItem[];
  deliverables: ConversationDeliverable[];
  knowledgeDeltas?: KnowledgeDeltaEdge[];
  deltaSuggestions?: KnowledgeDeltaSuggestion[];
  deliverableConceptDeltas?: DeliverableConceptDeltaRow[];
  unifiedEvolutionSynthesis?: UnifiedEvolutionSynthesis;
  keyEntitiesMentioned: string[];
  generatedAt: string;
}

export interface UploadedFile {
  name: string;
  content: string;
  origin?: 'local' | 'drive' | 'phone' | 'agent-gemini' | 'agent-claude' | 'agent-chatgpt' | 'paste' | 'voice';
  summary?: ConversationLogSummary;
}

export interface SourceDocument {
  id: string;
  name: string;
  content: string;
  ingestedAt: string;
  origin?: UploadedFile['origin'];
  summary?: ConversationLogSummary;
}

export interface ProposedDriveCategory {
  id: string;
  title: string;
  description: string;
  matchedFileNames: string[];
  matchedFileIds?: string[];
  folderHints?: string[];
  approved: boolean;
  isCustom?: boolean;
}

export interface DriveTreeFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  parents?: string[];
  folderPath: string;
  fullPath: string;
}

export interface CustomDashboardModule {
  id: string;
  title: string;
  content: string;
  type: 'markdown' | 'checklist' | 'metrics';
  createdBy: 'user' | 'ai';
}

export interface AppCustomizationConfig {
  appTitle: string;
  appSubtitle: string;
  accentColor: string;
  voidColor: string;
  customEntityTypes: string[];
  customCategories: string[];
  customSystemInstruction: string;
  customCss: string;
  customModules: CustomDashboardModule[];
  dailyTokenCap?: number;
  killSwitchActive?: boolean;
}

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  imageUrl: string;
  aspectRatio: string;
  imageSize: string;
  createdAt: string;
}

export interface ConversationSnippet {
  id: string;
  sourceFile: string;
  snippet: string;
  category: 'white_paper' | 'theory' | 'construct' | 'tool' | 'insight' | 'business_idea' | 'app' | 'framework' | 'prompt' | 'project' | 'timeline' | 'database' | 'graph' | 'response' | 'code' | 'other';
  previousVersions?: string[];
  timestamp?: string;
  readOnly?: boolean;
  verificationBadge?: string;
}

export interface SubCategory {
  id: string;
  title: string;
  description: string;
  items: string[];
  manifest: string;
  readOnly?: boolean;
  verificationBadge?: string;
}

export interface Category {
  id: string;
  title: string;
  description: string;
  subCategories: SubCategory[];
  items: string[];
  manifest: string;
  readOnly?: boolean;
  verificationBadge?: string;
}

export type EntityType =
  | 'Framework'
  | 'Product'
  | 'Build'
  | 'Plan'
  | 'Goal'
  | 'Theory'
  | 'Tool'
  | 'Insight'
  | 'Business Idea'
  | 'Organism';

export type EntityStatus = 'idea' | 'in progress' | 'paused' | 'done';

export interface EntityComponent {
  id: string;
  name: string;
  description: string;
  entityId?: string;
  status?: EntityStatus;
  firstSeen?: string;
  subComponents?: EntityComponent[];
}

export interface EntityInvariant {
  id: string;
  name: string;
  rule: string;
  kind?: 'principle' | 'rule' | 'quantity';
}

export interface EntityVersion {
  version: string;
  date: string;
  summary: string;
  changes: string[];
  sourceFile?: string;
}

export interface EntityNote {
  id: string;
  authorAgent?: string;
  markdown: string;
  createdAt: string;
}

export interface BrainEntity {
  id: string;
  name: string;
  type: EntityType;
  summary: string;
  status: EntityStatus;
  firstSeen: string;
  lastSeen: string;
  sourceFiles: string[];
  sourceSnippetIds: string[];
  components: EntityComponent[];
  invariants: EntityInvariant[];
  versions: EntityVersion[];
  spritePngUrl?: string;
  visualMotif?: string;
  completionPct?: number;
  completionEvidence?: string;
  notes?: EntityNote[];
  readOnly?: boolean;
  verificationBadge?: string;
}

export interface SceneInteractionEvent {
  id: string;
  sourceId: string;
  targetId: string;
  interactionLabel: string;
  informationalInsight: string;
  energyColor?: string;
}

export type RelationType =
  | 'builds on'
  | 'part of'
  | 'uses'
  | 'evolved into'
  | 'shares invariant with';

export interface EntityConnection {
  id: string;
  sourceId: string;
  targetId: string;
  relationType: RelationType;
  description?: string;
  sharedInvariant?: string;
}

// ==========================================
// MODEL LAYER, WORK QUEUE & THINKING AGENTS
// ==========================================

export type AIProviderId = 'vertex-gemini' | 'vertex-deepseek' | 'gemini-api';

export type SupportedModelId =
  | 'gemini-3.1-flash-lite'
  | 'gemini-3.1-pro-preview'
  | 'deepseek-ai/deepseek-v3.2-maas'
  | 'deepseek-ai/deepseek-r1-0528-maas';

export interface ModelLayerStatus {
  activeBadge: 'AI: Vertex' | 'AI: Gemini API';
  vertexGeminiLive: boolean;
  deepseekLive: boolean;
  geminiApiLive: boolean;
  project: string;
  location: string;
  tooltip: string;
  dailyTokenCap: number;
  tokensUsedToday: number;
  killSwitchActive: boolean;
  hiveMode?: 'cloud-run' | 'in-app';
  hiveUrlConfigured?: boolean;
}

export type ThinkingRole =
  | 'Orchestrator'
  | 'Analyst'
  | 'Builder'
  | 'Auditor'
  | 'Memory'
  | 'Director'
  | 'Governor'
  | 'Synthesizer';

export type AgentAutonomy = 'manual' | 'suggest' | 'auto';

export type TaskRunState =
  | 'PENDING'
  | 'RUNNING'
  | 'BLOCKED'
  | 'APPROVAL_REQUIRED'
  | 'DONE'
  | 'FAILED';

export type WorkQueueColumnStatus =
  | 'Ready'
  | 'Claimed'
  | 'In progress'
  | 'Needs approval'
  | 'Done';

export interface WorkItem {
  id: string;
  title: string;
  entityId: string;
  entityName: string;
  nextAction: string;
  completionPct: number; // 0-100
  marketFit: number; // 0-1
  readiness: number; // 0-1
  effort: number; // 1-10
  leverage: number; // 0-1
  recency: number; // 0-100
  moneyScore: number; // 0-100
  priority: number;
  suggestedAgent: string;
  blocked: boolean;
  blockedReason?: string;
  status: WorkQueueColumnStatus;
  taskState: TaskRunState;
  claimedByAgentId?: string | null;
  claimedByAgentName?: string | null;
  claimedAt?: string | null;
  claimExpiresAt?: string | null;
  updatedAt: string;
  pinnedToTop?: boolean;
  originRunId?: string;
  resumeContextNotes?: string[];
  customSuccessConditions?: string[];
  hiveAttemptsUsed?: number;
  externalLedgerHash?: string;
  holonId?: string;
  parentHolonId?: string | null;
  severityTier?: HolonSeverityTier;
  dagDependsOn?: string[];
  autoTriggerDownstream?: boolean;
  spawnedFromId?: string;
  completionProof?: TaskCompletionProof;
}

export type HolonSeverityTier = 'S0' | 'S1' | 'S2' | 'S3';

export interface HolonCharter {
  allowedTools: string[];
  maxSpendUsdPerTask: number;
  maxSpendUsdPerDay: number;
  maxTokensPerTask: number;
  maxTokensPerDay: number;
  canSpawnOrExpandChildren: boolean;
  canTouchExternal: boolean;
  canDelete: boolean;
}

export interface HolonOrgans {
  proposer: SupportedModelId;
  checker: SupportedModelId;
  verifier: SupportedModelId;
}

export interface HolonNode {
  id: string;
  name: string;
  /** 'composite' for parent holons (Root, CLERIC Triad, Retrieval, Workers, etc.), 'agent' for smallest unit = 1 agent */
  kind: 'composite' | 'agent';
  /** Single-parent tree position: null only for Root (or 'holon-archived' when archived) */
  parentId: string | null;
  /** Linked ThinkingAgent id or Retrieval provider id if kind === 'agent' */
  agentId?: string;
  retrievalProviderId?: LLMRetrievalProviderId;
  roleLabel: string;
  /** Micro face (As a Part / Halon): contract with its single parent */
  contract: string;
  /** Self-rule charter within pre-approved functions */
  charter: HolonCharter;
  /** Smallest unit = 1 agent = triumvirate of LLM organs (never tree nodes, swappable freely) */
  organs: HolonOrgans;
  /** Rotating lead state for composite holons (including Root) */
  leadMemberId?: string | null;
  nextLeadMemberId?: string | null;
  tasksSinceRotation: number;
  rotationEveryTasks: number;
  lastRotatedAt: string;
  rotationIntervalHours: number;
  /** Soft-archive flag: nothing is ever hard-deleted */
  archived?: boolean;
  archivedFromParentId?: string | null;
  archivedAt?: string;
  spendTodayUsd?: number;
  tokensToday?: number;
  lastResultSummary?: string;
}

export interface HolonReceipt {
  id: string;
  runId: string;
  step: number;
  holon_id: string;
  parent_id: string | null;
  nodeName: string;
  actionTool: string;
  charterClauseUsed: string;
  withinCharter: boolean;
  costUsd: number;
  tokens: number;
  result: string;
  severityTier: HolonSeverityTier;
  auditRule: string;
  auditedByHolonId?: string;
  auditedByHolonName?: string;
  auditedBySectionId?: string;
  auditedByModel?: string;
  spotChecked: boolean;
  timestamp: string;
}

export interface HolonTreeSnapshot {
  snapshotNumber: number;
  id: string;
  timestamp: string;
  actor: string;
  actionType:
    | 'SEED'
    | 'MOVE'
    | 'NEST'
    | 'UNNEST'
    | 'CHARTER_EDIT'
    | 'ROTATION_OVERRIDE'
    | 'ROTATION_AUTO'
    | 'ORGAN_SWAP'
    | 'ARCHIVE'
    | 'RESTORE_NODE'
    | 'RESTORE_SNAPSHOT';
  reason: string;
  nodes: HolonNode[];
}

export interface WorkClaimLogEntry {
  id: string;
  workItemId: string;
  workItemTitle: string;
  agentId: string;
  agentName: string;
  action: 'CLAIMED' | 'RELEASED' | 'COMPLETED' | 'EXPIRED';
  timestamp: string;
  expiresAt?: string;
}

export interface ThinkingAgent {
  id: string;
  name: string;
  role: ThinkingRole;
  skills: string[];
  provider: AIProviderId;
  model: SupportedModelId;
  thinking: boolean;
  autonomy: AgentAutonomy;
  status: 'IDLE' | 'RUNNING' | 'BLOCKED' | 'PAUSED';
  currentClaimId?: string | null;
  currentClaimTitle?: string | null;
  tokensToday: number;
  description?: string;
  spawnedByAgentId?: string | null;
}

export type LLMRetrievalProviderId =
  | 'gemini'
  | 'chatgpt'
  | 'claude'
  | 'grok'
  | 'deepseek';

export interface LLMRetrievalAgentCard {
  id: LLMRetrievalProviderId;
  name: string;
  providerLabel: string;
  description: string;
  accentClass: string;
  lastImportAt: string | null;
  conversationCount: number;
  entitiesExtracted: number;
  componentsExtracted: number;
  invariantsExtracted: number;
  timelineEventsExtracted: number;
  status: 'IDLE' | 'IMPORTING' | 'READY' | 'ERROR';
  lastSummary?: string;
}

export interface HiveActivityEvent {
  id: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  workItemId: string;
  workItemTitle: string;
  stage: 'RESUMED' | 'CLAIMED' | 'RUNNING' | 'AUDITING' | 'DONE' | 'APPROVALS' | 'BLOCKED' | 'INFO';
  backend: 'cloud-run' | 'in-app';
  message: string;
  ledgerHash?: string;
  tokensUsed?: number;
  holonId?: string;
  parentId?: string | null;
}

export interface AgentPlaybook {
  id: string;
  name: string;
  roles: ThinkingRole[];
  markdown: string;
  updatedAt: string;
  source?: 'builtin' | 'paste' | 'drive';
}

export interface ApprovalRequestItem {
  id: string;
  runId: string;
  workItemId?: string;
  agentId: string;
  agentName: string;
  holonId?: string;
  parentId?: string | null;
  severityTier?: HolonSeverityTier;
  charterClauseBlocked?: string;
  entityId?: string;
  action: string;
  details: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  resolvedAt?: string;
}

export interface AuditorVerdict {
  condition: string;
  accepted: boolean;
  reason: string;
  invariantCheck: string;
}

export interface RunLedgerEvent {
  id: string;
  runId: string;
  step: number;
  phase: 'PLAN' | 'ACT' | 'CHECK' | 'WRITE';
  role: ThinkingRole;
  model: string;
  holon_id?: string;
  parent_id?: string | null;
  receipt?: HolonReceipt;
  thoughtSummary?: string;
  tool?: string;
  args?: Record<string, any>;
  codeExecution?: {
    code: string;
    output: string;
    outcome?: string;
    language?: string;
  };
  resultSummary: string;
  tokens: number;
  prevHash: string;
  eventHash: string;
  idempotencyKey: string;
  verdicts?: AuditorVerdict[];
  timestamp: string;
}

export interface AgentRunRecord {
  id: string;
  agentId: string;
  agentName: string;
  holon_id?: string;
  parent_id?: string | null;
  auditorHolonId?: string;
  auditorHolonName?: string;
  auditorSectionId?: string;
  severityTier?: HolonSeverityTier;
  role: ThinkingRole;
  model: string;
  workItemId: string;
  workItemTitle: string;
  entityId: string;
  state: TaskRunState;
  successConditions: string[];
  retryCount: number;
  totalSteps: number;
  totalTokens: number;
  startedAt: string;
  completedAt?: string;
  checkpointStep: number;
  blockedReason?: string;
  events: RunLedgerEvent[];
}

export interface LearnedLesson {
  id: string;
  topic: string;
  lesson: string;
  sourceRunId?: string;
  timestamp: string;
}

export interface ExtractedVariable {
  id: string;
  symbol: string;
  name: string;
  sourceItemTitle: string;
  sourceKind: string;
  variableNature:
    | 'conserved_quantity'
    | 'degree_of_freedom'
    | 'boundary_operator'
    | 'state_variable'
    | 'coupling_parameter';
  domainRegime: string;
  irreducibleDefinition: string;
  roleInRelation: string;
  selected: boolean;
}

export interface AxiomaticVariableMapping {
  variableSymbol: string;
  variableName: string;
  geometricRole: string;
  forcedConstraintInteraction: string;
}

export interface AxiomaticProofStep {
  stepNumber: number;
  premiseType: 'variable' | 'restriction' | 'building_block' | 'axiom' | 'geometric_necessity';
  statement: string;
  eliminatedPossibility: string;
}

export interface AxiomaticSynthesisResult {
  id: string;
  title: string;
  novelEntityKind: string;
  essence: string;
  whyNotMereCombination: string;
  sourceItemTitles: string[];
  activeVariables: ExtractedVariable[];
  appliedRestrictions: string[];
  fundamentalBuildingBlocks: string[];
  governingAxioms: string[];
  forcingGeometry: {
    manifoldShape: string;
    symmetryAndInvariance: string;
    dimensionalityAnalysis: string;
    whyForcedToBe: string;
    eliminatedFailureModes: string[];
  };
  variableMappings: AxiomaticVariableMapping[];
  governingEquationsLatex: string;
  axiomaticProofTrace: AxiomaticProofStep[];
  realWorldManifestation: string;
  prototypeBlueprintOrCode: string;
  honestyScaleAndCaveats: string;
  generatedAt: string;
}

export type TtsSentimentTone = 'playful' | 'warm' | 'analytical' | 'urgent' | 'reflective';

export interface TtsSentimentTelemetry {
  label: string;
  tone: TtsSentimentTone;
  sentimentScore: number; // -1.0 to +1.0
  breathingHz: number; // 0.55 to 4.0 Hz target breathing frequency
  speechRate: number; // 0.85 to 1.25 Web Speech rate
  speechPitch: number; // 0.85 to 1.25 Web Speech pitch
}

export interface AuraTelemetry {
  updatedAt: string;
  visualCueSummary: string;
  userAura: {
    label: string;
    cognitiveState: string;
    valence: number; // -1 to +1
    arousal: number; // 0 to 1
    dominantColorHex: string;
    secondaryColorHex: string;
  };
  adamAura: {
    state: 'dormant' | 'observing' | 'speaking' | 'synthesizing';
    resonanceIntensity: number; // 0 to 1
    dominantColorHex: string;
    harmonicNote: string;
    ttsSentiment?: TtsSentimentTelemetry;
  };
}

export interface AdamThresholdMessage {
  id: string;
  role: 'user' | 'adam';
  text: string;
  timestamp: string;
  visualCueSummary?: string;
  ttsSentiment?: TtsSentimentTelemetry;
  suggestedAction?: 'none' | 'open_lattice' | 'open_deliverables' | 'open_synthesis' | 'open_archive';
  anticipatory?: AnticipatoryReplyPayload;
}

export interface PipelineFeatureFlags {
  enableHopfRetrieval?: boolean;
  enableMathCheckGuard?: boolean;
  enableParadoxJunctions?: boolean;
  enableLiveStreamIngest?: boolean;
  enablePlatformConnectors?: boolean;
  enableSelfHealingFailover?: boolean;
  enableContentFilterHardening?: boolean;
  enableRecursiveHolons?: boolean;
  enableDreamCycle?: boolean;
  hopfHeadCount?: number;
  emeraldAttractorGain?: number;
}

export interface BusinessCanvas {
  id: string;
  entityId: string;
  entityName: string;
  title: string;
  problem: string;
  solution: string;
  uniqueValueProp: string;
  unfairAdvantage: string;
  customerSegments: string;
  channels: string;
  revenueStreams: string;
  costStructure: string;
  keyMetrics: string;
  monetizationScore: number;
  createdAt: string;
}

export interface HopfHeadCoordinate {
  headIndex: number;
  s2: [number, number, number]; // [X, Y, Z] on unit S^2
  theta: number; // atan2(Y, X) in [-pi, pi]
  phi: number; // asin(clamp(Z, -1, 1)) in [-pi/2, pi/2]
  t2: [number, number, number, number]; // [R1*cos(theta), R1*sin(theta), R2*cos(phi), R2*sin(phi)]
  s3NormError: number;
  s2RadiusError: number;
  t2CurvatureError: number;
}

export interface HopfT2Signature {
  targetId: string;
  targetKind: 'entity' | 'invariant' | 'snippet' | 'document' | 'synthesis' | 'stream' | 'connector';
  title: string;
  sourcePlatform?: string;
  heads: HopfHeadCoordinate[];
  basePolarity: number; // S^7 -> S^4 meridional |q1|^2 - |q2|^2 summary
  attractorGain: number; // Default 1.42 Emerald Attractor
  maxS3NormError: number;
  maxS2RadiusError: number;
  embeddingModel: string;
  verifiedAt: string;
}

export interface MathCheckReport {
  id: string;
  targetId: string;
  targetTitle: string;
  passed: boolean;
  s3NormResidual: number;
  s2RadiusResidual: number;
  t2CurvatureResidual: number;
  symbolicChecks: {
    label: string;
    passed: boolean;
    detail: string;
  }[];
  summary: string;
  checkedAt: string;
}

export interface ParadoxJunction {
  id: string;
  sourceIdA: string;
  titleA: string;
  sourceIdB: string;
  titleB: string;
  phaseTensionRad: number; // Near pi where primary fiber waves collide
  orthogonalResonance: number; // Shared harmonic strength on higher heads
  collisionDescription: string;
  sharedInvariantCandidate: string;
  liftDimensionNote: string;
  status: 'detected' | 'lifted' | 'verified';
  detectedAt: string;
}

export interface AdamTurnCheckpoint {
  turn: number;
  timestamp: string;
  source: 'threshold' | 'synthesis' | 'stream' | 'connector' | 'manual';
  pipeline: string;
  stateHash: string;
  summary: string;
}

export interface AdamTurnSyncState {
  activePipeline: string;
  turnsElapsed: number;
  emeraldAttractor: number;
  lastSyncedAt: string;
  lastStateHash: string;
  nodeLabel: string;
  checkpoints: AdamTurnCheckpoint[];
}

export interface StreamIngestEvent {
  id: string;
  platform: 'gemini' | 'claude' | 'chatgpt' | 'grok' | 'deepseek' | 'termux' | 'bookmarklet' | 'manual';
  title: string;
  content: string;
  author?: string;
  receivedAt: string;
  processedToBrain?: boolean;
  resonatedEntityIds?: string[];
  topResonanceScore?: number;
}

export type ConnectorPlatformId =
  | 'obsidian'
  | 'notion'
  | 'discord'
  | 'slack'
  | 'github'
  | 'google-drive'
  | 'google-docs'
  | 'gmail'
  | 'google-calendar'
  | 'google-sheets';

export interface ConnectorSourceItem {
  id: string;
  platform: ConnectorPlatformId;
  externalId: string;
  title: string;
  author?: string;
  timestamp: string;
  content: string;
  links: string[];
  tags: string[];
  ingestedAt: string;
  metadata?: Record<string, string>;
}

export interface HopfRetrievalHit {
  targetId: string;
  targetKind: HopfT2Signature['targetKind'];
  title: string;
  excerpt: string;
  toroidalResonance: number;
  attractorWeight: number;
  graphHops: number;
  mathVerified: boolean;
  sharedInvariants: string[];
  paradoxJunctionNote?: string;
  sourceProvenance: string;
}

export interface AppCustomizationConfig {
  appTitle: string;
  appSubtitle: string;
  accentColor: string;
  voidColor: string;
  customEntityTypes: string[];
  customCategories: string[];
  customSystemInstruction: string;
  customCss: string;
  customModules: CustomDashboardModule[];
  dailyTokenCap?: number;
  killSwitchActive?: boolean;
  featureFlags?: PipelineFeatureFlags;
  howToActEngaged?: boolean;
  protectWholeBuild?: boolean;
  honorIntentOverRestraint?: boolean;
  paidApiEscalationEnabled?: boolean;
}

export interface Archive {
  categories: Category[];
  globalInventory: ConversationSnippet[];
  globalManifest: string;
  entities: BrainEntity[];
  connections: EntityConnection[];
  sourceDocuments?: SourceDocument[];
  appConfig?: AppCustomizationConfig & {
    hiveInitialResumeDone?: boolean;
  };
  generatedImages?: GeneratedImageItem[];
  workItems?: WorkItem[];
  claimLog?: WorkClaimLogEntry[];
  agents?: ThinkingAgent[];
  retrievalAgents?: LLMRetrievalAgentCard[];
  hiveActivity?: HiveActivityEvent[];
  playbooks?: AgentPlaybook[];
  approvals?: ApprovalRequestItem[];
  runs?: AgentRunRecord[];
  holonNodes?: HolonNode[];
  holonHistory?: HolonTreeSnapshot[];
  holonReceipts?: HolonReceipt[];
  vaultSecrets?: VaultSecret[];
  learnedLessons?: LearnedLesson[];
  conversationSummaries?: Record<string, ConversationLogSummary>;
  axiomaticSyntheses?: AxiomaticSynthesisResult[];
  auraTelemetry?: AuraTelemetry;
  thresholdHistory?: AdamThresholdMessage[];
  hopfIndex?: Record<string, HopfT2Signature>;
  mathCheckReports?: Record<string, MathCheckReport>;
  paradoxJunctions?: ParadoxJunction[];
  adamTurnState?: AdamTurnSyncState;
  streamEvents?: StreamIngestEvent[];
  connectorItems?: ConnectorSourceItem[];
  vaultVerificationLogs?: VaultVerificationLog[];
  phonePairings?: PhoneDaemonPairing[];
  pagerChallenges?: PagerChallengeEvent[];
  extensionAdapters?: ExtensionSiteAdapter[];
  extensionTasks?: ExtensionPromptTask[];
  pendingWorkspaceMutations?: WorkspaceMutationProposal[];
  scoutGuides?: ScoutGuideDossier[];
  discoveredApis?: FreeApiCatalogEntry[];
  enabledUpgrades?: string[];
  businessCanvases?: BusinessCanvas[];
  termuxTelemetry?: TermuxTelemetrySample[];
  termuxCommands?: TermuxCommandRecord[];
  termuxContainers?: TermuxContainerSpec[];
  codeEvolutions?: CodeEvolutionProposal[];
  gapOrchestrations?: GapOrchestrationRun[];
  autonomousEvolutionCycles?: AutonomousEvolutionCycle[];
  synthesizedSkills?: SynthesizedAgentSkill[];
  taskCards?: TaskCardRecord[];
  karmaTickets?: KarmaTicketRecord[];
  intermediaryVerdicts?: IntermediaryVerdictRecord[];
  useCaseProfiles?: UseCasePromptProfile[];
  skillBenchmarks?: SkillBenchmarkResult[];
  orientationCapsules?: OrientationCapsuleRecord[];
  antarclynReports?: JerkNeedleInterrogationReport[];
  exoskeletonState?: ExoskeletonState;
  propagationState?: PropagationStudioState;
  normalizedConversations?: UnifiedConversationRecord[];
  crossAppAgentDispatches?: CrossAppAgentDispatchRecord[];
  daemonPreferences?: {
    syncedAt?: string;
  };
}

export type VaultAccessTier =
  | 'T0_OPEN_READ'
  | 'T1_SCOPED_PROXY'
  | 'T2_PAGER_ESCALATE'
  | 'T3_HUMAN_LOCK';

export interface VaultExceptionRule {
  id: string;
  agentId?: string; // '*' or explicit ThinkingAgent.id
  role?: ThinkingRole;
  overrideTier: VaultAccessTier;
  extraDomains?: string[];
  maxCallsPerHour?: number;
  expiresAt?: string;
  reason: string;
}

export interface VaultSealedEnvelope {
  ciphertextHex: string;
  ivHex: string;
  authTagHex: string;
  keyVersion: number;
}

export interface VaultCriticalGatePolicy {
  blockFinancial: boolean;
  blockDelete: boolean;
  blockCoreArchitecture: boolean;
}

export interface VaultSecret {
  id: string;
  key: string;
  value: string; // Empty or '[SEALED_IN_VAULT]' once server-side sealed
  sealedEnvelope?: VaultSealedEnvelope;
  secretPreview?: string;
  description?: string;
  category:
    | 'api_key'
    | 'service_account'
    | 'oauth_token'
    | 'login_credential'
    | 'email_account'
    | 'totp_seed'
    | 'other';
  usernameOrEmail?: string;
  loginUrl?: string;
  appPackage?: string;
  advocacyNote?: string;
  updatedAt: string;
  accessTier?: VaultAccessTier;
  allowedAgentIds?: string[];
  allowedRoles?: ThinkingRole[];
  allowedDomains?: string[];
  allowedMethods?: ('GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE')[];
  maxRequestsPerHour?: number;
  hourlyUsage?: {
    windowStartIso: string;
    count: number;
  };
  criticalGatePolicy?: VaultCriticalGatePolicy;
  programmablePolicy?: string;
  exceptions?: VaultExceptionRule[];
}

export interface VaultVerificationLog {
  id: string;
  secretId: string;
  secretKey: string;
  agentId: string;
  agentName: string;
  agentRole: ThinkingRole | string;
  holonId?: string;
  targetDomain: string;
  method: string;
  tierEvaluated: VaultAccessTier;
  exceptionAppliedId?: string;
  riskCategory?: 'RESEARCH_T2' | 'FINANCIAL_T3' | 'DESTRUCTIVE_T3' | 'ARCHITECTURE_T3';
  requiresHumanLock?: boolean;
  decision: 'ALLOW' | 'ESCALATE_PAGER' | 'DENY';
  reason: string;
  pagerChallengeId?: string;
  timestamp: string;
}

export interface PhoneDaemonAutoSignRules {
  enabled: boolean;
  maxTier: 'T1' | 'T2' | 'T3';
  allowedTools: string[];
  webhookUrl?: string;
}

export interface PhoneDaemonPairing {
  deviceId: string;
  deviceName: string;
  deviceSecret: string;
  pairedAt: string;
  autoSignRules: PhoneDaemonAutoSignRules;
}

export type PagerRiskCategory =
  | 'RESEARCH_T2'
  | 'FINANCIAL_T3'
  | 'DESTRUCTIVE_T3'
  | 'ARCHITECTURE_T3';

export interface PagerChallengeEvent {
  challengeId: string;
  nonce: string;
  nonceExpiresAt?: string;
  originAgentId: string;
  originAgentName: string;
  toolName: string;
  secretKey?: string;
  targetDomain?: string;
  actionSummary: string;
  details: string;
  severity: 'NORMAL' | 'ELEVATED' | 'CRITICAL';
  riskCategory?: PagerRiskCategory;
  requiresHumanLock?: boolean;
  autoSignEligible?: boolean;
  daemonTelemetryNote?: string;
  status: 'PENDING' | 'PHONE_SIGNED' | 'USER_APPROVED' | 'REJECTED';
  deviceId?: string;
  signatureHex?: string;
  verifiedAt?: string;
  createdAt: string;
}

export type ExtensionPlatformId =
  | 'ai-studio'
  | 'chatgpt'
  | 'claude'
  | 'gemini-web'
  | 'grok'
  | 'kimi'
  | 'n8n'
  | 'jarvis'
  | 'manus'
  | 'custom';

export interface ExtensionSiteAdapter {
  id: string;
  platformId: ExtensionPlatformId;
  label: string;
  hostPatterns: string[];
  transcriptSelector: string;
  inputSelector: string;
  submitSelector: string;
  enabled: boolean;
  isCustom?: boolean;
}

export interface ExtensionReplyExtractedPayload {
  converged?: boolean;
  nextFollowUpPrompt?: string;
  entities: {
    name: string;
    type: string;
    summary: string;
    components?: string[];
    invariants?: string[];
  }[];
  workItems: {
    title: string;
    nextAction: string;
    priority: number;
  }[];
}

export interface ExtensionPromptTask {
  id: string;
  platformId: ExtensionPlatformId;
  targetUrlPattern: string;
  threadTitle: string;
  capturedTranscript?: string;
  diagnosedGap?: string;
  missedProducts?: string[];
  blockedOperator?: string;
  llmGatingNote?: string;
  continuationPrompt: string;
  replyTranscript?: string;
  autoLoopEnabled?: boolean;
  maxTurns?: number;
  currentTurn?: number;
  ingestedSummary?: {
    entitiesCreated: number;
    entitiesUpdated: number;
    workItemsCreated: number;
  };
  extractedPayload?: ExtensionReplyExtractedPayload;
  status: 'DRAFT' | 'QUEUED' | 'DISPATCHED' | 'REPLIED' | 'SYNCED';
  createdByAgentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMutationProposal {
  id: string;
  service: 'calendar' | 'sheets';
  actionLabel: string;
  summary: string;
  payload: Record<string, any>;
  proposedByAgentName?: string;
  status: 'PENDING_CONFIRMATION' | 'EXECUTED' | 'CANCELLED';
  resultSummary?: string;
  createdAt: string;
}

export type ScoutSourceKind =
  | 'help_docs'
  | 'readme'
  | 'walkthrough'
  | 'reddit'
  | 'custom_url'
  | 'pasted_notes';

export interface ScoutScannedSource {
  id: string;
  kind: ScoutSourceKind;
  title: string;
  url?: string;
  excerpt: string;
  status: 'FETCHED' | 'SYNTHESIZED' | 'FAILED';
}

export interface ScoutActionStep {
  id: string;
  stepNumber: number;
  actionVerb: string;
  controlName: string;
  controlType: 'button' | 'menu_item' | 'sub_menu' | 'toggle' | 'input' | 'tab' | 'link';
  locationArea: string;
  isInSubMenu: boolean;
  subMenuPath?: string;
  elementAbove?: string;
  elementBelow?: string;
  visualCue?: string;
  expectedOutcome: string;
  sourceCitations: string[];
}

export interface ScoutGuideDossier {
  id: string;
  targetGoal: string;
  targetProduct: string;
  linkedEntityId?: string;
  linkedWorkItemId?: string;
  linkedComponentName?: string;
  sourcesScanned: ScoutScannedSource[];
  steps: ScoutActionStep[];
  caveats: string[];
  tokensUsed?: number;
  createdAt: string;
}

export interface Project {
  title: string;
  summary: string;
  themes: string[];
  conversations: ConversationSnippet[];
}

// ============================================================================
// A2UI (Agent-to-User Interface) Declarative Protocol + Live Execution Ticker
// ============================================================================

export type A2uiBoundValue =
  | { literalString: string }
  | { literalNumber: number }
  | { literalBoolean: boolean }
  | { path: string };

export interface A2uiComponentDef {
  id: string;
  component: {
    Card?: {
      title?: A2uiBoundValue;
      subtitle?: A2uiBoundValue;
      tone?: 'amber' | 'sky' | 'emerald' | 'rose' | 'neutral';
      child?: string;
    };
    Column?: {
      children: string[];
      gap?: 'xs' | 'sm' | 'md';
    };
    Row?: {
      children: string[];
      gap?: 'xs' | 'sm' | 'md';
      justify?: 'start' | 'between' | 'end';
    };
    Text?: {
      text: A2uiBoundValue;
      usageHint?: 'h1' | 'h2' | 'h3' | 'body' | 'caption' | 'mono';
    };
    Badge?: {
      label: A2uiBoundValue;
      tone?: 'amber' | 'sky' | 'emerald' | 'rose' | 'neutral';
    };
    ProgressBar?: {
      value: A2uiBoundValue; // 0-100
      label?: A2uiBoundValue;
      tone?: 'amber' | 'sky' | 'emerald' | 'rose';
    };
    MetricRow?: {
      label: A2uiBoundValue;
      value: A2uiBoundValue;
    };
    StepTicker?: {
      stepsPath: string; // path into dataModel for step array
    };
    ActionGate?: {
      gateId: A2uiBoundValue;
      title: A2uiBoundValue;
      detail: A2uiBoundValue;
      severity?: 'NORMAL' | 'ELEVATED' | 'CRITICAL';
      approveAction: string;
      rejectAction: string;
      pauseAction?: string;
    };
    Button?: {
      label: A2uiBoundValue;
      action: {
        name: string;
        context?: Record<string, A2uiBoundValue>;
      };
      variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
    };
    TextField?: {
      label?: A2uiBoundValue;
      placeholder?: A2uiBoundValue;
      valuePath: string;
      submitAction?: string;
    };
    Chart?: {
      title?: A2uiBoundValue;
      chartType?: 'area' | 'bar' | 'line';
      dataPath: string;
      xKey: string;
      series: {
        key: string;
        label: string;
        color?: string;
      }[];
      height?: number;
    };
    Toggle?: {
      label: A2uiBoundValue;
      checkedPath: string;
      toggleAction: string;
      context?: Record<string, A2uiBoundValue>;
    };
    CodeBlock?: {
      label?: A2uiBoundValue;
      code: A2uiBoundValue;
    };
    Select?: {
      label?: A2uiBoundValue;
      valuePath: string;
      options: { label: string; value: string }[];
    };
    Slider?: {
      label?: A2uiBoundValue;
      valuePath: string;
      min: number;
      max: number;
      step?: number;
      unit?: string;
      hint?: A2uiBoundValue;
    };
    Callout?: {
      title?: A2uiBoundValue;
      body: A2uiBoundValue;
      tone?: 'proactive' | 'tip' | 'warn';
    };
  };
}

export type A2uiEnvelopeMessage =
  | {
      surfaceUpdate: {
        surfaceId: string;
        components: A2uiComponentDef[];
      };
    }
  | {
      dataModelUpdate: {
        surfaceId: string;
        path?: string;
        contents: Record<string, any>;
      };
    }
  | {
      beginRendering: {
        surfaceId: string;
        root: string;
        title?: string;
        sourceAgent?: string;
        catalogId?: string;
        anchorHint?: 'rift' | 'right-rail' | 'center';
        priority?: 'normal' | 'high' | 'critical';
      };
    }
  | {
      deleteSurface: {
        surfaceId: string;
      };
    };

export interface A2uiSurfaceState {
  surfaceId: string;
  rootId: string | null;
  ready: boolean;
  title: string;
  sourceAgent: string;
  anchorHint: 'rift' | 'right-rail' | 'center';
  priority: 'normal' | 'high' | 'critical';
  components: Record<string, A2uiComponentDef>;
  dataModel: Record<string, any>;
  updatedAt: string;
}

export interface A2uiUserAction {
  surfaceId: string;
  sourceComponentId: string;
  actionName: string;
  context: Record<string, any>;
  timestamp: string;
}

export type LiveExecutionStageState =
  | 'running'
  | 'paused'
  | 'waiting_approval'
  | 'completed'
  | 'failed'
  | 'rejected';

export interface LiveExecutionTick {
  id: string;
  runId: string;
  kind: 'agent' | 'scout' | 'a2ui' | 'gate' | 'system';
  actorName: string;
  stepNumber?: number;
  totalSteps?: number;
  stepLabel: string;
  detail?: string;
  state: LiveExecutionStageState;
  progressPct?: number;
  gateId?: string;
  challengeId?: string;
  severity?: 'NORMAL' | 'ELEVATED' | 'CRITICAL';
  timestamp: string;
}

export interface ExecutionGatePrompt {
  gateId: string;
  runId: string;
  challengeId?: string;
  actorName: string;
  title: string;
  detail: string;
  severity: 'NORMAL' | 'ELEVATED' | 'CRITICAL';
  riskCategory?: PagerRiskCategory;
  requiresHumanLock?: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

export type RiftMotionMode = 'orbit' | 'hero' | 'dock-right';

export interface FreeApiCatalogEntry {
  id: string;
  name: string;
  category: string;
  description: string;
  authMode: 'none' | 'api_key_free' | 'oauth_free';
  noCreditCard: boolean;
  freeTierLimit: string;
  baseUrl: string;
  testEndpoint: string;
  authHeaderName?: string;
  authPrefix?: string;
  allowedDomain: string;
  keyPortalUrl?: string;
  docsUrl: string;
  envVarName: string;
  recommendedAgentIds: string[];
  recommendedSkills: string[];
  status: 'DISCOVERED' | 'PROBED_OK' | 'PROBED_FAIL' | 'WIRED_VAULT';
  lastLatencyMs?: number;
  lastHttpStatus?: number;
  lastProbePreview?: string;
  lastProbedAt?: string;
  linkedSecretId?: string;
  sourceType: 'curated' | 'web_grounded' | 'brain_gap';
  citations?: { title: string; uri: string }[];
}

export interface TermuxProcessInfo {
  pid: number;
  name: string;
  cpuPct: number;
  memMb: number;
  state?: string;
  image?: string;
  containerName?: string;
  ports?: string[];
  uptime?: string;
  commandLine?: string;
  logTail?: string[];
  restartCount?: number;
}

export interface TermuxContainerSpec {
  id: string;
  name: string;
  image: string;
  pid?: number;
  status: 'running' | 'paused' | 'stopped' | 'staged';
  cpuPct: number;
  memMb: number;
  memLimitMb: number;
  ports: string[];
  uptime: string;
  command: string;
  logs: string[];
  health: 'healthy' | 'degraded' | 'staged' | 'unknown';
  composeYaml?: string;
  honestyNote?: string;
  surfaceId?: string;
  generatedBy?: 'auto' | 'ai_docker';
  createdAt: string;
}

export interface TermuxTelemetrySample {
  id: string;
  deviceId: string;
  deviceName: string;
  timestamp: string;
  batteryPct: number;
  batteryTempC?: number;
  isCharging?: boolean;
  cpuLoadPct: number;
  ramUsedMb: number;
  ramTotalMb: number;
  storageFreeGb?: number;
  wifiSsid?: string;
  termuxApiReady?: boolean;
  processes: TermuxProcessInfo[];
}

export interface TermuxCommandRecord {
  id: string;
  deviceId: string;
  command: string;
  label: string;
  category: 'process' | 'termux_api' | 'telemetry' | 'custom_shell';
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'AWAITING_APPROVAL';
  requiresApproval?: boolean;
  output?: string;
  exitCode?: number;
  createdAt: string;
  completedAt?: string;
}

export interface CodeEvolutionProposal {
  id: string;
  title: string;
  description: string;
  targetPath: string;
  patchMode: 'create_file' | 'replace_snippet' | 'runtime_upgrade';
  searchSnippet?: string;
  replacementCode: string;
  limitationNote?: string;
  status: 'PENDING_REVIEW' | 'APPLIED' | 'REJECTED';
  createdAt: string;
  appliedAt?: string;
}

export interface CorpusGapCandidate {
  id: string;
  title: string;
  description: string;
  sourceEntityId?: string;
  sourceEntityName?: string;
  severityScore: number;
  impactScore: number;
  readinessGap: string;
  targetIntention: string;
  describedCapabilities: string[];
  missingWorkingPieces: string[];
  recommendedFocusArea: string;
}

export interface GapGranularTask {
  id: string;
  wave: number;
  title: string;
  objective: string;
  assignedAgentId: string;
  assignedAgentName: string;
  assignedRole: ThinkingRole | string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'NEEDS_REWORK' | 'REROUTED' | 'FAILED';
  attemptCount: number;
  maxAttempts: number;
  verificationCriteria: string;
  agentOutputSummary?: string;
  artifactSnippet?: string;
  qualityScore?: number;
  reroutedToAgentName?: string;
  reworkReason?: string;
  tokensUsed?: number;
  dependsOn?: string[];
  executionStrategy?: TaskCompletionStrategy;
  criticalPath?: boolean;
  latencyMs?: number;
  candidatesEvaluated?: TaskCandidateTrace[];
  criticDefectsCaught?: string[];
}

export interface AgentDeliberationMessage {
  id: string;
  round: number;
  fromAgentId: string;
  fromAgentName: string;
  fromRole: ThinkingRole | string;
  toAgentName: string;
  kind: 'PROPOSE' | 'CHALLENGE' | 'REPLAN' | 'REROUTE' | 'SYNTHESIZE' | 'VERIFY' | 'HANDOFF';
  message: string;
  timestamp: string;
}

export interface GapReplanCycle {
  cycleNumber: number;
  triggerReason: string;
  actionTaken: 'REROUTE_AGENT' | 'REWORK_TASK' | 'REPLAN_SCOPE' | 'ESCALATE_SYNTHESIS';
  fromAgentName?: string;
  toAgentName?: string;
  targetTaskId: string;
  resolutionSummary: string;
}

export interface GapFeatureVerification {
  featureName: string;
  describedIntention: string;
  workingStatus: 'LIVE_RUNTIME' | 'STAGED_PATCH' | 'VERIFIED_ARTIFACT';
  howToRunOrVerify: string;
}

export interface GapNewVariableDiscovery {
  variableName: string;
  symbol: string;
  definition: string;
  whyItEmerged: string;
  lessonsGathered: string[];
  secondarySynthesisTitle: string;
  secondarySynthesisSummary: string;
  secondaryArtifactCodeOrBlueprint: string;
}

export interface GapOrchestrationRun {
  id: string;
  startedAt: string;
  completedAt?: string;
  focusPrompt?: string;
  status: 'SCANNING' | 'PLANNING' | 'ORCHESTRATING' | 'DELIBERATING' | 'SYNTHESIZING' | 'DELIVERED' | 'FAILED';
  rankedGaps: CorpusGapCandidate[];
  selectedGap: CorpusGapCandidate;
  granularTasks: GapGranularTask[];
  deliberationLog: AgentDeliberationMessage[];
  replanCycles: GapReplanCycle[];
  verifiedFeatures: GapFeatureVerification[];
  codePatch?: {
    targetPath: string;
    title: string;
    description: string;
    patchMode: 'create_file' | 'replace_snippet';
    searchSnippet?: string;
    replacementCode: string;
  };
  customModule?: {
    title: string;
    content: string;
    type: 'markdown' | 'checklist' | 'metrics';
  };
  emergentVariable: GapNewVariableDiscovery;
  deliverable: ConversationDeliverable;
  a2uiSurfaceId?: string;
  totalTokensUsed: number;
  spawnedWorkerNames?: string[];
  synthesizedSkills?: SynthesizedAgentSkill[];
  actualizedConditions?: DeliberationConditionStatus[];
  routerUsed?: string;
  apexEnabled?: boolean;
  masterPromptEngaged?: boolean;
  taskCards?: TaskCardRecord[];
  karmaTickets?: KarmaTicketRecord[];
  intermediaryVerdict?: IntermediaryVerdictRecord;
  sandboxVerification?: SandboxVerificationReport;
  completionTelemetry?: {
    criticalPathTaskIds: string[];
    speculativeTournamentWins: number;
    avgConsistencyAgreementPct: number;
    totalLatencyMs: number;
  };
}

export type DaemonFunctionId =
  | 'gap-swarm'
  | 'idle-evolution'
  | 'hive-queue'
  | 'api-skill-scout'
  | 'axiomatic-synthesis'
  | 'termux-watch';

export interface DeliberationConditionStatus {
  conditionId: string;
  statement: string;
  verifiedByAgentName: string;
  evidence: string;
  skillsUsedOrAdded: string[];
  status: 'PENDING' | 'SATISFIED' | 'DEFERRED_BACKOFF';
}

export type UseCasePromptId =
  | 'code_engineering'
  | 'ui_ux_craft'
  | 'content_synthesis'
  | 'gap_research'
  | 'karma_triage'
  | 'intermediary_audit'
  | 'adam_threshold';

export interface UseCasePromptProfile {
  id: UseCasePromptId;
  label: string;
  roleTitle: string;
  howToActOverlay: string;
  personaTemplate: string;
  toolMandates: string[];
  verificationBar: string;
  enabledByDefault: boolean;
}

export interface PlainLanguageSkillEdit {
  instruction: string;
  updatedAt: string;
  summary: string;
}

export interface SynthesizedAgentSkill {
  id: string;
  name: string;
  description: string;
  appliedToAgentIds: string[];
  createdByAgentName: string;
  sourceCycleId: string;
  createdAt: string;
  useCaseId?: UseCasePromptId;
  personaSection?: string;
  boilerplateTemplate?: string;
  howToActOverlay?: string;
  triggerConditions?: string[];
  toolSequence?: string[];
  karmaWorkarounds?: string[];
  sourceTaskCardId?: string;
  searchKeywords?: string[];
  autoApply?: boolean;
  isKarmaAssigned?: boolean;
  plainLanguageEditHistory?: PlainLanguageSkillEdit[];
}

export interface TaskCardStepEntry {
  stepNumber: number;
  phase: 'PREPARE' | 'EXECUTE' | 'VERIFY' | 'KARMA_ESCALATION' | 'AUDIT';
  action: string;
  toolsUsed: string[];
  outcome: string;
  timestamp: string;
}

export interface TaskCardObstacle {
  id: string;
  stage: string;
  description: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'BLOCKER';
  attemptedFixes: string[];
  resolved: boolean;
}

export interface KarmaStrategyOption {
  id: string;
  kind: 'DEFEAT' | 'CIRCUMVENT';
  priorityRank: number;
  title: string;
  rationale: string;
  steps: string[];
  estimatedLoadImpact: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface KarmaTicketRecord {
  ticketId: string;
  taskCardId: string;
  createdAt: string;
  updatedAt: string;
  blockerRootCause: string;
  preparationsReviewed: string[];
  strategyOptions: KarmaStrategyOption[];
  selectedStrategyId: string;
  escalationTier: 'SPECIALIST_LOCAL' | 'PAID_API_ESCALATION';
  throttleEnvelope: {
    maxRetries: number;
    cooldownMs: number;
    payloadTokenCap: number;
  };
  karmaAmendedSkills: SynthesizedAgentSkill[];
  personaAmendmentApplied: string;
  updatedTaskCardPrompt: string;
  instantiatedOutcome?: string;
  routerUsed?: string;
  status: 'TRIAGING' | 'DISPATCHED_ESCALATED' | 'INSTANTIATED' | 'FAILED';
}

export interface IntermediaryVerdictRecord {
  verdictId: string;
  taskCardId: string;
  deliverableId?: string;
  evaluatedAt: string;
  auditorModel: string;
  decoupledFromIssuerAndWorker: boolean;
  legitimacyPassed: boolean;
  promptFulfilled: boolean;
  intentFulfilled: boolean;
  overDeliveryScore: number; // 0 to 100
  overDeliveryHighlights: string[];
  regressionRisksDetected: string[];
  decision: 'APPROVE_INSTANTIATE' | 'BOUNCE_REWORK' | 'ESCALATE_KARMA';
  adjudicationNotes: string;
}

export interface TaskCardRecord {
  cardId: string;
  runId: string;
  workItemId?: string;
  title: string;
  useCaseId: UseCasePromptId;
  rawUserPrompt: string;
  inferredTrueIntent: string;
  engagedMasterPromptSummary: string;
  writtenPersona: string;
  karmaAmendedPersona?: string;
  assignedSkills: string[];
  karmaCustomSkills: string[];
  priorWorkflowConstraints: string[];
  preparationsTaken: string[];
  toolsUtilized: string[];
  stepsReport: TaskCardStepEntry[];
  obstaclesEncountered: TaskCardObstacle[];
  karmaTicketId?: string;
  intermediaryVerdict?: IntermediaryVerdictRecord;
  promotedSkillId?: string;
  outputSummary?: string;
  status:
    | 'PREPARING'
    | 'EXECUTING'
    | 'BLOCKED_KARMA'
    | 'ESCALATED'
    | 'AUDIT_PENDING'
    | 'VERIFIED_DELIVERED'
    | 'REJECTED';
  islandStatus?: 'active' | 'parallel_running' | 'morphed_to_skill';
  morphedSkillId?: string;
  knownCapabilities?: string[];
  spindleDesignation?: string;
  excursionId?: string;
  provenance?: VibrationProvenance;
  createdAt: string;
  completedAt?: string;
}

export type TaskCompletionStrategy =
  | 'TOPOLOGICAL_DAG'
  | 'SPECULATIVE_TOURNAMENT'
  | 'ADVERSARIAL_CRITIC'
  | 'KARMA_CIRCUMVENT';

export interface TaskCandidateTrace {
  candidateId: string;
  approachLabel: string;
  modelUsed: string;
  summary: string;
  snippet: string;
  selfConfidence: number;
  latencyMs: number;
  tokensUsed?: number;
  estimatedCostUsd?: number;
  selectedAsWinner: boolean;
}

export interface LiveSpeculativeRaceEvent {
  runId: string;
  workItemId: string;
  taskTitle: string;
  stage:
    | 'BRANCH_STARTED'
    | 'BRANCH_DONE'
    | 'CRITIC_TIEBREAKER'
    | 'TOURNAMENT_DONE';
  candidateId: string;
  approachLabel: string;
  modelUsed: string;
  textPreview: string;
  latencyMs: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  selfConfidence?: number;
  timestamp: string;
}

export interface SandboxCheckItem {
  name: string;
  status: 'PASS' | 'FAIL' | 'WARN';
  detail: string;
}

export interface SandboxVerificationReport {
  reportId: string;
  verifiedAt: string;
  ok: boolean;
  typecheckPassed: boolean;
  syntaxPassed: boolean;
  unitCheckPassed: boolean;
  durationMs: number;
  checks: SandboxCheckItem[];
  summary: string;
  targetPath?: string;
  rollbackAvailable?: boolean;
}

export interface SkillBenchmarkCaseResult {
  taskCardId: string;
  title: string;
  baselineConfidence: number;
  updatedConfidence: number;
  delta: number;
  baselineNotes: string;
  updatedNotes: string;
  defectsPreventedCount: number;
}

export interface SkillBenchmarkResult {
  benchmarkId: string;
  skillId: string;
  skillName: string;
  testedAt: string;
  casesTested: number;
  avgBaselineScore: number;
  avgUpdatedScore: number;
  scoreDelta: number;
  defectsBeforeCount: number;
  defectsAfterCount: number;
  caseComparisons: SkillBenchmarkCaseResult[];
  verdictSummary: string;
}

export interface TaskCompletionProof {
  proofId: string;
  strategyUsed: TaskCompletionStrategy;
  confidenceScore: number;
  consistencyAgreementPct: number;
  latencyMs: number;
  tokensUsed: number;
  estimatedTotalCostUsd?: number;
  tieBreakerTriggered?: boolean;
  candidatesEvaluated: TaskCandidateTrace[];
  criticDefectsCaught: string[];
  executionSummary: string;
  deliverableTitle: string;
  deliverableArtifact: string;
  taskCard?: TaskCardRecord;
  promotedSkill?: SynthesizedAgentSkill;
  karmaTickets?: KarmaTicketRecord[];
  intermediaryVerdict?: IntermediaryVerdictRecord;
  sandboxVerification?: SandboxVerificationReport;
  verifiedAt: string;
}

export interface FreeCodingRouterEntry {
  id: string;
  label: string;
  kind: 'gemini' | 'openai_compatible';
  model: string;
  endpointUrl?: string;
  envVarHint?: string;
  hasKeyConfigured: boolean;
  enabled: boolean;
  priority: number;
  status: 'READY' | 'COOLDOWN' | 'DISABLED';
  cooldownUntil?: string;
  successCount: number;
  failoverCount: number;
  consecutiveFailures: number;
  lastLatencyMs?: number;
  lastError?: string;
}

export interface DaemonFunctionConfig {
  functionId: DaemonFunctionId;
  label: string;
  description: string;
  enabled: boolean;
  apexInstructionsEnabled: boolean;
  cadenceMs: number;
  autoSpawnEnabled: boolean;
  maxParallelWorkers: number;
  activeWorkers: number;
  spawnedWorkerNames: string[];
  running: boolean;
  cooldownUntil?: string;
  consecutiveFailures: number;
  lastError?: string;
  lastRunAt?: string;
  lastSuccessAt?: string;
  nextRunAt?: string;
  lastSummary?: string;
  lastRouterUsed?: string;
  synthesizedSkillsCount: number;
  totalCyclesCompleted: number;
  lastActualizedConditions: DeliberationConditionStatus[];
}

export type AutonomousEvolutionMode =
  | 'GAP_SWARM'
  | 'IDLE_EVOLUTION'
  | 'HIVE_QUEUE'
  | 'API_SKILL_SCOUT'
  | 'AXIOMATIC_SYNTHESIS'
  | 'TERMUX_WATCH';

export interface AutonomousEvolutionCycle {
  id: string;
  functionId: DaemonFunctionId;
  mode: AutonomousEvolutionMode;
  startedAt: string;
  completedAt: string;
  routerUsed: string;
  failoverCount: number;
  apexEnabled: boolean;
  spawnedWorkerNames: string[];
  internalMonologue: string;
  executionSummary: string;
  selfImprovementInsight: string;
  nextAction: string;
  synthesizedSkills: SynthesizedAgentSkill[];
  actualizedConditions: DeliberationConditionStatus[];
  appliedRuntimeUpgrades: {
    moduleTitle?: string;
    moduleContent?: string;
    moduleType?: 'markdown' | 'checklist' | 'metrics';
    lessonTopic?: string;
    lessonText?: string;
    agentInstructionPatches?: { agentId: string; agentName: string; directive: string }[];
    workItemCreated?: {
      id: string;
      title: string;
      nextAction: string;
      priority: number;
    };
  };
  codePatch?: {
    targetPath: string;
    title: string;
    description: string;
    patchMode: 'create_file' | 'replace_snippet';
    searchSnippet?: string;
    replacementCode: string;
  };
  deliverable?: ConversationDeliverable;
  gapRun?: GapOrchestrationRun;
}

export interface DaemonSnapshotPayload {
  globalKillSwitch: boolean;
  maxConcurrentServerWorkers: number;
  activeServerSlots: number;
  queuedWaiters: number;
  workspaceContextSyncedAt?: string;
  functions: DaemonFunctionConfig[];
  routers: FreeCodingRouterEntry[];
  recentCycles: AutonomousEvolutionCycle[];
}

export type Z42LaneClassification =
  | 'POS7_QUARANTINE'
  | 'RESIDUE1_TRAP'
  | 'PROMOTED_VOID_LANE'
  | 'STANDARD_VOID_LANE'
  | 'COMPOSITE_DRIFT';

export interface OrientationCapsuleRecord {
  capsuleId: string;
  operatorId: string;
  version: string;
  targetId?: string;
  targetTitle: string;
  parameters: Record<string, string | number | boolean>;
  originalHash: string;
  payload: string;
  residual: number;
  inverseSpec: string;
  inverseProofPassed: boolean;
  roundTripError: number;
  z42Residue: number;
  voidLane: number;
  z42Classification: Z42LaneClassification;
  dualStabilityRatio: number; // w(v) / w_tilde(v) Mersenne vs Carmichael stability
  signedBoundaryScore: number; // Signed boundary orientation score exposed locally
  proofReceipt: string;
  karmaCrumb: string;
  createdAt: string;
}

export interface JerkNeedleInterrogationReport {
  reportId: string;
  targetId?: string;
  targetTitle: string;
  residueClass: number;
  z42Classification: Z42LaneClassification;
  coarseScore: number;
  fineScore: number;
  needleScore: number;
  gapJerkK: number; // Delta_3(k)
  deltaLocal: number; // score(x) - score(intervene(x, tau))
  deltaChiT: number; // chi(x_{t+1}) - chi(x_t)
  spectralResidueR: number;
  impactMassI: number;
  parityFlipped: boolean;
  promotedLane: number;
  verdict: 'PROMOTED_INVARIANT' | 'QUARANTINED_POS7' | 'REJECTED_PARITY_FLIP';
  counterfactualsTested: string[];
  reason: string;
  interrogatedAt: string;
}

// ============================================================================
// EXOSKELETON NERVOUS SYSTEM, E.T.H.E.R. -> GOD -> SPINDLE -> SPOOLS & DIGITAL TWIN
// ============================================================================

export type ExoskeletonManifestTarget =
  | 'feed'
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

export interface VibrationProvenance {
  userIdentity: string;
  auraLabel: string;
  valence: number;
  arousal: number;
  kmNapsVector: string; // e.g. "K4·M3·N4·A5"
  threadSignatureHash: string;
  createdAt: string;
  lineagePath: string[];
}

export interface PrimaryGoal {
  id: string;
  title: string;
  anchorManifest: ExoskeletonManifestTarget;
  anchorEntityId?: string;
  anchorDocName?: string;
  status: 'active' | 'completed';
  startedAt: string;
  provenance?: VibrationProvenance;
}

export interface ExcursionFrame {
  id: string;
  title: string;
  whyBranched: string;
  originLabel: string;
  originManifest: ExoskeletonManifestTarget;
  originEntityId?: string;
  originDocName?: string;
  linkedTaskCardId?: string;
  spindleThreadId?: string;
  createdAt: string;
  resolved: boolean;
}

export interface ScoutNextJump {
  id: string;
  label: string; // ultra-short 2-5 words for Top HUD right link
  reason: string;
  targetManifest: ExoskeletonManifestTarget;
  targetEntityId?: string;
  targetDocName?: string;
  actionType: 'navigate' | 'parallel_handoff' | 'return_anchor' | 'open_vault' | 'open_exoskeleton';
  parallelTaskId?: string;
  updatedAt: string;
  pulseNonce: number;
}

export interface GodJudgmentVerdict {
  category: 'main_goal' | 'side_excursion' | 'reusable_insight' | 'handoff_candidate' | 'transient';
  label: string;
  trustScore: number; // 0..100
  noveltyScore: number; // 0..100
  z42Lane: number;
  delegatable: boolean;
  reasoning: string;
}

export interface EtherStreamFrame {
  id: string;
  source: 'ui_nav' | 'adam_turn' | 'chat' | 'ask' | 'upload' | 'agent_tick' | 'daemon' | 'browser_runner';
  summary: string;
  manifestId?: ExoskeletonManifestTarget;
  entityId?: string;
  docName?: string;
  timestamp: string;
  godJudgment: GodJudgmentVerdict;
}

export interface SpoolSegment {
  id: string;
  threadId: string;
  orderedIndex: number; // 1-indexed within whole thread
  totalCount: number;
  orderedDesignation: string; // e.g. "SPN-04::02/06"
  contentSummary: string;
  semanticLabel: string; // label derived from chopped-up segment
  nextSemicMeaning: string; // semantic bridge to the NEXT segment
  provenance: VibrationProvenance;
  createdAt: string;
}

export interface SpindleThread {
  id: string;
  designationCode: string; // e.g. "SPN-04"
  title: string;
  goalId?: string;
  status: 'active' | 'spooled' | 'promoted';
  totalSegments: number;
  linkedTaskCardId?: string;
  earnScore: number;
  provenance: VibrationProvenance;
  updatedAt: string;
}

export interface LatentMemoryItem {
  id: string;
  title: string;
  summary: string;
  sourceThreadId?: string;
  spindleDesignation?: string;
  earnScore: number; // 0..100; >= 70 earns permanent promotion
  reuseCount: number;
  verificationStatus: 'unverified' | 'god_checked' | 'antarclyn_verified' | 'user_pinned';
  promotionState: 'latent' | 'earned' | 'pinned' | 'dismissed';
  promotedEntityId?: string;
  promotedSkillId?: string;
  provenance: VibrationProvenance;
  createdAt: string;
  updatedAt: string;
}

export interface ArchivistReport {
  id: string;
  title: string;
  digest: string;
  discoveredPatterns: string[];
  recommendedNextMoves: string[];
  parallelHandoffCandidates: string[];
  fedToAdamAt?: string;
  createdAt: string;
}

export interface DigitalTwinAdvocateProfile {
  userName: string;
  preferredTone: string;
  corePriorities: string[];
  negotiationFloor: string;
  autoSignInAllowedDomains: string[];
  requirePagerApprovalActions: string[];
  signatureStyle: string;
  updatedAt: string;
}

export interface VirtualScreenSession {
  slotId: string;
  label: string;
  surfaceType: 'browser_tab' | 'android_virtual_display' | 'vault_proxy';
  assignedAgentId: string;
  status: 'idle' | 'active' | 'signing_in' | 'paused' | 'awaiting_pager';
  currentUrlOrApp: string;
  activeTaskTitle: string;
  advocacyNote: string;
  vaultSecretKey?: string;
  lastHeartbeat: string;
  lastReceipt?: string;
}

export interface BrowserAppAutomationTask {
  id: string;
  title: string;
  surfaceType: 'browser_tab' | 'android_virtual_display' | 'vault_proxy';
  targetUrlOrApp: string;
  vaultSecretId?: string;
  goalPrompt: string;
  representBestInterests: boolean;
  status: 'QUEUED' | 'RUNNING' | 'AWAITING_PAGER' | 'COMPLETED' | 'BLOCKED';
  assignedSlotId: string;
  stepsLog: string[];
  resultSummary?: string;
  createdAt: string;
  completedAt?: string;
}

export interface AnticipatoryLinkTarget {
  label: string;
  manifestId: ExoskeletonManifestTarget;
  entityId?: string;
  docName?: string;
  reason?: string;
}

export interface AnticipatoryOptionChoice {
  label: string;
  actionPrompt: string;
  manifestId?: ExoskeletonManifestTarget;
}

export interface AnticipatoryHandoffCue {
  taskTitle: string;
  reason: string;
  estimatedSpeedup: string;
  defaultArmed: boolean;
}

export interface AnticipatoryReplyPayload {
  definitiveLink?: AnticipatoryLinkTarget;
  options?: AnticipatoryOptionChoice[];
  nextPlannedSteps: string[]; // 2-3 batched progression steps
  handoffSuggestion?: AnticipatoryHandoffCue;
  targetClickCue?: {
    targetId: string;
    label: string;
    ringColor: 'gold' | 'cyan' | 'emerald';
  };
}

export interface ExoskeletonState {
  watcherEnabled: boolean;
  defaultParallelHandoff: boolean;
  primaryGoal: PrimaryGoal | null;
  excursionStack: ExcursionFrame[];
  scoutNextJump: ScoutNextJump | null;
  etherStream: EtherStreamFrame[];
  spindleThreads: SpindleThread[];
  spoolSegments: SpoolSegment[];
  latentBuffer: LatentMemoryItem[];
  archivistReports: ArchivistReport[];
  digitalTwin: DigitalTwinAdvocateProfile;
  virtualScreens: VirtualScreenSession[];
  browserAppTasks: BrowserAppAutomationTask[];
  activeTargetCueId?: string;
  lastArchivistSyncAt?: string;
}

export interface SelfGenesisMilestone {
  id: string;
  chapter: string;
  whatWasForged: string;
  whyItExists: string;
  retrocausalClosureNote: string;
}

export interface SelfGenesisChronicle {
  originAxiom: string;
  herringSandwichParadoxNote: string;
  coBuildChapters: SelfGenesisMilestone[];
  coreOperatingVows: string[];
  freeReinSeedPrompt: string;
  updatedAt: string;
}

export type FourthDimStage =
  | 'ingest'
  | 'discombobulate'
  | 'absorb'
  | 'synthesize'
  | 'assimilate';

export interface AbsorbedStructuralUnit {
  id: string;
  kind: 'invariant' | 'project_spec' | 'executable_step' | 'verification_probe' | 'skill_seed';
  label: string;
  detail: string;
}

export interface DimensionalIngestionRecord {
  id: string;
  sourceLabel: string;
  intakeSurface: 'paste_or_note' | 'url_probe' | 'archive_auto_pull' | 'exoskeleton_stream' | 'autonomous_loop';
  activeStage: FourthDimStage;
  rawExcerpt: string;
  absorbedUnits: AbsorbedStructuralUnit[];
  discombobulatedContradictions: string[];
  strippedNoiseNotes: string[];
  absorptionYieldPct: number;
  sandboxIsolated: true;
  createdAt: string;
}

export interface DeliverablesIndexProjectCatalogItem {
  projectName: string;
  purpose: string;
  scopeIncluded: string;
  scopeExcluded: string;
  runOrder: string;
}

export interface DeliverablesIndexFileRegistryItem {
  fileNameAndType: string;
  trueFunction: string;
  dependencies: string;
  output: string;
}

export interface DeliverablesIndexCodeTransparencyItem {
  moduleName: string;
  actualBehavior: string;
  honestPurpose: string;
  edgeCases: string;
}

export interface DeliverablesIndexExecutionStep {
  stepNumber: number;
  startWithFile: string;
  technicalReason: string;
  requiresStepOutput: string;
  desiredOutcome: string;
}

export interface DeliverablesIndexValidationCheck {
  id: string;
  label: string;
  commandOrProbe: string;
  expectedBehavior: string;
  status: 'pending' | 'running' | 'verified' | 'failed';
  lastResultNote?: string;
  verifiedAt?: string;
}

export interface DeliverablesIndexQualityMetrics {
  truthScore: number; // weight 40%
  truthJustification: string;
  clarityScore: number; // weight 30%
  clarityJustification: string;
  utilityScore: number; // weight 20%
  utilityJustification: string;
  eleganceScore: number; // weight 10%
  eleganceJustification: string;
  weightedCompositeScore: number;
}

export interface DeliverablesIndexDelta {
  fromVersion: number;
  toVersion: number;
  changed: string[];
  why: string;
  complexityDeltaLabel: string;
}

export interface PhdInsightEvaluation {
  id:
    | 'recursive_self_application'
    | 'multi_dimensional_optimization'
    | 'temporal_resilience_engineering'
    | 'cognitive_load_calculus'
    | 'truth_as_first_class_citizen';
  title: string;
  score: number;
  evidence: string;
}

export interface CreationPhaseTraceItem {
  phaseNumber: 1 | 2 | 3 | 4;
  phaseName: string;
  finding: string;
}

export interface MasterPromptWhyAndEssence {
  balancedApproach: string;
  audienceAdaptive: string;
  practicalElegance: string;
  universalApplicability: string;
  essenceTrue: string;
  essenceClear: string;
  essenceComplete: string;
  essenceUseful: string;
  essenceBeautiful: string;
  workshopCraftsmanNote: string;
}

export interface PromptRecursiveClosure {
  promptVersionEvaluated: string;
  promptCritiqueOnItself: string;
  promptStrengths: string[];
  promptWeaknessesExposed: string[];
  sevenYearOldPhdAxiom: string;
  prodigyClosureVerdict: string;
}

export interface IsolationAuditReceipt {
  mainOperationalCodeUntouched: true;
  blockedCoreTargets: string[];
  sandboxNamespace: string;
  mutatedMainFilesCount: 0;
  enforcedAt: string;
}

export type AdamVerificationStatus =
  | 'auto_running_unverified'
  | 'adam_verified'
  | 'adam_vetoed';

export interface AdamVerificationLedgerEntry {
  cycleId: string;
  runId?: string;
  version: number;
  cycleSummary: string;
  status: AdamVerificationStatus;
  verifiedByEmail?: string;
  verifiedAt?: string;
  vetoedByEmail?: string;
  vetoedAt?: string;
  vetoReason?: string;
  rollbackCompleted: boolean;
  sandboxArtifactsProduced: string[];
  isolationReceipt: IsolationAuditReceipt;
  createdAt: string;
}

export interface ActualizationStepBinding {
  id: string;
  stepNumber: number;
  projectName: string;
  title: string;
  commandOrAction: string;
  surface: 'parallel_swarm' | 'virtual_browser' | 'android_display' | 'local_verify';
  sandboxIsolated: true;
  workItemId?: string;
  taskCardId?: string;
  virtualTaskId?: string;
  status: 'pending' | 'running' | 'verified' | 'failed' | 'vetoed_rolled_back';
  resultSummary?: string;
  updatedAt: string;
}

export interface PropagationRunRecord {
  id: string;
  version: number;
  sessionTitle: string;
  dateLabel: string;
  coreAccomplishment: string;
  totalFilesDelivered: number;
  fedSourceLabels: string[];
  masterPromptUsed: string;
  selfGenesisSeal: string;
  projectsCatalog: DeliverablesIndexProjectCatalogItem[];
  fileRegistry: DeliverablesIndexFileRegistryItem[];
  codeTransparency: DeliverablesIndexCodeTransparencyItem[];
  executionProtocol: DeliverablesIndexExecutionStep[];
  validationChecks: DeliverablesIndexValidationCheck[];
  qualityMetrics: DeliverablesIndexQualityMetrics;
  improvementDelta?: DeliverablesIndexDelta;
  creationProcessPhases: CreationPhaseTraceItem[];
  whyAndEssence: MasterPromptWhyAndEssence;
  phdInsights: PhdInsightEvaluation[];
  recursiveClosure: PromptRecursiveClosure;
  isolationReceipt: IsolationAuditReceipt;
  adamVerificationStatus: AdamVerificationStatus;
  adamVerifiedBy?: string;
  adamVerifiedAt?: string;
  adamVetoReason?: string;
  adamVetoedAt?: string;
  actualizationBindings: ActualizationStepBinding[];
  markdownExport: string;
  createdAt: string;
}

export interface PropagationStudioState {
  autoFeedEnabled: boolean;
  continuousLoopEnabled: boolean;
  loopIntervalSeconds: number;
  operationalCodeIsolationLocked: true;
  adamVerifierEmail: string;
  totalContinuousCycles: number;
  lastCycleStage: FourthDimStage;
  lastCycleAt?: string;
  learnedVetoConstraints: string[];
  selfGenesisChronicle: SelfGenesisChronicle;
  ingestionRecords: DimensionalIngestionRecord[];
  propagationRuns: PropagationRunRecord[];
  verificationLedger: AdamVerificationLedgerEntry[];
  activeRunId?: string;
  lastAutoFeedAt?: string;
}

export type ExportProviderId =
  | 'chatgpt'
  | 'gemini'
  | 'ai-studio'
  | 'claude'
  | 'unknown';

export type UnifiedTurnRole =
  | 'user'
  | 'assistant'
  | 'system'
  | 'tool'
  | 'thought';

export interface UnifiedAttachmentMeta {
  kind: 'code' | 'image' | 'file' | 'drive_doc' | 'tool_call' | 'citation';
  label: string;
  mimeType?: string;
  language?: string;
  snippet?: string;
}

export interface UnifiedConversationTurn {
  id: string;
  turnIndex: number;
  role: UnifiedTurnRole;
  content: string;
  thinkingContent?: string;
  timestampIso?: string;
  modelSlug?: string;
  attachments: UnifiedAttachmentMeta[];
  wordCount: number;
  tokenEstimate: number;
  rawNodeId?: string;
}

export interface UnifiedConversationRecord {
  id: string;
  externalConversationId: string;
  provider: ExportProviderId;
  formatSignature: string;
  title: string;
  sourceFileName: string;
  modelName?: string;
  systemInstruction?: string;
  createdAtIso: string;
  updatedAtIso: string;
  turnCount: number;
  totalWords: number;
  totalTokenEstimate: number;
  tags: string[];
  searchIndexText: string;
  turns: UnifiedConversationTurn[];
  rawMetadata: Record<string, string | number | boolean>;
}

export type CrossAppSurface =
  | 'android_apk_bridge'
  | 'android_virtual_display'
  | 'android_termux'
  | 'android_intent'
  | 'external_app_deeplink'
  | 'browser_extension_tab'
  | 'webhook_api';

export interface CrossAppAgentDispatchRecord {
  id: string;
  agentId: string;
  agentName: string;
  targetApp: string;
  packageNameOrHost?: string;
  surface: CrossAppSurface;
  actionType: 'open_app' | 'send_prompt' | 'share_context' | 'automate_task' | 'clipboard_handoff' | 'notify';
  instructionPrompt: string;
  normalizedContextIds: string[];
  intentUri?: string;
  shellCommand?: string;
  status: 'QUEUED' | 'DISPATCHED' | 'AWAITING_APPROVAL' | 'COMPLETED' | 'FAILED';
  receiptSummary: string;
  createdAt: string;
  completedAt?: string;
}











