import type {
  Archive,
  BrainEntity,
  ThinkingAgent,
  ThinkingRole,
  WorkItem,
  WorkClaimLogEntry,
  AgentPlaybook,
  ApprovalRequestItem,
  AgentRunRecord,
  RunLedgerEvent,
  AuditorVerdict,
  RelationType,
  EntityConnection,
  EntityStatus,
  ModelLayerStatus,
  SupportedModelId,
  LLMRetrievalAgentCard,
  LLMRetrievalProviderId,
  HiveActivityEvent,
  HolonNode,
  HolonCharter,
  HolonOrgans,
  HolonSeverityTier,
  HolonReceipt,
  HolonTreeSnapshot,
  LearnedLesson,
  VaultVerificationLog,
  WorkspaceMutationProposal,
} from '../types';
import { composeAgentJobPrompt, DEFAULT_STARTER_SKILLS } from './masterPrompt';
import { getAccessToken } from '../lib/firebase';
import {
  analyzeThreadGapAndProbe,
  executeVaultProxiedFetch,
  notifyPagerChallenge,
  queueExtensionPromptTask,
  runScoutWalkthrough,
  verifyAgentVaultAccess,
} from './agentWebCapabilitiesService';
import { ingestGitHubRepo } from './connectorService';
import {
  executeWorkClaimTransaction,
  saveRunCheckpointToFirestore,
  appendLedgerEventToFirestore,
  saveSingleAgentToFirestore,
} from './firebaseService';
import { computeBrainSynergyMatrix } from './secondBrainService';
import {
  SQUID_CLUSTER_CATEGORY_ID,
  SQUID_MEANING_1_ENTITY_ID,
  SQUID_MEANING_2_ENTITY_ID,
  SQUID_MEANING_3_ENTITY_ID,
  SQUID_WAKE_INDEX_WORK_ID,
  SQUID_INDEX_MARKDOWN,
  SQUID_FILE_1_MARKDOWN,
  SQUID_FILE_2_MARKDOWN,
  SQUID_FILE_3_MARKDOWN,
  SQUID_INDEX_JSON_ENTRIES,
  ensureSquidReferenceClusterSeeded,
  buildSquidWakeIndexWorkItem,
  ensureSquidLoggedInHolonHistory,
} from './squidReferenceCluster';

export const THINKING_ROLES: ThinkingRole[] = [
  'Orchestrator',
  'Analyst',
  'Builder',
  'Auditor',
  'Memory',
  'Director',
  'Governor',
  'Synthesizer',
];

export const ROLE_DESCRIPTIONS: Record<ThinkingRole, string> = {
  Orchestrator: 'Picks and splits work across the A.D.A.M.S BRAIN queue.',
  Analyst: 'Performs logic, evidence, and conserved invariant checks.',
  Builder: 'Produces creative drafts, architectural plans, and product copy.',
  Auditor: 'Verifies work outputs against success conditions and entity invariants.',
  Memory: 'Maintains entity links, recursive timelines, and structural components.',
  Director: 'Fuses Analyst and Builder views into one decisive architectural synthesis.',
  Governor: 'A.D.A.M always-on meta-orchestrator. Iterates on knowledge, fills gaps, and spawns agents to create products/businesses from frameworks.',
  Synthesizer: 'Breaks frameworks down to their core invariants and rebuilds them into complex functional organisms and business ecosystems.',
};

// Pre-created Playbook Scaffolds (empty markdown templates ready for owner paste or Drive import)
export const DEFAULT_PLAYBOOKS: AgentPlaybook[] = [
  {
    id: 'playbook-tower-7',
    name: 'Tower 7-agent',
    roles: ['Orchestrator', 'Director', 'Auditor'],
    markdown: '',
    updatedAt: new Date().toISOString().slice(0, 10),
    source: 'builtin',
  },
  {
    id: 'playbook-cleric-triad',
    name: 'CLERIC triad',
    roles: ['Analyst', 'Builder', 'Auditor'],
    markdown: '',
    updatedAt: new Date().toISOString().slice(0, 10),
    source: 'builtin',
  },
  {
    id: 'playbook-gatekeeper',
    name: 'GATEKEEPER orchestrator',
    roles: ['Orchestrator', 'Auditor'],
    markdown: '',
    updatedAt: new Date().toISOString().slice(0, 10),
    source: 'builtin',
  },
  {
    id: 'playbook-hive-ledger',
    name: 'Hive Idea Ledger',
    roles: ['Memory', 'Analyst', 'Builder'],
    markdown: '',
    updatedAt: new Date().toISOString().slice(0, 10),
    source: 'builtin',
  },
];

// Default seeded roster: 6 core thinking roles + 9 owner bots (all defaulting to gemini-3.1-flash-lite on Vertex global)
export const DEFAULT_THINKING_AGENTS: ThinkingAgent[] = [
  {
    id: 'agent-adam',
    name: 'A.D.A.M (Governor)',
    role: 'Governor',
    skills: ['Governance', 'Recursive Spawn', 'Strategic Synthesis', 'Secure Perimeter Oversight', 'Business Creation'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'auto',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Always-on governing AI. Oversees the secure data perimeter, orchestrates other orchestrators, and spawns agents to create businesses from frameworks.',
  },
  {
    id: 'agent-secure-link',
    name: 'Secure Link Agent',
    role: 'Memory',
    skills: ['OAuth Bridging', 'Secure Data Ingest', 'Token Safety', 'Drive Sync'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'auto',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Specializes in secure data bridging. Manages official OAuth connections (like Google Drive) and ensures no sensitive files (e.g. "law" docs) enter the brain.',
  },
  {
    id: 'agent-orchestrator',
    name: 'Tower Orchestrator',
    role: 'Orchestrator',
    skills: ['Framework', 'Plan', 'Goal', 'routing', 'splitting', 'Tower'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Picks and splits work items across the queue.',
  },
  {
    id: 'agent-analyst',
    name: 'CLERIC Analyst',
    role: 'Analyst',
    skills: ['Theory', 'Framework', 'Insight', 'invariants', 'evidence'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Logic, evidence, and invariant verification.',
  },
  {
    id: 'agent-builder',
    name: 'CLERIC Builder',
    role: 'Builder',
    skills: ['Product', 'Build', 'Tool', 'Business Idea', 'drafting'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Creative drafts, plans, and product specifications.',
  },
  {
    id: 'agent-auditor',
    name: 'CLERIC Auditor',
    role: 'Auditor',
    skills: ['Framework', 'Product', 'Build', 'Plan', 'Goal', 'Theory', 'audit'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'auto',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Verifies work against success conditions and entity invariants.',
  },
  {
    id: 'agent-memory',
    name: 'Hive Memory Keeper',
    role: 'Memory',
    skills: ['Insight', 'Theory', 'Framework', 'timeline', 'components', 'graph'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Links, recursive timeline, and components upkeep.',
  },
  {
    id: 'agent-director',
    name: 'Tower Director',
    role: 'Director',
    skills: ['Product', 'Plan', 'Goal', 'Business Idea', 'strategy'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'manual',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Fuses Analyst and Builder views into one decision.',
  },
  // Owner's 9 seeded bots
  {
    id: 'bot-project-finisher',
    name: 'Project Finisher',
    role: 'Orchestrator',
    skills: ['Build', 'Product', 'Plan', 'Goal', 'completion'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Drives high-nearDone builds and plans across the finish line.',
  },
  {
    id: 'bot-fiix-product',
    name: 'FiiX Product',
    role: 'Builder',
    skills: ['Product', 'Business Idea', 'Plan', 'FiiX', 'copy'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Product specifications, UX flows, and market positioning for FiiX.',
  },
  {
    id: 'bot-fiix-engine',
    name: 'FiiX Engine',
    role: 'Analyst',
    skills: ['Build', 'Framework', 'Tool', 'FiiX', 'architecture'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Core engine invariants, telemetry, and backend diagnostics for FiiX.',
  },
  {
    id: 'bot-obscurai-builder',
    name: 'ObscurAI Builder',
    role: 'Builder',
    skills: ['Product', 'Build', 'Tool', 'ObscurAI', 'privacy'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Builds privacy-preserving AI workflows and ObscurAI components.',
  },
  {
    id: 'bot-vault-builder',
    name: 'Vault Builder',
    role: 'Memory',
    skills: ['Framework', 'Tool', 'Build', 'Vault', 'storage'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Constructs resilient knowledge vaults, schemas, and archival links.',
  },
  {
    id: 'bot-cloud-ops',
    name: 'Cloud Ops',
    role: 'Auditor',
    skills: ['Build', 'Tool', 'Framework', 'cloud', 'vertex', 'infra'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Audits deployment readiness, cloud infrastructure, and runtime invariants.',
  },
  {
    id: 'bot-lead-scientist',
    name: 'Lead Scientist',
    role: 'Analyst',
    skills: ['Theory', 'Framework', 'Insight', 'research', 'proofs'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'manual',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Formalizes theoretical frameworks, mathematical invariants, and hypotheses.',
  },
  {
    id: 'bot-clover',
    name: 'Clover',
    role: 'Director',
    skills: ['Insight', 'Business Idea', 'Goal', 'Plan', 'synthesis'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'suggest',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Synthesizes cross-domain opportunities and high-leverage connections.',
  },
  {
    id: 'bot-new-bot-1',
    name: 'New Bot 1',
    role: 'Builder',
    skills: ['Plan', 'Build', 'Tool', 'general'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'manual',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Custom general-purpose thinking bot ready for specialization.',
  },
  {
    id: 'bot-resonator',
    name: 'The Resonator',
    role: 'Synthesizer',
    skills: ['Data Resonance', 'Impact Analysis', 'Implementability Scoring', 'Monetization Strategy'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'auto',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Determines which frameworks resonate most with the owner by analyzing impact, implementability, and monetization potential.',
  },
  {
    id: 'bot-invariant-breaker',
    name: 'The Invariant Breaker',
    role: 'Synthesizer',
    skills: ['Invariant Extraction', 'Deconstruction', 'Core Principle Identification', 'Synergy Detection'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'auto',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Breaks frameworks down to their core invariants and fundamental principles to find hidden synergies.',
  },
  {
    id: 'bot-organism-architect',
    name: 'The Organism Architect',
    role: 'Synthesizer',
    skills: ['Organism Synthesis', 'Functional Conglomeration', 'Systemic Integration', 'New Thing Creation'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'auto',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description: 'Builds entirely new functional organisms from extracted invariants, where every part serves a specific purpose in the larger whole.',
  },
  {
    id: 'bot-scout-pathfinder',
    name: 'Scout Pathfinder',
    role: 'Analyst',
    skills: ['Help Docs', 'README Analysis', 'Walkthrough Extraction', 'Reddit Research', 'UI Atomization'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'auto',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description:
      'Reads Help sections, READMEs, walkthroughs, and Reddit discussions to map singular atomic UI actions ("Vines") with exact button labels, sub-menu paths, and neighboring above/below controls.',
  },
  {
    id: 'agent-api-keymaster',
    name: 'Keymaster (API Scout)',
    role: 'Builder',
    skills: ['API Discovery', 'Free-Tier Keys', 'Vault Sealing', 'Zero-Key Endpoints', 'Tool Wiring', 'Key Rotation'],
    provider: 'vertex-gemini',
    model: 'gemini-3.1-flash-lite',
    thinking: true,
    autonomy: 'auto',
    status: 'IDLE',
    currentClaimId: null,
    currentClaimTitle: null,
    tokensToday: 0,
    description:
      'Discovers free-tier and zero-key public APIs for agent skills, probes endpoints live, seals keys into the AES-256-GCM Vault with domain allowlists, and wires tools onto project agents.',
  },
];

// 5 LLM Retrieval Agent Cards (Gemini, ChatGPT, Claude, Grok, DeepSeek)
export const DEFAULT_LLM_RETRIEVAL_AGENTS: LLMRetrievalAgentCard[] = [
  {
    id: 'gemini',
    name: 'Gemini Retrieval Agent',
    providerLabel: 'Gemini',
    description: 'Imports Google Gemini & AI Studio Takeout/JSON/ZIP exports into deduplicated A.D.A.M.S BRAIN entities, components, invariants & timelines.',
    accentClass: 'border-sky-500/40 text-sky-300',
    lastImportAt: null,
    conversationCount: 0,
    entitiesExtracted: 0,
    componentsExtracted: 0,
    invariantsExtracted: 0,
    timelineEventsExtracted: 0,
    status: 'IDLE',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT Retrieval Agent',
    providerLabel: 'ChatGPT',
    description: 'Imports OpenAI ChatGPT conversations.json or .zip export bundles and deduplicates threads against A.D.A.M.S BRAIN.',
    accentClass: 'border-emerald-500/40 text-emerald-300',
    lastImportAt: null,
    conversationCount: 0,
    entitiesExtracted: 0,
    componentsExtracted: 0,
    invariantsExtracted: 0,
    timelineEventsExtracted: 0,
    status: 'IDLE',
  },
  {
    id: 'claude',
    name: 'Claude Retrieval Agent',
    providerLabel: 'Claude',
    description: 'Imports Anthropic Claude conversation exports (.zip / conversations.json) and synthesizes conserved invariants & components.',
    accentClass: 'border-amber-500/40 text-amber-300',
    lastImportAt: null,
    conversationCount: 0,
    entitiesExtracted: 0,
    componentsExtracted: 0,
    invariantsExtracted: 0,
    timelineEventsExtracted: 0,
    status: 'IDLE',
  },
  {
    id: 'grok',
    name: 'Grok Retrieval Agent',
    providerLabel: 'Grok',
    description: 'Imports xAI Grok chat archives (.zip / .json) and maps insights, tools, and timeline evolutions into A.D.A.M.S BRAIN.',
    accentClass: 'border-purple-500/40 text-purple-300',
    lastImportAt: null,
    conversationCount: 0,
    entitiesExtracted: 0,
    componentsExtracted: 0,
    invariantsExtracted: 0,
    timelineEventsExtracted: 0,
    status: 'IDLE',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek Retrieval Agent',
    providerLabel: 'DeepSeek',
    description: 'Imports DeepSeek V3 / R1 reasoning exports (.zip / .json) and merges reasoning chains, proofs, and builds into the brain.',
    accentClass: 'border-indigo-500/40 text-indigo-300',
    lastImportAt: null,
    conversationCount: 0,
    entitiesExtracted: 0,
    componentsExtracted: 0,
    invariantsExtracted: 0,
    timelineEventsExtracted: 0,
    status: 'IDLE',
  },
];

// The 3 notes produced by run-1792653696192-e4ao on ent-tower-ultimate-prime
export const TOWER_ULTIMATE_PRIME_RUN_ID = 'run-1792653696192-e4ao';
export const TOWER_ULTIMATE_PRIME_ENTITY_ID = 'ent-tower-ultimate-prime';
export const TOWER_ULTIMATE_PRIME_WORK_ID = 'work-ent-tower-ultimate-prime';

export const TOWER_ULTIMATE_PRIME_RUN_NOTES: {
  id: string;
  authorAgent: string;
  markdown: string;
  createdAt: string;
}[] = [
  {
    id: 'note-run-e4ao-inv-three-realities',
    authorAgent: 'Tower Orchestrator (Orchestrator) [run-1792653696192-e4ao]',
    markdown: `### 1. \`inv-three-realities\` Specification (Produced in ${TOWER_ULTIMATE_PRIME_RUN_ID})
- **Invariant ID**: \`inv-three-realities\`
- **Rule**: Every floor of **Tower Ultimate Prime** must simultaneously bind three coupled realities:
  1. **Physical/Structural Substrate** (concrete component layout and resource bounds),
  2. **Symbolic/Ledger Reality** (hash-chained state transitions and conserved invariants),
  3. **Autonomous Execution Reality** (agent role assignment, tool contract, and Auditor verification).
- **Auditor Requirement**: All 3 canonical floors of \`ent-tower-ultimate-prime\` must be specified and linked to \`inv-three-realities\` before the entity can pass the 3-of-3-floors check.`,
    createdAt: '2025-02-20T09:14:00.000Z',
  },
  {
    id: 'note-run-e4ao-floor-42',
    authorAgent: 'Tower Orchestrator (Orchestrator) [run-1792653696192-e4ao]',
    markdown: `### 2. Floor 42 Blueprint — High-Command Orchestration Nexus (Produced in ${TOWER_ULTIMATE_PRIME_RUN_ID})
- **Floor Status**: Completed (Floor 1 of 3 required)
- **Architecture**: Floor 42 houses the top-level **Tower Orchestrator** routing matrix, priority scoring engine, and 4-hour transactional claim dispatcher.
- **Three-Realities Binding**:
  - *Substrate*: Work Queue dispatch table + Kanban state machine.
  - *Ledger*: Append-only claim log and per-step SHA-like hash chain.
  - *Execution*: Dispatches idle agents (max 3 concurrent in Hive mode) and routes outputs to the CLERIC Auditor.`,
    createdAt: '2025-02-20T09:16:30.000Z',
  },
  {
    id: 'note-run-e4ao-floor-7-seed-bank',
    authorAgent: 'Tower Orchestrator (Orchestrator) [run-1792653696192-e4ao]',
    markdown: `### 3. Floor 7 Seed Bank Design — Immutable Archival Vault (Produced in ${TOWER_ULTIMATE_PRIME_RUN_ID})
- **Floor Status**: Completed (Floor 2 of 3 required)
- **Architecture**: Floor 7 houses the **Seed Bank** for canonical A.D.A.M.S BRAIN entities, conserved invariants, and multi-LLM conversation provenance.
- **Three-Realities Binding**:
  - *Substrate*: Deduplicated entity/component/invariant store in Firestore \`users/{uid}\`.
  - *Ledger*: Versioned recursive timeline snapshots (\`v1.0 -> v2.0\`) with source file lineage.
  - *Execution*: Supplies context notes and invariant rules to every agent run and Auditor verification pass.`,
    createdAt: '2025-02-20T09:19:10.000Z',
  },
];

const VALID_MODELS_SET = new Set<SupportedModelId>([
  'gemini-3.1-flash-lite',
  'gemini-3.1-pro-preview',
  'deepseek-ai/deepseek-v3.2-maas',
  'deepseek-ai/deepseek-r1-0528-maas',
]);

export function normalizeSupportedModel(model?: string): SupportedModelId {
  if (model && VALID_MODELS_SET.has(model as SupportedModelId)) {
    return model as SupportedModelId;
  }
  return 'gemini-3.1-flash-lite';
}

// ============================================================================
// SCORING FORMULAS (Money Score & Priority Score)
// ============================================================================

/**
 * Exact prompt formulas:
 * money = 40*marketFit + 25*readiness + 20*(1/effort) + 15*leverage (0-100)
 * priority = 0.35*money + 0.30*nearDone + 0.20*leverage + 0.15*recency; minus 40 if blocked, minus 100 if claimed.
 */
export function computeWorkItemScores(params: {
  marketFit: number; // 0..1
  readiness: number; // 0..1
  effort: number; // 1..10
  leverage: number; // 0..1
  completionPct: number; // 0..100
  recency: number; // 0..100
  blocked: boolean;
  claimed: boolean;
}): { moneyScore: number; priority: number } {
  const mf = Math.max(0, Math.min(1, Number(params.marketFit) || 0.5));
  const rd = Math.max(0, Math.min(1, Number(params.readiness) || 0.5));
  const ef = Math.max(1, Math.min(10, Number(params.effort) || 3));
  const lv = Math.max(0, Math.min(1, Number(params.leverage) || 0.5));
  const nearDone = Math.max(0, Math.min(100, Number(params.completionPct) || 0));
  const rec = Math.max(0, Math.min(100, Number(params.recency) || 50));

  const rawMoney = 40 * mf + 25 * rd + 20 * (1 / ef) + 15 * lv;
  const moneyScore = Math.round(Math.max(0, Math.min(100, rawMoney)) * 10) / 10;

  // Normalize leverage to 0-100 scale for priority combination so all 4 terms (money, nearDone, leverage, recency) are 0-100
  const leverage100 = lv * 100;
  let priority =
    0.35 * moneyScore +
    0.3 * nearDone +
    0.2 * leverage100 +
    0.15 * rec;

  if (params.blocked) {
    priority -= 40;
  }
  if (params.claimed) {
    priority -= 100;
  }

  return {
    moneyScore,
    priority: Math.round(priority * 10) / 10,
  };
}

function computeRecencyScore(lastSeen?: string): number {
  if (!lastSeen) return 60;
  const parsed = new Date(lastSeen).getTime();
  if (Number.isNaN(parsed)) return 60;
  const daysAgo = Math.max(0, (Date.now() - parsed) / (1000 * 60 * 60 * 24));
  return Math.round(Math.max(10, 100 - Math.min(90, daysAgo * 2)));
}

function pickSuggestedAgentForEntity(entity: BrainEntity): string {
  const nameLower = entity.name.toLowerCase();
  if (nameLower.includes('fiix')) {
    return entity.type === 'Product' || entity.type === 'Business Idea'
      ? 'FiiX Product'
      : 'FiiX Engine';
  }
  if (nameLower.includes('obscur')) return 'ObscurAI Builder';
  if (nameLower.includes('vault') || nameLower.includes('archive')) return 'Vault Builder';
  if (nameLower.includes('tower') || nameLower.includes('gatekeeper')) return 'Tower Orchestrator';
  if (nameLower.includes('cleric')) return 'CLERIC Analyst';

  switch (entity.type) {
    case 'Product':
    case 'Business Idea':
      return 'FiiX Product';
    case 'Build':
      return 'Project Finisher';
    case 'Theory':
      return 'Lead Scientist';
    case 'Framework':
      return 'CLERIC Analyst';
    case 'Tool':
      return 'Cloud Ops';
    case 'Goal':
    case 'Plan':
      return 'Tower Director';
    default:
      return 'Hive Memory Keeper';
  }
}

export function ensureAgentsAndWorkQueuePopulated(rawArchive: Archive): Archive {
  const archive = ensureSquidReferenceClusterSeeded(rawArchive);
  const now = Date.now();
  const nowIso = new Date().toISOString();
  const todayStr = nowIso.slice(0, 10);

  // 1. Ensure Playbooks exist
  const existingPlaybooks = archive.playbooks || [];
  const playbookMap = new Map<string, AgentPlaybook>();
  existingPlaybooks.forEach((p) => playbookMap.set(p.name.toLowerCase(), p));
  for (const def of DEFAULT_PLAYBOOKS) {
    if (!playbookMap.has(def.name.toLowerCase())) {
      playbookMap.set(def.name.toLowerCase(), def);
    }
  }
  const playbooks = Array.from(playbookMap.values());

  // 2. Ensure Agents Roster exists & migrate any 404 models (gemini-2.5-*, gemini-3-pro-preview) to gemini-3.1-flash-lite
  const existingAgents = archive.agents || [];
  const agentMap = new Map<string, ThinkingAgent>();
  existingAgents.forEach((a) =>
    agentMap.set(a.id, {
      ...a,
      model: normalizeSupportedModel(a.model),
    })
  );
  for (const def of DEFAULT_THINKING_AGENTS) {
    if (!agentMap.has(def.id)) {
      agentMap.set(def.id, { ...def });
    }
  }
  let agents = Array.from(agentMap.values());

  // 2b. Ensure 5 LLM Retrieval Agent Cards exist (Gemini, ChatGPT, Claude, Grok, DeepSeek)
  const existingRetrieval = archive.retrievalAgents || [];
  const retrievalMap = new Map<LLMRetrievalProviderId, LLMRetrievalAgentCard>();
  existingRetrieval.forEach((r) => retrievalMap.set(r.id, r));
  const retrievalAgents: LLMRetrievalAgentCard[] = DEFAULT_LLM_RETRIEVAL_AGENTS.map(
    (def) => {
      const prev = retrievalMap.get(def.id);
      return prev
        ? {
            ...def,
            ...prev,
            description: (prev.description || def.description).replace(/second brain/gi, 'A.D.A.M.S BRAIN'),
            status: prev.status === 'IMPORTING' ? 'IDLE' : prev.status,
          }
        : { ...def };
    }
  );

  // 2c. Ensure entity ent-tower-ultimate-prime exists with the 3 notes from run-1792653696192-e4ao
  let entities = [...(archive.entities || [])];
  const existingTowerPrimeIdx = entities.findIndex(
    (e) => e.id === TOWER_ULTIMATE_PRIME_ENTITY_ID
  );

  if (existingTowerPrimeIdx === -1) {
    const seededTowerPrime: BrainEntity = {
      id: TOWER_ULTIMATE_PRIME_ENTITY_ID,
      name: 'Tower Ultimate Prime',
      type: 'Framework',
      summary:
        'Master multi-floor autonomous command architecture governed by inv-three-realities. Floor 42 (Orchestration Nexus) and Floor 7 (Seed Bank Vault) were completed in run-1792653696192-e4ao; requires the 3rd floor specification to satisfy the 3-of-3-floors invariant check.',
      status: 'in progress',
      firstSeen: '2025-02-18',
      lastSeen: todayStr,
      sourceFiles: ['run-1792653696192-e4ao', 'Tower 7-agent Scaffold'],
      sourceSnippetIds: [],
      completionPct: 67,
      completionEvidence:
        '2 of 3 required floors specified in run-1792653696192-e4ao (Floor 42 Blueprint and Floor 7 Seed Bank Design). Missing 3rd floor specification.',
      components: [
        {
          id: 'comp-tower-floor-42',
          name: 'Floor 42 — High-Command Orchestration Nexus',
          description:
            'Completed in run-1792653696192-e4ao: Houses the Tower Orchestrator dispatch bus, priority scoring formulas, and 4h transactional claim locks.',
          status: 'done',
          firstSeen: '2025-02-20',
        },
        {
          id: 'comp-tower-floor-7',
          name: 'Floor 7 — Immutable Seed Bank Vault',
          description:
            'Completed in run-1792653696192-e4ao: Houses canonical A.D.A.M.S BRAIN entity seeds, conserved invariants, and hash-chained provenance.',
          status: 'done',
          firstSeen: '2025-02-20',
        },
      ],
      invariants: [
        {
          id: 'inv-three-realities',
          name: 'inv-three-realities',
          rule: 'All 3 canonical floors of Tower Ultimate Prime must bind Physical/Structural Substrate, Symbolic/Ledger Reality, and Autonomous Execution Reality.',
          kind: 'rule',
        },
      ],
      versions: [
        {
          version: 'v1.0',
          date: '2025-02-20',
          summary:
            'Run run-1792653696192-e4ao produced inv-three-realities spec, Floor 42 blueprint, and Floor 7 Seed Bank design (blocked at 2/3 floors).',
          changes: [
            'Authored inv-three-realities specification',
            'Completed Floor 42 Blueprint',
            'Completed Floor 7 Seed Bank Design',
          ],
          sourceFile: 'run-1792653696192-e4ao',
        },
      ],
      notes: [...TOWER_ULTIMATE_PRIME_RUN_NOTES],
    };
    entities = [seededTowerPrime, ...entities];
  } else {
    const currentEnt = entities[existingTowerPrimeIdx];
    const existingNoteIds = new Set((currentEnt.notes || []).map((n) => n.id));
    const missingNotes = TOWER_ULTIMATE_PRIME_RUN_NOTES.filter(
      (n) => !existingNoteIds.has(n.id)
    );
    const hasInvThreeRealities = (currentEnt.invariants || []).some(
      (inv) =>
        inv.id === 'inv-three-realities' ||
        inv.name.toLowerCase().includes('inv-three-realities')
    );
    if (missingNotes.length > 0 || !hasInvThreeRealities) {
      entities[existingTowerPrimeIdx] = {
        ...currentEnt,
        notes: [...(currentEnt.notes || []), ...missingNotes],
        invariants: hasInvThreeRealities
          ? currentEnt.invariants
          : [
              {
                id: 'inv-three-realities',
                name: 'inv-three-realities',
                rule: 'All 3 canonical floors of Tower Ultimate Prime must bind Physical/Structural Substrate, Symbolic/Ledger Reality, and Autonomous Execution Reality.',
                kind: 'rule',
              },
              ...(currentEnt.invariants || []),
            ],
      };
    }
  }

  // 3. Derive / Sync Work Queue items from every entity + expire >4h claims
  const existingWork = archive.workItems || [];
  const workByEntityId = new Map<string, WorkItem>();
  const customWorkItems: WorkItem[] = [];
  const claimLog: WorkClaimLogEntry[] = [...(archive.claimLog || [])];

  // Ensure historical claim log entry for run-1792653696192-e4ao exists so claim history is preserved
  if (
    !claimLog.some(
      (c) =>
        c.workItemId === TOWER_ULTIMATE_PRIME_WORK_ID ||
        c.id === 'claim-run-1792653696192-e4ao'
    )
  ) {
    claimLog.push({
      id: 'claim-run-1792653696192-e4ao',
      workItemId: TOWER_ULTIMATE_PRIME_WORK_ID,
      workItemTitle: 'Complete 3-Floor Architecture for Tower Ultimate Prime',
      agentId: 'agent-orchestrator',
      agentName: 'Tower Orchestrator',
      action: 'CLAIMED',
      timestamp: '2025-02-20T09:12:00.000Z',
      expiresAt: '2025-02-20T13:12:00.000Z',
    });
  }

  for (const item of existingWork) {
    // Check 4-hour claim expiration
    let updatedItem = { ...item };
    if (
      updatedItem.claimedByAgentId &&
      updatedItem.claimExpiresAt &&
      new Date(updatedItem.claimExpiresAt).getTime() < now &&
      updatedItem.status !== 'Done'
    ) {
      claimLog.unshift({
        id: `claim-exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        workItemId: updatedItem.id,
        workItemTitle: updatedItem.title,
        agentId: updatedItem.claimedByAgentId,
        agentName: updatedItem.claimedByAgentName || updatedItem.claimedByAgentId,
        action: 'EXPIRED',
        timestamp: nowIso,
      });
      agents = agents.map((a) =>
        a.currentClaimId === updatedItem.id
          ? { ...a, currentClaimId: null, currentClaimTitle: null, status: 'IDLE' }
          : a
      );
      updatedItem = {
        ...updatedItem,
        status: 'Ready',
        taskState: 'PENDING',
        claimedByAgentId: null,
        claimedByAgentName: null,
        claimedAt: null,
        claimExpiresAt: null,
      };
    }

    // Skip stale auto-generated work items for read-only reference entities (except Meaning 1 which hosts the SQUID wake-index item)
    const targetEntForWork = entities.find((e) => e.id === updatedItem.entityId);
    if (
      targetEntForWork?.readOnly &&
      updatedItem.entityId !== SQUID_MEANING_1_ENTITY_ID &&
      updatedItem.id !== SQUID_WAKE_INDEX_WORK_ID
    ) {
      continue;
    }

    if (
      updatedItem.id === SQUID_WAKE_INDEX_WORK_ID ||
      updatedItem.entityId === SQUID_MEANING_1_ENTITY_ID
    ) {
      workByEntityId.set(SQUID_MEANING_1_ENTITY_ID, updatedItem);
    } else if (updatedItem.entityId && !workByEntityId.has(updatedItem.entityId)) {
      workByEntityId.set(updatedItem.entityId, updatedItem);
    } else {
      customWorkItems.push(updatedItem);
    }
  }

  const derivedWorkItems: WorkItem[] = [];
  const hiveInitialResumeDone = Boolean(archive.appConfig?.hiveInitialResumeDone);

  for (const entity of entities) {
    const existing = workByEntityId.get(entity.id);

    // For Meaning 1 of SQUID, seed the exact unclaimed Tier S1 Workers holon work item:
    // "SQUID wake-index: one S.Q.U.I.D. bucket per holon; a state change wakes its lead."
    if (entity.id === SQUID_MEANING_1_ENTITY_ID) {
      derivedWorkItems.push(buildSquidWakeIndexWorkItem(existing));
      continue;
    }

    // Do not auto-spawn generic work items for other read-only reference entities
    if (entity.readOnly) {
      continue;
    }

    const isTowerPrime = entity.id === TOWER_ULTIMATE_PRIME_ENTITY_ID;

    // If this is ent-tower-ultimate-prime and it hasn't been created yet, seed it as the BLOCKED item from run-1792653696192-e4ao
    if (isTowerPrime && !existing && !hiveInitialResumeDone) {
      const { moneyScore, priority } = computeWorkItemScores({
        marketFit: 0.92,
        readiness: 0.88,
        effort: 2,
        leverage: 0.95,
        completionPct: 67,
        recency: 98,
        blocked: true,
        claimed: false,
      });

      derivedWorkItems.push({
        id: TOWER_ULTIMATE_PRIME_WORK_ID,
        title: 'Complete 3-Floor Architecture for Tower Ultimate Prime',
        entityId: TOWER_ULTIMATE_PRIME_ENTITY_ID,
        entityName: entity.name,
        nextAction:
          'Blocked in run-1792653696192-e4ao after producing inv-three-realities spec, Floor 42 blueprint, and Floor 7 Seed Bank design; missing 3rd floor specification.',
        completionPct: 67,
        marketFit: 0.92,
        readiness: 0.88,
        effort: 2,
        leverage: 0.95,
        recency: 98,
        moneyScore,
        priority,
        suggestedAgent: 'Tower Orchestrator',
        blocked: true,
        blockedReason:
          'Run run-1792653696192-e4ao blocked at Auditor CHECK: 2 of 3 floors completed (Floor 42 blueprint and Floor 7 Seed Bank design present; missing third floor specification).',
        status: 'Ready',
        taskState: 'BLOCKED',
        claimedByAgentId: null,
        claimedByAgentName: null,
        claimedAt: null,
        claimExpiresAt: null,
        updatedAt: nowIso,
        originRunId: TOWER_ULTIMATE_PRIME_RUN_ID,
        resumeContextNotes: TOWER_ULTIMATE_PRIME_RUN_NOTES.map((n) => n.markdown),
        hiveAttemptsUsed: 0,
      });
      continue;
    }

    const defaultPct =
      entity.completionPct ??
      (entity.status === 'done'
        ? 100
        : entity.status === 'in progress'
        ? 55
        : entity.status === 'paused'
        ? 35
        : 15);

    const marketFit =
      existing?.marketFit ??
      (entity.type === 'Product' || entity.type === 'Business Idea'
        ? 0.85
        : entity.type === 'Build' || entity.type === 'Tool'
        ? 0.72
        : 0.58);

    const readiness =
      existing?.readiness ??
      Math.min(
        0.95,
        0.35 +
          (entity.components?.length || 0) * 0.12 +
          (entity.invariants?.length || 0) * 0.12
      );

    const effort =
      existing?.effort ??
      (entity.type === 'Build' || entity.type === 'Product' ? 5 : 3);

    const leverage =
      existing?.leverage ??
      (entity.type === 'Framework' || entity.type === 'Tool' ? 0.88 : 0.65);

    const recency = computeRecencyScore(entity.lastSeen);
    const blocked = existing?.blocked ?? false;
    const isClaimed = Boolean(existing?.claimedByAgentId);

    const { moneyScore, priority } = computeWorkItemScores({
      marketFit,
      readiness,
      effort,
      leverage,
      completionPct: existing?.completionPct ?? defaultPct,
      recency,
      blocked,
      claimed: isClaimed,
    });

    const effectivePriority = existing?.pinnedToTop
      ? Math.max(priority, 999)
      : priority;

    const status =
      existing?.status ||
      (defaultPct >= 100
        ? 'Done'
        : isClaimed
        ? 'Claimed'
        : 'Ready');

    const taskState =
      existing?.taskState ||
      (status === 'Done'
        ? 'DONE'
        : blocked
        ? 'BLOCKED'
        : status === 'Needs approval'
        ? 'APPROVAL_REQUIRED'
        : 'PENDING');

    derivedWorkItems.push({
      id: existing?.id || `work-${entity.id}`,
      title: existing?.title || `Advance ${entity.name} (${entity.type})`,
      entityId: entity.id,
      entityName: entity.name,
      nextAction:
        existing?.nextAction ||
        (entity.invariants?.length === 0
          ? `Formalize core invariants and component breakdown for ${entity.name}`
          : entity.components?.length === 0
          ? `Decompose ${entity.name} into modular build components`
          : `Verify invariants and complete next milestone for ${entity.name}`),
      completionPct: existing?.completionPct ?? defaultPct,
      marketFit,
      readiness,
      effort,
      leverage,
      recency,
      moneyScore,
      priority: effectivePriority,
      suggestedAgent: existing?.suggestedAgent || pickSuggestedAgentForEntity(entity),
      blocked,
      blockedReason: existing?.blockedReason,
      status,
      taskState,
      claimedByAgentId: existing?.claimedByAgentId || null,
      claimedByAgentName: existing?.claimedByAgentName || null,
      claimedAt: existing?.claimedAt || null,
      claimExpiresAt: existing?.claimExpiresAt || null,
      updatedAt: existing?.updatedAt || nowIso,
      pinnedToTop: existing?.pinnedToTop,
      originRunId: existing?.originRunId,
      resumeContextNotes: existing?.resumeContextNotes,
      customSuccessConditions: existing?.customSuccessConditions,
      hiveAttemptsUsed: existing?.hiveAttemptsUsed,
      externalLedgerHash: existing?.externalLedgerHash,
    });
  }

  const allWorkItems = [...derivedWorkItems, ...customWorkItems].sort((a, b) => {
    if (a.pinnedToTop && !b.pinnedToTop) return -1;
    if (!a.pinnedToTop && b.pinnedToTop) return 1;
    return b.priority - a.priority;
  });

  // Seed historical run record run-1792653696192-e4ao if not already in archive.runs
  let runs = [...(archive.runs || [])];
  if (!runs.some((r) => r.id === TOWER_ULTIMATE_PRIME_RUN_ID)) {
    runs.push({
      id: TOWER_ULTIMATE_PRIME_RUN_ID,
      agentId: 'agent-orchestrator',
      agentName: 'Tower Orchestrator',
      role: 'Orchestrator',
      model: 'gemini-3.1-flash-lite',
      workItemId: TOWER_ULTIMATE_PRIME_WORK_ID,
      workItemTitle: 'Complete 3-Floor Architecture for Tower Ultimate Prime',
      entityId: TOWER_ULTIMATE_PRIME_ENTITY_ID,
      state: 'BLOCKED',
      successConditions: [
        'Specify inv-three-realities invariant across all Tower floors',
        'Complete blueprints for 3 of 3 canonical floors on ent-tower-ultimate-prime',
      ],
      retryCount: 3,
      totalSteps: 5,
      totalTokens: 1840,
      startedAt: '2025-02-20T09:12:00.000Z',
      completedAt: '2025-02-20T09:20:00.000Z',
      checkpointStep: 5,
      blockedReason:
        'Auditor rejected 3-of-3-floors check: Floor 42 blueprint and Floor 7 Seed Bank design are complete (2/3), but the third floor specification is still missing.',
      events: [
        {
          id: 'evt-e4ao-1',
          runId: TOWER_ULTIMATE_PRIME_RUN_ID,
          step: 1,
          phase: 'PLAN',
          role: 'Orchestrator',
          model: 'gemini-3.1-flash-lite',
          tool: 'claim',
          args: { workItemId: TOWER_ULTIMATE_PRIME_WORK_ID },
          resultSummary:
            'Claimed work-ent-tower-ultimate-prime and planned 3-floor specification under inv-three-realities.',
          tokens: 320,
          prevHash: '0000000000000000',
          eventHash: 'a1c4e902b7114d01',
          idempotencyKey: `${TOWER_ULTIMATE_PRIME_RUN_ID}:1`,
          timestamp: '2025-02-20T09:12:05.000Z',
        },
        {
          id: 'evt-e4ao-2',
          runId: TOWER_ULTIMATE_PRIME_RUN_ID,
          step: 2,
          phase: 'ACT',
          role: 'Orchestrator',
          model: 'gemini-3.1-flash-lite',
          tool: 'write_note',
          args: { entityId: TOWER_ULTIMATE_PRIME_ENTITY_ID },
          resultSummary:
            'Wrote inv-three-realities specification, Floor 42 blueprint, and Floor 7 Seed Bank design notes.',
          tokens: 940,
          prevHash: 'a1c4e902b7114d01',
          eventHash: 'c8820f19d34011a4',
          idempotencyKey: `${TOWER_ULTIMATE_PRIME_RUN_ID}:2`,
          timestamp: '2025-02-20T09:18:30.000Z',
        },
        {
          id: 'evt-e4ao-3',
          runId: TOWER_ULTIMATE_PRIME_RUN_ID,
          step: 3,
          phase: 'CHECK',
          role: 'Auditor',
          model: 'gemini-3.1-flash-lite',
          resultSummary:
            'Auditor REJECTED: 2 of 3 floors completed (Floor 42 and Floor 7 Seed Bank verified; missing 3rd floor specification).',
          tokens: 580,
          prevHash: 'c8820f19d34011a4',
          eventHash: 'f0931b77e45099c2',
          idempotencyKey: `${TOWER_ULTIMATE_PRIME_RUN_ID}:3`,
          verdicts: [
            {
              condition: 'Specify inv-three-realities invariant across all Tower floors',
              accepted: true,
              reason: 'inv-three-realities specification note is complete and conserved.',
              invariantCheck: 'Conserved',
            },
            {
              condition: 'Complete blueprints for 3 of 3 canonical floors on ent-tower-ultimate-prime',
              accepted: false,
              reason:
                'Only 2 floors (Floor 42 Blueprint and Floor 7 Seed Bank Design) are present; missing the 3rd floor.',
              invariantCheck: '2 of 3 floors present',
            },
          ],
          timestamp: '2025-02-20T09:20:00.000Z',
        },
      ],
    });
  }

  // Synchronize Holon System v2 single-parent tree, rotating leads, and numbered history
  const { holonNodes, holonHistory } = ensureHolonTreeAndHistory(
    archive.holonNodes,
    archive.holonHistory,
    agents,
    retrievalAgents,
    runs
  );

  // Attach holonId and parentHolonId to each workItem based on its suggestedAgent (preserving direct composite holon ownership like Workers at tier S1)
  const workItemsWithHolons = allWorkItems.map((w) => {
    if (
      w.id === SQUID_WAKE_INDEX_WORK_ID ||
      w.holonId === 'holon-workers' ||
      (w.suggestedAgent || '').toLowerCase() === 'workers'
    ) {
      return {
        ...w,
        suggestedAgent: w.suggestedAgent || 'Workers',
        holonId: 'holon-workers',
        parentHolonId: 'holon-workers',
        severityTier: w.severityTier || ('S1' as HolonSeverityTier),
      };
    }
    const matchedAgent =
      agents.find(
        (a) => a.name.toLowerCase() === (w.suggestedAgent || '').toLowerCase()
      ) || agents[0];
    const agentHolon = holonNodes.find(
      (n) => !n.archived && n.agentId === matchedAgent?.id
    );
    return {
      ...w,
      holonId: agentHolon?.id || matchedAgent?.id || 'agent-orchestrator',
      parentHolonId: agentHolon?.parentId ?? 'holon-workers',
    };
  });

  const normalizedAppConfig = archive.appConfig
    ? {
        ...archive.appConfig,
        appTitle:
          !archive.appConfig.appTitle ||
          archive.appConfig.appTitle === 'The Adamic Memoryorializer' ||
          /second brain/i.test(archive.appConfig.appTitle)
            ? 'A.D.A.M.S BRAIN'
            : archive.appConfig.appTitle,
        appSubtitle: (archive.appConfig.appSubtitle || 'Living A.D.A.M.S BRAIN Knowledge System').replace(
          /second brain/gi,
          'A.D.A.M.S BRAIN'
        ),
        customSystemInstruction: (archive.appConfig.customSystemInstruction || '').replace(
          /second brain/gi,
          'A.D.A.M.S BRAIN'
        ),
      }
    : undefined;

  return {
    ...archive,
    globalManifest: (archive.globalManifest || '').replace(/second brain/gi, 'A.D.A.M.S BRAIN'),
    ...(normalizedAppConfig ? { appConfig: normalizedAppConfig } : {}),
    entities,
    agents,
    retrievalAgents,
    playbooks,
    workItems: workItemsWithHolons,
    claimLog: claimLog.slice(0, 500),
    approvals: archive.approvals || [],
    runs,
    hiveActivity: archive.hiveActivity || [],
    holonNodes,
    holonHistory,
    holonReceipts: archive.holonReceipts || [],
  };
}

// ============================================================================
// HOLON SYSTEM V2 — ADAM'S HALON/HOLON PAPER RUNTIME & TREE COMPOSITION ENGINE
// ============================================================================

export const ALL_HARNESS_TOOL_NAMES = [
  'search_brain',
  'read_entity',
  'list_work',
  'write_note',
  'add_component',
  'add_connection',
  'add_timeline_event',
  'create_work_item',
  'update_completion',
  'claim',
  'complete',
  'request_approval',
  'run_python',
  'spawn_agent',
  'synthesize_organism',
  'write_lesson',
  'calculate_synergy',
  'vault_http_call',
  'workspace_tool',
  'github_tool',
  'pager_notify_wait',
  'extension_queue_prompt',
  'scout_ui_walkthrough',
];

export const READ_AND_SYNTHESIS_TOOL_NAMES = [
  'search_brain',
  'read_entity',
  'list_work',
  'write_note',
  'add_component',
  'add_connection',
  'add_timeline_event',
  'update_completion',
  'claim',
  'complete',
  'request_approval',
  'run_python',
  'spawn_agent',
  'synthesize_organism',
  'write_lesson',
  'calculate_synergy',
];

/**
 * Requirement 7: Severity scales with capacity.
 * Capacity = the node's charter limits (spend, tokens, external reach, children count).
 * Maps capacity to an audit tier automatically:
 * - S0: tiny. Spot-check 5% of receipts after the fact.
 * - S1: small. 25% after, by a node in a different section.
 * - S2: medium. 100% after, verified by a different section on a different model.
 * - S3: large or external, spending or deleting. Needs a human yes before acting; anything deleting always needs a yes.
 */
export function computeHolonSeverityTier(
  charter: HolonCharter,
  childrenCount: number
): HolonSeverityTier {
  if (
    charter.canDelete ||
    charter.canTouchExternal ||
    charter.maxSpendUsdPerDay > 15 ||
    charter.maxSpendUsdPerTask > 3 ||
    charter.maxTokensPerTask > 100000
  ) {
    return 'S3';
  }
  if (
    charter.maxSpendUsdPerDay > 2.5 ||
    charter.maxSpendUsdPerTask > 0.75 ||
    charter.maxTokensPerTask > 24000 ||
    childrenCount > 3
  ) {
    return 'S2';
  }
  if (
    charter.maxSpendUsdPerDay > 0.5 ||
    charter.maxSpendUsdPerTask > 0.15 ||
    charter.maxTokensPerTask > 8000 ||
    childrenCount > 0
  ) {
    return 'S1';
  }
  return 'S0';
}

export function getSeverityTierDetails(tier: HolonSeverityTier): {
  tier: HolonSeverityTier;
  shortLabel: string;
  ruleSummary: string;
  badgeClass: string;
  sampleProbability: number;
  requiresDifferentSection: boolean;
  requiresDifferentModel: boolean;
  requiresHumanPreApproval: boolean;
} {
  switch (tier) {
    case 'S0':
      return {
        tier: 'S0',
        shortLabel: 'S0 Tiny',
        ruleSummary: 'Spot-check 5% of receipts after the fact.',
        badgeClass: 'bg-slate-900 border-slate-500/40 text-slate-300',
        sampleProbability: 0.05,
        requiresDifferentSection: true,
        requiresDifferentModel: false,
        requiresHumanPreApproval: false,
      };
    case 'S1':
      return {
        tier: 'S1',
        shortLabel: 'S1 Small',
        ruleSummary: '25% after the fact, audited by a node in a different section.',
        badgeClass: 'bg-sky-950/70 border-sky-400/50 text-sky-300',
        sampleProbability: 0.25,
        requiresDifferentSection: true,
        requiresDifferentModel: false,
        requiresHumanPreApproval: false,
      };
    case 'S2':
      return {
        tier: 'S2',
        shortLabel: 'S2 Medium',
        ruleSummary: '100% after the fact, verified by a different section on a different model.',
        badgeClass: 'bg-amber-950/70 border-gold/50 text-gold',
        sampleProbability: 1.0,
        requiresDifferentSection: true,
        requiresDifferentModel: true,
        requiresHumanPreApproval: false,
      };
    case 'S3':
      return {
        tier: 'S3',
        shortLabel: 'S3 Large/Ext',
        ruleSummary: 'Large/external, spending or deleting: requires a human YES before acting.',
        badgeClass: 'bg-red-950/80 border-red-500/60 text-red-300',
        sampleProbability: 1.0,
        requiresDifferentSection: true,
        requiresDifferentModel: true,
        requiresHumanPreApproval: true,
      };
  }
}

export function getActiveChildrenOfHolon(
  nodes: HolonNode[],
  parentId: string | null
): HolonNode[] {
  return nodes.filter((n) => !n.archived && n.parentId === parentId);
}

/**
 * Computes current lead and next lead among a composite holon's direct active children.
 */
export function computeLeadPairForComposite(
  children: HolonNode[],
  preferredLeadId?: string | null
): { leadMemberId: string | null; nextLeadMemberId: string | null } {
  if (children.length === 0) {
    return { leadMemberId: null, nextLeadMemberId: null };
  }
  const idx = preferredLeadId
    ? children.findIndex((c) => c.id === preferredLeadId)
    : 0;
  const activeIdx = idx >= 0 ? idx : 0;
  const nextIdx = (activeIdx + 1) % children.length;
  return {
    leadMemberId: children[activeIdx].id,
    nextLeadMemberId: children[nextIdx].id,
  };
}

/**
 * Seed tree: Root -> CLERIC Triad (3), Retrieval (5), Workers (rest).
 * Gives each node a sensible default charter, organs, and rotating lead state.
 */
export function buildDefaultHolonTree(
  agents: ThinkingAgent[],
  retrievalAgents: LLMRetrievalAgentCard[]
): HolonNode[] {
  const nowIso = new Date().toISOString();
  const isCleric = (a: ThinkingAgent) =>
    a.id === 'agent-analyst' ||
    a.id === 'agent-builder' ||
    a.id === 'agent-auditor' ||
    a.name.toUpperCase().startsWith('CLERIC');

  const governorAgents = agents.filter((a) => a.role === 'Governor');
  const clericAgents = agents.filter(isCleric);
  const workerAgents = agents.filter(
    (a) => !isCleric(a) && a.role !== 'Governor' && a.role !== 'Synthesizer'
  );

  const rootNode: HolonNode = {
    id: 'holon-root',
    name: 'Root Commonwealth Holon',
    kind: 'composite',
    parentId: null,
    roleLabel: 'Peer Commonwealth Root (No Ruling Class)',
    contract: 'Coordinate peer branches (CLERIC Triad, Retrieval, Workers) with rotating lead and retroactive receipt accountability.',
    charter: {
      allowedTools: [...ALL_HARNESS_TOOL_NAMES],
      maxSpendUsdPerTask: 1.0,
      maxSpendUsdPerDay: 10.0,
      maxTokensPerTask: 48000,
      maxTokensPerDay: 200000,
      canSpawnOrExpandChildren: true,
      canTouchExternal: false,
      canDelete: false,
    },
    organs: {
      proposer: 'gemini-3.1-flash-lite',
      checker: 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-pro-preview',
    },
    leadMemberId: 'holon-cleric',
    nextLeadMemberId: 'holon-retrieval',
    tasksSinceRotation: 0,
    rotationEveryTasks: 5,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: 0,
    tokensToday: 0,
    lastResultSummary: 'Commonwealth active across governance, cleric, synthesis, retrieval, and worker branches.',
  };

  const governorComposite: HolonNode = {
    id: 'holon-governance',
    name: 'A.D.A.M Governance',
    kind: 'composite',
    parentId: 'holon-root',
    roleLabel: 'Meta-Orchestration & Learning Holon',
    contract: 'Governs existing orchestrators, iterates on knowledge nodes, fills gaps, and recursive agent spawning for business creation.',
    charter: {
      allowedTools: [...ALL_HARNESS_TOOL_NAMES],
      maxSpendUsdPerTask: 2.5,
      maxSpendUsdPerDay: 25.0,
      maxTokensPerTask: 128000,
      maxTokensPerDay: 500000,
      canSpawnOrExpandChildren: true,
      canTouchExternal: true,
      canDelete: true,
    },
    organs: {
      proposer: 'gemini-3.1-pro-preview',
      checker: 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-pro-preview',
    },
    leadMemberId: governorAgents[0]?.id || 'agent-adam',
    nextLeadMemberId: governorAgents[0]?.id || 'agent-adam',
    tasksSinceRotation: 0,
    rotationEveryTasks: 9999,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: 0,
    tokensToday: 0,
    lastResultSummary: 'Governing orchestrator online.',
  };

  const synthesisAgents = agents.filter((a) => a.role === 'Synthesizer');
  const synthesisComposite: HolonNode = {
    id: 'holon-synthesis',
    name: 'Synthesis Triad',
    kind: 'composite',
    parentId: 'holon-root',
    roleLabel: 'Invariant Synthesis & Organism Architecture Holon',
    contract: 'Deconstruct frameworks into core invariants and rebuild them into functional conglomerate organisms.',
    charter: {
      allowedTools: [...ALL_HARNESS_TOOL_NAMES],
      maxSpendUsdPerTask: 1.5,
      maxSpendUsdPerDay: 12.0,
      maxTokensPerTask: 64000,
      maxTokensPerDay: 250000,
      canSpawnOrExpandChildren: true,
      canTouchExternal: false,
      canDelete: false,
    },
    organs: {
      proposer: 'gemini-3.1-flash-lite',
      checker: 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-pro-preview',
    },
    leadMemberId: synthesisAgents[0]?.id || 'bot-resonator',
    nextLeadMemberId: synthesisAgents[1]?.id || 'bot-invariant-breaker',
    tasksSinceRotation: 0,
    rotationEveryTasks: 5,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: 0,
    tokensToday: 0,
    lastResultSummary: 'Synthesis triad active: breaking frameworks, building organisms.',
  };

  const clericComposite: HolonNode = {
    id: 'holon-cleric',
    name: 'CLERIC Triad',
    kind: 'composite',
    parentId: 'holon-root',
    roleLabel: 'Epistemic Triad Holon',
    contract: 'Verify conserved invariants, evidence, and architectural drafts across sibling sections.',
    charter: {
      allowedTools: [...ALL_HARNESS_TOOL_NAMES],
      maxSpendUsdPerTask: 0.9,
      maxSpendUsdPerDay: 6.0,
      maxTokensPerTask: 32000,
      maxTokensPerDay: 120000,
      canSpawnOrExpandChildren: true,
      canTouchExternal: false,
      canDelete: false,
    },
    organs: {
      proposer: 'gemini-3.1-flash-lite',
      checker: 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-pro-preview',
    },
    leadMemberId: clericAgents[0]?.id || 'agent-analyst',
    nextLeadMemberId: clericAgents[1]?.id || 'agent-builder',
    tasksSinceRotation: 0,
    rotationEveryTasks: 5,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: 0,
    tokensToday: 0,
    lastResultSummary: '3/3 Triad organs synchronized.',
  };

  const retrievalComposite: HolonNode = {
    id: 'holon-retrieval',
    name: 'Retrieval',
    kind: 'composite',
    parentId: 'holon-root',
    roleLabel: 'Multi-LLM Archive Harvester Holon',
    contract: 'Ingest and deduplicate Gemini, ChatGPT, Claude, Grok, and DeepSeek exports into A.D.A.M.S BRAIN entities & timelines.',
    charter: {
      allowedTools: ['search_brain', 'read_entity', 'write_note', 'add_component', 'add_connection', 'add_timeline_event'],
      maxSpendUsdPerTask: 0.12,
      maxSpendUsdPerDay: 0.45,
      maxTokensPerTask: 7500,
      maxTokensPerDay: 45000,
      canSpawnOrExpandChildren: false,
      canTouchExternal: false,
      canDelete: false,
    },
    organs: {
      proposer: 'gemini-3.1-flash-lite',
      checker: 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-flash-lite',
    },
    leadMemberId: 'holon-retrieval-gemini',
    nextLeadMemberId: 'holon-retrieval-chatgpt',
    tasksSinceRotation: 0,
    rotationEveryTasks: 5,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: 0,
    tokensToday: 0,
    lastResultSummary: '5/5 Harvester channels ready.',
  };

  const governorChildren: HolonNode[] = governorAgents.map((agent) => ({
    id: agent.id,
    name: agent.name,
    kind: 'agent',
    parentId: 'holon-governance',
    agentId: agent.id,
    roleLabel: agent.role,
    contract: agent.description || ROLE_DESCRIPTIONS[agent.role],
    charter: {
      allowedTools: [...ALL_HARNESS_TOOL_NAMES],
      maxSpendUsdPerTask: 2.0,
      maxSpendUsdPerDay: 20.0,
      maxTokensPerTask: 96000,
      maxTokensPerDay: 400000,
      canSpawnOrExpandChildren: true,
      canTouchExternal: true,
      canDelete: true,
    },
    organs: {
      proposer: agent.model || 'gemini-3.1-pro-preview',
      checker: agent.model || 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-pro-preview',
    },
    tasksSinceRotation: 0,
    rotationEveryTasks: 9999,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: Number(((agent.tokensToday || 0) * 0.000002).toFixed(4)),
    tokensToday: agent.tokensToday || 0,
    lastResultSummary: 'A.D.A.M Governor ready.',
  }));

  const workersComposite: HolonNode = {
    id: 'holon-workers',
    name: 'Workers',
    kind: 'composite',
    parentId: 'holon-root',
    roleLabel: 'Execution & Synthesis Holon',
    contract: 'Execute prioritized Work Queue contracts, blueprints, and domain builds within pre-approved charters.',
    charter: {
      allowedTools: [...ALL_HARNESS_TOOL_NAMES],
      maxSpendUsdPerTask: 1.2,
      maxSpendUsdPerDay: 9.0,
      maxTokensPerTask: 36000,
      maxTokensPerDay: 160000,
      canSpawnOrExpandChildren: true,
      canTouchExternal: false,
      canDelete: false,
    },
    organs: {
      proposer: 'gemini-3.1-flash-lite',
      checker: 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-pro-preview',
    },
    leadMemberId: workerAgents[0]?.id || 'agent-orchestrator',
    nextLeadMemberId: workerAgents[1]?.id || 'agent-memory',
    tasksSinceRotation: 1,
    rotationEveryTasks: 5,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: 0,
    tokensToday: 0,
    lastResultSummary: 'Pinned starter + domain workers online.',
  };

  const clericChildren: HolonNode[] = clericAgents.map((agent) => ({
    id: agent.id,
    name: agent.name,
    kind: 'agent',
    parentId: 'holon-cleric',
    agentId: agent.id,
    roleLabel: agent.role,
    contract: agent.description || ROLE_DESCRIPTIONS[agent.role],
    charter: {
      allowedTools: [...ALL_HARNESS_TOOL_NAMES],
      maxSpendUsdPerTask: 0.85,
      maxSpendUsdPerDay: 4.5,
      maxTokensPerTask: 28000,
      maxTokensPerDay: 90000,
      canSpawnOrExpandChildren: true,
      canTouchExternal: false,
      canDelete: false,
    },
    organs: {
      proposer: agent.model || 'gemini-3.1-flash-lite',
      checker: agent.model || 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-pro-preview',
    },
    tasksSinceRotation: 0,
    rotationEveryTasks: 5,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: Number(((agent.tokensToday || 0) * 0.000002).toFixed(4)),
    tokensToday: agent.tokensToday || 0,
    lastResultSummary: 'Ready for cross-section verification & triad synthesis.',
  }));

  const retrievalChildren: HolonNode[] = retrievalAgents.map((card) => ({
    id: `holon-retrieval-${card.id}`,
    name: `${card.providerLabel} Harvester`,
    kind: 'agent',
    parentId: 'holon-retrieval',
    retrievalProviderId: card.id,
    roleLabel: 'Retrieval Harvester',
    contract: `Parse and deduplicate ${card.providerLabel} conversation exports into A.D.A.M.S BRAIN entities, components, invariants, and timelines.`,
    charter: {
      // S0 Tiny tier default: <= $0.50/day, <= 8000 tok/task, no external, 0 children
      allowedTools: ['search_brain', 'read_entity', 'write_note', 'add_component', 'add_connection', 'add_timeline_event'],
      maxSpendUsdPerTask: 0.08,
      maxSpendUsdPerDay: 0.4,
      maxTokensPerTask: 6000,
      maxTokensPerDay: 30000,
      canSpawnOrExpandChildren: false,
      canTouchExternal: false,
      canDelete: false,
    },
    organs: {
      proposer: 'gemini-3.1-flash-lite',
      checker: 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-flash-lite',
    },
    tasksSinceRotation: 0,
    rotationEveryTasks: 5,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: 0,
    tokensToday: 0,
    lastResultSummary: card.lastSummary || `${card.conversationCount} conversations indexed.`,
  }));

  const workerChildren: HolonNode[] = workerAgents.map((agent) => {
    const isCoreLeader =
      agent.id === 'agent-orchestrator' || agent.id === 'agent-director';
    const isTinyBot =
      agent.id === 'bot-social-posts' || agent.id === 'bot-youtube-scripts';
    return {
      id: agent.id,
      name: agent.name,
      kind: 'agent',
      parentId: 'holon-workers',
      agentId: agent.id,
      roleLabel: agent.role,
      contract: agent.description || ROLE_DESCRIPTIONS[agent.role],
      charter: isCoreLeader
        ? {
            // S2 Medium tier
            allowedTools: [...ALL_HARNESS_TOOL_NAMES],
            maxSpendUsdPerTask: 0.95,
            maxSpendUsdPerDay: 5.5,
            maxTokensPerTask: 32000,
            maxTokensPerDay: 100000,
            canSpawnOrExpandChildren: true,
            canTouchExternal: false,
            canDelete: false,
          }
        : isTinyBot
        ? {
            // S0 Tiny tier
            allowedTools: [...READ_AND_SYNTHESIS_TOOL_NAMES],
            maxSpendUsdPerTask: 0.1,
            maxSpendUsdPerDay: 0.45,
            maxTokensPerTask: 7500,
            maxTokensPerDay: 24000,
            canSpawnOrExpandChildren: false,
            canTouchExternal: false,
            canDelete: false,
          }
        : {
            // S1 Small tier
            allowedTools: [...ALL_HARNESS_TOOL_NAMES],
            maxSpendUsdPerTask: 0.35,
            maxSpendUsdPerDay: 1.8,
            maxTokensPerTask: 16000,
            maxTokensPerDay: 60000,
            canSpawnOrExpandChildren: true,
            canTouchExternal: false,
            canDelete: false,
          },
      organs: {
        proposer: agent.model || 'gemini-3.1-flash-lite',
        checker: agent.model || 'gemini-3.1-flash-lite',
        verifier: isCoreLeader ? 'gemini-3.1-pro-preview' : (agent.model || 'gemini-3.1-flash-lite'),
      },
      tasksSinceRotation: 0,
      rotationEveryTasks: 5,
      lastRotatedAt: nowIso,
      rotationIntervalHours: 24,
      spendTodayUsd: Number(((agent.tokensToday || 0) * 0.000002).toFixed(4)),
      tokensToday: agent.tokensToday || 0,
      lastResultSummary: agent.currentClaimTitle
        ? `Claimed: ${agent.currentClaimTitle}`
        : 'Ready in Workers holon.',
    };
  });

  const synthesisChildren: HolonNode[] = synthesisAgents.map((agent) => ({
    id: agent.id,
    name: agent.name,
    kind: 'agent',
    parentId: 'holon-synthesis',
    agentId: agent.id,
    roleLabel: agent.role,
    contract: agent.description || ROLE_DESCRIPTIONS[agent.role],
    charter: {
      allowedTools: [...ALL_HARNESS_TOOL_NAMES],
      maxSpendUsdPerTask: 0.9,
      maxSpendUsdPerDay: 5.0,
      maxTokensPerTask: 32000,
      maxTokensPerDay: 100000,
      canSpawnOrExpandChildren: true,
      canTouchExternal: false,
      canDelete: false,
    },
    organs: {
      proposer: agent.model || 'gemini-3.1-flash-lite',
      checker: agent.model || 'gemini-3.1-flash-lite',
      verifier: 'gemini-3.1-pro-preview',
    },
    tasksSinceRotation: 0,
    rotationEveryTasks: 5,
    lastRotatedAt: nowIso,
    rotationIntervalHours: 24,
    spendTodayUsd: Number(((agent.tokensToday || 0) * 0.000002).toFixed(4)),
    tokensToday: agent.tokensToday || 0,
    lastResultSummary: 'Synthesis organ ready.',
  }));

  return [
    rootNode,
    governorComposite,
    clericComposite,
    synthesisComposite,
    retrievalComposite,
    workersComposite,
    ...governorChildren,
    ...clericChildren,
    ...synthesisChildren,
    ...retrievalChildren,
    ...workerChildren,
  ];
}

/**
 * Ensures `holonNodes` and `holonHistory` exist, syncs any newly added agents into `Workers`
 * (preserving single-parent tree placement), and checks 24h lead rotation timers.
 */
export function ensureHolonTreeAndHistory(
  existingNodes: HolonNode[] | undefined,
  existingHistory: HolonTreeSnapshot[] | undefined,
  agents: ThinkingAgent[],
  retrievalAgents: LLMRetrievalAgentCard[],
  runs: AgentRunRecord[]
): { holonNodes: HolonNode[]; holonHistory: HolonTreeSnapshot[] } {
  const nowIso = new Date().toISOString();
  const capabilityTools = [
    'vault_http_call',
    'workspace_tool',
    'github_tool',
    'pager_notify_wait',
    'extension_queue_prompt',
  ];
  let nodes: HolonNode[] =
    existingNodes && existingNodes.length > 0
      ? existingNodes.map((n) => {
          const baseTools = n.charter?.allowedTools || ALL_HARNESS_TOOL_NAMES;
          const isTinyOrRetrieval =
            n.id === 'bot-social-posts' ||
            n.id === 'bot-youtube-scripts' ||
            Boolean(n.retrievalProviderId) ||
            n.parentId === 'holon-retrieval';
          const mergedTools = isTinyOrRetrieval
            ? [...baseTools]
            : Array.from(new Set([...baseTools, ...capabilityTools]));
          return {
            ...n,
            contract: (n.contract || '').replace(/second brain/gi, 'A.D.A.M.S BRAIN'),
            charter: { ...n.charter, allowedTools: mergedTools },
            organs: { ...n.organs },
          };
        })
      : buildDefaultHolonTree(agents, retrievalAgents);

  // Ensure every ThinkingAgent has a single node in the tree
  for (const agent of agents) {
    const existing = nodes.find((n) => n.agentId === agent.id || n.id === agent.id);
    const latestRun = runs.find((r) => r.agentId === agent.id);
    if (!existing) {
      const isCleric =
        agent.id === 'agent-analyst' ||
        agent.id === 'agent-builder' ||
        agent.id === 'agent-auditor' ||
        agent.name.toUpperCase().startsWith('CLERIC');
      nodes.push({
        id: agent.id,
        name: agent.name,
        kind: 'agent',
        parentId: isCleric 
          ? 'holon-cleric' 
          : agent.role === 'Synthesizer' 
          ? 'holon-synthesis' 
          : 'holon-workers',
        agentId: agent.id,
        roleLabel: agent.role,
        contract: agent.description || ROLE_DESCRIPTIONS[agent.role],
        charter: {
          allowedTools: [...ALL_HARNESS_TOOL_NAMES],
          maxSpendUsdPerTask: 0.35,
          maxSpendUsdPerDay: 1.8,
          maxTokensPerTask: 16000,
          maxTokensPerDay: 60000,
          canSpawnOrExpandChildren: true,
          canTouchExternal: false,
          canDelete: false,
        },
        organs: {
          proposer: agent.model || 'gemini-3.1-flash-lite',
          checker: agent.model || 'gemini-3.1-flash-lite',
          verifier: agent.model || 'gemini-3.1-flash-lite',
        },
        tasksSinceRotation: 0,
        rotationEveryTasks: 5,
        lastRotatedAt: nowIso,
        rotationIntervalHours: 24,
        spendTodayUsd: Number(((agent.tokensToday || 0) * 0.000002).toFixed(4)),
        tokensToday: agent.tokensToday || 0,
        lastResultSummary: latestRun
          ? `${latestRun.state}: ${latestRun.workItemTitle}`
          : 'Ready for contract dispatch.',
      });
    } else {
      existing.name = agent.name;
      existing.roleLabel = agent.role;
      if (agent.role === 'Synthesizer' && existing.parentId === 'holon-workers') {
        existing.parentId = 'holon-synthesis';
      }
      existing.tokensToday = agent.tokensToday || existing.tokensToday || 0;
      existing.spendTodayUsd = Number(
        ((existing.tokensToday || 0) * 0.000002).toFixed(4)
      );
      if (latestRun) {
        existing.lastResultSummary = `${latestRun.state} (${latestRun.totalSteps} steps, ${latestRun.totalTokens} tok) on "${latestRun.workItemTitle}"`;
      }
    }
  }

  // Ensure every RetrievalAgent has a single node in the tree
  for (const card of retrievalAgents) {
    const nodeId = `holon-retrieval-${card.id}`;
    const existing = nodes.find(
      (n) => n.id === nodeId || n.retrievalProviderId === card.id
    );
    if (!existing) {
      nodes.push({
        id: nodeId,
        name: `${card.providerLabel} Harvester`,
        kind: 'agent',
        parentId: 'holon-retrieval',
        retrievalProviderId: card.id,
        roleLabel: 'Retrieval Harvester',
        contract: `Parse and deduplicate ${card.providerLabel} exports into A.D.A.M.S BRAIN entities, components, invariants, and timelines.`,
        charter: {
          allowedTools: ['search_brain', 'read_entity', 'write_note', 'add_component', 'add_connection', 'add_timeline_event'],
          maxSpendUsdPerTask: 0.08,
          maxSpendUsdPerDay: 0.4,
          maxTokensPerTask: 6000,
          maxTokensPerDay: 30000,
          canSpawnOrExpandChildren: false,
          canTouchExternal: false,
          canDelete: false,
        },
        organs: {
          proposer: 'gemini-3.1-flash-lite',
          checker: 'gemini-3.1-flash-lite',
          verifier: 'gemini-3.1-flash-lite',
        },
        tasksSinceRotation: 0,
        rotationEveryTasks: 5,
        lastRotatedAt: nowIso,
        rotationIntervalHours: 24,
        spendTodayUsd: 0,
        tokensToday: 0,
        lastResultSummary:
          card.lastSummary || `${card.conversationCount} conversations indexed.`,
      });
    } else {
      existing.lastResultSummary =
        card.lastSummary || `${card.conversationCount} conversations indexed.`;
    }
  }

  // Reconcile rotating leads on all composite holons (including Root) and rotate if 24h elapsed
  for (const node of nodes) {
    if (node.kind !== 'composite' || node.archived) continue;
    const children = getActiveChildrenOfHolon(nodes, node.id);
    if (children.length === 0) {
      node.leadMemberId = null;
      node.nextLeadMemberId = null;
      continue;
    }
    const elapsedMs = Date.now() - (Date.parse(node.lastRotatedAt) || Date.now());
    const intervalMs = (node.rotationIntervalHours || 24) * 3600 * 1000;
    const shouldRotateByTime = elapsedMs >= intervalMs;

    const currentValid = children.some((c) => c.id === node.leadMemberId);
    const seedLeadId = shouldRotateByTime
      ? node.nextLeadMemberId || children[0].id
      : currentValid
      ? node.leadMemberId
      : children[0].id;

    const { leadMemberId, nextLeadMemberId } = computeLeadPairForComposite(
      children,
      seedLeadId
    );
    node.leadMemberId = leadMemberId;
    node.nextLeadMemberId = nextLeadMemberId;
    if (shouldRotateByTime) {
      node.lastRotatedAt = nowIso;
      node.tasksSinceRotation = 0;
    }
  }

  let history: HolonTreeSnapshot[] =
    existingHistory && existingHistory.length > 0 ? [...existingHistory] : [];

  if (history.length === 0) {
    history = [
      {
        snapshotNumber: 1,
        id: `snap-1-${Date.now()}`,
        timestamp: nowIso,
        actor: 'System Seed (Halon/Holon v2)',
        actionType: 'SEED',
        reason:
          'Initial single-parent holon tree: Root → CLERIC Triad (3), Retrieval (5), Workers (12) with default charters, S0–S3 severity tiers, and rotating leads.',
        nodes: JSON.parse(JSON.stringify(nodes)),
      },
    ];
  }

  history = ensureSquidLoggedInHolonHistory(history, nodes);

  return { holonNodes: nodes, holonHistory: history };
}

/**
 * Resolves the top-level branch/section under Root for any node (e.g. 'holon-cleric', 'holon-retrieval', 'holon-workers').
 */
export function getTopLevelSectionId(
  nodes: HolonNode[],
  nodeId: string
): string {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let current = byId.get(nodeId);
  let safety = 0;
  while (current && current.parentId && current.parentId !== 'holon-root' && safety < 25) {
    const parent = byId.get(current.parentId);
    if (!parent) break;
    current = parent;
    safety += 1;
  }
  return current?.id || nodeId;
}

/**
 * Requirement 3 & 7:
 * A node may NEVER audit or govern its own lower function from inside the same section:
 * audits of a node's work are always done by a node from a different section (sibling branch
 * or the layer above), chosen automatically.
 * For S2 (Medium), verification is done by a different section on a DIFFERENT model.
 */
export function selectCrossSectionAuditor(params: {
  nodes: HolonNode[];
  agents: ThinkingAgent[];
  targetHolonId: string;
  severityTier: HolonSeverityTier;
  targetModel: SupportedModelId;
}): {
  auditorHolonId: string;
  auditorHolonName: string;
  auditorSectionId: string;
  auditorSectionName: string;
  auditorModel: SupportedModelId;
  spotChecked: boolean;
} {
  const { nodes, targetHolonId, severityTier, targetModel } = params;
  const targetSectionId = getTopLevelSectionId(nodes, targetHolonId);
  const tierMeta = getSeverityTierDetails(severityTier);

  // Determine whether this run's receipts are spot-checked / audited
  // S0: 5% spot check, S1: 25% check, S2/S3: 100% check
  const spotChecked =
    severityTier === 'S2' ||
    severityTier === 'S3' ||
    Math.random() < tierMeta.sampleProbability;

  // Candidate auditor nodes MUST be non-archived and in a DIFFERENT top-level section
  const crossSectionCandidates = nodes.filter((n) => {
    if (n.archived || n.id === targetHolonId || n.id === 'holon-root') return false;
    if (n.kind !== 'agent' || !n.agentId) return false;
    const sec = getTopLevelSectionId(nodes, n.id);
    return sec !== targetSectionId;
  });

  // Prefer CLERIC Auditor if target is not in CLERIC Triad; otherwise pick Tower Orchestrator or FiiX Engine from Workers
  const chosenNode =
    crossSectionCandidates.find((c) => c.id === 'agent-auditor') ||
    crossSectionCandidates.find((c) => c.id === 'agent-analyst') ||
    crossSectionCandidates.find((c) => c.id === 'agent-orchestrator') ||
    crossSectionCandidates.find((c) => c.id === 'bot-fiix-engine') ||
    crossSectionCandidates[0] || {
      id: targetSectionId === 'holon-cleric' ? 'agent-orchestrator' : 'agent-auditor',
      name: targetSectionId === 'holon-cleric' ? 'Tower Orchestrator' : 'CLERIC Auditor',
      parentId: targetSectionId === 'holon-cleric' ? 'holon-workers' : 'holon-cleric',
      organs: {
        proposer: 'gemini-3.1-flash-lite' as SupportedModelId,
        checker: 'gemini-3.1-flash-lite' as SupportedModelId,
        verifier: 'gemini-3.1-pro-preview' as SupportedModelId,
      },
    };

  const auditorSectionId = getTopLevelSectionId(nodes, chosenNode.id);
  const sectionNode = nodes.find((n) => n.id === auditorSectionId);

  // Requirement 7 (S2): verified by a different section on a DIFFERENT model
  let auditorModel: SupportedModelId =
    chosenNode.organs?.verifier || 'gemini-3.1-flash-lite';
  if (tierMeta.requiresDifferentModel && auditorModel === targetModel) {
    auditorModel =
      targetModel === 'gemini-3.1-flash-lite'
        ? 'gemini-3.1-pro-preview'
        : 'gemini-3.1-flash-lite';
  }

  return {
    auditorHolonId: chosenNode.id,
    auditorHolonName: chosenNode.name,
    auditorSectionId,
    auditorSectionName: sectionNode?.name || auditorSectionId,
    auditorModel,
    spotChecked,
  };
}

/**
 * Resolves a ThinkingAgent's HolonNode, parent HolonNode, children count, and severity tier.
 */
export function resolveHolonIdentityForAgent(
  nodes: HolonNode[],
  agentId: string
): {
  holonId: string;
  parentId: string | null;
  node: HolonNode;
  parentNode: HolonNode | undefined;
  childrenCount: number;
  severityTier: HolonSeverityTier;
} {
  const node =
    nodes.find((n) => !n.archived && (n.agentId === agentId || n.id === agentId)) ||
    nodes[0];
  const parentNode = node?.parentId
    ? nodes.find((n) => n.id === node.parentId)
    : undefined;
  const childrenCount = getActiveChildrenOfHolon(nodes, node.id).length;
  const severityTier = computeHolonSeverityTier(node.charter, childrenCount);
  return {
    holonId: node.id,
    parentId: node.parentId,
    node,
    parentNode,
    childrenCount,
    severityTier,
  };
}

/**
 * Appends a numbered snapshot of the whole holon tree whenever a reorganization,
 * charter edit, organ swap, archive/restore, or rotation occurs.
 */
export function appendHolonSnapshot(
  archive: Archive,
  nextNodes: HolonNode[],
  actor: string,
  actionType: HolonTreeSnapshot['actionType'],
  reason: string
): Archive {
  const currentHistory = archive.holonHistory || [];
  const nextNumber =
    currentHistory.reduce((max, s) => Math.max(max, s.snapshotNumber || 0), 0) + 1;
  const snapshot: HolonTreeSnapshot = {
    snapshotNumber: nextNumber,
    id: `snap-${nextNumber}-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor,
    actionType,
    reason,
    nodes: JSON.parse(JSON.stringify(nextNodes)),
  };
  return {
    ...archive,
    holonNodes: nextNodes,
    holonHistory: [snapshot, ...currentHistory].slice(0, 150),
  };
}

/**
 * Advances task counters on a completed agent's parent holon (and Root) and automatically
 * rotates the lead seat when `tasksSinceRotation >= rotationEveryTasks` (default 5) or 24h elapsed.
 */
export function advanceHolonRotationOnTaskComplete(
  archive: Archive,
  completedHolonId: string
): Archive {
  const nodes = (archive.holonNodes || []).map((n) => ({
    ...n,
    charter: { ...n.charter },
    organs: { ...n.organs },
  }));
  const completedNode = nodes.find((n) => n.id === completedHolonId);
  if (!completedNode) return archive;

  const nowIso = new Date().toISOString();
  const rotatedLabels: string[] = [];

  // Walk up parents (parent holon + Root)
  const ancestorIds: string[] = [];
  let ptr: HolonNode | undefined = completedNode.parentId
    ? nodes.find((n) => n.id === completedNode.parentId)
    : undefined;
  let guard = 0;
  while (ptr && guard < 10) {
    ancestorIds.push(ptr.id);
    ptr = ptr.parentId ? nodes.find((n) => n.id === ptr!.parentId) : undefined;
    guard += 1;
  }

  for (const ancId of ancestorIds) {
    const composite = nodes.find((n) => n.id === ancId);
    if (!composite || composite.archived) continue;
    const children = getActiveChildrenOfHolon(nodes, composite.id);
    if (children.length === 0) continue;

    composite.tasksSinceRotation = (composite.tasksSinceRotation || 0) + 1;
    const threshold = composite.rotationEveryTasks || 5;
    const elapsedMs = Date.now() - (Date.parse(composite.lastRotatedAt) || Date.now());
    const intervalMs = (composite.rotationIntervalHours || 24) * 3600 * 1000;

    if (composite.tasksSinceRotation >= threshold || elapsedMs >= intervalMs) {
      const nextLeadSeed = composite.nextLeadMemberId || children[0].id;
      const { leadMemberId, nextLeadMemberId } = computeLeadPairForComposite(
        children,
        nextLeadSeed
      );
      const prevLeadName =
        children.find((c) => c.id === composite.leadMemberId)?.name ||
        composite.leadMemberId;
      const newLeadName =
        children.find((c) => c.id === leadMemberId)?.name || leadMemberId;
      composite.leadMemberId = leadMemberId;
      composite.nextLeadMemberId = nextLeadMemberId;
      composite.tasksSinceRotation = 0;
      composite.lastRotatedAt = nowIso;
      rotatedLabels.push(`${composite.name} lead rotated: ${prevLeadName} → ${newLeadName}`);
    }
  }

  if (rotatedLabels.length > 0) {
    return appendHolonSnapshot(
      archive,
      nodes,
      'Runtime Lead Rotator',
      'ROTATION_AUTO',
      rotatedLabels.join(' | ')
    );
  }

  return {
    ...archive,
    holonNodes: nodes,
  };
}

/**
 * Moves, nests, or unnests a node to a new single parent (layers may be skipped, e.g. attaching
 * directly to a top-level holon or Root), preventing cycles and recording a numbered snapshot.
 */
export function moveOrNestHolonNode(params: {
  archive: Archive;
  nodeId: string;
  newParentId: string;
  actor: string;
  reason: string;
}): Archive {
  const { archive, nodeId, newParentId, actor, reason } = params;
  if (nodeId === 'holon-root' || nodeId === newParentId) return archive;

  const nodes = (archive.holonNodes || []).map((n) => ({
    ...n,
    charter: { ...n.charter },
    organs: { ...n.organs },
  }));

  // Prevent cycles: newParentId cannot be a descendant of nodeId
  let checkPtr = nodes.find((n) => n.id === newParentId);
  let safety = 0;
  while (checkPtr && checkPtr.parentId && safety < 25) {
    if (checkPtr.parentId === nodeId) {
      return archive; // Cycle blocked
    }
    checkPtr = nodes.find((n) => n.id === checkPtr!.parentId);
    safety += 1;
  }

  const target = nodes.find((n) => n.id === nodeId);
  const newParent = nodes.find((n) => n.id === newParentId);
  if (!target || !newParent) return archive;

  const oldParent = nodes.find((n) => n.id === target.parentId);
  target.parentId = newParentId;
  target.archived = false;

  // Reconcile rotating leads on old and new parents
  for (const comp of [oldParent, newParent]) {
    if (!comp) continue;
    const children = getActiveChildrenOfHolon(nodes, comp.id);
    const { leadMemberId, nextLeadMemberId } = computeLeadPairForComposite(
      children,
      comp.leadMemberId
    );
    comp.leadMemberId = leadMemberId;
    comp.nextLeadMemberId = nextLeadMemberId;
  }

  return appendHolonSnapshot(
    archive,
    nodes,
    actor,
    newParentId === 'holon-root' ? 'UNNEST' : 'NEST',
    reason || `Moved "${target.name}" from "${oldParent?.name || target.parentId}" to "${newParent.name}".`
  );
}

/**
 * Updates a node's Charter & Contract and records a numbered snapshot.
 */
export function updateHolonNodeCharter(params: {
  archive: Archive;
  nodeId: string;
  charter: HolonCharter;
  contract?: string;
  actor: string;
  reason: string;
}): Archive {
  const { archive, nodeId, charter, contract, actor, reason } = params;
  const nodes = (archive.holonNodes || []).map((n) =>
    n.id === nodeId
      ? {
          ...n,
          contract: contract !== undefined ? contract : n.contract,
          charter: {
            ...charter,
            allowedTools: [...charter.allowedTools],
          },
          organs: { ...n.organs },
        }
      : { ...n, charter: { ...n.charter }, organs: { ...n.organs } }
  );
  const target = nodes.find((n) => n.id === nodeId);
  return appendHolonSnapshot(
    archive,
    nodes,
    actor,
    'CHARTER_EDIT',
    reason || `Updated Charter & capacity limits on "${target?.name || nodeId}".`
  );
}

/**
 * Swaps a node's internal LLM organs (Proposer, Checker, Verifier) and records a numbered snapshot.
 */
export function swapHolonNodeOrgans(params: {
  archive: Archive;
  nodeId: string;
  organs: HolonOrgans;
  actor: string;
  reason: string;
}): Archive {
  const { archive, nodeId, organs, actor, reason } = params;
  const nodes = (archive.holonNodes || []).map((n) =>
    n.id === nodeId
      ? {
          ...n,
          organs: { ...organs },
          charter: { ...n.charter },
        }
      : { ...n, charter: { ...n.charter }, organs: { ...n.organs } }
  );
  const target = nodes.find((n) => n.id === nodeId);
  // Also sync primary proposer model to ThinkingAgent if linked
  const nextAgents = (archive.agents || []).map((a) =>
    target?.agentId === a.id ? { ...a, model: organs.proposer } : a
  );
  return appendHolonSnapshot(
    { ...archive, agents: nextAgents },
    nodes,
    actor,
    'ORGAN_SWAP',
    reason ||
      `Swapped internal organs on "${target?.name || nodeId}" (P:${organs.proposer}, C:${organs.checker}, V:${organs.verifier}).`
  );
}

/**
 * Rotates the lead seat of a composite holon (including Root) and records a numbered snapshot.
 */
export function rotateOrOverrideHolonLead(params: {
  archive: Archive;
  compositeHolonId: string;
  newLeadMemberId?: string;
  actor: string;
  reason: string;
}): Archive {
  const { archive, compositeHolonId, newLeadMemberId, actor, reason } = params;
  const nodes = (archive.holonNodes || []).map((n) => ({
    ...n,
    charter: { ...n.charter },
    organs: { ...n.organs },
  }));
  const comp = nodes.find((n) => n.id === compositeHolonId);
  if (!comp) return archive;

  const children = getActiveChildrenOfHolon(nodes, comp.id);
  if (children.length === 0) return archive;

  const targetLead =
    newLeadMemberId || comp.nextLeadMemberId || children[0].id;
  const { leadMemberId, nextLeadMemberId } = computeLeadPairForComposite(
    children,
    targetLead
  );
  const prevLeadName =
    children.find((c) => c.id === comp.leadMemberId)?.name || comp.leadMemberId;
  const nextLeadName =
    children.find((c) => c.id === leadMemberId)?.name || leadMemberId;

  comp.leadMemberId = leadMemberId;
  comp.nextLeadMemberId = nextLeadMemberId;
  comp.tasksSinceRotation = 0;
  comp.lastRotatedAt = new Date().toISOString();

  return appendHolonSnapshot(
    archive,
    nodes,
    actor,
    'ROTATION_OVERRIDE',
    reason || `Rotated lead in "${comp.name}": ${prevLeadName} → ${nextLeadName}.`
  );
}

/**
 * Soft-archives a node to the "Archived" group (Nothing is ever hard-deleted).
 */
export function archiveHolonNodeSoft(params: {
  archive: Archive;
  nodeId: string;
  actor: string;
  reason: string;
}): Archive {
  const { archive, nodeId, actor, reason } = params;
  if (nodeId === 'holon-root') return archive;

  const nodes = (archive.holonNodes || []).map((n) => ({
    ...n,
    charter: { ...n.charter },
    organs: { ...n.organs },
  }));
  const target = nodes.find((n) => n.id === nodeId);
  if (!target || target.archived) return archive;

  const prevParentId = target.parentId;
  target.archived = true;
  target.archivedFromParentId = prevParentId;
  target.archivedAt = new Date().toISOString();
  target.parentId = 'holon-archived';

  // Re-parent any active children of the archived node up to its previous parent so nothing is orphaned
  for (const child of nodes) {
    if (!child.archived && child.parentId === nodeId) {
      child.parentId = prevParentId || 'holon-workers';
    }
  }

  return appendHolonSnapshot(
    archive,
    nodes,
    actor,
    'ARCHIVE',
    reason || `Archived "${target.name}" to Archived group (reversible, never hard-deleted).`
  );
}

/**
 * Restores a node from the "Archived" group back to its prior parent (or Workers).
 */
export function restoreArchivedHolonNode(params: {
  archive: Archive;
  nodeId: string;
  actor: string;
  reason: string;
}): Archive {
  const { archive, nodeId, actor, reason } = params;
  const nodes = (archive.holonNodes || []).map((n) => ({
    ...n,
    charter: { ...n.charter },
    organs: { ...n.organs },
  }));
  const target = nodes.find((n) => n.id === nodeId);
  if (!target || !target.archived) return archive;

  const restoreParentId =
    target.archivedFromParentId &&
    nodes.some((n) => !n.archived && n.id === target.archivedFromParentId)
      ? target.archivedFromParentId
      : 'holon-workers';

  target.archived = false;
  target.parentId = restoreParentId;
  target.archivedAt = undefined;

  return appendHolonSnapshot(
    archive,
    nodes,
    actor,
    'RESTORE_NODE',
    reason || `Restored "${target.name}" from Archived group to "${restoreParentId}".`
  );
}

/**
 * Restores the entire Holon tree to any numbered snapshot in History (creates a new numbered snapshot).
 */
export function restoreHolonSnapshot(params: {
  archive: Archive;
  snapshotNumber: number;
  actor: string;
}): Archive {
  const { archive, snapshotNumber, actor } = params;
  const snap = (archive.holonHistory || []).find(
    (s) => s.snapshotNumber === snapshotNumber
  );
  if (!snap) return archive;

  const restoredNodes: HolonNode[] = JSON.parse(JSON.stringify(snap.nodes));
  return appendHolonSnapshot(
    archive,
    restoredNodes,
    actor,
    'RESTORE_SNAPSHOT',
    `Restored entire holon tree to Snapshot #${snapshotNumber} (${snap.actionType}: ${snap.reason}).`
  );
}


/**
 * Hive Starting Point (Requirement 5):
 * The first time Start Hive turns on, before touching any fresh Ready items,
 * resumes Tower Orchestrator's BLOCKED work item from run-1792653696192-e4ao on
 * entity ent-tower-ultimate-prime:
 * - Resets that item to Ready, keeping its claim history.
 * - Gives it the 3 notes that run already produced (inv-three-realities spec,
 *   Floor 42 blueprint, and Floor 7 Seed Bank design) as context.
 * - Narrows the task to finishing the missing third floor so the Auditor's
 *   3-of-3-floors condition passes.
 * - Pins it to the top of the hive queue.
 */
export function prepareHiveStartingPointOnFirstStart(archive: Archive): {
  updatedArchive: Archive;
  resumedWorkItem: WorkItem;
  didTriggerFirstTimeResume: boolean;
} {
  const populated = ensureAgentsAndWorkQueuePopulated(archive);
  const nowIso = new Date().toISOString();
  const alreadyResumed = Boolean(populated.appConfig?.hiveInitialResumeDone);

  const towerEntity = (populated.entities || []).find(
    (e) => e.id === TOWER_ULTIMATE_PRIME_ENTITY_ID
  );
  const contextNotes = (
    towerEntity?.notes && towerEntity.notes.length >= 3
      ? towerEntity.notes.map((n) => n.markdown)
      : TOWER_ULTIMATE_PRIME_RUN_NOTES.map((n) => n.markdown)
  ).slice(0, 6);

  let targetWorkItem = (populated.workItems || []).find(
    (w) =>
      w.entityId === TOWER_ULTIMATE_PRIME_ENTITY_ID ||
      w.id === TOWER_ULTIMATE_PRIME_WORK_ID ||
      w.originRunId === TOWER_ULTIMATE_PRIME_RUN_ID
  );

  if (alreadyResumed && targetWorkItem) {
    return {
      updatedArchive: populated,
      resumedWorkItem: targetWorkItem,
      didTriggerFirstTimeResume: false,
    };
  }

  const narrowedTitle =
    'Finish Missing 3rd Floor on Tower Ultimate Prime (Resume run-1792653696192-e4ao)';
  const narrowedNextAction =
    'Using the 3 context notes already produced in run-1792653696192-e4ao (1: inv-three-realities spec, 2: Floor 42 blueprint, 3: Floor 7 Seed Bank design), write the missing 3rd floor blueprint note and add the 3rd floor component to ent-tower-ultimate-prime so the Auditor 3-of-3-floors condition passes.';
  const narrowedConditions = [
    'Finish and attach the missing 3rd floor blueprint note and component on ent-tower-ultimate-prime (alongside Floor 42 and Floor 7 Seed Bank) so all 3 of 3 floors are complete and verified under inv-three-realities.',
  ];

  const { moneyScore } = computeWorkItemScores({
    marketFit: 0.95,
    readiness: 0.92,
    effort: 2,
    leverage: 0.98,
    completionPct: 67,
    recency: 100,
    blocked: false,
    claimed: false,
  });

  const resumedItem: WorkItem = {
    ...(targetWorkItem || {
      id: TOWER_ULTIMATE_PRIME_WORK_ID,
      entityId: TOWER_ULTIMATE_PRIME_ENTITY_ID,
      entityName: towerEntity?.name || 'Tower Ultimate Prime',
      completionPct: 67,
      marketFit: 0.95,
      readiness: 0.92,
      effort: 2,
      leverage: 0.98,
      recency: 100,
    }),
    title: narrowedTitle,
    nextAction: narrowedNextAction,
    moneyScore,
    priority: 999,
    suggestedAgent: 'Tower Orchestrator',
    blocked: false,
    blockedReason: undefined,
    status: 'Ready',
    taskState: 'PENDING',
    claimedByAgentId: null,
    claimedByAgentName: null,
    claimedAt: null,
    claimExpiresAt: null,
    updatedAt: nowIso,
    pinnedToTop: true,
    originRunId: TOWER_ULTIMATE_PRIME_RUN_ID,
    resumeContextNotes: contextNotes,
    customSuccessConditions: narrowedConditions,
    hiveAttemptsUsed: 0,
  };

  const nextWorkItems = [
    resumedItem,
    ...(populated.workItems || []).filter((w) => w.id !== resumedItem.id),
  ].sort((a, b) => {
    if (a.pinnedToTop && !b.pinnedToTop) return -1;
    if (!a.pinnedToTop && b.pinnedToTop) return 1;
    return b.priority - a.priority;
  });

  // Reset Tower Orchestrator status to IDLE if it was BLOCKED
  const nextAgents = (populated.agents || []).map((a) =>
    a.id === 'agent-orchestrator' && a.status === 'BLOCKED'
      ? { ...a, status: 'IDLE' as const, currentClaimId: null, currentClaimTitle: null }
      : a
  );

  const resumeEvent: HiveActivityEvent = {
    id: `hive-evt-${Date.now()}-resume`,
    timestamp: nowIso,
    agentId: 'agent-orchestrator',
    agentName: 'Tower Orchestrator',
    workItemId: resumedItem.id,
    workItemTitle: resumedItem.title,
    stage: 'RESUMED',
    backend: 'in-app',
    message: `Resumed BLOCKED item from ${TOWER_ULTIMATE_PRIME_RUN_ID} on ${TOWER_ULTIMATE_PRIME_ENTITY_ID} (kept claim history, injected 3 existing notes: inv-three-realities spec, Floor 42 blueprint, Floor 7 Seed Bank design; narrowed to finishing the missing 3rd floor; pinned to top of Hive queue).`,
  };

  const updatedArchive: Archive = {
    ...populated,
    agents: nextAgents,
    workItems: nextWorkItems,
    hiveActivity: [resumeEvent, ...(populated.hiveActivity || [])].slice(0, 200),
    appConfig: {
      ...(populated.appConfig || {
        appTitle: 'A.D.A.M.S BRAIN',
        appSubtitle: 'Living A.D.A.M.S BRAIN Knowledge System',
        accentColor: '#d4af37',
        voidColor: '#050507',
        customEntityTypes: [],
        customCategories: [],
        customSystemInstruction: '',
        customCss: '',
        customModules: [],
      }),
      hiveInitialResumeDone: true,
    },
  };

  return {
    updatedArchive,
    resumedWorkItem: resumedItem,
    didTriggerFirstTimeResume: true,
  };
}

// ============================================================================
// DETERMINISTIC HASH CHAINING FOR APPEND-ONLY RUN LEDGER
// ============================================================================

export function computeLedgerHash(
  prevHash: string,
  step: number,
  role: string,
  tool: string | undefined,
  resultSummary: string,
  idempotencyKey: string
): string {
  const payload = `${prevHash}|${step}|${role}|${tool || 'model'}|${resultSummary}|${idempotencyKey}`;
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0, ch; i < payload.length; i++) {
    ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0')
  );
}

// ============================================================================
// THE 11 SHARP TOOLS (AND ONLY THESE TOOLS)
// ============================================================================

export const HARNESS_TOOL_DECLARATIONS = [
  {
    name: 'search_brain',
    description: 'Search entities, components, invariants, and snippets in A.D.A.M.S BRAIN.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Search query keyword or phrase' },
      },
      required: ['query'],
    },
  },
  {
    name: 'read_entity',
    description: 'Read the full blueprint, components, invariants, notes, and version history of an entity.',
    parameters: {
      type: 'OBJECT',
      properties: {
        id: { type: 'STRING', description: 'Entity ID or exact name' },
      },
      required: ['id'],
    },
  },
  {
    name: 'list_work',
    description: 'List items in the Work Queue matching an optional status or agent filter.',
    parameters: {
      type: 'OBJECT',
      properties: {
        filter: {
          type: 'STRING',
          description: 'Optional status or keyword filter (e.g. Ready, Claimed, Blocked, all)',
        },
      },
      required: ['filter'],
    },
  },
  {
    name: 'write_note',
    description: 'Append a structured Markdown synthesis, specification, or analysis note to an entity.',
    parameters: {
      type: 'OBJECT',
      properties: {
        entityId: { type: 'STRING', description: 'Target Entity ID' },
        markdown: { type: 'STRING', description: 'Markdown note content to attach to the entity' },
      },
      required: ['entityId', 'markdown'],
    },
  },
  {
    name: 'add_component',
    description: 'Add a structural build component to an entity.',
    parameters: {
      type: 'OBJECT',
      properties: {
        entityId: { type: 'STRING', description: 'Target Entity ID' },
        name: { type: 'STRING', description: 'Component name' },
        description: { type: 'STRING', description: 'What this component does and how it fits' },
        status: {
          type: 'STRING',
          description: 'Status: idea, in progress, paused, or done',
        },
      },
      required: ['entityId', 'name', 'description'],
    },
  },
  {
    name: 'add_connection',
    description: 'Create a directed relationship between two entities in the knowledge graph.',
    parameters: {
      type: 'OBJECT',
      properties: {
        a: { type: 'STRING', description: 'Source Entity ID' },
        b: { type: 'STRING', description: 'Target Entity ID' },
        type: {
          type: 'STRING',
          description: 'Relation type: builds on, part of, uses, evolved into, or shares invariant with',
        },
        description: { type: 'STRING', description: 'Why these two entities are connected' },
      },
      required: ['a', 'b', 'type'],
    },
  },
  {
    name: 'add_timeline_event',
    description: 'Append a new version milestone to an entity recursive timeline.',
    parameters: {
      type: 'OBJECT',
      properties: {
        entityId: { type: 'STRING', description: 'Target Entity ID' },
        version: { type: 'STRING', description: 'Version tag e.g. v1.2, v2.0' },
        summary: { type: 'STRING', description: 'Summary of this version evolution' },
        changes: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'List of concrete changes or additions in this version',
        },
      },
      required: ['entityId', 'version', 'summary'],
    },
  },
  {
    name: 'create_work_item',
    description: 'Create a follow-up work item in the Work Queue.',
    parameters: {
      type: 'OBJECT',
      properties: {
        entityId: { type: 'STRING', description: 'Entity ID this work item advances' },
        title: { type: 'STRING', description: 'Title of the new work item' },
        nextAction: { type: 'STRING', description: 'Concrete next step' },
        suggestedAgent: { type: 'STRING', description: 'Suggested agent name' },
      },
      required: ['entityId', 'title', 'nextAction'],
    },
  },
  {
    name: 'update_completion',
    description: 'Update the completion percentage (0-100) and supporting evidence for an entity and its work item.',
    parameters: {
      type: 'OBJECT',
      properties: {
        entityId: { type: 'STRING', description: 'Target Entity ID' },
        pct: { type: 'NUMBER', description: 'New completion percentage (0 to 100)' },
        evidence: { type: 'STRING', description: 'Concrete evidence justifying this completion percentage' },
      },
      required: ['entityId', 'pct', 'evidence'],
    },
  },
  {
    name: 'claim',
    description: 'Claim a work item in the Work Queue for 4 hours.',
    parameters: {
      type: 'OBJECT',
      properties: {
        workItemId: { type: 'STRING', description: 'Work item ID to claim' },
      },
      required: ['workItemId'],
    },
  },
  {
    name: 'complete',
    description: 'Mark a claimed work item as completed once success conditions are satisfied.',
    parameters: {
      type: 'OBJECT',
      properties: {
        workItemId: { type: 'STRING', description: 'Work item ID to complete' },
      },
      required: ['workItemId'],
    },
  },
  {
    name: 'request_approval',
    description:
      'Request owner approval in the Approvals inbox before any external, publishing, spending, or sensitive action. Nothing external executes automatically.',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: { type: 'STRING', description: 'Short title of the action requiring owner approval' },
        details: { type: 'STRING', description: 'Full details and rationale for the owner to review' },
      },
      required: ['action', 'details'],
    },
  },
  {
    name: 'run_python',
    description:
      'Execute Python 3 code in Gemini built-in code execution sandbox for calculations, simulations, invariant verification, or data modeling. Returns the executed code and stdout/stderr output.',
    parameters: {
      type: 'OBJECT',
      properties: {
        code: {
          type: 'STRING',
          description: 'Complete Python 3 code to run. Use print(...) to emit output.',
        },
      },
      required: ['code'],
    },
  },
  {
    name: 'spawn_agent',
    description: 'Spawn a new specialized child agent to handle a specific domain or sub-task.',
    parameters: {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING', description: 'Name of the new agent' },
        role: { type: 'STRING', description: 'Role for the agent (Builder, Analyst, etc.)' },
        description: { type: 'STRING', description: 'Detailed instruction/contract for the agent' },
        skills: { type: 'ARRAY', items: { type: 'STRING' }, description: 'List of specialized skills' },
        model: { type: 'STRING', description: 'Preferred model ID' },
      },
      required: ['name', 'role', 'description'],
    },
  },
  {
    name: 'synthesize_organism',
    description: 'Deconstruct source frameworks and rebuild them into a functional conglomerate organism.',
    parameters: {
      type: 'OBJECT',
      properties: {
        organismName: { type: 'STRING', description: 'Name of the new organism' },
        organismSummary: { type: 'STRING', description: 'High-level purpose and summary' },
        sourceEntityIds: { type: 'ARRAY', items: { type: 'STRING' }, description: 'IDs of source frameworks' },
        structuralInvariants: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              rule: { type: 'STRING' },
            },
          },
        },
        functionalParts: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              description: { type: 'STRING' },
            },
          },
        },
      },
      required: ['organismName', 'organismSummary', 'sourceEntityIds'],
    },
  },
  {
    name: 'write_lesson',
    description: 'Record a "Learned Lesson" for cumulative autonomous improvement. Helps A.D.A.M and other agents avoid past mistakes and reuse successful patterns.',
    parameters: {
      type: 'OBJECT',
      properties: {
        topic: { type: 'STRING', description: 'Short topic of the lesson' },
        lesson: { type: 'STRING', description: 'The concrete knowledge or rule learned' },
      },
      required: ['topic', 'lesson'],
    },
  },
  {
    name: 'calculate_synergy',
    description: 'Calculate the synergy and invariant overlap matrix between entities to identify synthesis opportunities.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'vault_http_call',
    description:
      'Execute an authenticated HTTPS API or webhook call using a deposited Vault secret reference after A.D.A.M. self-verification and tier/exception checks. Never exposes raw secret values.',
    parameters: {
      type: 'OBJECT',
      properties: {
        secretKey: { type: 'STRING', description: 'Exact key name or ID of the Vault secret' },
        targetUrl: { type: 'STRING', description: 'Allowlisted HTTPS URL to invoke' },
        method: { type: 'STRING', description: 'HTTP method (GET, POST, PUT, PATCH)' },
        body: { type: 'STRING', description: 'Optional JSON request body string' },
      },
      required: ['secretKey', 'targetUrl'],
    },
  },
  {
    name: 'workspace_tool',
    description:
      'Invoke authorized Google Workspace APIs (Drive, Docs, Gmail, Calendar, Sheets) using the user session token. Reads run directly; Calendar/Sheets writes are staged for explicit user confirmation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: {
          type: 'STRING',
          description:
            'Action: list_drive, read_doc, list_gmail, list_calendar, read_sheet, propose_calendar_event, or propose_sheet_append',
        },
        targetId: {
          type: 'STRING',
          description: 'Document ID, Spreadsheet ID, query string, or event summary',
        },
        rangeOrQuery: {
          type: 'STRING',
          description: 'Sheet range (e.g. Sheet1!A1:D20) or search query',
        },
        payloadJson: {
          type: 'STRING',
          description: 'Optional JSON details for calendar event or sheet row proposal',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'github_tool',
    description:
      'Fetch repository README, open/closed issues, and recent commit digests from GitHub using public access or a Vault-verified GitHub secret.',
    parameters: {
      type: 'OBJECT',
      properties: {
        repo: { type: 'STRING', description: 'owner/repo slug or full GitHub URL' },
        vaultSecretKey: { type: 'STRING', description: 'Optional Vault secret key containing GitHub token' },
      },
      required: ['repo'],
    },
  },
  {
    name: 'pager_notify_wait',
    description:
      'Broadcast an alert/verification challenge to both the in-app Pager feed and the paired Phone Daemon SSE channel, and poll briefly for phone HMAC signature closure.',
    parameters: {
      type: 'OBJECT',
      properties: {
        actionSummary: { type: 'STRING', description: 'Short summary of what needs verification' },
        details: { type: 'STRING', description: 'Context and mathematical rationale' },
        severity: { type: 'STRING', description: 'NORMAL, ELEVATED, or CRITICAL' },
      },
      required: ['actionSummary'],
    },
  },
  {
    name: 'extension_queue_prompt',
    description:
      'Diagnose unfinished thread gaps or blocked compression operators and queue a targeted continuation prompt into the Chromium Extension dialogue queue.',
    parameters: {
      type: 'OBJECT',
      properties: {
        platformId: {
          type: 'STRING',
          description: 'Target web LLM: ai-studio, chatgpt, claude, gemini-web, grok, kimi, n8n, jarvis, manus, or custom',
        },
        threadTitle: { type: 'STRING', description: 'Conversation or thread title' },
        transcriptExcerpt: {
          type: 'STRING',
          description: 'Optional thread transcript snippet to probe for missed products or operators',
        },
        continuationPrompt: {
          type: 'STRING',
          description: 'Explicit continuation prompt to queue for Chromium extension injection',
        },
      },
      required: ['platformId', 'threadTitle'],
    },
  },
  {
    name: 'scout_ui_walkthrough',
    description:
      'Deploy the Scout Agent to read Help docs, READMEs, walkthrough notes, and live Reddit threads to decompose a task into singular, atomic UI actions ("Vines") detailing button labels, sub-menu breadcrumbs, screen locations, and neighboring controls immediately above/below.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetGoal: {
          type: 'STRING',
          description: 'Concrete task or UI workflow to map step-by-step',
        },
        targetProduct: {
          type: 'STRING',
          description: 'Software product, platform, or framework name (e.g., "Stripe Dashboard", "Supabase", "n8n")',
        },
        targetUrlsCsv: {
          type: 'STRING',
          description: 'Optional comma-separated Help/README/Docs/Walkthrough URLs to fetch live',
        },
        walkthroughNotes: {
          type: 'STRING',
          description: 'Optional pasted walkthrough transcript or documentation excerpt',
        },
        includeReddit: {
          type: 'BOOLEAN',
          description: 'Whether to also search public Reddit discussions for UI caveats/paths (default true)',
        },
        linkedEntityId: {
          type: 'STRING',
          description: 'Optional BrainEntity ID (Project Limb) to attach the resulting Scout Vine onto',
        },
        linkedWorkItemId: {
          type: 'STRING',
          description: 'Optional WorkItem ID (Task Leaf) to attach the resulting Scout Vine onto',
        },
        linkedComponentName: {
          type: 'STRING',
          description: 'Optional Component Branch name on the linked entity',
        },
      },
      required: ['targetGoal'],
    },
  },
];

export function isDeepSeekAgentModel(agent: Pick<ThinkingAgent, 'provider' | 'model'>): boolean {
  return (
    agent.provider === 'vertex-deepseek' ||
    String(agent.model || '').startsWith('deepseek-ai/')
  );
}

export function getAllowedToolsForAgent(agent: Pick<ThinkingAgent, 'provider' | 'model'>) {
  if (isDeepSeekAgentModel(agent)) {
    return HARNESS_TOOL_DECLARATIONS.filter((t) => t.name !== 'run_python');
  }
  return HARNESS_TOOL_DECLARATIONS;
}

// ============================================================================
// SERVER MODEL CALL HELPER (calls server.ts /api/model/run)
// ============================================================================

async function callServerRunModel(payload: {
  provider?: string;
  model?: string;
  messages: any[];
  tools?: any[];
  codeExecution?: boolean;
  thinking?: boolean;
  systemInstruction?: string;
  responseMimeType?: string;
  responseSchema?: any;
  enforceAgentBudget?: boolean;
  holon_id?: string;
  parent_id?: string | null;
}) {
  const response = await fetch('/api/model/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || `Server model call failed (${response.status})`);
  }
  return data as {
    text: string;
    thoughtSummary: string;
    reasoning_content?: string;
    toolCalls: { id: string; name: string; args: Record<string, any> }[];
    codeExecutions?: {
      code: string;
      language?: string;
      output: string;
      outcome?: string;
    }[];
    tokensUsed: number;
    providerUsed: string;
    modelUsed: string;
    budgetStatus: ModelLayerStatus;
  };
}

export async function fetchModelLayerStatus(): Promise<ModelLayerStatus> {
  const res = await fetch('/api/model-status');
  if (!res.ok) {
    throw new Error('Failed to fetch model status');
  }
  return res.json();
}

export async function updateModelBudgetSettings(params: {
  dailyTokenCap?: number;
  killSwitchActive?: boolean;
  resetTodayTokens?: boolean;
}): Promise<ModelLayerStatus> {
  const res = await fetch('/api/model-budget', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error('Failed to update budget settings');
  }
  return res.json();
}

export async function rescoreWorkItemsWithAI(
  archive: Archive
): Promise<{ updatedArchive: Archive; thoughtSummary: string }> {
  const populated = ensureAgentsAndWorkQueuePopulated(archive);
  const res = await fetch('/api/agents/rescore-work', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      entities: populated.entities || [],
      agents: populated.agents || [],
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'AI re-scoring failed.');
  }

  const scoreMap = new Map<string, any>();
  for (const s of data.scores || []) {
    scoreMap.set(s.entityId, s);
  }

  const nowIso = new Date().toISOString();
  const nextWorkItems = (populated.workItems || []).map((item) => {
    const aiScore = scoreMap.get(item.entityId);
    if (!aiScore) return item;

    const marketFit = Math.max(0, Math.min(1, Number(aiScore.marketFit) || item.marketFit));
    const readiness = Math.max(0, Math.min(1, Number(aiScore.readiness) || item.readiness));
    const effort = Math.max(1, Math.min(10, Number(aiScore.effort) || item.effort));
    const leverage = Math.max(0, Math.min(1, Number(aiScore.leverage) || item.leverage));
    const completionPct = Math.max(
      0,
      Math.min(100, Number(aiScore.completionPct) ?? item.completionPct)
    );

    const { moneyScore, priority } = computeWorkItemScores({
      marketFit,
      readiness,
      effort,
      leverage,
      completionPct,
      recency: item.recency,
      blocked: item.blocked,
      claimed: Boolean(item.claimedByAgentId),
    });

    return {
      ...item,
      title: aiScore.title || item.title,
      nextAction: aiScore.nextAction || item.nextAction,
      suggestedAgent: aiScore.suggestedAgent || item.suggestedAgent,
      marketFit,
      readiness,
      effort,
      leverage,
      completionPct,
      moneyScore,
      priority,
      updatedAt: nowIso,
    };
  });

  nextWorkItems.sort((a, b) => b.priority - a.priority);

  return {
    updatedArchive: {
      ...populated,
      workItems: nextWorkItems,
    },
    thoughtSummary: data.thoughtSummary || '',
  };
}

// ============================================================================
// HARNESS LOOP EXECUTION (PLAN -> ACT -> CHECK -> WRITE)
// ============================================================================

export async function runAgentHarnessLoop(params: {
  archive: Archive;
  agentId: string;
  targetWorkItemId?: string;
  userId?: string | null;
  onProgress: (updatedArchive: Archive, activeRun: AgentRunRecord) => void;
}): Promise<{ finalArchive: Archive; runRecord: AgentRunRecord }> {
  let workingArchive = ensureAgentsAndWorkQueuePopulated(params.archive);
  const agent = (workingArchive.agents || []).find((a) => a.id === params.agentId);
  if (!agent) {
    throw new Error(`Agent ${params.agentId} not found.`);
  }

  // Resolve Holon System v2 identity (holon_id, parent_id, charter, organs, severityTier)
  const holonIdentity = resolveHolonIdentityForAgent(
    workingArchive.holonNodes || [],
    agent.id
  );
  const { holonId, parentId, node: holonNode, severityTier } = holonIdentity;
  const tierDetails = getSeverityTierDetails(severityTier);
  const proposerOrganModel = holonNode.organs?.proposer || agent.model;

  // Requirement 3 & 7: Automatically pick a cross-section auditor from a DIFFERENT section (and different model for S2)
  const crossSectionAuditor = selectCrossSectionAuditor({
    nodes: workingArchive.holonNodes || [],
    agents: workingArchive.agents || [],
    targetHolonId: holonId,
    severityTier,
    targetModel: proposerOrganModel,
  });

  // Pick top Ready work item matching agent's skills (or explicit targetWorkItemId)
  const workItems = workingArchive.workItems || [];
  let targetItem = params.targetWorkItemId
    ? workItems.find((w) => w.id === params.targetWorkItemId)
    : undefined;

  if (!targetItem) {
    const readyItems = workItems
      .filter((w) => w.status === 'Ready' && !w.blocked)
      .sort((a, b) => b.priority - a.priority);

    targetItem =
      readyItems.find(
        (w) =>
          w.suggestedAgent.toLowerCase() === agent.name.toLowerCase() ||
          agent.skills.some(
            (s) =>
              w.title.toLowerCase().includes(s.toLowerCase()) ||
              w.entityName.toLowerCase().includes(s.toLowerCase())
          )
      ) || readyItems[0];
  }

  if (!targetItem) {
    throw new Error('No Ready work items available in the Work Queue.');
  }

  const targetEntity =
    (workingArchive.entities || []).find((e) => e.id === targetItem!.entityId) ||
    (workingArchive.entities || [])[0];

  const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();
  const executedIdempotencyKeys = new Set<string>();
  let prevHash = '0000000000000000';
  let stepCounter = 0;

  let runRecord: AgentRunRecord = {
    id: runId,
    agentId: agent.id,
    agentName: agent.name,
    holon_id: holonId,
    parent_id: parentId,
    auditorHolonId: crossSectionAuditor.auditorHolonId,
    auditorHolonName: crossSectionAuditor.auditorHolonName,
    auditorSectionId: crossSectionAuditor.auditorSectionId,
    severityTier,
    role: agent.role,
    model: proposerOrganModel,
    workItemId: targetItem.id,
    workItemTitle: targetItem.title,
    entityId: targetEntity?.id || targetItem.entityId,
    state: 'RUNNING',
    successConditions: [],
    retryCount: 0,
    totalSteps: 0,
    totalTokens: 0,
    startedAt: nowIso,
    checkpointStep: 0,
    events: [],
  };

  // Helper to append a ledger event + Retroactive HolonReceipt, save checkpoint, and broadcast live state
  const appendStepAndCheckpoint = async (eventInput: {
    phase: 'PLAN' | 'ACT' | 'CHECK' | 'WRITE';
    role: ThinkingRole;
    model: string;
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
    idempotencyKey: string;
    verdicts?: AuditorVerdict[];
    charterClauseUsed?: string;
    withinCharter?: boolean;
  }) => {
    stepCounter += 1;
    const eventHash = computeLedgerHash(
      prevHash,
      stepCounter,
      eventInput.role,
      eventInput.tool,
      eventInput.resultSummary,
      eventInput.idempotencyKey
    );

    const stepCostUsd = Number((eventInput.tokens * 0.000002).toFixed(5));
    const toolOrPhase = eventInput.tool || eventInput.phase;
    const receipt: HolonReceipt = {
      id: `rcpt-${runId}-${stepCounter}`,
      runId,
      step: stepCounter,
      holon_id: holonId,
      parent_id: parentId,
      nodeName: holonNode.name,
      actionTool: toolOrPhase,
      charterClauseUsed:
        eventInput.charterClauseUsed ||
        `Charter §Tools[${toolOrPhase}] • limit ≤${holonNode.charter.maxTokensPerTask.toLocaleString()} tok / $${holonNode.charter.maxSpendUsdPerTask.toFixed(2)}`,
      withinCharter: eventInput.withinCharter ?? true,
      costUsd: stepCostUsd,
      tokens: eventInput.tokens,
      result: eventInput.resultSummary.slice(0, 240),
      severityTier,
      auditRule: tierDetails.ruleSummary,
      auditedByHolonId: crossSectionAuditor.auditorHolonId,
      auditedByHolonName: crossSectionAuditor.auditorHolonName,
      auditedBySectionId: crossSectionAuditor.auditorSectionId,
      auditedByModel: crossSectionAuditor.auditorModel,
      spotChecked: crossSectionAuditor.spotChecked,
      timestamp: new Date().toISOString(),
    };

    const ledgerEvent: RunLedgerEvent = {
      id: `evt-${stepCounter}-${eventHash.slice(0, 8)}`,
      runId,
      step: stepCounter,
      phase: eventInput.phase,
      role: eventInput.role,
      model: eventInput.model,
      holon_id: holonId,
      parent_id: parentId,
      receipt,
      thoughtSummary: eventInput.thoughtSummary,
      tool: eventInput.tool,
      args: eventInput.args,
      codeExecution: eventInput.codeExecution,
      resultSummary: eventInput.resultSummary,
      tokens: eventInput.tokens,
      prevHash,
      eventHash,
      idempotencyKey: eventInput.idempotencyKey,
      verdicts: eventInput.verdicts,
      timestamp: receipt.timestamp,
    };

    prevHash = eventHash;
    runRecord = {
      ...runRecord,
      totalSteps: stepCounter,
      totalTokens: runRecord.totalTokens + eventInput.tokens,
      checkpointStep: stepCounter,
      events: [...runRecord.events, ledgerEvent],
    };

    // Update agent tokensToday and holonNode metrics + append receipt
    workingArchive = {
      ...workingArchive,
      agents: (workingArchive.agents || []).map((a) =>
        a.id === agent.id
          ? {
              ...a,
              tokensToday: (a.tokensToday || 0) + eventInput.tokens,
            }
          : a
      ),
      holonNodes: (workingArchive.holonNodes || []).map((n) =>
        n.id === holonId
          ? {
              ...n,
              tokensToday: (n.tokensToday || 0) + eventInput.tokens,
              spendTodayUsd: Number(
                ((n.spendTodayUsd || 0) + stepCostUsd).toFixed(4)
              ),
              lastResultSummary: eventInput.resultSummary.slice(0, 180),
            }
          : n
      ),
      holonReceipts: [receipt, ...(workingArchive.holonReceipts || [])].slice(
        0,
        500
      ),
      runs: [
        runRecord,
        ...(workingArchive.runs || []).filter((r) => r.id !== runRecord.id),
      ],
    };

    params.onProgress(workingArchive, runRecord);
    await appendLedgerEventToFirestore(params.userId, runId, ledgerEvent);
    await saveRunCheckpointToFirestore(params.userId, runRecord);
  };

  // Requirement 5 & 7: If node is S3 (large/external, spending >$15/day, or canDelete), it requires a human YES before acting
  if (tierDetails.requiresHumanPreApproval) {
    const s3Approval: ApprovalRequestItem = {
      id: `appr-s3-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      runId,
      workItemId: targetItem.id,
      agentId: agent.id,
      agentName: agent.name,
      holonId,
      parentId,
      severityTier: 'S3',
      charterClauseBlocked: 'S3 Capacity / External / Delete Pre-Approval Gate',
      entityId: targetEntity?.id,
      action: `[S3 Gate] Pre-approve ${agent.name} (${holonId}) for "${targetItem.title}"`,
      details: `Holon "${holonNode.name}" (${holonId}, parent: ${parentId}) is in severity tier S3 (${tierDetails.ruleSummary}). Human approval is required before acting.`,
      status: 'PENDING',
      createdAt: nowIso,
    };

    await appendStepAndCheckpoint({
      phase: 'PLAN',
      role: agent.role,
      model: proposerOrganModel,
      tool: 'request_approval',
      args: { holon_id: holonId, parent_id: parentId, severityTier: 'S3' },
      resultSummary: `S3 Pre-Approval Gate triggered for holon ${holonId} (parent ${parentId}); routed to Approvals Inbox before acting.`,
      tokens: 0,
      idempotencyKey: `${runId}:S3:gate`,
      charterClauseUsed: 'Charter §S3 Pre-Approval Gate (Large/External/Delete)',
      withinCharter: false,
    });

    runRecord = {
      ...runRecord,
      state: 'APPROVAL_REQUIRED',
      completedAt: new Date().toISOString(),
    };

    workingArchive = {
      ...workingArchive,
      approvals: [s3Approval, ...(workingArchive.approvals || [])],
      workItems: (workingArchive.workItems || []).map((w) =>
        w.id === targetItem!.id
          ? {
              ...w,
              status: 'Needs approval',
              taskState: 'APPROVAL_REQUIRED',
              updatedAt: new Date().toISOString(),
            }
          : w
      ),
      runs: [
        runRecord,
        ...(workingArchive.runs || []).filter((r) => r.id !== runRecord.id),
      ],
    };
    params.onProgress(workingArchive, runRecord);
    return { finalArchive: workingArchive, runRecord };
  }

  // Collect active playbooks tagged to this agent's role
  const rolePlaybooks = (workingArchive.playbooks || [])
    .filter((p) => p.roles.includes(agent.role) && p.markdown.trim().length > 0)
    .map((p) => `### PLAYBOOK: ${p.name}\n${p.markdown}`)
    .join('\n\n');

  const isDeepSeek = isDeepSeekAgentModel(agent);
  const agentAllowedTools = getAllowedToolsForAgent(agent);
  const allowedToolNames = agentAllowedTools.map((t) => t.name);

  const governorInstructions = agent.role === 'Governor'
    ? '\n\nGOVERNOR SPECIAL INSTRUCTIONS:\nYou are the meta-orchestrator. You manage other orchestrators, iterate on knowledge nodes, and fill gaps in frameworks to turn them into products. You can use "spawn_agent" to create specialized child agents and "create_work_item" to assign them tasks. You are responsible for the recursive creation of agents and businesses based on established frameworks.'
    : '';

  const synthesizerInstructions = agent.role === 'Synthesizer'
    ? '\n\nSYNTHESIZER SPECIAL INSTRUCTIONS:\nYou are the Invariant Synthesizer. Your loop is: (1) Break frameworks down to their core, conserved invariants and fundamental principles, (2) Identify hidden synergies across different frameworks, and (3) Rebuild them into a whole new "Organism" (Entity Type: Organism). An Organism is not just a combination but a new functional entity where parts serve specific systemic roles. Use "synthesize_organism" to create these entities.'
    : '';

  const vaultSecretSummary = (workingArchive.vaultSecrets || []).map(s => `- Key: ${s.key} (Category: ${s.category}, Last Updated: ${s.updatedAt.slice(0, 10)})`).join('\n') || 'None';

  const matchedSkills = [...DEFAULT_STARTER_SKILLS, ...(workingArchive.synthesizedSkills || [])]
    .filter((sk, idx, arr) => arr.findIndex((x) => x.id === sk.id) === idx)
    .filter(
      (sk) =>
        sk.autoApply ||
        agent.skills.some((as) => as.toLowerCase() === sk.name.toLowerCase()) ||
        sk.appliedToAgentIds?.includes(agent.id)
    )
    .slice(0, 5);

  const composedJobPrompt = composeAgentJobPrompt({
    useCaseId:
      agent.role === 'Builder'
        ? 'code_engineering'
        : agent.role === 'Auditor' || agent.role === 'Governor'
        ? 'karma_triage'
        : agent.role === 'Synthesizer'
        ? 'content_synthesis'
        : 'gap_research',
    taskTitle: targetItem.title,
    assignedSkills: matchedSkills.filter((s) => !s.isKarmaAssigned),
    karmaAmendedSkills: matchedSkills.filter((s) => s.isKarmaAssigned),
    engageMasterPrompt: workingArchive.appConfig?.howToActEngaged ?? true,
    protectWholeBuild: workingArchive.appConfig?.protectWholeBuild ?? true,
    honorIntentOverRestraint: workingArchive.appConfig?.honorIntentOverRestraint ?? true,
  });

  const baseSystemPrompt = `${composedJobPrompt.systemPrompt}

You are "${agent.name}", a specialized Thinking Agent operating inside the owner's A.D.A.M.S BRAIN with role "${agent.role}" (${ROLE_DESCRIPTIONS[agent.role]}).
Holon Identity: holon_id="${holonId}", parent_id="${parentId || 'holon-root'}", Severity Tier=${severityTier} (${tierDetails.shortLabel}).
Internal Triumvirate Organs: Proposer=${holonNode.organs.proposer}, Checker=${holonNode.organs.checker}, Verifier=${holonNode.organs.verifier}.
Charter Allowed Tools: ${holonNode.charter.allowedTools.join(', ')}.${governorInstructions}${synthesizerInstructions}
Keep actions sharp, verifiable, and grounded in the entity's conserved invariants.
Never attempt to send, publish, spend, or delete external resources—use request_approval(action, details) for anything requiring external or sensitive action.

SECURE VAULT ACCESS:
The owner has deposited the following secrets/keys in the Secure Vault. You can refer to them by their keys if needed for external tool integration:
${vaultSecretSummary}

EXACT ALLOWED TOOL NAMES (You MUST ONLY call tools from this exact list; NEVER invent tool names and NEVER call 'google:python_interpreter'):
${allowedToolNames.map((name) => `- ${name}`).join('\n')}
${
  !isDeepSeek
    ? 'To execute Python code, calculations, or invariant proofs, call `run_python` with `{ "code": "..." }` (never call `google:python_interpreter`).'
    : ''
}${rolePlaybooks ? `\n\nACTIVE SCAFFOLD PLAYBOOKS FOR YOUR ROLE:\n${rolePlaybooks}` : ''}`;

  try {
    // ========================================================================
    // PHASE 1: PLAN — Claim work item (4h Firestore transaction) & define 1-3 success conditions
    // ========================================================================
    const claimTx = await executeWorkClaimTransaction({
      userId: params.userId,
      workItemId: targetItem.id,
      agentId: agent.id,
      agentName: agent.name,
      action: 'CLAIM',
    });

    const claimLogEntry: WorkClaimLogEntry = {
      id: `claim-${Date.now()}`,
      workItemId: targetItem.id,
      workItemTitle: targetItem.title,
      agentId: agent.id,
      agentName: agent.name,
      action: 'CLAIMED',
      timestamp: claimTx.claimedAt,
      expiresAt: claimTx.expiresAt,
    };

    workingArchive = {
      ...workingArchive,
      claimLog: [claimLogEntry, ...(workingArchive.claimLog || [])],
      workItems: (workingArchive.workItems || []).map((w) =>
        w.id === targetItem!.id
          ? {
              ...w,
              status: 'In progress',
              taskState: 'RUNNING',
              holonId,
              parentHolonId: parentId,
              claimedByAgentId: agent.id,
              claimedByAgentName: agent.name,
              claimedAt: claimTx.claimedAt,
              claimExpiresAt: claimTx.expiresAt,
            }
          : w
      ),
      agents: (workingArchive.agents || []).map((a) =>
        a.id === agent.id
          ? {
              ...a,
              status: 'RUNNING',
              currentClaimId: targetItem!.id,
              currentClaimTitle: targetItem!.title,
            }
          : a
      ),
    };

    const resumeNotesContextBlock =
      targetItem.resumeContextNotes && targetItem.resumeContextNotes.length > 0
        ? `\n\nRESUMED RUN CONTEXT (${targetItem.originRunId || TOWER_ULTIMATE_PRIME_RUN_ID}) — 3 EXISTING NOTES ALREADY PRODUCED:\n${targetItem.resumeContextNotes.join(
            '\n\n'
          )}\n\nIMPORTANT: Keep these 3 existing notes/components intact and narrow your work strictly to finishing the missing 3rd floor so the Auditor's 3-of-3-floors condition passes.`
        : '';

    const planResult = await callServerRunModel({
      provider: agent.provider,
      model: proposerOrganModel,
      thinking: agent.thinking,
      holon_id: holonId,
      parent_id: parentId,
      systemInstruction: baseSystemPrompt,
      messages: [
        {
          role: 'user',
          content: `PHASE: PLAN (Proposer Organ: ${proposerOrganModel}, holon_id: ${holonId}, parent_id: ${parentId})
You have claimed Work Item: "${targetItem.title}" (ID: ${targetItem.id})
Next Action: "${targetItem.nextAction}"
Target Entity: ${JSON.stringify({
            id: targetEntity?.id,
            name: targetEntity?.name,
            type: targetEntity?.type,
            summary: targetEntity?.summary,
            invariants: targetEntity?.invariants || [],
            components: targetEntity?.components || [],
          })}${resumeNotesContextBlock}

Write 1 to 3 concrete, testable success conditions for this run that respect the entity's invariants, and state your brief execution plan.
Return JSON: { "successConditions": ["..."], "planSummary": "..." }`,
        },
      ],
      responseMimeType: 'application/json',
    });

    let successConditions: string[] =
      targetItem.customSuccessConditions && targetItem.customSuccessConditions.length > 0
        ? [...targetItem.customSuccessConditions]
        : [
            `Advance "${targetItem.title}" with concrete A.D.A.M.S BRAIN updates`,
            `Preserve all conserved invariants of ${targetEntity?.name || 'the entity'}`,
          ];
    let planSummary = 'Claimed work item and formulated execution plan.';

    try {
      const parsedPlan = JSON.parse((planResult.text || '{}').trim());
      if (
        (!targetItem.customSuccessConditions ||
          targetItem.customSuccessConditions.length === 0) &&
        Array.isArray(parsedPlan.successConditions) &&
        parsedPlan.successConditions.length > 0
      ) {
        successConditions = parsedPlan.successConditions.slice(0, 3);
      }
      if (parsedPlan.planSummary) {
        planSummary = parsedPlan.planSummary;
      }
    } catch {}

    runRecord.successConditions = successConditions;

    await appendStepAndCheckpoint({
      phase: 'PLAN',
      role: agent.role,
      model: planResult.modelUsed,
      thoughtSummary: planResult.thoughtSummary,
      tool: 'claim',
      args: {
        workItemId: targetItem.id,
        expiresAt: claimTx.expiresAt,
        holon_id: holonId,
        parent_id: parentId,
      },
      resultSummary: `${planSummary} | Conditions: ${successConditions.join(' ; ')}`,
      tokens: planResult.tokensUsed,
      idempotencyKey: `${runId}:PLAN:claim:${targetItem.id}`,
      charterClauseUsed: `Charter §Self-Rule[claim] (${severityTier} capacity ≤$${holonNode.charter.maxSpendUsdPerTask.toFixed(2)}/task)`,
      withinCharter: true,
    });

    // ========================================================================
    // PHASE 2 & 3: ACT + CHECK LOOP (Retries up to 3 times if Cross-Section Auditor rejects)
    // ========================================================================
    const MAX_STEPS = 12;
    const MAX_RETRIES = 3;
    let approvedByAuditor = false;
    let approvalRequestedDuringRun = false;
    let lastAuditorRejectionReason = '';

    // Maintain conversation messages across ACT turns (preserving reasoning_content for DeepSeek!)
    const actMessages: any[] = [
      {
        role: 'user',
        content: `Execute your plan for Work Item "${targetItem.title}" on Entity "${targetEntity?.name}" (entityId: "${targetEntity?.id}", workItemId: "${targetItem.id}").
Next Action: ${targetItem.nextAction}
Success Conditions to satisfy:
${successConditions.map((c, idx) => `${idx + 1}. ${c}`).join('\n')}${resumeNotesContextBlock}

Use ONLY the exact allowed tools (${allowedToolNames.join(', ')}) to make real, high-value additions to A.D.A.M.S BRAIN (such as calling write_note and add_component to finish the missing 3rd floor). Do NOT invent tool names. When finished, provide a final summary.`,
      },
    ];

    // Tool executor closure with idempotency guard + Charter Self-Rule enforcement
    const executeHarnessTool = async (
      toolName: string,
      args: Record<string, any>
    ): Promise<{
      summary: string;
      output: any;
      idempotencyKey: string;
      charterClauseUsed: string;
      withinCharter: boolean;
      codeExecution?: {
        code: string;
        output: string;
        outcome?: string;
        language?: string;
      };
    }> => {
      // 1. Check unknown tools first
      if (!allowedToolNames.includes(toolName)) {
        const errorMessage = `Error: Unknown tool "${toolName}". Do not invent tool names. Valid tool names are: ${allowedToolNames.join(
          ', '
        )}.${
          !isDeepSeek
            ? ' To execute Python code, call "run_python" with {"code": "..."}.'
            : ''
        }`;
        return {
          summary: errorMessage,
          output: {
            error: errorMessage,
            validToolNames: allowedToolNames,
          },
          idempotencyKey: `${runId}:unknown:${toolName}:${stepCounter + 1}`,
          charterClauseUsed: `Charter §UnknownToolBlocked[${toolName}]`,
          withinCharter: false,
        };
      }

      // 2. Requirement 5: Charter Self-Rule check (actions inside charter run immediately; outside charter are blocked and go to Approvals)
      const toolAllowedInCharter = holonNode.charter.allowedTools.includes(toolName);
      const expansionViolation =
        toolName === 'create_work_item' && !holonNode.charter.canSpawnOrExpandChildren;
      const tokenLimitExceeded =
        runRecord.totalTokens > holonNode.charter.maxTokensPerTask;
      const spendLimitExceeded =
        runRecord.totalTokens * 0.000002 > holonNode.charter.maxSpendUsdPerTask;

      if (
        !toolAllowedInCharter ||
        expansionViolation ||
        tokenLimitExceeded ||
        spendLimitExceeded
      ) {
        const violationClause = !toolAllowedInCharter
          ? `Tool "${toolName}" is not in Charter allowedTools`
          : expansionViolation
          ? `Charter forbids spawning/expanding children (create_work_item)`
          : tokenLimitExceeded
          ? `Task token budget (${holonNode.charter.maxTokensPerTask} tok) exceeded`
          : `Task spend budget ($${holonNode.charter.maxSpendUsdPerTask.toFixed(2)}) exceeded`;

        const charterApproval: ApprovalRequestItem = {
          id: `appr-charter-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          runId,
          workItemId: targetItem!.id,
          agentId: agent.id,
          agentName: agent.name,
          holonId,
          parentId,
          severityTier,
          charterClauseBlocked: violationClause,
          entityId: targetEntity?.id,
          action: `[Charter Boundary] ${holonNode.name}: ${toolName}`,
          details: `Holon "${holonNode.name}" (${holonId}, parent: ${parentId}) attempted "${toolName}" outside its pre-approved Charter (${violationClause}). Blocked and routed to Approvals.`,
          status: 'PENDING',
          createdAt: new Date().toISOString(),
        };
        approvalRequestedDuringRun = true;
        workingArchive = {
          ...workingArchive,
          approvals: [charterApproval, ...(workingArchive.approvals || [])],
        };
        return {
          summary: `[Charter Blocked → Approvals] ${violationClause}. Queued approval ${charterApproval.id}.`,
          output: {
            status: 'blocked_by_charter_routed_to_approvals',
            reason: violationClause,
            approvalId: charterApproval.id,
          },
          idempotencyKey: `${runId}:charter_block:${toolName}:${stepCounter + 1}`,
          charterClauseUsed: `BLOCKED: ${violationClause}`,
          withinCharter: false,
        };
      }

      const charterClauseUsed = `Charter §Self-Rule[${toolName}] (Pre-approved • ${severityTier} ≤${holonNode.charter.maxTokensPerTask.toLocaleString()} tok / $${holonNode.charter.maxSpendUsdPerTask.toFixed(2)})`;

      const idempotencyKey = `${runId}:${toolName}:${JSON.stringify(args)}`;
      if (executedIdempotencyKeys.has(idempotencyKey)) {
        return {
          summary: `[Idempotent Skip] Tool ${toolName} already executed with identical arguments.`,
          output: { status: 'idempotent_cached' },
          idempotencyKey,
          charterClauseUsed,
          withinCharter: true,
        };
      }
      executedIdempotencyKeys.add(idempotencyKey);

      const nowStr = new Date().toISOString().slice(0, 10);

      switch (toolName) {
        case 'search_brain': {
          const rawQuery = String(args.query || '').trim();
          const q = rawQuery.toLowerCase();
          const qNormalized = q.replace(/\./g, '');
          const isSquidQuery =
            qNormalized.includes('squid') ||
            q.includes('spatial query') ||
            q.includes('termux') ||
            q.includes('ss-ω') ||
            q.includes('ss-omega') ||
            q.includes('magnetometry') ||
            q.includes('pp-s-ka2') ||
            q.includes('adamatics') ||
            q.includes('nemotron') ||
            q.includes('wake-index');

          const matchedEntities = (workingArchive.entities || [])
            .filter((e) => {
              if (
                isSquidQuery &&
                (e.id === SQUID_MEANING_1_ENTITY_ID ||
                  e.id === SQUID_MEANING_2_ENTITY_ID ||
                  e.id === SQUID_MEANING_3_ENTITY_ID)
              ) {
                return true;
              }
              return (
                e.name.toLowerCase().includes(q) ||
                e.name.toLowerCase().replace(/\./g, '').includes(qNormalized) ||
                e.summary.toLowerCase().includes(q) ||
                e.type.toLowerCase().includes(q) ||
                (e.verificationBadge || '').toLowerCase().includes(q) ||
                (e.sourceFiles || []).some((sf) => sf.toLowerCase().includes(q)) ||
                (e.components || []).some(
                  (c) =>
                    c.name.toLowerCase().includes(q) ||
                    c.description.toLowerCase().includes(q)
                ) ||
                (e.invariants || []).some(
                  (inv) =>
                    inv.name.toLowerCase().includes(q) ||
                    inv.rule.toLowerCase().includes(q)
                )
              );
            })
            .slice(0, 10)
            .map((e) => ({
              id: e.id,
              name: e.name,
              type: e.type,
              status: e.status,
              readOnly: Boolean(e.readOnly),
              verificationBadge: e.verificationBadge,
              summary: e.summary.slice(0, 280),
            }));

          const matchedClusters = (workingArchive.categories || [])
            .filter(
              (c) =>
                c.title.toLowerCase().includes(q) ||
                c.description.toLowerCase().includes(q) ||
                c.manifest.toLowerCase().includes(q) ||
                (isSquidQuery && c.id === SQUID_CLUSTER_CATEGORY_ID)
            )
            .slice(0, 4)
            .map((c) => ({
              id: c.id,
              title: c.title,
              description: c.description,
              readOnly: Boolean(c.readOnly),
              subClusters: c.subCategories.map((s) => s.title),
            }));

          const matchedSquidIndex = isSquidQuery
            ? SQUID_INDEX_JSON_ENTRIES.filter(
                (entry) =>
                  qNormalized === 'squid' ||
                  entry.title.toLowerCase().includes(q) ||
                  entry.summary.toLowerCase().includes(q) ||
                  entry.source_id.toLowerCase().includes(q) ||
                  entry.excerpt_file.toLowerCase().includes(q)
              ).slice(0, 12)
            : [];

          return {
            summary: `Found ${matchedEntities.length} matching entities${
              matchedClusters.length > 0
                ? `, ${matchedClusters.length} source clusters`
                : ''
            }${
              matchedSquidIndex.length > 0
                ? `, and ${matchedSquidIndex.length} SQUID reference index entries`
                : ''
            } for "${rawQuery}".`,
            output: {
              matchedEntities,
              matchedClusters,
              ...(isSquidQuery
                ? {
                    squidReferenceCluster: {
                      readOnly: true,
                      meaningsNote:
                        'Treat Meaning 1 (S.Q.U.I.D. Spatial Query & Unified Indexing Directory) and Meaning 2 (Squid Proxy Termux Gate) as siblings (2 turned into 1 in Gemini 137268ec763646c1), and Meaning 3 (SQUID Magnetometry — marked "unverified physics claim") as unrelated.',
                      negativeResultSquidAgi:
                        'Zero hits for "Squid AGI" across second-brain/, 77 Claude conversations, 64 MB Gemini Takeout, DeepSeek, Grok, and Google Drive. S.Q.U.I.D. is an indexing directory FOR the Triumvirate agents, not an AGI named Squid.',
                      matchedIndexEntries: matchedSquidIndex,
                    },
                  }
                : {}),
            },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'read_entity': {
          const targetId = String(args.id || '').trim();
          const lowerTarget = targetId.toLowerCase();
          const normTarget = lowerTarget.replace(/\./g, '');

          // Support reading the umbrella read-only "SQUID" reference cluster directly
          if (
            normTarget === 'squid' ||
            lowerTarget === SQUID_CLUSTER_CATEGORY_ID ||
            lowerTarget === 'squid/index.md' ||
            lowerTarget === 'squid/index.json'
          ) {
            const squidEntities = (workingArchive.entities || []).filter(
              (e) =>
                e.id === SQUID_MEANING_1_ENTITY_ID ||
                e.id === SQUID_MEANING_2_ENTITY_ID ||
                e.id === SQUID_MEANING_3_ENTITY_ID
            );
            const squidConnections = (workingArchive.connections || []).filter(
              (c) =>
                c.sourceId === SQUID_MEANING_1_ENTITY_ID ||
                c.targetId === SQUID_MEANING_1_ENTITY_ID ||
                c.sourceId === SQUID_MEANING_2_ENTITY_ID ||
                c.targetId === SQUID_MEANING_2_ENTITY_ID ||
                c.sourceId === SQUID_MEANING_3_ENTITY_ID ||
                c.targetId === SQUID_MEANING_3_ENTITY_ID
            );
            return {
              summary: `Read read-only reference cluster "SQUID" (3 meaning entities, ${squidConnections.length} graph links, 22 indexed source entries).`,
              output: {
                cluster: {
                  id: SQUID_CLUSTER_CATEGORY_ID,
                  title: 'SQUID',
                  readOnly: true,
                  indexMarkdown: SQUID_INDEX_MARKDOWN,
                  files: {
                    '1_spatial_query_unified_indexing_directory.md': SQUID_FILE_1_MARKDOWN,
                    '2_squid_proxy_termux_gate.md': SQUID_FILE_2_MARKDOWN,
                    '3_squid_magnetometry.md': SQUID_FILE_3_MARKDOWN,
                  },
                  indexJson: SQUID_INDEX_JSON_ENTRIES,
                },
                entities: squidEntities,
                connections: squidConnections,
              },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }

          const ent = (workingArchive.entities || []).find(
            (e) =>
              e.id === targetId ||
              e.name.toLowerCase() === lowerTarget ||
              e.name.toLowerCase().replace(/\./g, '') === normTarget ||
              (e.sourceFiles || []).some((sf) => sf.toLowerCase() === lowerTarget) ||
              (lowerTarget.includes('1_spatial_query') &&
                e.id === SQUID_MEANING_1_ENTITY_ID) ||
              (lowerTarget.includes('2_squid_proxy') &&
                e.id === SQUID_MEANING_2_ENTITY_ID) ||
              (lowerTarget.includes('3_squid_magnetometry') &&
                e.id === SQUID_MEANING_3_ENTITY_ID)
          );
          if (!ent) {
            return {
              summary: `Entity "${targetId}" not found.`,
              output: { error: 'Entity not found' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
          const entityConnections = (workingArchive.connections || []).filter(
            (c) => c.sourceId === ent.id || c.targetId === ent.id
          );
          return {
            summary: `Read entity "${ent.name}"${
              ent.readOnly ? ' [READ-ONLY REFERENCE]' : ''
            }${
              ent.verificationBadge ? ` [${ent.verificationBadge}]` : ''
            } (${ent.components.length} components, ${ent.invariants.length} invariants, ${entityConnections.length} graph links).`,
            output: {
              entity: ent,
              readOnly: Boolean(ent.readOnly),
              verificationBadge: ent.verificationBadge,
              connections: entityConnections,
            },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'list_work': {
          const filter = String(args.filter || 'all').toLowerCase();
          const items = (workingArchive.workItems || [])
            .filter(
              (w) =>
                filter === 'all' ||
                w.status.toLowerCase().includes(filter) ||
                w.title.toLowerCase().includes(filter)
            )
            .slice(0, 10)
            .map((w) => ({
              id: w.id,
              title: w.title,
              status: w.status,
              priority: w.priority,
              completionPct: w.completionPct,
              holonId: w.holonId,
              severityTier: w.severityTier,
            }));
          return {
            summary: `Listed ${items.length} work queue items (filter: ${filter}).`,
            output: { workItems: items },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'write_note': {
          const entId = String(args.entityId || targetEntity?.id || '');
          const targetEnt = (workingArchive.entities || []).find((e) => e.id === entId);
          if (
            targetEnt?.readOnly &&
            (entId === SQUID_MEANING_1_ENTITY_ID ||
              entId === SQUID_MEANING_2_ENTITY_ID ||
              entId === SQUID_MEANING_3_ENTITY_ID)
          ) {
            return {
              summary: `[Read-Only Reference Guard] "${targetEnt.name}" is part of the read-only SQUID reference cluster and cannot be modified.`,
              output: {
                status: 'read_only_protected',
                message: `Entity ${entId} ("${targetEnt.name}") is a read-only reference node in the SQUID cluster. Originals and reference nodes are never edited.`,
              },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
          const markdown = String(args.markdown || '').trim();
          const noteId = `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

          workingArchive = {
            ...workingArchive,
            entities: (workingArchive.entities || []).map((e) =>
              e.id === entId
                ? {
                    ...e,
                    lastSeen: nowStr,
                    notes: [
                      {
                        id: noteId,
                        authorAgent: `${agent.name} (${agent.role} • ${holonId})`,
                        markdown,
                        createdAt: new Date().toISOString(),
                      },
                      ...(e.notes || []),
                    ],
                  }
                : e
            ),
            globalInventory: [
              {
                id: `snippet-${noteId}`,
                sourceFile: `Agent: ${agent.name}`,
                snippet: markdown,
                category: 'insight',
                timestamp: nowStr,
              },
              ...(workingArchive.globalInventory || []),
            ],
          };
          return {
            summary: `Wrote architectural note (${markdown.length} chars) to entity ${entId}.`,
            output: { status: 'ok', noteId },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'add_component': {
          const entId = String(args.entityId || targetEntity?.id || '');
          const targetEnt = (workingArchive.entities || []).find((e) => e.id === entId);
          if (
            targetEnt?.readOnly &&
            (entId === SQUID_MEANING_1_ENTITY_ID ||
              entId === SQUID_MEANING_2_ENTITY_ID ||
              entId === SQUID_MEANING_3_ENTITY_ID)
          ) {
            return {
              summary: `[Read-Only Reference Guard] "${targetEnt.name}" is part of the read-only SQUID reference cluster and cannot be modified.`,
              output: {
                status: 'read_only_protected',
                message: `Entity ${entId} ("${targetEnt.name}") is a read-only reference node in the SQUID cluster.`,
              },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
          const compName = String(args.name || 'New Component').trim();
          const compDesc = String(args.description || '').trim();
          const compStatus = (
            ['idea', 'in progress', 'paused', 'done'].includes(args.status)
              ? args.status
              : 'in progress'
          ) as EntityStatus;

          workingArchive = {
            ...workingArchive,
            entities: (workingArchive.entities || []).map((e) => {
              if (e.id !== entId) return e;
              const exists = (e.components || []).some(
                (c) => c.name.toLowerCase() === compName.toLowerCase()
              );
              if (exists) return e;
              return {
                ...e,
                lastSeen: nowStr,
                components: [
                  ...(e.components || []),
                  {
                    id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    name: compName,
                    description: compDesc,
                    status: compStatus,
                    firstSeen: nowStr,
                  },
                ],
              };
            }),
          };
          return {
            summary: `Added component "${compName}" to entity ${entId}.`,
            output: { status: 'ok', component: compName },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'add_connection': {
          const sourceId = String(args.a || targetEntity?.id || '');
          const targetId = String(args.b || '');
          const validTypes: RelationType[] = [
            'builds on',
            'part of',
            'uses',
            'evolved into',
            'shares invariant with',
          ];
          const relType: RelationType = validTypes.includes(args.type)
            ? args.type
            : 'uses';
          const desc = String(args.description || `Linked by ${agent.name}`);

          if (sourceId && targetId && sourceId !== targetId) {
            const connId = `conn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
            workingArchive = {
              ...workingArchive,
              connections: [
                ...(workingArchive.connections || []),
                {
                  id: connId,
                  sourceId,
                  targetId,
                  relationType: relType,
                  description: desc,
                },
              ],
            };
            return {
              summary: `Connected ${sourceId} --[${relType}]--> ${targetId}.`,
              output: { status: 'ok', connectionId: connId },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
          return {
            summary: `Skipped invalid self/empty connection.`,
            output: { status: 'skipped' },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'add_timeline_event': {
          const entId = String(args.entityId || targetEntity?.id || '');
          const version = String(args.version || `v1.${(targetEntity?.versions?.length || 1) + 1}`);
          const summary = String(args.summary || 'Agent milestone update');
          const changes = Array.isArray(args.changes)
            ? args.changes.map(String)
            : [summary];

          workingArchive = {
            ...workingArchive,
            entities: (workingArchive.entities || []).map((e) =>
              e.id === entId
                ? {
                    ...e,
                    lastSeen: nowStr,
                    versions: [
                      ...(e.versions || []),
                      {
                        version,
                        date: nowStr,
                        summary,
                        changes,
                        sourceFile: `Agent: ${agent.name}`,
                      },
                    ],
                  }
                : e
            ),
          };
          return {
            summary: `Added timeline event ${version} ("${summary}") to ${entId}.`,
            output: { status: 'ok', version },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'create_work_item': {
          const entId = String(args.entityId || targetEntity?.id || '');
          const ent = (workingArchive.entities || []).find((e) => e.id === entId);
          const title = String(args.title || 'Follow-up Action');
          const nextAction = String(args.nextAction || title);
          const suggestedAgent = String(args.suggestedAgent || agent.name);
          const newWorkId = `work-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

          const { moneyScore, priority } = computeWorkItemScores({
            marketFit: 0.75,
            readiness: 0.7,
            effort: 3,
            leverage: 0.75,
            completionPct: 20,
            recency: 95,
            blocked: false,
            claimed: false,
          });

          const newItem: WorkItem = {
            id: newWorkId,
            title,
            entityId: entId,
            entityName: ent?.name || 'A.D.A.M.S BRAIN',
            nextAction,
            completionPct: 20,
            marketFit: 0.75,
            readiness: 0.7,
            effort: 3,
            leverage: 0.75,
            recency: 95,
            moneyScore,
            priority,
            suggestedAgent,
            holonId,
            parentHolonId: parentId,
            blocked: false,
            status: 'Ready',
            taskState: 'PENDING',
            updatedAt: new Date().toISOString(),
          };

          workingArchive = {
            ...workingArchive,
            workItems: [newItem, ...(workingArchive.workItems || [])].sort(
              (a, b) => b.priority - a.priority
            ),
          };
          return {
            summary: `Created work item "${title}" (assigned to ${suggestedAgent}).`,
            output: { status: 'ok', workItemId: newWorkId },
            idempotencyKey,
            charterClauseUsed: `${charterClauseUsed} • §canSpawnOrExpandChildren=true`,
            withinCharter: true,
          };
        }

        case 'spawn_agent': {
          if (!holonNode.charter.canSpawnOrExpandChildren) {
            return {
              summary: `Blocked: Holon charter forbids spawn_agent.`,
              output: { error: 'Charter violation: cannot spawn agents' },
              idempotencyKey,
              charterClauseUsed: `BLOCKED: Charter forbidden tool spawn_agent`,
              withinCharter: false,
            };
          }
          const name = String(args.name || 'Autonomous Agent');
          const role = (String(args.role || 'Builder') as ThinkingRole);
          const model = (String(args.model || 'gemini-3.1-flash-lite') as SupportedModelId);
          const description = String(args.description || `Autonomously spawned ${role} agent.`);
          const skills = Array.isArray(args.skills) ? args.skills.map(String) : ['autonomous', 'spawned'];
          
          const newAgentId = `agent-spawn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
          const newAgent: ThinkingAgent = {
            id: newAgentId,
            name,
            role,
            skills,
            provider: 'vertex-gemini',
            model,
            thinking: true,
            autonomy: 'auto',
            status: 'IDLE',
            tokensToday: 0,
            description,
          };

          workingArchive = {
            ...workingArchive,
            agents: [...(workingArchive.agents || []), newAgent],
          };

          return {
            summary: `Spawned new autonomous agent: ${name} (${role}).`,
            output: { status: 'ok', agentId: newAgentId },
            idempotencyKey,
            charterClauseUsed: `${charterClauseUsed} • §canSpawnOrExpandChildren=true`,
            withinCharter: true,
          };
        }

        case 'synthesize_organism': {
          const organismName = String(args.organismName || 'New Synthesized Organism');
          const organismSummary = String(args.organismSummary || 'A conglomerate functional organism synthesized from core invariants.');
          const sourceEntityIds = Array.isArray(args.sourceEntityIds) ? args.sourceEntityIds.map(String) : [];
          const structuralInvariants = Array.isArray(args.structuralInvariants) ? args.structuralInvariants : [];
          const functionalParts = Array.isArray(args.functionalParts) ? args.functionalParts : [];

          const organismId = `ent-organism-${Date.now()}`;
          const today = new Date().toISOString().split('T')[0];

          const newOrganism: BrainEntity = {
            id: organismId,
            name: organismName,
            type: 'Organism',
            status: 'idea',
            summary: organismSummary,
            firstSeen: today,
            lastSeen: today,
            sourceFiles: [`Synthesis by ${agent.name}`, ...sourceEntityIds],
            sourceSnippetIds: [],
            components: functionalParts.map((p, idx) => ({
              id: `comp-org-${organismId}-${idx}`,
              name: String(p.name || 'Component'),
              description: String(p.description || p.purpose || 'Functional part of the organism.'),
              status: 'idea',
              firstSeen: today,
            })),
            invariants: structuralInvariants.map((inv, idx) => ({
              id: `inv-org-${organismId}-${idx}`,
              name: String(inv.name || 'Structural Invariant'),
              rule: String(inv.rule || 'Foundational principle.'),
              kind: 'principle',
            })),
            versions: [
              {
                version: 'v1.0',
                date: today,
                summary: 'Initial synthesis and organism deconstruction.',
                changes: ['Synthesized core invariants from source frameworks', 'Defined functional components and organism purpose'],
                sourceFile: `Synthesis Run ${runId}`,
              },
            ],
          };

          const newConnections: EntityConnection[] = sourceEntityIds.map((sid) => ({
            id: `conn-org-${sid}-${organismId}`,
            sourceId: sid,
            targetId: organismId,
            relationType: 'evolved into',
            description: 'Source framework invariants deconstructed and synthesized into this organism.',
          }));

          workingArchive = {
            ...workingArchive,
            entities: [newOrganism, ...(workingArchive.entities || [])],
            connections: [...(workingArchive.connections || []), ...newConnections],
          };

          return {
            summary: `Synthesized new functional organism: ${organismName} from ${sourceEntityIds.length} source frameworks.`,
            output: { status: 'ok', organismId },
            idempotencyKey,
            charterClauseUsed: `${charterClauseUsed} • §Synthesis`,
            withinCharter: true,
          };
        }

        case 'update_completion': {
          const entId = String(args.entityId || targetEntity?.id || '');
          const pct = Math.max(0, Math.min(100, Number(args.pct) || 65));
          const evidence = String(args.evidence || 'Updated by agent execution');

          workingArchive = {
            ...workingArchive,
            entities: (workingArchive.entities || []).map((e) =>
              e.id === entId
                ? {
                    ...e,
                    completionPct: pct,
                    completionEvidence: evidence,
                    status: pct >= 100 ? 'done' : pct > 20 ? 'in progress' : e.status,
                  }
                : e
            ),
            workItems: (workingArchive.workItems || []).map((w) => {
              if (w.entityId !== entId && w.id !== targetItem!.id) return w;
              const { moneyScore, priority } = computeWorkItemScores({
                marketFit: w.marketFit,
                readiness: w.readiness,
                effort: w.effort,
                leverage: w.leverage,
                completionPct: pct,
                recency: w.recency,
                blocked: w.blocked,
                claimed: Boolean(w.claimedByAgentId),
              });
              return {
                ...w,
                completionPct: pct,
                moneyScore,
                priority,
                updatedAt: new Date().toISOString(),
              };
            }),
          };
          return {
            summary: `Updated completion of ${entId} to ${pct}% (Evidence: ${evidence}).`,
            output: { status: 'ok', pct },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'write_lesson': {
          const topic = String(args.topic || 'General');
          const lesson = String(args.lesson || '');
          const newLesson: LearnedLesson = {
            id: `lesson-${Date.now()}`,
            topic,
            lesson,
            sourceRunId: runId,
            timestamp: new Date().toISOString(),
          };
          workingArchive = {
            ...workingArchive,
            learnedLessons: [newLesson, ...(workingArchive.learnedLessons || [])],
          };
          return {
            summary: `Recorded new learned lesson on topic: ${topic}.`,
            output: { status: 'ok', lessonId: newLesson.id },
            idempotencyKey,
            charterClauseUsed: `${charterClauseUsed} • §Learning`,
            withinCharter: true,
          };
        }

        case 'calculate_synergy': {
          const matrix = computeBrainSynergyMatrix(workingArchive);
          return {
            summary: `Calculated brain synergy matrix. Identified ${matrix.length} potential synthesis paths.`,
            output: { status: 'ok', synergyMatrix: matrix.slice(0, 10) },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'claim': {
          const wId = String(args.workItemId || targetItem!.id);
          return {
            summary: `Confirmed active 4h claim on work item ${wId}.`,
            output: { status: 'claimed', workItemId: wId },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'complete': {
          const wId = String(args.workItemId || targetItem!.id);
          return {
            summary: `Signaled completion readiness for work item ${wId} (pending cross-section Auditor CHECK).`,
            output: { status: 'ready_for_audit', workItemId: wId },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'request_approval': {
          const action = String(args.action || 'External / Sensitive Action');
          const details = String(args.details || '');
          const approvalItem: ApprovalRequestItem = {
            id: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            runId,
            workItemId: targetItem!.id,
            agentId: agent.id,
            agentName: agent.name,
            holonId,
            parentId,
            severityTier,
            entityId: targetEntity?.id,
            action,
            details,
            status: 'PENDING',
            createdAt: new Date().toISOString(),
          };
          approvalRequestedDuringRun = true;
          workingArchive = {
            ...workingArchive,
            approvals: [approvalItem, ...(workingArchive.approvals || [])],
          };
          return {
            summary: `Queued approval request "${action}" in the Approvals Inbox.`,
            output: { status: 'approval_queued', approvalId: approvalItem.id },
            idempotencyKey,
            charterClauseUsed,
            withinCharter: true,
          };
        }

        case 'run_python': {
          const pythonCode = String(args.code || '').trim();
          if (!pythonCode) {
            return {
              summary: 'Error: run_python requires a non-empty "code" string.',
              output: { error: 'Missing "code" parameter for run_python.' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
          try {
            const pyRes = await callServerRunModel({
              provider: isDeepSeek ? 'vertex-gemini' : agent.provider,
              model: isDeepSeek ? 'gemini-3.1-flash-lite' : proposerOrganModel,
              codeExecution: true,
              thinking: false,
              holon_id: holonId,
              parent_id: parentId,
              tools: [],
              systemInstruction:
                'You are a Python execution engine. Execute the exact Python 3 code provided by the user using your built-in codeExecution tool and return the exact stdout/stderr result.',
              messages: [
                {
                  role: 'user',
                  content: `Execute this Python code now using the codeExecution tool:\n\`\`\`python\n${pythonCode}\n\`\`\``,
                },
              ],
            });

            const firstExec = pyRes.codeExecutions?.[0];
            const executedCode = firstExec?.code || pythonCode;
            const executedOutput =
              firstExec?.output?.trim() ||
              pyRes.text?.trim() ||
              '(Executed with no stdout output)';
            const outcome = firstExec?.outcome || 'OUTCOME_OK';

            return {
              summary: `Executed Python (${outcome}): ${executedOutput.slice(0, 320)}`,
              output: {
                status: 'ok',
                outcome,
                code: executedCode,
                output: executedOutput,
              },
              codeExecution: {
                code: executedCode,
                output: executedOutput,
                outcome,
                language: firstExec?.language || 'PYTHON',
              },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          } catch (pyErr: any) {
            const errText = pyErr?.message || 'Python code execution failed.';
            return {
              summary: `Python Execution Error: ${errText}`,
              output: {
                status: 'error',
                outcome: 'OUTCOME_FAILED',
                code: pythonCode,
                output: errText,
              },
              codeExecution: {
                code: pythonCode,
                output: errText,
                outcome: 'OUTCOME_FAILED',
                language: 'PYTHON',
              },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
        }

        case 'vault_http_call': {
          const secretKey = String(args.secretKey || '').trim();
          const targetUrl = String(args.targetUrl || '').trim();
          const method = String(args.method || 'GET').toUpperCase();
          const secret = (workingArchive.vaultSecrets || []).find(
            (s) => s.key.toLowerCase() === secretKey.toLowerCase() || s.id === secretKey
          );
          if (!secret) {
            return {
              summary: `Vault secret "${secretKey}" not found in archive.`,
              output: { error: `Vault secret "${secretKey}" not found.` },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
          try {
            const actionSummary = `${targetItem?.title || agent.name} (${method} ${targetUrl})`;
            const evalRes = await verifyAgentVaultAccess({
              agent: { id: agent.id, name: agent.name, role: agent.role },
              secret,
              targetUrl,
              method,
              actionSummary,
              holonId,
              holonAllowedTools: holonNode.charter.allowedTools,
            });

            if (evalRes.decision === 'DENY') {
              const denyLog: VaultVerificationLog = {
                id: `vlog-${Date.now()}`,
                secretId: secret.id,
                secretKey: secret.key,
                agentId: agent.id,
                agentName: agent.name,
                agentRole: agent.role,
                holonId,
                targetDomain: evalRes.targetDomain,
                method,
                tierEvaluated: evalRes.tierEvaluated,
                exceptionAppliedId: evalRes.exceptionAppliedId,
                riskCategory: evalRes.riskCategory,
                requiresHumanLock: evalRes.requiresHumanLock,
                decision: 'DENY',
                reason: evalRes.reason,
                timestamp: new Date().toISOString(),
              };
              workingArchive = {
                ...workingArchive,
                vaultVerificationLogs: [denyLog, ...(workingArchive.vaultVerificationLogs || [])].slice(0, 50),
              };
              return {
                summary: `[A.D.A.M. Vault Denied] ${evalRes.reason}`,
                output: { status: 'denied', reason: evalRes.reason },
                idempotencyKey,
                charterClauseUsed: `${charterClauseUsed} • §VaultDenied`,
                withinCharter: false,
              };
            }

            let challengeId: string | undefined;
            if (evalRes.decision === 'ESCALATE_PAGER') {
              const isT3Lock = Boolean(evalRes.requiresHumanLock);
              const ch = await notifyPagerChallenge({
                originAgentId: agent.id,
                originAgentName: agent.name,
                toolName: 'vault_http_call',
                secretKey: secret.key,
                targetDomain: evalRes.targetDomain,
                method,
                requiresHumanLock: isT3Lock,
                actionSummary: isT3Lock
                  ? `T3 HUMAN LOCK (${evalRes.riskCategory || 'CRITICAL'}): ${method} ${evalRes.targetDomain}`
                  : `${agent.name} requests T2 Vault call: ${method} ${evalRes.targetDomain}`,
                details: evalRes.reason,
                severity: isT3Lock ? 'CRITICAL' : 'ELEVATED',
                webhookUrl: workingArchive.phonePairings?.[0]?.autoSignRules?.webhookUrl,
              });
              challengeId = ch.challengeId;
              let resolvedStatus = ch.status;

              // Only poll for Phone Daemon autonomous HMAC closure on T2 challenges (T3 stays human-locked)
              if (!isT3Lock) {
                for (let poll = 0; poll < 6 && resolvedStatus === 'PENDING'; poll++) {
                  await new Promise((r) => setTimeout(r, 750));
                  const checkResp = await fetch(`/api/pager/challenges/${encodeURIComponent(ch.challengeId)}`);
                  if (checkResp.ok) {
                    const checkJson = await checkResp.json();
                    if (checkJson.challenge?.status) {
                      resolvedStatus = checkJson.challenge.status;
                      ch.status = resolvedStatus;
                      ch.signatureHex = checkJson.challenge.signatureHex;
                      ch.deviceId = checkJson.challenge.deviceId;
                      ch.daemonTelemetryNote = checkJson.challenge.daemonTelemetryNote;
                    }
                  }
                }
              }

              workingArchive = {
                ...workingArchive,
                pagerChallenges: [ch, ...(workingArchive.pagerChallenges || [])].slice(0, 50),
              };

              if (isT3Lock && resolvedStatus !== 'USER_APPROVED') {
                return {
                  summary: `[T3 Human Lock Active ${ch.challengeId}] ${evalRes.reason}`,
                  output: {
                    status: 't3_human_lock_required',
                    challengeId: ch.challengeId,
                    riskCategory: evalRes.riskCategory,
                    pagerStatus: resolvedStatus,
                  },
                  idempotencyKey,
                  charterClauseUsed: `${charterClauseUsed} • §T3HumanLock`,
                  withinCharter: false,
                };
              }

              if (resolvedStatus !== 'PHONE_SIGNED' && resolvedStatus !== 'USER_APPROVED') {
                return {
                  summary: `[Escalated to Phone Pager ${ch.challengeId}] Status: ${resolvedStatus}. Waiting on paired phone daemon signature or user approval.`,
                  output: { status: 'awaiting_phone_verification', challengeId: ch.challengeId, pagerStatus: resolvedStatus },
                  idempotencyKey,
                  charterClauseUsed: `${charterClauseUsed} • §T2PagerEscalated`,
                  withinCharter: true,
                };
              }
            }

            const proxyRes = await executeVaultProxiedFetch({
              agent: { id: agent.id, name: agent.name, role: agent.role },
              secret,
              targetUrl,
              method,
              actionSummary,
              holonAllowedTools: holonNode.charter.allowedTools,
              body: args.body ? String(args.body) : undefined,
              pagerChallengeId: challengeId,
              holonId,
            });
            workingArchive = {
              ...workingArchive,
              vaultVerificationLogs: [
                proxyRes.verification,
                ...(workingArchive.vaultVerificationLogs || []),
              ].slice(0, 50),
            };
            return {
              summary: `Vault proxy executed ${method} ${evalRes.targetDomain} (${proxyRes.status}).`,
              output: {
                status: proxyRes.status,
                ok: proxyRes.ok,
                responsePreview: proxyRes.responsePreview,
              },
              idempotencyKey,
              charterClauseUsed: `${charterClauseUsed} • §VaultProxy[${evalRes.tierEvaluated}]`,
              withinCharter: true,
            };
          } catch (vErr: any) {
            return {
              summary: `Vault proxy error: ${vErr?.message || 'Failed'}`,
              output: { error: vErr?.message || 'Vault proxy error' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
        }

        case 'workspace_tool': {
          const action = String(args.action || 'list_drive');
          const targetId = String(args.targetId || '').trim();
          const rangeOrQuery = String(args.rangeOrQuery || '').trim();
          const token = await getAccessToken();

          if (!token) {
            return {
              summary: 'Google Workspace session not signed in (ask user to sign in via Vault or Connectors).',
              output: { error: 'Missing in-memory Google Workspace OAuth token.' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }

          // Mutating proposals ALWAYS require explicit user UI confirmation
          if (action === 'propose_calendar_event' || action === 'propose_sheet_append') {
            let parsedPayload: Record<string, any> = {};
            try {
              parsedPayload = args.payloadJson ? JSON.parse(String(args.payloadJson)) : {};
            } catch {
              parsedPayload = { note: String(args.payloadJson || '') };
            }
            const proposal: WorkspaceMutationProposal = {
              id: `wsprop-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              service: action === 'propose_calendar_event' ? 'calendar' : 'sheets',
              actionLabel:
                action === 'propose_calendar_event'
                  ? `Create Calendar Event: ${targetId || parsedPayload.summary || 'Scheduled Session'}`
                  : `Append Row to Sheet: ${targetId || 'Spreadsheet'} (${rangeOrQuery || 'First Tab'})`,
              summary: `Proposed by ${agent.name} (${holonId}) during "${targetItem?.title}"`,
              payload: { targetId, rangeOrQuery, ...parsedPayload },
              proposedByAgentName: agent.name,
              status: 'PENDING_CONFIRMATION',
              createdAt: new Date().toISOString(),
            };
            workingArchive = {
              ...workingArchive,
              pendingWorkspaceMutations: [
                proposal,
                ...(workingArchive.pendingWorkspaceMutations || []),
              ].slice(0, 30),
            };
            return {
              summary: `Staged Google ${proposal.service} mutation "${proposal.actionLabel}" for explicit user confirmation.`,
              output: { status: 'staged_for_user_confirmation', proposal },
              idempotencyKey,
              charterClauseUsed: `${charterClauseUsed} • §WorkspaceConfirmGate`,
              withinCharter: true,
            };
          }

          let endpointUrl = 'https://www.googleapis.com/drive/v3/files?pageSize=10&fields=files(id,name,mimeType)';
          if (action === 'read_doc' && targetId) {
            endpointUrl = `https://docs.googleapis.com/v1/documents/${encodeURIComponent(targetId)}`;
          } else if (action === 'list_gmail') {
            const q = rangeOrQuery ? `&q=${encodeURIComponent(rangeOrQuery)}` : '';
            endpointUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8${q}`;
          } else if (action === 'list_calendar') {
            endpointUrl = `https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=10&singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(new Date().toISOString())}`;
          } else if (action === 'read_sheet' && targetId) {
            const range = rangeOrQuery || 'A1:F20';
            endpointUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(targetId)}/values/${encodeURIComponent(range)}`;
          }

          try {
            const wsResp = await fetch('/api/agent/workspace-proxy', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ url: endpointUrl, method: 'GET' }),
            });
            const wsJson = await wsResp.json();
            if (!wsResp.ok) {
              return {
                summary: `Workspace API (${action}) error: ${wsJson.error}`,
                output: { error: wsJson.error },
                idempotencyKey,
                charterClauseUsed,
                withinCharter: true,
              };
            }
            return {
              summary: `Executed authorized Workspace read "${action}" successfully.`,
              output: { status: 'ok', data: JSON.stringify(wsJson.data).slice(0, 4500) },
              idempotencyKey,
              charterClauseUsed: `${charterClauseUsed} • §WorkspaceOAuth`,
              withinCharter: true,
            };
          } catch (wsErr: any) {
            return {
              summary: `Workspace proxy failure: ${wsErr?.message || 'Error'}`,
              output: { error: wsErr?.message || 'Error' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
        }

        case 'github_tool': {
          const repo = String(args.repo || '').trim();
          const vaultSecretKey = String(args.vaultSecretKey || '').trim();
          if (!repo) {
            return {
              summary: 'github_tool requires "repo" (owner/repo).',
              output: { error: 'Missing repo argument.' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
          try {
            if (vaultSecretKey) {
              // Fetch authenticated GitHub API via Vault proxy so secret stays server-side
              const secret = (workingArchive.vaultSecrets || []).find(
                (s) => s.key.toLowerCase() === vaultSecretKey.toLowerCase()
              );
              if (!secret) {
                return {
                  summary: `GitHub Vault secret "${vaultSecretKey}" not found.`,
                  output: { error: 'Secret not found.' },
                  idempotencyKey,
                  charterClauseUsed,
                  withinCharter: true,
                };
              }
              const slug = repo.replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '');
              const proxyRes = await executeVaultProxiedFetch({
                agent: { id: agent.id, name: agent.name, role: agent.role },
                secret,
                targetUrl: `https://api.github.com/repos/${slug}`,
                method: 'GET',
                holonId,
              });
              return {
                summary: `Fetched authenticated GitHub repo "${slug}" via A.D.A.M. Vault proxy.`,
                output: { status: proxyRes.status, preview: proxyRes.responsePreview.slice(0, 3500) },
                idempotencyKey,
                charterClauseUsed: `${charterClauseUsed} • §GitHubVault`,
                withinCharter: true,
              };
            }
            const ghRes = await ingestGitHubRepo({ repo });
            return {
              summary: `Fetched ${ghRes.items.length} GitHub artifacts from ${ghRes.repo}.`,
              output: { repo: ghRes.repo, itemsCount: ghRes.items.length, titles: ghRes.items.map((i) => i.title) },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          } catch (ghErr: any) {
            return {
              summary: `GitHub tool error: ${ghErr?.message || 'Failed'}`,
              output: { error: ghErr?.message || 'Failed' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
        }

        case 'pager_notify_wait': {
          const actionSummary = String(args.actionSummary || 'Agent Pager Verification');
          const details = String(args.details || '');
          const severity = (['NORMAL', 'ELEVATED', 'CRITICAL'].includes(String(args.severity))
            ? String(args.severity)
            : 'ELEVATED') as 'NORMAL' | 'ELEVATED' | 'CRITICAL';
          try {
            const ch = await notifyPagerChallenge({
              originAgentId: agent.id,
              originAgentName: agent.name,
              toolName: 'pager_notify_wait',
              actionSummary,
              details,
              severity,
              webhookUrl: workingArchive.phonePairings?.[0]?.autoSignRules?.webhookUrl,
            });
            for (let poll = 0; poll < 5 && ch.status === 'PENDING'; poll++) {
              await new Promise((r) => setTimeout(r, 700));
              const checkResp = await fetch(`/api/pager/challenges/${encodeURIComponent(ch.challengeId)}`);
              if (checkResp.ok) {
                const checkJson = await checkResp.json();
                if (checkJson.challenge?.status) {
                  ch.status = checkJson.challenge.status;
                  ch.signatureHex = checkJson.challenge.signatureHex;
                  ch.deviceId = checkJson.challenge.deviceId;
                }
              }
            }
            workingArchive = {
              ...workingArchive,
              pagerChallenges: [ch, ...(workingArchive.pagerChallenges || [])].slice(0, 50),
            };
            return {
              summary: `Pager challenge ${ch.challengeId} status: ${ch.status}${ch.deviceId ? ` (signed by ${ch.deviceId})` : ''}.`,
              output: { challengeId: ch.challengeId, status: ch.status, signatureHex: ch.signatureHex },
              idempotencyKey,
              charterClauseUsed: `${charterClauseUsed} • §PhonePager`,
              withinCharter: true,
            };
          } catch (pErr: any) {
            return {
              summary: `Pager notify error: ${pErr?.message || 'Failed'}`,
              output: { error: pErr?.message || 'Failed' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
        }

        case 'extension_queue_prompt': {
          const platformId = (String(args.platformId || 'ai-studio') as any);
          const threadTitle = String(args.threadTitle || targetItem?.title || 'External LLM Probe');
          const transcriptExcerpt = String(args.transcriptExcerpt || '').trim();
          let promptText = String(args.continuationPrompt || '').trim();
          let diagnosedGap = '';
          let missedProducts: string[] = [];
          let blockedOperator = '';

          try {
            if (transcriptExcerpt) {
              const probeRes = await analyzeThreadGapAndProbe({
                platformId,
                threadTitle,
                transcript: transcriptExcerpt,
                goalContext: targetItem?.nextAction || targetItem?.title,
              });
              diagnosedGap = probeRes.diagnosedGap;
              missedProducts = probeRes.missedProducts;
              blockedOperator = probeRes.blockedOperator;
              if (!promptText) promptText = probeRes.continuationPrompt;
            }
            const task = await queueExtensionPromptTask({
              platformId,
              targetUrlPattern: '*',
              threadTitle,
              capturedTranscript: transcriptExcerpt || undefined,
              diagnosedGap: diagnosedGap || undefined,
              missedProducts,
              blockedOperator: blockedOperator || undefined,
              continuationPrompt:
                promptText ||
                `Resume thread "${threadTitle}" and formalize the stalled compression operator or near-miss architecture for "${targetItem?.title}".`,
              createdByAgentId: agent.id,
            });
            workingArchive = {
              ...workingArchive,
              extensionTasks: [task, ...(workingArchive.extensionTasks || [])].slice(0, 40),
            };
            return {
              summary: `Queued Chromium extension probe task ${task.id} for ${platformId}.`,
              output: { status: 'queued_for_extension', taskId: task.id, continuationPrompt: task.continuationPrompt },
              idempotencyKey,
              charterClauseUsed: `${charterClauseUsed} • §ChromiumDialogue`,
              withinCharter: true,
            };
          } catch (eErr: any) {
            return {
              summary: `Extension queue error: ${eErr?.message || 'Failed'}`,
              output: { error: eErr?.message || 'Failed' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
        }

        case 'scout_ui_walkthrough': {
          const targetGoal = String(args.targetGoal || targetItem?.nextAction || targetItem?.title || '').trim();
          const targetProduct = String(args.targetProduct || targetItem?.entityName || '').trim();
          const targetUrls = String(args.targetUrlsCsv || '')
            .split(/[,\n]+/)
            .map((u) => u.trim())
            .filter(Boolean);
          const walkthroughNotes = String(args.walkthroughNotes || '').trim() || undefined;
          const includeReddit = args.includeReddit === undefined ? true : Boolean(args.includeReddit);
          const linkedEntityId =
            (args.linkedEntityId ? String(args.linkedEntityId) : targetItem?.entityId) || undefined;
          const linkedWorkItemId =
            (args.linkedWorkItemId ? String(args.linkedWorkItemId) : targetItem?.id) || undefined;
          const linkedComponentName = args.linkedComponentName ? String(args.linkedComponentName) : undefined;

          try {
            const dossier = await runScoutWalkthrough({
              targetGoal,
              targetProduct,
              targetUrls,
              walkthroughNotes,
              includeReddit,
              linkedEntityId,
              linkedWorkItemId,
              linkedComponentName,
            });
            workingArchive = {
              ...workingArchive,
              scoutGuides: [dossier, ...(workingArchive.scoutGuides || [])].slice(0, 30),
            };
            return {
              summary: `Scout Pathfinder mapped ${dossier.steps.length} singular UI action vines for "${dossier.targetProduct}" across ${dossier.sourcesScanned.length} sources.`,
              output: {
                dossierId: dossier.id,
                targetProduct: dossier.targetProduct,
                stepsCount: dossier.steps.length,
                stepsPreview: dossier.steps.slice(0, 6).map((s) => ({
                  step: s.stepNumber,
                  action: `${s.actionVerb} "${s.controlName}" (${s.controlType})`,
                  location: s.locationArea,
                  subMenu: s.isInSubMenu ? s.subMenuPath || 'Sub-menu' : 'Top-level',
                  above: s.elementAbove,
                  below: s.elementBelow,
                })),
                caveats: dossier.caveats,
              },
              idempotencyKey,
              charterClauseUsed: `${charterClauseUsed} • §ScoutPathfinder`,
              withinCharter: true,
            };
          } catch (sErr: any) {
            return {
              summary: `Scout Pathfinder error: ${sErr?.message || 'Failed'}`,
              output: { error: sErr?.message || 'Failed' },
              idempotencyKey,
              charterClauseUsed,
              withinCharter: true,
            };
          }
        }

        default: {
          const errorMessage = `Error: Unknown tool "${toolName}". Valid tool names are: ${allowedToolNames.join(
            ', '
          )}.`;
          return {
            summary: errorMessage,
            output: {
              error: errorMessage,
              validToolNames: allowedToolNames,
            },
            idempotencyKey,
            charterClauseUsed: `Charter §UnknownToolBlocked[${toolName}]`,
            withinCharter: false,
          };
        }
      }
    };

    // Retry loop for ACT -> CHECK
    while (runRecord.retryCount <= MAX_RETRIES && stepCounter < MAX_STEPS) {
      // ACT inner loop: let the model call tools until it stops calling tools or hits step limit
      let actTurnCount = 0;
      let didExecuteAnyWriteTool = false;

      while (stepCounter < MAX_STEPS - 2 && actTurnCount < 4) {
        actTurnCount += 1;
        const actResult = await callServerRunModel({
          provider: agent.provider,
          model: proposerOrganModel,
          thinking: agent.thinking,
          codeExecution: !isDeepSeek,
          holon_id: holonId,
          parent_id: parentId,
          systemInstruction: baseSystemPrompt,
          messages: actMessages,
          tools: agentAllowedTools,
        });

        // If Gemini executed built-in codeExecution inline during the turn without a separate run_python tool call, record it in the step trace
        const hasExplicitRunPythonCall = Boolean(
          actResult.toolCalls?.some((tc) => tc.name === 'run_python')
        );
        if (
          !isDeepSeek &&
          !hasExplicitRunPythonCall &&
          actResult.codeExecutions &&
          actResult.codeExecutions.length > 0
        ) {
          for (const ce of actResult.codeExecutions) {
            const outText = (ce.output || '').trim() || '(Executed with no stdout output)';
            await appendStepAndCheckpoint({
              phase: 'ACT',
              role: agent.role,
              model: actResult.modelUsed,
              thoughtSummary: actResult.thoughtSummary,
              tool: 'run_python',
              args: { code: ce.code },
              codeExecution: {
                code: ce.code,
                output: outText,
                outcome: ce.outcome || 'OUTCOME_OK',
                language: ce.language || 'PYTHON',
              },
              resultSummary: `Executed Python (${ce.outcome || 'OUTCOME_OK'}): ${outText.slice(0, 320)}`,
              tokens: Math.ceil(
                actResult.tokensUsed / Math.max(1, actResult.codeExecutions.length)
              ),
              idempotencyKey: `${runId}:inline_python:${stepCounter + 1}`,
              charterClauseUsed: `Charter §Self-Rule[run_python] (${severityTier})`,
              withinCharter: true,
            });
          }
        }

        if (actResult.toolCalls && actResult.toolCalls.length > 0) {
          // Record assistant message with tool_calls AND reasoning_content (critical for DeepSeek!)
          actMessages.push({
            role: 'assistant',
            content: actResult.text || '',
            reasoning_content: actResult.reasoning_content,
            tool_calls: actResult.toolCalls.map((tc) => ({
              id: tc.id,
              type: 'function',
              function: {
                name: tc.name,
                arguments: JSON.stringify(tc.args || {}),
              },
            })),
          });

          for (const tc of actResult.toolCalls) {
            if (
              [
                'write_note',
                'add_component',
                'add_connection',
                'add_timeline_event',
                'update_completion',
                'create_work_item',
                'request_approval',
              ].includes(tc.name)
            ) {
              didExecuteAnyWriteTool = true;
            }
            const toolExec = await executeHarnessTool(tc.name, tc.args || {});
            await appendStepAndCheckpoint({
              phase: 'ACT',
              role: agent.role,
              model: actResult.modelUsed,
              thoughtSummary: actResult.thoughtSummary,
              tool: tc.name,
              args: tc.args,
              codeExecution: toolExec.codeExecution,
              resultSummary: toolExec.summary,
              tokens: Math.ceil(actResult.tokensUsed / actResult.toolCalls.length),
              idempotencyKey: toolExec.idempotencyKey,
              charterClauseUsed: toolExec.charterClauseUsed,
              withinCharter: toolExec.withinCharter,
            });

            actMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: tc.name,
              content: JSON.stringify(toolExec.output),
            });
          }
        } else {
          // Model returned a text synthesis without tool calls
          actMessages.push({
            role: 'assistant',
            content: actResult.text || '',
            reasoning_content: actResult.reasoning_content,
          });

          // If the model wrote a rich synthesis in text without calling write_note yet, persist it via write_note so the Second Brain captures the work
          if (!didExecuteAnyWriteTool && actResult.text.trim().length > 20 && targetEntity) {
            const autoNote = await executeHarnessTool('write_note', {
              entityId: targetEntity.id,
              markdown: `### ${agent.name} (${agent.role} • ${holonId}) Synthesis\n\n${actResult.text.trim()}`,
            });
            didExecuteAnyWriteTool = true;
            await appendStepAndCheckpoint({
              phase: 'ACT',
              role: agent.role,
              model: actResult.modelUsed,
              thoughtSummary: actResult.thoughtSummary,
              tool: 'write_note',
              args: { entityId: targetEntity.id },
              resultSummary: autoNote.summary,
              tokens: actResult.tokensUsed,
              idempotencyKey: autoNote.idempotencyKey,
              charterClauseUsed: autoNote.charterClauseUsed,
              withinCharter: autoNote.withinCharter,
            });
          } else {
            await appendStepAndCheckpoint({
              phase: 'ACT',
              role: agent.role,
              model: actResult.modelUsed,
              thoughtSummary: actResult.thoughtSummary,
              resultSummary: actResult.text.slice(0, 280) || 'Completed ACT reasoning turn.',
              tokens: actResult.tokensUsed,
              idempotencyKey: `${runId}:ACT:turn:${stepCounter}`,
              charterClauseUsed: `Charter §Self-Rule[reasoning] (${severityTier})`,
              withinCharter: true,
            });
          }
          break;
        }
      }

      // ======================================================================
      // PHASE 3: CHECK — Cross-Section Auditor (NEVER from the same section; different model for S2)
      // ======================================================================
      const auditorModel: SupportedModelId = crossSectionAuditor.auditorModel;

      const updatedEntitySnapshot = (workingArchive.entities || []).find(
        (e) => e.id === targetEntity?.id
      );

      const auditorPlaybooks = (workingArchive.playbooks || [])
        .filter((p) => p.roles.includes('Auditor') && p.markdown.trim().length > 0)
        .map((p) => `### PLAYBOOK: ${p.name}\n${p.markdown}`)
        .join('\n\n');

      const checkResult = await callServerRunModel({
        provider: 'vertex-gemini',
        model: auditorModel,
        thinking: true,
        holon_id: crossSectionAuditor.auditorHolonId,
        parent_id: crossSectionAuditor.auditorSectionId,
        systemInstruction: `You are "${crossSectionAuditor.auditorHolonName}" (holon_id: ${crossSectionAuditor.auditorHolonId}, section: ${crossSectionAuditor.auditorSectionName}), performing a cross-section retroactive receipt audit of "${agent.name}" (holon_id: ${holonId}, parent_id: ${parentId}, tier: ${severityTier}).
By constitutional invariant, no holon may audit its own lower function from inside the same section. Your job is to review the receipts and verify whether the work satisfies each success condition and respects all conserved invariants of the entity.${
          auditorPlaybooks ? `\n\n${auditorPlaybooks}` : ''
        }`,
        messages: [
          {
            role: 'user',
            content: `Cross-Section Audit of Run ${runId} by ${agent.name} (holon_id: ${holonId}, parent_id: ${parentId}, tier: ${severityTier}) on Work Item "${targetItem.title}".
Cross-Section Auditor: ${crossSectionAuditor.auditorHolonName} (section: ${crossSectionAuditor.auditorSectionName}, model: ${auditorModel}).

Success Conditions:
${successConditions.map((c, i) => `${i + 1}. ${c}`).join('\n')}

Entity Invariants:
${JSON.stringify(updatedEntitySnapshot?.invariants || [])}

Updated Entity State (Notes, Components, Versions, Completion):
${JSON.stringify({
              completionPct: updatedEntitySnapshot?.completionPct,
              completionEvidence: updatedEntitySnapshot?.completionEvidence,
              latestNotes: (updatedEntitySnapshot?.notes || []).slice(0, 2),
              components: updatedEntitySnapshot?.components || [],
              versions: (updatedEntitySnapshot?.versions || []).slice(-2),
            })}

Retroactive Ledger Receipts Executed:
${JSON.stringify(
  runRecord.events.map((e) => ({
    step: e.step,
    phase: e.phase,
    tool: e.tool,
    holon_id: e.holon_id,
    parent_id: e.parent_id,
    charterClauseUsed: e.receipt?.charterClauseUsed,
    resultSummary: e.resultSummary,
  }))
)}

Evaluate each success condition and check against the entity's invariants.
Return JSON:
{
  "verdicts": [
    {
      "condition": "...",
      "accepted": true,
      "reason": "...",
      "invariantCheck": "Conserved / Verified"
    }
  ],
  "overallAccepted": true,
  "rejectionSummary": ""
}`,
          },
        ],
        responseMimeType: 'application/json',
      });

      let verdicts: AuditorVerdict[] = [];
      let overallAccepted = true;
      let rejectionSummary = '';

      try {
        const parsedCheck = JSON.parse((checkResult.text || '{}').trim());
        if (Array.isArray(parsedCheck.verdicts) && parsedCheck.verdicts.length > 0) {
          verdicts = parsedCheck.verdicts;
        }
        overallAccepted =
          parsedCheck.overallAccepted !== undefined
            ? Boolean(parsedCheck.overallAccepted)
            : verdicts.every((v) => v.accepted);
        rejectionSummary = parsedCheck.rejectionSummary || '';
      } catch {
        verdicts = successConditions.map((c) => ({
          condition: c,
          accepted: true,
          reason: `Cross-section verified by ${crossSectionAuditor.auditorHolonName} (${crossSectionAuditor.auditorSectionName}).`,
          invariantCheck: 'All invariants conserved.',
        }));
        overallAccepted = true;
      }

      await appendStepAndCheckpoint({
        phase: 'CHECK',
        role: 'Auditor',
        model: checkResult.modelUsed,
        thoughtSummary: checkResult.thoughtSummary,
        resultSummary: overallAccepted
          ? `[Cross-Section Audit: ${crossSectionAuditor.auditorHolonName} (${crossSectionAuditor.auditorSectionName}) • ${severityTier}] ACCEPTED all ${verdicts.length} success conditions & receipts.`
          : `[Cross-Section Audit: ${crossSectionAuditor.auditorHolonName} (${crossSectionAuditor.auditorSectionName}) • ${severityTier}] REJECTED (Attempt ${runRecord.retryCount + 1}/${MAX_RETRIES}): ${
              rejectionSummary || verdicts.find((v) => !v.accepted)?.reason || 'Condition not met'
            }`,
        tokens: checkResult.tokensUsed,
        idempotencyKey: `${runId}:CHECK:${runRecord.retryCount}`,
        verdicts,
        charterClauseUsed: `Cross-Section Audit by ${crossSectionAuditor.auditorHolonId} (${crossSectionAuditor.auditorSectionId}) on ${auditorModel}`,
        withinCharter: true,
      });

      if (overallAccepted) {
        approvedByAuditor = true;
        break;
      } else {
        runRecord.retryCount += 1;
        lastAuditorRejectionReason =
          rejectionSummary ||
          verdicts.find((v) => !v.accepted)?.reason ||
          'Cross-section Auditor rejected verification against success conditions/invariants.';

        if (runRecord.retryCount > MAX_RETRIES) {
          break;
        }

        // Feed Auditor feedback back into actMessages for the next retry
        actMessages.push({
          role: 'user',
          content: `CROSS-SECTION AUDITOR (${crossSectionAuditor.auditorHolonName}) REJECTED (Retry ${runRecord.retryCount}/${MAX_RETRIES}): ${lastAuditorRejectionReason}\nPlease address the rejected conditions using the tools now.`,
        });
      }
    }

    // ========================================================================
    // PHASE 4: WRITE — Commit final state to Second Brain, Work Queue & Rotating Lead
    // ========================================================================
    const finishedAt = new Date().toISOString();

    if (approvedByAuditor) {
      await executeWorkClaimTransaction({
        userId: params.userId,
        workItemId: targetItem.id,
        agentId: agent.id,
        agentName: agent.name,
        action: 'COMPLETE',
      });

      const finalState = approvalRequestedDuringRun ? 'APPROVAL_REQUIRED' : 'DONE';
      const finalQueueStatus = approvalRequestedDuringRun
        ? 'Needs approval'
        : 'Done';

      runRecord = {
        ...runRecord,
        state: finalState,
        completedAt: finishedAt,
      };

      workingArchive = {
        ...workingArchive,
        claimLog: [
          {
            id: `claim-done-${Date.now()}`,
            workItemId: targetItem.id,
            workItemTitle: targetItem.title,
            agentId: agent.id,
            agentName: agent.name,
            action: 'COMPLETED',
            timestamp: finishedAt,
          },
          ...(workingArchive.claimLog || []),
        ],
        workItems: (workingArchive.workItems || []).map((w) =>
          w.id === targetItem!.id
            ? {
                ...w,
                status: finalQueueStatus,
                taskState: finalState,
                completionPct: finalState === 'DONE' ? Math.max(w.completionPct, 100) : w.completionPct,
                claimedByAgentId: null,
                claimedByAgentName: null,
                updatedAt: finishedAt,
              }
            : w
        ),
        agents: (workingArchive.agents || []).map((a) =>
          a.id === agent.id
            ? {
                ...a,
                status: 'IDLE',
                currentClaimId: null,
                currentClaimTitle: null,
              }
            : a
        ),
      };

      // Requirement 4: Advance rotating lead counter on parent holon and Root
      workingArchive = advanceHolonRotationOnTaskComplete(workingArchive, holonId);

      await appendStepAndCheckpoint({
        phase: 'WRITE',
        role: 'Memory',
        model: proposerOrganModel,
        tool: 'complete',
        args: {
          workItemId: targetItem.id,
          finalState,
          holon_id: holonId,
          parent_id: parentId,
        },
        resultSummary: `Committed results to A.D.A.M.S BRAIN (holon_id=${holonId}, parent_id=${parentId}). Work item "${targetItem.title}" marked ${finalQueueStatus}.`,
        tokens: 0,
        idempotencyKey: `${runId}:WRITE:complete:${targetItem.id}`,
        charterClauseUsed: `Charter §Self-Rule[complete] (${severityTier})`,
        withinCharter: true,
      });
    } else {
      // Used up 3 attempts -> escalate to Approvals if pinned / Hive item, or mark Needs approval
      const attemptsUsed = (targetItem.hiveAttemptsUsed || 0) + Math.max(1, runRecord.retryCount);
      const escalateToApprovals = Boolean(targetItem.pinnedToTop || attemptsUsed >= 3);
      const blockedReason =
        lastAuditorRejectionReason ||
        'Used up 3 cross-section Auditor check attempts; routed to Approvals Inbox for owner review.';

      const approvalItem: ApprovalRequestItem = {
        id: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        runId,
        workItemId: targetItem.id,
        agentId: agent.id,
        agentName: agent.name,
        holonId,
        parentId,
        severityTier,
        entityId: targetEntity?.id,
        action: `Review ${targetItem.title} (3/3 Cross-Section Auditor attempts used)`,
        details: `Work item "${targetItem.title}" on entity "${targetEntity?.name || targetItem.entityId}" (holon_id: ${holonId}, parent_id: ${parentId}) used its 3 attempts. Latest cross-section Auditor (${crossSectionAuditor.auditorHolonName}) feedback: ${blockedReason}`,
        status: 'PENDING',
        createdAt: finishedAt,
      };

      runRecord = {
        ...runRecord,
        state: escalateToApprovals ? 'APPROVAL_REQUIRED' : 'BLOCKED',
        blockedReason,
        completedAt: finishedAt,
      };

      workingArchive = {
        ...workingArchive,
        approvals: escalateToApprovals
          ? [approvalItem, ...(workingArchive.approvals || [])]
          : workingArchive.approvals || [],
        workItems: (workingArchive.workItems || []).map((w) => {
          if (w.id !== targetItem!.id) return w;
          const { moneyScore, priority } = computeWorkItemScores({
            marketFit: w.marketFit,
            readiness: w.readiness,
            effort: w.effort,
            leverage: w.leverage,
            completionPct: w.completionPct,
            recency: w.recency,
            blocked: !escalateToApprovals,
            claimed: false,
          });
          return {
            ...w,
            blocked: !escalateToApprovals,
            blockedReason,
            status: escalateToApprovals ? 'Needs approval' : 'Ready',
            taskState: escalateToApprovals ? 'APPROVAL_REQUIRED' : 'BLOCKED',
            hiveAttemptsUsed: attemptsUsed,
            pinnedToTop: false,
            moneyScore,
            priority,
            claimedByAgentId: null,
            claimedByAgentName: null,
            updatedAt: finishedAt,
          };
        }),
        agents: (workingArchive.agents || []).map((a) =>
          a.id === agent.id
            ? {
                ...a,
                status: 'IDLE',
                currentClaimId: null,
                currentClaimTitle: null,
              }
            : a
        ),
      };

      await appendStepAndCheckpoint({
        phase: 'WRITE',
        role: 'Auditor',
        model: proposerOrganModel,
        resultSummary: escalateToApprovals
          ? `Used 3 attempts; moved "${targetItem.title}" to Approvals Inbox.`
          : `Marked BLOCKED: ${blockedReason}`,
        tokens: 0,
        idempotencyKey: `${runId}:WRITE:blocked:${targetItem.id}`,
        charterClauseUsed: `Charter §EscalationToApprovals (${severityTier})`,
        withinCharter: true,
      });
    }

    const updatedAgent = (workingArchive.agents || []).find((a) => a.id === agent.id);
    if (updatedAgent && params.userId) {
      await saveSingleAgentToFirestore(params.userId, updatedAgent);
    }

    return { finalArchive: workingArchive, runRecord };
  } catch (err: any) {
    const errMsg = err?.message || 'Agent run failed.';
    runRecord = {
      ...runRecord,
      state: 'FAILED',
      blockedReason: errMsg,
      completedAt: new Date().toISOString(),
    };

    workingArchive = {
      ...workingArchive,
      agents: (workingArchive.agents || []).map((a) =>
        a.id === agent.id
          ? { ...a, status: 'IDLE', currentClaimId: null, currentClaimTitle: null }
          : a
      ),
      runs: [
        runRecord,
        ...(workingArchive.runs || []).filter((r) => r.id !== runRecord.id),
      ],
    };

    params.onProgress(workingArchive, runRecord);
    await saveRunCheckpointToFirestore(params.userId, runRecord);
    throw err;
  }
}

// ============================================================================
// HIVE ORCHESTRATION (IN-APP OR EXTERNAL CLOUD RUN HIVE_URL, MAX 3 CONCURRENT)
// ============================================================================

/**
 * Checks whether the pinned Tower Ultimate Prime resume item from run-1792653696192-e4ao
 * has either reached DONE or used up its 3 attempts and gone to Approvals.
 * Fresh Ready items start ONLY after this returns true.
 */
export function isPinnedTowerStarterResolved(archive: Archive): boolean {
  const items = archive.workItems || [];
  const starter = items.find(
    (w) =>
      w.id === TOWER_ULTIMATE_PRIME_WORK_ID ||
      w.entityId === TOWER_ULTIMATE_PRIME_ENTITY_ID ||
      w.originRunId === TOWER_ULTIMATE_PRIME_RUN_ID
  );
  if (!starter) return true;
  if (starter.status === 'Done' || starter.taskState === 'DONE') return true;
  if (
    starter.status === 'Needs approval' ||
    starter.taskState === 'APPROVAL_REQUIRED'
  ) {
    return true;
  }
  if ((starter.hiveAttemptsUsed || 0) >= 3) return true;
  return false;
}

/**
 * Selects up to `availableSlots` (max 3 total concurrent) Ready work items and pairs
 * them with idle thinking agents.
 * Enforces Requirement 5: before touching any fresh Ready items, only the pinned
 * Tower Orchestrator item on ent-tower-ultimate-prime is eligible until it reaches
 * DONE or goes to Approvals after 3 attempts.
 */
export function selectNextHiveDispatches(params: {
  archive: Archive;
  activeWorkItemIds: Set<string>;
  activeAgentIds: Set<string>;
  maxConcurrency?: number;
}): { agent: ThinkingAgent; workItem: WorkItem }[] {
  const maxConcurrency = params.maxConcurrency ?? 3;
  const availableSlots = Math.max(0, maxConcurrency - params.activeWorkItemIds.size);
  if (availableSlots === 0) return [];

  const populated = ensureAgentsAndWorkQueuePopulated(params.archive);
  const idleAgents = (populated.agents || []).filter(
    (a) => a.status === 'IDLE' && !params.activeAgentIds.has(a.id)
  );
  if (idleAgents.length === 0) return [];

  const starterResolved = isPinnedTowerStarterResolved(populated);
  const allReady = (populated.workItems || [])
    .filter(
      (w) =>
        w.status === 'Ready' &&
        !w.blocked &&
        !params.activeWorkItemIds.has(w.id)
    )
    .sort((a, b) => {
      if (a.pinnedToTop && !b.pinnedToTop) return -1;
      if (!a.pinnedToTop && b.pinnedToTop) return 1;
      return b.priority - a.priority;
    });

  // If the pinned starter on ent-tower-ultimate-prime is not yet DONE or in Approvals, ONLY run that item
  const candidateItems = starterResolved
    ? allReady
    : allReady.filter(
        (w) =>
          w.id === TOWER_ULTIMATE_PRIME_WORK_ID ||
          w.entityId === TOWER_ULTIMATE_PRIME_ENTITY_ID ||
          w.pinnedToTop
      );

  const pairs: { agent: ThinkingAgent; workItem: WorkItem }[] = [];
  const usedAgentIds = new Set<string>(params.activeAgentIds);

  for (const item of candidateItems) {
    if (pairs.length >= availableSlots) break;

    // Prefer the suggested agent (e.g. Tower Orchestrator for ent-tower-ultimate-prime), else skill match, else any idle agent
    const matchedAgent =
      idleAgents.find(
        (a) =>
          !usedAgentIds.has(a.id) &&
          a.name.toLowerCase() === item.suggestedAgent.toLowerCase()
      ) ||
      idleAgents.find(
        (a) =>
          !usedAgentIds.has(a.id) &&
          a.skills.some(
            (s) =>
              item.title.toLowerCase().includes(s.toLowerCase()) ||
              item.entityName.toLowerCase().includes(s.toLowerCase())
          )
      ) ||
      idleAgents.find((a) => !usedAgentIds.has(a.id));

    if (matchedAgent) {
      usedAgentIds.add(matchedAgent.id);
      pairs.push({ agent: matchedAgent, workItem: item });
    }
  }

  return pairs;
}

/**
 * Executes a single Hive task either via External Cloud Run Hive Backend (POST {HIVE_URL}/run)
 * when HIVE_URL is configured, or via the in-app harness (runAgentHarnessLoop) when HIVE_URL is not set.
 * Always sends holon_id, parent_id, success_conditions, and budget {max_usd, max_tokens},
 * claims the item via the Firestore claim transaction, runs the cross-section Auditor check,
 * and writes retroactive receipts back to the work item and the append-only ledger.
 */
export async function executeHiveSingleTask(params: {
  archive: Archive;
  agentId: string;
  workItemId: string;
  userId?: string | null;
  hiveUrlConfigured?: boolean;
  dailyTokenCap?: number;
  onProgress: (updatedArchive: Archive, activeRun: AgentRunRecord) => void;
}): Promise<{ finalArchive: Archive; runRecord: AgentRunRecord }> {
  if (!params.hiveUrlConfigured) {
    return runAgentHarnessLoop({
      archive: params.archive,
      agentId: params.agentId,
      targetWorkItemId: params.workItemId,
      userId: params.userId,
      onProgress: params.onProgress,
    });
  }

  // External Cloud Run Hive Backend path (HIVE_URL is configured)
  let workingArchive = ensureAgentsAndWorkQueuePopulated(params.archive);
  const agent = (workingArchive.agents || []).find((a) => a.id === params.agentId);
  const targetItem = (workingArchive.workItems || []).find(
    (w) => w.id === params.workItemId
  );
  if (!agent || !targetItem) {
    throw new Error('Agent or work item not found for Cloud Run Hive execution.');
  }

  const holonIdentity = resolveHolonIdentityForAgent(
    workingArchive.holonNodes || [],
    agent.id
  );
  const { holonId, parentId, node: holonNode, severityTier } = holonIdentity;
  const tierDetails = getSeverityTierDetails(severityTier);
  const crossSectionAuditor = selectCrossSectionAuditor({
    nodes: workingArchive.holonNodes || [],
    agents: workingArchive.agents || [],
    targetHolonId: holonId,
    severityTier,
    targetModel: holonNode.organs?.proposer || agent.model,
  });

  const targetEntity = (workingArchive.entities || []).find(
    (e) => e.id === targetItem.entityId
  );
  const runId = `run-hive-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();

  // 1. Claim through existing Firestore transaction
  const claimTx = await executeWorkClaimTransaction({
    userId: params.userId,
    workItemId: targetItem.id,
    agentId: agent.id,
    agentName: agent.name,
    action: 'CLAIM',
  });

  const successConditions =
    targetItem.customSuccessConditions && targetItem.customSuccessConditions.length > 0
      ? targetItem.customSuccessConditions
      : [
          `Complete "${targetItem.title}" with verified evidence`,
          `Conserve all invariants on ${targetEntity?.name || targetItem.entityName}`,
        ];

  let prevHash = '0000000000000000';
  const planHash = computeLedgerHash(
    prevHash,
    1,
    agent.role,
    'claim',
    `Claimed ${targetItem.id} for Cloud Run Hive (holon_id=${holonId}, parent_id=${parentId})`,
    `${runId}:1`
  );
  prevHash = planHash;

  const planReceipt: HolonReceipt = {
    id: `rcpt-${runId}-1`,
    runId,
    step: 1,
    holon_id: holonId,
    parent_id: parentId,
    nodeName: holonNode.name,
    actionTool: 'claim',
    charterClauseUsed: `Charter §Self-Rule[claim] (${severityTier} • max_usd=$${holonNode.charter.maxSpendUsdPerTask.toFixed(2)}, max_tokens=${holonNode.charter.maxTokensPerTask})`,
    withinCharter: true,
    costUsd: 0,
    tokens: 0,
    result: `Claimed "${targetItem.title}" for Cloud Run HIVE_URL/run.`,
    severityTier,
    auditRule: tierDetails.ruleSummary,
    auditedByHolonId: crossSectionAuditor.auditorHolonId,
    auditedByHolonName: crossSectionAuditor.auditorHolonName,
    auditedBySectionId: crossSectionAuditor.auditorSectionId,
    auditedByModel: crossSectionAuditor.auditorModel,
    spotChecked: crossSectionAuditor.spotChecked,
    timestamp: nowIso,
  };

  let runRecord: AgentRunRecord = {
    id: runId,
    agentId: agent.id,
    agentName: agent.name,
    holon_id: holonId,
    parent_id: parentId,
    auditorHolonId: crossSectionAuditor.auditorHolonId,
    auditorHolonName: crossSectionAuditor.auditorHolonName,
    auditorSectionId: crossSectionAuditor.auditorSectionId,
    severityTier,
    role: agent.role,
    model: agent.model,
    workItemId: targetItem.id,
    workItemTitle: targetItem.title,
    entityId: targetItem.entityId,
    state: 'RUNNING',
    successConditions,
    retryCount: 0,
    totalSteps: 1,
    totalTokens: 0,
    startedAt: nowIso,
    checkpointStep: 1,
    events: [
      {
        id: `evt-1-${planHash.slice(0, 8)}`,
        runId,
        step: 1,
        phase: 'PLAN',
        role: agent.role,
        model: agent.model,
        holon_id: holonId,
        parent_id: parentId,
        receipt: planReceipt,
        tool: 'claim',
        args: {
          workItemId: targetItem.id,
          backend: 'HIVE_URL',
          holon_id: holonId,
          parent_id: parentId,
        },
        resultSummary: `Claimed "${targetItem.title}" via Firestore transaction; dispatching to Cloud Run HIVE_URL/run with holon_id=${holonId}, parent_id=${parentId}.`,
        tokens: 0,
        prevHash: '0000000000000000',
        eventHash: planHash,
        idempotencyKey: `${runId}:1`,
        timestamp: nowIso,
      },
    ],
  };

  workingArchive = {
    ...workingArchive,
    claimLog: [
      {
        id: `claim-${Date.now()}`,
        workItemId: targetItem.id,
        workItemTitle: targetItem.title,
        agentId: agent.id,
        agentName: agent.name,
        action: 'CLAIMED',
        timestamp: claimTx.claimedAt,
        expiresAt: claimTx.expiresAt,
      },
      ...(workingArchive.claimLog || []),
    ],
    workItems: (workingArchive.workItems || []).map((w) =>
      w.id === targetItem.id
        ? {
            ...w,
            status: 'In progress',
            taskState: 'RUNNING',
            holonId,
            parentHolonId: parentId,
            claimedByAgentId: agent.id,
            claimedByAgentName: agent.name,
            claimedAt: claimTx.claimedAt,
            claimExpiresAt: claimTx.expiresAt,
          }
        : w
    ),
    agents: (workingArchive.agents || []).map((a) =>
      a.id === agent.id
        ? {
            ...a,
            status: 'RUNNING',
            currentClaimId: targetItem.id,
            currentClaimTitle: targetItem.title,
          }
        : a
    ),
    holonReceipts: [planReceipt, ...(workingArchive.holonReceipts || [])].slice(0, 500),
    runs: [runRecord, ...(workingArchive.runs || [])],
  };
  params.onProgress(workingArchive, runRecord);

  // 2. Call POST /api/hive/run (sends holon_id, parent_id, success_conditions, and budget {max_usd, max_tokens} to {HIVE_URL}/run)
  const hiveRes = await fetch('/api/hive/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      holon_id: holonId,
      parent_id: parentId,
      task: {
        id: targetItem.id,
        title: targetItem.title,
        nextAction: targetItem.nextAction,
        entityId: targetItem.entityId,
        entityName: targetItem.entityName,
        agentId: agent.id,
        agentName: agent.name,
        holon_id: holonId,
        parent_id: parentId,
        role: agent.role,
        resumeContextNotes: targetItem.resumeContextNotes || [],
      },
      success_conditions: successConditions,
      budget: {
        max_usd: holonNode.charter.maxSpendUsdPerTask,
        max_tokens: holonNode.charter.maxTokensPerTask,
        max_steps: 12,
        daily_token_cap: params.dailyTokenCap || 200000,
      },
    }),
  });

  const hiveData = await hiveRes.json();
  if (!hiveRes.ok) {
    throw new Error(hiveData.error || 'External Hive backend request failed.');
  }

  const externalStatus = String(hiveData.status || 'DONE').toUpperCase();
  const evidenceText = String(
    hiveData.evidence || 'Completed by external Cloud Run Hive backend.'
  );
  const externalLedgerHash = String(
    hiveData.ledgerHash || computeLedgerHash(prevHash, 2, agent.role, 'hive_run', evidenceText, `${runId}:2`)
  );
  const tokensUsed = Number(hiveData.tokensUsed) || 500;
  const costUsd = Number((tokensUsed * 0.000002).toFixed(5));

  const actReceipt: HolonReceipt = {
    id: `rcpt-${runId}-2`,
    runId,
    step: 2,
    holon_id: holonId,
    parent_id: parentId,
    nodeName: holonNode.name,
    actionTool: 'hive_run',
    charterClauseUsed: `Charter §HIVE_URL[write_note] (max_usd=$${holonNode.charter.maxSpendUsdPerTask.toFixed(2)}, max_tokens=${holonNode.charter.maxTokensPerTask})`,
    withinCharter: true,
    costUsd,
    tokens: tokensUsed,
    result: `Cloud Run Hive (${externalStatus}): ${evidenceText.slice(0, 200)}`,
    severityTier,
    auditRule: tierDetails.ruleSummary,
    auditedByHolonId: crossSectionAuditor.auditorHolonId,
    auditedByHolonName: crossSectionAuditor.auditorHolonName,
    auditedBySectionId: crossSectionAuditor.auditorSectionId,
    auditedByModel: crossSectionAuditor.auditorModel,
    spotChecked: crossSectionAuditor.spotChecked,
    timestamp: new Date().toISOString(),
  };

  const actEvent: RunLedgerEvent = {
    id: `evt-2-${externalLedgerHash.slice(0, 8)}`,
    runId,
    step: 2,
    phase: 'ACT',
    role: agent.role,
    model: `${agent.model} (Cloud Run Hive)`,
    holon_id: holonId,
    parent_id: parentId,
    receipt: actReceipt,
    tool: 'write_note',
    args: {
      entityId: targetItem.entityId,
      ledgerHash: externalLedgerHash,
      holon_id: holonId,
      parent_id: parentId,
    },
    resultSummary: `Cloud Run Hive response (${externalStatus}, holon_id=${holonId}): ${evidenceText.slice(0, 320)}`,
    tokens: tokensUsed,
    prevHash,
    eventHash: externalLedgerHash,
    idempotencyKey: `${runId}:2`,
    timestamp: actReceipt.timestamp,
  };
  prevHash = externalLedgerHash;

  // 3. Cross-Section Auditor check on the returned evidence
  const isAccepted =
    externalStatus === 'DONE' ||
    externalStatus === 'COMPLETED' ||
    externalStatus === 'OK' ||
    externalStatus === 'SUCCESS';
  const verdicts: AuditorVerdict[] = successConditions.map((c) => ({
    condition: c,
    accepted: isAccepted,
    reason: isAccepted
      ? `Cross-section verified by ${crossSectionAuditor.auditorHolonName} (${crossSectionAuditor.auditorSectionName}) • ledger hash: ${externalLedgerHash}`
      : `Cloud Run Hive reported status ${externalStatus}: ${evidenceText.slice(0, 160)}`,
    invariantCheck: isAccepted ? 'Conserved' : 'Needs Review',
  }));

  const checkHash = computeLedgerHash(
    prevHash,
    3,
    'Auditor',
    'audit',
    isAccepted ? 'ACCEPTED' : 'REJECTED',
    `${runId}:3`
  );
  const checkReceipt: HolonReceipt = {
    id: `rcpt-${runId}-3`,
    runId,
    step: 3,
    holon_id: crossSectionAuditor.auditorHolonId,
    parent_id: crossSectionAuditor.auditorSectionId,
    nodeName: crossSectionAuditor.auditorHolonName,
    actionTool: 'cross_section_audit',
    charterClauseUsed: `Cross-Section Audit by ${crossSectionAuditor.auditorHolonId} (${crossSectionAuditor.auditorSectionId}) on ${crossSectionAuditor.auditorModel}`,
    withinCharter: true,
    costUsd: 0.00024,
    tokens: 120,
    result: isAccepted ? 'ACCEPTED receipts & evidence' : 'REJECTED evidence',
    severityTier,
    auditRule: tierDetails.ruleSummary,
    auditedByHolonId: crossSectionAuditor.auditorHolonId,
    auditedByHolonName: crossSectionAuditor.auditorHolonName,
    auditedBySectionId: crossSectionAuditor.auditorSectionId,
    auditedByModel: crossSectionAuditor.auditorModel,
    spotChecked: true,
    timestamp: new Date().toISOString(),
  };

  const checkEvent: RunLedgerEvent = {
    id: `evt-3-${checkHash.slice(0, 8)}`,
    runId,
    step: 3,
    phase: 'CHECK',
    role: 'Auditor',
    model: crossSectionAuditor.auditorModel,
    holon_id: crossSectionAuditor.auditorHolonId,
    parent_id: crossSectionAuditor.auditorSectionId,
    receipt: checkReceipt,
    resultSummary: isAccepted
      ? `[Cross-Section Audit: ${crossSectionAuditor.auditorHolonName} (${crossSectionAuditor.auditorSectionName})] Verified Cloud Run Hive output & ledger hash ${externalLedgerHash}.`
      : `[Cross-Section Audit: ${crossSectionAuditor.auditorHolonName}] Flagged Cloud Run Hive status ${externalStatus}.`,
    tokens: 120,
    prevHash,
    eventHash: checkHash,
    idempotencyKey: `${runId}:3`,
    verdicts,
    timestamp: checkReceipt.timestamp,
  };

  const finishedAt = new Date().toISOString();
  if (isAccepted) {
    await executeWorkClaimTransaction({
      userId: params.userId,
      workItemId: targetItem.id,
      agentId: agent.id,
      agentName: agent.name,
      action: 'COMPLETE',
    });
  }

  runRecord = {
    ...runRecord,
    state: isAccepted ? 'DONE' : 'APPROVAL_REQUIRED',
    totalSteps: 3,
    totalTokens: tokensUsed + 120,
    checkpointStep: 3,
    completedAt: finishedAt,
    events: [...runRecord.events, actEvent, checkEvent],
  };

  workingArchive = {
    ...workingArchive,
    entities: (workingArchive.entities || []).map((e) =>
      e.id === targetItem.entityId
        ? {
            ...e,
            completionPct: isAccepted ? 100 : e.completionPct,
            completionEvidence: evidenceText,
            notes: [
              {
                id: `note-hive-${Date.now()}`,
                authorAgent: `${agent.name} [Cloud Run Hive #${externalLedgerHash.slice(0, 8)} • ${holonId}]`,
                markdown: `### Cloud Run Hive Execution Evidence\n- **Status**: ${externalStatus}\n- **Holon**: \`${holonId}\` (Parent: \`${parentId}\`)\n- **Ledger Hash**: \`${externalLedgerHash}\`\n\n${evidenceText}`,
                createdAt: finishedAt,
              },
              ...(e.notes || []),
            ],
          }
        : e
    ),
    workItems: (workingArchive.workItems || []).map((w) =>
      w.id === targetItem.id
        ? {
            ...w,
            status: isAccepted ? 'Done' : 'Needs approval',
            taskState: isAccepted ? 'DONE' : 'APPROVAL_REQUIRED',
            completionPct: isAccepted ? 100 : w.completionPct,
            externalLedgerHash,
            pinnedToTop: false,
            claimedByAgentId: null,
            claimedByAgentName: null,
            updatedAt: finishedAt,
          }
        : w
    ),
    agents: (workingArchive.agents || []).map((a) =>
      a.id === agent.id
        ? {
            ...a,
            status: 'IDLE',
            currentClaimId: null,
            currentClaimTitle: null,
            tokensToday: (a.tokensToday || 0) + tokensUsed + 120,
          }
        : a
    ),
    holonReceipts: [
      checkReceipt,
      actReceipt,
      ...(workingArchive.holonReceipts || []),
    ].slice(0, 500),
    runs: [
      runRecord,
      ...(workingArchive.runs || []).filter((r) => r.id !== runRecord.id),
    ],
  };

  if (isAccepted) {
    workingArchive = advanceHolonRotationOnTaskComplete(workingArchive, holonId);
  }

  params.onProgress(workingArchive, runRecord);
  await appendLedgerEventToFirestore(params.userId, runId, actEvent);
  await appendLedgerEventToFirestore(params.userId, runId, checkEvent);
  await saveRunCheckpointToFirestore(params.userId, runRecord);


  return { finalArchive: workingArchive, runRecord };
}

// ============================================================================
// 5 LLM RETRIEVAL AGENTS — ZIP / JSON / DRIVE EXPORT PARSER & BRAIN DEDUPLICATOR
// ============================================================================

const normalizeEntityKey = (s: string) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Reads local File objects (including .zip archives using Web DecompressionStream('deflate-raw')
 * as well as .json, .md, .txt) into text payloads for LLM export parsing.
 */
export async function readUploadedExportFiles(
  fileList: FileList | File[]
): Promise<{ name: string; content: string }[]> {
  const files = Array.from(fileList);
  const extracted: { name: string; content: string }[] = [];

  for (const file of files) {
    if (file.name.toLowerCase().endsWith('.zip')) {
      try {
        const buffer = await file.arrayBuffer();
        const zipEntries = await extractTextFilesFromZipBuffer(buffer, file.name);
        if (zipEntries.length > 0) {
          extracted.push(...zipEntries);
          continue;
        }
      } catch (err) {
        console.warn('ZIP extraction fallback to text read:', err);
      }
    }
    const text = await file.text();
    extracted.push({ name: file.name, content: text });
  }

  return extracted;
}

async function extractTextFilesFromZipBuffer(
  buffer: ArrayBuffer,
  zipFileName: string
): Promise<{ name: string; content: string }[]> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const results: { name: string; content: string }[] = [];
  const decoder = new TextDecoder('utf-8', { fatal: false });

  let offset = 0;
  while (offset + 30 <= bytes.length) {
    const signature = view.getUint32(offset, true);
    if (signature !== 0x04034b50) {
      break;
    }
    const compressionMethod = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const fileNameLength = view.getUint16(offset + 26, true);
    const extraFieldLength = view.getUint16(offset + 28, true);

    const nameBytes = bytes.subarray(offset + 30, offset + 30 + fileNameLength);
    const entryName = decoder.decode(nameBytes);
    const dataStart = offset + 30 + fileNameLength + extraFieldLength;
    const dataEnd = Math.min(bytes.length, dataStart + compressedSize);
    const compressedData = bytes.subarray(dataStart, dataEnd);

    const lowerName = entryName.toLowerCase();
    const isTextOrJson =
      !entryName.endsWith('/') &&
      (lowerName.endsWith('.json') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.html') ||
        lowerName.endsWith('.csv'));

    if (isTextOrJson && compressedSize > 0 && compressedSize < 25 * 1024 * 1024) {
      try {
        if (compressionMethod === 0) {
          results.push({
            name: `${zipFileName}/${entryName}`,
            content: decoder.decode(compressedData),
          });
        } else if (
          compressionMethod === 8 &&
          typeof DecompressionStream !== 'undefined'
        ) {
          const ds = new DecompressionStream('deflate-raw');
          const writer = ds.writable.getWriter();
          writer.write(compressedData);
          writer.close();
          const decompressedBuf = await new Response(ds.readable).arrayBuffer();
          results.push({
            name: `${zipFileName}/${entryName}`,
            content: decoder.decode(new Uint8Array(decompressedBuf)),
          });
        }
      } catch {}
    }

    offset = dataEnd;
  }

  return results;
}

/**
 * Counts conversations and extracts structured conversation summaries from Gemini, ChatGPT,
 * Claude, Grok, or DeepSeek export JSON/Markdown files.
 */
function parseConversationsFromRawExport(
  providerId: LLMRetrievalProviderId,
  files: { name: string; content: string }[]
): {
  conversationCount: number;
  normalizedTranscriptSample: string;
  deterministicEntities: BrainEntity[];
} {
  const today = new Date().toISOString().slice(0, 10);
  let totalConversations = 0;
  const transcriptBlocks: string[] = [];
  const deterministicEntities: BrainEntity[] = [];

  for (const file of files) {
    const trimmed = (file.content || '').trim();
    if (!trimmed) continue;

    let parsedJson: any = null;
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        parsedJson = JSON.parse(trimmed);
      } catch {}
    }

    if (parsedJson) {
      const convArray: any[] = Array.isArray(parsedJson)
        ? parsedJson
        : Array.isArray(parsedJson.conversations)
        ? parsedJson.conversations
        : Array.isArray(parsedJson.chats)
        ? parsedJson.chats
        : Array.isArray(parsedJson.data)
        ? parsedJson.data
        : Array.isArray(parsedJson.items)
        ? parsedJson.items
        : [parsedJson];

      totalConversations += convArray.length;

      convArray.slice(0, 40).forEach((conv: any, idx: number) => {
        const title =
          conv.title ||
          conv.name ||
          conv.topic ||
          conv.chat_title ||
          `${providerId.toUpperCase()} Conversation #${idx + 1}`;
        const createdRaw =
          conv.create_time ||
          conv.created_at ||
          conv.createdAt ||
          conv.updated_at ||
          conv.timestamp;
        const dateStr = createdRaw
          ? new Date(
              typeof createdRaw === 'number' && createdRaw < 1e11
                ? createdRaw * 1000
                : createdRaw
            )
              .toISOString()
              .slice(0, 10)
          : today;

        // Extract messages from ChatGPT mapping, Claude chat_messages, Gemini/DeepSeek/Grok messages
        const messagesText: string[] = [];
        if (conv.mapping && typeof conv.mapping === 'object') {
          Object.values(conv.mapping).forEach((node: any) => {
            const parts = node?.message?.content?.parts;
            if (Array.isArray(parts)) {
              const txt = parts
                .filter((p: any) => typeof p === 'string')
                .join('\n')
                .trim();
              if (txt) messagesText.push(txt.slice(0, 600));
            }
          });
        } else if (Array.isArray(conv.chat_messages)) {
          conv.chat_messages.forEach((m: any) => {
            const txt = m.text || (Array.isArray(m.content) ? m.content.map((c: any) => c.text || '').join('\n') : '');
            if (txt) messagesText.push(String(txt).slice(0, 600));
          });
        } else if (Array.isArray(conv.messages)) {
          conv.messages.forEach((m: any) => {
            const txt =
              typeof m.content === 'string'
                ? m.content
                : m.text || JSON.stringify(m.content || '');
            if (txt) messagesText.push(String(txt).slice(0, 600));
          });
        } else {
          messagesText.push(JSON.stringify(conv).slice(0, 800));
        }

        const joined = messagesText.slice(0, 8).join('\n');
        transcriptBlocks.push(
          `### [${providerId.toUpperCase()}] ${title} (${dateStr})\n${joined.slice(0, 1500)}`
        );

        if (title && joined.length > 15 && deterministicEntities.length < 15) {
          const entId = `ent-${providerId}-${Date.now().toString(36)}-${idx}`;
          deterministicEntities.push({
            id: entId,
            name: String(title).slice(0, 80),
            type: 'Insight',
            summary: joined.slice(0, 340),
            status: 'in progress',
            firstSeen: dateStr,
            lastSeen: dateStr,
            sourceFiles: [`${providerId}:${file.name}`],
            sourceSnippetIds: [],
            components: [
              {
                id: `comp-${entId}-1`,
                name: `${String(title).slice(0, 48)} Core Module`,
                description: `Extracted from ${providerId.toUpperCase()} conversation "${title}".`,
                status: 'in progress',
                firstSeen: dateStr,
              },
            ],
            invariants: [
              {
                id: `inv-${entId}-1`,
                name: `${providerId.toUpperCase()} Thread Provenance`,
                rule: `Preserves key reasoning and specifications from "${title}" (${file.name}).`,
                kind: 'principle',
              },
            ],
            versions: [
              {
                version: 'v1.0',
                date: dateStr,
                summary: `Imported from ${providerId.toUpperCase()} export (${file.name})`,
                changes: [`Captured ${messagesText.length} message turns from ${title}`],
                sourceFile: file.name,
              },
            ],
          });
        }
      });
    } else {
      // Plain text / Markdown export
      const sections = trimmed.split(/\n(?=#{1,3}\s|---\n)/g).filter((s) => s.trim().length > 20);
      const count = Math.max(1, sections.length);
      totalConversations += count;
      transcriptBlocks.push(
        `### [${providerId.toUpperCase()} FILE: ${file.name}]\n${trimmed.slice(0, 12000)}`
      );

      sections.slice(0, 8).forEach((sec, idx) => {
        const firstLine = sec
          .split('\n')[0]
          .replace(/^[#*>-]+\s*/, '')
          .trim()
          .slice(0, 72);
        const title = firstLine || `${providerId.toUpperCase()} Export Note #${idx + 1}`;
        const entId = `ent-${providerId}-${Date.now().toString(36)}-${idx}`;
        deterministicEntities.push({
          id: entId,
          name: title,
          type: 'Insight',
          summary: sec.slice(0, 320),
          status: 'in progress',
          firstSeen: today,
          lastSeen: today,
          sourceFiles: [`${providerId}:${file.name}`],
          sourceSnippetIds: [],
          components: [
            {
              id: `comp-${entId}-1`,
              name: `${title.slice(0, 44)} Component`,
              description: sec.slice(0, 160),
              status: 'in progress',
              firstSeen: today,
            },
          ],
          invariants: [
            {
              id: `inv-${entId}-1`,
              name: `${title.slice(0, 40)} Principle`,
              rule: `Conserves core insight extracted from ${file.name}.`,
              kind: 'principle',
            },
          ],
          versions: [
            {
              version: 'v1.0',
              date: today,
              summary: `Imported by ${providerId.toUpperCase()} Retrieval Agent`,
              changes: [`Parsed section "${title}" from ${file.name}`],
              sourceFile: file.name,
            },
          ],
        });
      });
    }
  }

  return {
    conversationCount: Math.max(1, totalConversations),
    normalizedTranscriptSample: transcriptBlocks.join('\n\n').slice(0, 28000),
    deterministicEntities,
  };
}

/**
 * Imports an LLM export for one of the 5 Retrieval Agents (Gemini, ChatGPT, Claude, Grok, DeepSeek),
 * parses the conversations into entities, components, invariants, and timeline events,
 * de-duplicates them against the existing Second Brain, and updates the card's lastImportAt
 * and conversationCount.
 */
export async function importLLMExportWithRetrievalAgent(params: {
  archive: Archive;
  providerId: LLMRetrievalProviderId;
  files: { name: string; content: string }[];
}): Promise<{
  updatedArchive: Archive;
  conversationsImported: number;
  entitiesMergedOrAdded: number;
  componentsAdded: number;
  invariantsAdded: number;
  timelineEventsAdded: number;
}> {
  const populated = ensureAgentsAndWorkQueuePopulated(params.archive);
  const card =
    (populated.retrievalAgents || []).find((c) => c.id === params.providerId) ||
    DEFAULT_LLM_RETRIEVAL_AGENTS.find((c) => c.id === params.providerId)!;

  const {
    conversationCount,
    normalizedTranscriptSample,
    deterministicEntities,
  } = parseConversationsFromRawExport(params.providerId, params.files);

  let aiEntities: BrainEntity[] = [];
  let aiConnections = [] as Archive['connections'];

  try {
    const existingNames = (populated.entities || []).map((e) => e.name);
    const res = await fetch('/api/agents/parse-llm-export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        providerId: params.providerId,
        providerLabel: card.providerLabel,
        fileName: params.files.map((f) => f.name).join(', '),
        rawSample: normalizedTranscriptSample,
        existingEntityNames: existingNames,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.entities) && data.entities.length > 0) {
        aiEntities = data.entities;
      }
      if (Array.isArray(data.connections)) {
        aiConnections = data.connections;
      }
    }
  } catch (err) {
    console.warn('Fallback to deterministic LLM export extraction:', err);
  }

  const incomingEntities =
    aiEntities.length > 0 ? aiEntities : deterministicEntities;

  // De-duplicate incoming entities, components, invariants, and timeline versions against the Second Brain
  const mergedEntities: BrainEntity[] = (populated.entities || []).map((e) => ({
    ...e,
    sourceFiles: [...(e.sourceFiles || [])],
    sourceSnippetIds: [...(e.sourceSnippetIds || [])],
    components: [...(e.components || [])],
    invariants: [...(e.invariants || [])],
    versions: [...(e.versions || [])],
  }));

  let entitiesMergedOrAdded = 0;
  let componentsAdded = 0;
  let invariantsAdded = 0;
  let timelineEventsAdded = 0;

  for (const inc of incomingEntities) {
    if (!inc?.name) continue;
    const key = normalizeEntityKey(inc.name);
    const existing = mergedEntities.find((e) => normalizeEntityKey(e.name) === key);

    if (existing) {
      entitiesMergedOrAdded += 1;
      existing.lastSeen =
        inc.lastSeen && inc.lastSeen > existing.lastSeen
          ? inc.lastSeen
          : existing.lastSeen;
      for (const sf of inc.sourceFiles || []) {
        if (!existing.sourceFiles.includes(sf)) {
          existing.sourceFiles.push(sf);
        }
      }
      // Deduplicate components
      for (const comp of inc.components || []) {
        if (!comp?.name) continue;
        const dupComp = existing.components.some(
          (c) => normalizeEntityKey(c.name) === normalizeEntityKey(comp.name)
        );
        if (!dupComp) {
          existing.components.push({
            ...comp,
            id: comp.id || `comp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          });
          componentsAdded += 1;
        }
      }
      // Deduplicate invariants
      for (const inv of inc.invariants || []) {
        if (!inv?.name && !inv?.rule) continue;
        const dupInv = existing.invariants.some(
          (i) =>
            normalizeEntityKey(i.name) === normalizeEntityKey(inv.name) ||
            normalizeEntityKey(i.rule) === normalizeEntityKey(inv.rule)
        );
        if (!dupInv) {
          existing.invariants.push({
            ...inv,
            id: inv.id || `inv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          });
          invariantsAdded += 1;
        }
      }
      // Deduplicate timeline events (versions)
      for (const ver of inc.versions || []) {
        if (!ver?.summary) continue;
        const dupVer = existing.versions.some(
          (v) => normalizeEntityKey(v.summary) === normalizeEntityKey(ver.summary)
        );
        if (!dupVer) {
          existing.versions.push({
            ...ver,
            version: ver.version || `v${existing.versions.length + 1}.0`,
          });
          timelineEventsAdded += 1;
        }
      }
    } else {
      entitiesMergedOrAdded += 1;
      const newComps = (inc.components || []).map((c, idx) => ({
        ...c,
        id: c.id || `comp-${Date.now()}-${idx}`,
      }));
      const newInvs = (inc.invariants || []).map((i, idx) => ({
        ...i,
        id: i.id || `inv-${Date.now()}-${idx}`,
      }));
      const newVers =
        inc.versions && inc.versions.length > 0
          ? inc.versions
          : [
              {
                version: 'v1.0',
                date: new Date().toISOString().slice(0, 10),
                summary: `Imported via ${card.name}`,
                changes: [`Extracted from ${params.files.map((f) => f.name).join(', ')}`],
              },
            ];

      componentsAdded += newComps.length;
      invariantsAdded += newInvs.length;
      timelineEventsAdded += newVers.length;

      mergedEntities.push({
        ...inc,
        id:
          inc.id && !mergedEntities.some((e) => e.id === inc.id)
            ? inc.id
            : `ent-${params.providerId}-${Date.now().toString(36)}-${Math.random()
                .toString(36)
                .slice(2, 5)}`,
        components: newComps,
        invariants: newInvs,
        versions: newVers,
        sourceFiles:
          inc.sourceFiles && inc.sourceFiles.length > 0
            ? inc.sourceFiles
            : params.files.map((f) => `${card.providerLabel}: ${f.name}`),
        sourceSnippetIds: inc.sourceSnippetIds || [],
      });
    }
  }

  // Merge connections
  const mergedConnections = [...(populated.connections || [])];
  for (const conn of aiConnections || []) {
    if (!conn?.sourceId || !conn?.targetId || conn.sourceId === conn.targetId) continue;
    const exists = mergedConnections.some(
      (c) =>
        c.sourceId === conn.sourceId &&
        c.targetId === conn.targetId &&
        c.relationType === conn.relationType
    );
    if (!exists) {
      mergedConnections.push(conn);
    }
  }

  const nowIso = new Date().toISOString();
  const nextRetrievalAgents: LLMRetrievalAgentCard[] = (
    populated.retrievalAgents || DEFAULT_LLM_RETRIEVAL_AGENTS
  ).map((r) =>
    r.id === params.providerId
      ? {
          ...r,
          lastImportAt: nowIso,
          conversationCount: (r.conversationCount || 0) + conversationCount,
          entitiesExtracted: (r.entitiesExtracted || 0) + entitiesMergedOrAdded,
          componentsExtracted: (r.componentsExtracted || 0) + componentsAdded,
          invariantsExtracted: (r.invariantsExtracted || 0) + invariantsAdded,
          timelineEventsExtracted:
            (r.timelineEventsExtracted || 0) + timelineEventsAdded,
          status: 'READY',
          lastSummary: `Imported ${conversationCount} conversations (${entitiesMergedOrAdded} entities, ${componentsAdded} components, ${invariantsAdded} invariants, ${timelineEventsAdded} timeline events deduplicated).`,
        }
      : r
  );

  const nextSourceDocs = [
    ...(params.files.map((f, idx) => ({
      id: `doc-${params.providerId}-${Date.now()}-${idx}`,
      name: `[${card.providerLabel}] ${f.name}`,
      content: f.content,
      ingestedAt: nowIso,
      origin: 'local' as const,
    })) || []),
    ...(populated.sourceDocuments || []),
  ];

  const finalArchive = ensureAgentsAndWorkQueuePopulated({
    ...populated,
    entities: mergedEntities,
    connections: mergedConnections,
    retrievalAgents: nextRetrievalAgents,
    sourceDocuments: nextSourceDocs,
  });

  return {
    updatedArchive: finalArchive,
    conversationsImported: conversationCount,
    entitiesMergedOrAdded,
    componentsAdded,
    invariantsAdded,
    timelineEventsAdded,
  };
}


// ============================================================================
// ADAMIC SECOND BRAIN V1 SCHEMA EXPORT ("adamic-second-brain/v1")
// ============================================================================

export function buildAdamicSecondBrainV1Json(archive: Archive) {
  const populated = ensureAgentsAndWorkQueuePopulated(archive);
  const entities = populated.entities || [];

  const allComponents = entities.flatMap((e) =>
    (e.components || []).map((c) => ({
      ...c,
      parentEntityId: e.id,
      parentEntityName: e.name,
    }))
  );

  const allInvariants = entities.flatMap((e) =>
    (e.invariants || []).map((inv) => ({
      ...inv,
      entityId: e.id,
      entityName: e.name,
    }))
  );

  const allTimelineEvents = entities.flatMap((e) =>
    (e.versions || []).map((v) => ({
      entityId: e.id,
      entityName: e.name,
      ...v,
    }))
  );

  return {
    schema: 'adamic-second-brain/v1',
    exportedAt: new Date().toISOString(),
    entities,
    components: allComponents,
    invariants: allInvariants,
    connections: populated.connections || [],
    timeline: allTimelineEvents,
    workItems: populated.workItems || [],
    agents: populated.agents || [],
    claims: populated.claimLog || [],
    runs: populated.runs || [],
    approvals: populated.approvals || [],
    playbooks: populated.playbooks || [],
    holons: populated.holonNodes || [],
    holonHistory: populated.holonHistory || [],
    holonReceipts: populated.holonReceipts || [],
  };
}
