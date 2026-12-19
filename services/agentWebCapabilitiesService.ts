import type {
  Archive,
  BrainEntity,
  ConnectorSourceItem,
  ExtensionPlatformId,
  ExtensionPromptTask,
  ExtensionReplyExtractedPayload,
  ExtensionSiteAdapter,
  PagerChallengeEvent,
  PagerRiskCategory,
  PhoneDaemonAutoSignRules,
  PhoneDaemonPairing,
  ScoutGuideDossier,
  ThinkingAgent,
  VaultAccessTier,
  VaultSealedEnvelope,
  VaultSecret,
  VaultVerificationLog,
  WorkItem,
} from '../types';
import { ingestConnectorItemsIntoArchive } from './connectorService';
import { ensureHopfManifoldSynchronized } from './hopfManifoldService';

export const DEFAULT_EXTENSION_ADAPTERS: ExtensionSiteAdapter[] = [
  {
    id: 'ext-ai-studio',
    platformId: 'ai-studio',
    label: 'Google AI Studio',
    hostPatterns: ['aistudio.google.com'],
    transcriptSelector: 'ms-chat-turn, [data-turn-role], .chat-turn-container',
    inputSelector: 'textarea[aria-label*="Type"], textarea, [contenteditable="true"]',
    submitSelector: 'button[aria-label*="Run"], button[type="submit"]',
    enabled: true,
  },
  {
    id: 'ext-chatgpt',
    platformId: 'chatgpt',
    label: 'ChatGPT Web',
    hostPatterns: ['chatgpt.com', 'chat.openai.com'],
    transcriptSelector: '[data-message-author-role], article',
    inputSelector: '#prompt-textarea, textarea[data-id], [contenteditable="true"]',
    submitSelector: 'button[data-testid="send-button"], button[aria-label*="Send"]',
    enabled: true,
  },
  {
    id: 'ext-claude',
    platformId: 'claude',
    label: 'Claude',
    hostPatterns: ['claude.ai'],
    transcriptSelector: '[data-testid="user-message"], .font-claude-response, [data-is-streaming]',
    inputSelector: 'div[contenteditable="true"].ProseMirror, [contenteditable="true"]',
    submitSelector: 'button[aria-label*="Send"], button[type="submit"]',
    enabled: true,
  },
  {
    id: 'ext-gemini-web',
    platformId: 'gemini-web',
    label: 'Gemini Web',
    hostPatterns: ['gemini.google.com'],
    transcriptSelector: 'user-query, model-response, .conversation-container',
    inputSelector: 'rich-textarea [contenteditable="true"], [contenteditable="true"], textarea',
    submitSelector: 'button[aria-label*="Send"], button.send-button',
    enabled: true,
  },
  {
    id: 'ext-grok',
    platformId: 'grok',
    label: 'Grok',
    hostPatterns: ['grok.com', 'x.com/i/grok'],
    transcriptSelector: '[data-testid="message"], .message-bubble, main article',
    inputSelector: 'textarea, [contenteditable="true"]',
    submitSelector: 'button[aria-label*="Send"], button[type="submit"]',
    enabled: true,
  },
  {
    id: 'ext-kimi',
    platformId: 'kimi',
    label: 'Kimi Chat',
    hostPatterns: ['kimi.moonshot.cn', 'kimi.com'],
    transcriptSelector: '.chat-content-item, [class*="message"]',
    inputSelector: 'div[contenteditable="true"], textarea',
    submitSelector: 'button[class*="send"], button[type="submit"]',
    enabled: true,
  },
  {
    id: 'ext-n8n',
    platformId: 'n8n',
    label: 'n8n Workflow / Chat',
    hostPatterns: ['app.n8n.cloud', 'localhost:5678'],
    transcriptSelector: '.chat-messages-list, .n8n-node-panel, main',
    inputSelector: 'textarea, [contenteditable="true"]',
    submitSelector: 'button[type="submit"], button[aria-label*="Execute"]',
    enabled: true,
  },
  {
    id: 'ext-jarvis',
    platformId: 'jarvis',
    label: 'Jarvis Workspace',
    hostPatterns: ['jarvis.ai', 'app.jarvis.io', 'localhost'],
    transcriptSelector: '.thread-container, [data-role="message"], main',
    inputSelector: 'textarea, [contenteditable="true"]',
    submitSelector: 'button[type="submit"], button[aria-label*="Send"]',
    enabled: true,
  },
  {
    id: 'ext-manus',
    platformId: 'manus',
    label: 'Manus Agent',
    hostPatterns: ['manus.im', 'manus.ai'],
    transcriptSelector: '.task-timeline, [class*="message-list"], main',
    inputSelector: 'textarea, [contenteditable="true"]',
    submitSelector: 'button[type="submit"], button[aria-label*="Send"]',
    enabled: true,
  },
];

export function getExtensionAdapters(archive?: Archive): ExtensionSiteAdapter[] {
  const saved = archive?.extensionAdapters;
  if (saved && saved.length > 0) return saved;
  return DEFAULT_EXTENSION_ADAPTERS;
}

export const VAULT_TIER_META: Record<
  VaultAccessTier,
  { code: string; label: string; summary: string }
> = {
  T0_OPEN_READ: {
    code: 'T0',
    label: 'Open Read-Only',
    summary: 'All agents within charter can resolve immediately without pager escalation.',
  },
  T1_SCOPED_PROXY: {
    code: 'T1',
    label: 'Scoped Tool Proxy',
    summary: 'Allowed agents resolve server-side for explicitly allowlisted domains & methods.',
  },
  T2_PAGER_ESCALATE: {
    code: 'T2',
    label: 'Pager / Phone Verification',
    summary: 'Requires paired Phone Daemon HMAC signature or explicit user Pager approval.',
  },
  T3_HUMAN_LOCK: {
    code: 'T3',
    label: 'Explicit Lock (Exception Only)',
    summary: 'Blocked from autonomous use unless an active agent Exception rule overrides it.',
  },
};

export async function sealVaultSecretClient(value: string): Promise<{
  sealedEnvelope: VaultSealedEnvelope;
  secretPreview: string;
}> {
  const resp = await fetch('/api/vault/seal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Vault seal failed (${resp.status})`);
  }
  return {
    sealedEnvelope: data.sealedEnvelope,
    secretPreview: data.secretPreview,
  };
}

export async function verifyAgentVaultAccess(params: {
  agent: Pick<ThinkingAgent, 'id' | 'name' | 'role'>;
  secret: VaultSecret;
  targetUrl: string;
  method: string;
  actionSummary?: string;
  holonId?: string;
  holonAllowedTools?: string[];
  maxTokensPerTask?: number;
}): Promise<{
  decision: 'ALLOW' | 'ESCALATE_PAGER' | 'DENY';
  tierEvaluated: VaultAccessTier;
  exceptionAppliedId?: string;
  riskCategory?: PagerRiskCategory;
  requiresHumanLock?: boolean;
  reason: string;
  targetDomain: string;
}> {
  const resp = await fetch('/api/vault/verify-agent-access', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Vault verification error (${resp.status})`);
  }
  return data;
}

export async function executeVaultProxiedFetch(params: {
  agent: Pick<ThinkingAgent, 'id' | 'name' | 'role'>;
  secret: VaultSecret;
  targetUrl: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  pagerChallengeId?: string;
  holonId?: string;
  holonAllowedTools?: string[];
  actionSummary?: string;
}): Promise<{
  ok: boolean;
  status: number;
  responsePreview: string;
  hourlyCount?: number;
  verification: VaultVerificationLog;
}> {
  const resp = await fetch('/api/agent/vault-fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Vault proxy error (${resp.status})`);
  }
  return data;
}

export async function registerPhoneDaemonPairing(
  pairing: PhoneDaemonPairing
): Promise<{ ok: boolean; pairing: PhoneDaemonPairing }> {
  const resp = await fetch('/api/pager/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pairing),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Phone pairing failed (${resp.status})`);
  }
  return data;
}

export async function notifyPagerChallenge(params: {
  originAgentId: string;
  originAgentName: string;
  toolName: string;
  secretKey?: string;
  targetDomain?: string;
  method?: string;
  requiresHumanLock?: boolean;
  actionSummary: string;
  details: string;
  severity?: 'NORMAL' | 'ELEVATED' | 'CRITICAL';
  webhookUrl?: string;
}): Promise<PagerChallengeEvent> {
  const resp = await fetch('/api/pager/notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Pager notification failed (${resp.status})`);
  }
  return data.challenge as PagerChallengeEvent;
}

export async function verifyPagerChallengeManual(params: {
  challengeId: string;
  decision: 'APPROVE' | 'REJECT';
}): Promise<PagerChallengeEvent> {
  const resp = await fetch('/api/pager/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId: params.challengeId,
      decision: params.decision,
      manualOverride: true,
    }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Pager verification failed (${resp.status})`);
  }
  return data.challenge as PagerChallengeEvent;
}

export async function analyzeThreadGapAndProbe(params: {
  platformId: ExtensionPlatformId;
  threadTitle: string;
  transcript: string;
  goalContext?: string;
}): Promise<{
  diagnosedGap: string;
  missedProducts: string[];
  blockedOperator: string;
  llmGatingNote: string;
  continuationPrompt: string;
  tokensUsed?: number;
}> {
  const resp = await fetch('/api/extension/probe-gap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Gap analysis failed (${resp.status})`);
  }
  return data;
}

export async function queueExtensionPromptTask(
  task: Omit<ExtensionPromptTask, 'id' | 'createdAt' | 'updatedAt' | 'status'> & {
    status?: ExtensionPromptTask['status'];
  }
): Promise<ExtensionPromptTask> {
  const resp = await fetch('/api/extension/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(task),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Failed to queue extension task (${resp.status})`);
  }
  return data.task as ExtensionPromptTask;
}

export async function submitExtensionTaskReply(params: {
  taskId: string;
  replyTranscript: string;
  autoLoopEnabled?: boolean;
  currentTurn?: number;
  maxTurns?: number;
}): Promise<{
  task: ExtensionPromptTask;
  extractedPayload: ExtensionReplyExtractedPayload | null;
  nextTask: ExtensionPromptTask | null;
}> {
  const resp = await fetch('/api/extension/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Failed to record extension reply (${resp.status})`);
  }
  return {
    task: data.task as ExtensionPromptTask,
    extractedPayload: (data.extractedPayload || null) as ExtensionReplyExtractedPayload | null,
    nextTask: (data.nextTask || null) as ExtensionPromptTask | null,
  };
}

/**
 * Merges a captured & AI-extracted external LLM thread reply directly into
 * Brain Entities, Work Queue items, Source Documents, Hopf Index, and Extension Tasks.
 */
export function mergeExtractedReplyIntoArchive(
  archive: Archive,
  payload: {
    task: ExtensionPromptTask;
    extractedPayload?: ExtensionReplyExtractedPayload | null;
    nextTask?: ExtensionPromptTask | null;
  }
): {
  archive: Archive;
  entitiesCreated: number;
  entitiesUpdated: number;
  workItemsCreated: number;
} {
  const { task, nextTask } = payload;
  const extracted = payload.extractedPayload || task.extractedPayload || null;
  const replyText = (task.replyTranscript || '').trim();
  if (!replyText && !extracted) {
    return { archive, entitiesCreated: 0, entitiesUpdated: 0, workItemsCreated: 0 };
  }

  // Avoid duplicate ingestion if this exact task was already synced
  const alreadySynced = (archive.extensionTasks || []).some(
    (t) => t.id === task.id && t.status === 'SYNCED'
  );
  if (alreadySynced && !nextTask) {
    return { archive, entitiesCreated: 0, entitiesUpdated: 0, workItemsCreated: 0 };
  }

  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const docSourceName = `[${task.platformId.toUpperCase()}] ${task.threadTitle} (Turn ${task.currentTurn || 1})`;

  // 1. Record raw provenance via connector pipeline
  const { archive: connectorSynced } = ingestConnectorItemsIntoArchive(archive, [
    {
      id: `ext-sync-${task.id}`,
      platform: 'obsidian',
      externalId: task.id,
      title: `${task.threadTitle} [T${task.currentTurn || 1}]`,
      timestamp: nowIso,
      content: `Platform: ${task.platformId}\nDiagnosed Gap: ${task.diagnosedGap || 'N/A'}\nBlocked Operator: ${task.blockedOperator || 'N/A'}\n\nInjected Probe:\n${task.continuationPrompt}\n\nExternal LLM Reply:\n${replyText}`,
      links: [],
      tags: ['extension-dialogue', task.platformId],
      ingestedAt: nowIso,
    },
  ]);

  // 2. Upsert structured Brain Entities from extractedPayload
  let entitiesCreated = 0;
  let entitiesUpdated = 0;
  const entitiesList: BrainEntity[] = [...(connectorSynced.entities || [])];
  const entityIndexByName = new Map<string, number>();
  entitiesList.forEach((e, idx) => entityIndexByName.set(e.name.trim().toLowerCase(), idx));

  const validTypes = new Set<BrainEntity['type']>([
    'Framework', 'Product', 'Build', 'Plan', 'Goal',
    'Theory', 'Tool', 'Insight', 'Business Idea', 'Organism',
  ]);
  const mapEntityType = (raw: string): BrainEntity['type'] => {
    const found = Array.from(validTypes).find((t) => t.toLowerCase() === (raw || '').trim().toLowerCase());
    return found || 'Framework';
  };

  let primaryEntityId = entitiesList[0]?.id || '';
  let primaryEntityName = task.threadTitle;

  (extracted?.entities || []).forEach((item, idx) => {
    const cleanName = (item.name || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    const existingIdx = entityIndexByName.get(key);

    if (existingIdx !== undefined) {
      const prev = entitiesList[existingIdx];
      const existingCompNames = new Set((prev.components || []).map((c) => c.name.toLowerCase()));
      const extraComps = (item.components || [])
        .filter((c) => c && !existingCompNames.has(c.toLowerCase()))
        .map((c, ci) => ({
          id: `comp-${prev.id}-ext-${Date.now()}-${ci}`,
          name: c,
          description: `Synthesized from ${task.platformId} thread "${task.threadTitle}"`,
          status: 'in progress' as const,
          firstSeen: today,
        }));

      const existingInvNames = new Set((prev.invariants || []).map((i) => i.name.toLowerCase()));
      const extraInvs = (item.invariants || [])
        .filter((inv) => inv && !existingInvNames.has(inv.toLowerCase()))
        .map((inv, ii) => ({
          id: `inv-${prev.id}-ext-${Date.now()}-${ii}`,
          name: inv.slice(0, 64),
          rule: inv,
          kind: 'principle' as const,
        }));

      entitiesList[existingIdx] = {
        ...prev,
        summary: item.summary ? `${prev.summary}\n\n[${task.platformId} T${task.currentTurn || 1}] ${item.summary}` : prev.summary,
        lastSeen: today,
        sourceFiles: Array.from(new Set([...(prev.sourceFiles || []), docSourceName])),
        components: [...(prev.components || []), ...extraComps],
        invariants: [...(prev.invariants || []), ...extraInvs],
        versions: [
          ...(prev.versions || []),
          {
            version: `v1.${(prev.versions?.length || 0) + 1}`,
            date: today,
            summary: `Auto-ingested ${task.platformId} Turn ${task.currentTurn || 1}`,
            changes: extraComps.map((c) => c.name).slice(0, 4),
            sourceFile: docSourceName,
          },
        ],
      };
      entitiesUpdated += 1;
      if (idx === 0) {
        primaryEntityId = prev.id;
        primaryEntityName = prev.name;
      }
    } else {
      const newId = `entity-ext-${Date.now().toString(36)}-${idx}`;
      const created: BrainEntity = {
        id: newId,
        name: cleanName,
        type: mapEntityType(item.type),
        summary: item.summary || replyText.slice(0, 280),
        status: 'in progress',
        firstSeen: today,
        lastSeen: today,
        sourceFiles: [docSourceName],
        sourceSnippetIds: [],
        components: (item.components || []).map((c, ci) => ({
          id: `comp-${newId}-${ci}`,
          name: c,
          description: `Extracted from ${task.platformId} continuation dialogue`,
          status: 'in progress',
          firstSeen: today,
        })),
        invariants: (item.invariants || []).map((inv, ii) => ({
          id: `inv-${newId}-${ii}`,
          name: inv.slice(0, 64),
          rule: inv,
          kind: 'principle',
        })),
        versions: [
          {
            version: 'v1.0',
            date: today,
            summary: `Captured from ${task.platformId} extension thread "${task.threadTitle}"`,
            changes: (item.components || []).slice(0, 4),
            sourceFile: docSourceName,
          },
        ],
      };
      entitiesList.unshift(created);
      entityIndexByName.set(key, 0);
      entitiesCreated += 1;
      if (idx === 0) {
        primaryEntityId = created.id;
        primaryEntityName = created.name;
      }
    }
  });

  // 3. Deduplicate & prepend extracted Work Queue items
  const existingWorkTitles = new Set(
    (connectorSynced.workItems || []).map((w) => w.title.trim().toLowerCase())
  );
  const incomingWorkItems: WorkItem[] = [];
  const rawWorkList =
    extracted?.workItems && extracted.workItems.length > 0
      ? extracted.workItems
      : [
          {
            title: `Synthesize ${task.platformId} Probe: ${task.threadTitle.slice(0, 48)}`,
            nextAction: `Integrate captured reply & ${task.blockedOperator || 'gap findings'} into architecture.`,
            priority: 86,
          },
        ];

  rawWorkList.forEach((w, idx) => {
    const cleanTitle = (w.title || '').trim();
    if (!cleanTitle || existingWorkTitles.has(cleanTitle.toLowerCase())) return;
    existingWorkTitles.add(cleanTitle.toLowerCase());
    const clampedPriority = Math.min(100, Math.max(20, Number(w.priority) || 82));
    incomingWorkItems.push({
      id: `work-ext-${Date.now().toString(36)}-${idx}`,
      title: cleanTitle,
      entityId: primaryEntityId,
      entityName: primaryEntityName,
      nextAction: w.nextAction || `Execute synthesis task from ${task.platformId}.`,
      completionPct: 20,
      marketFit: 0.85,
      readiness: 0.8,
      effort: 3,
      leverage: 0.9,
      recency: 100,
      moneyScore: Math.round(clampedPriority * 0.95),
      priority: clampedPriority,
      suggestedAgent: archive.agents?.[0]?.name || 'Orchestrator',
      blocked: false,
      status: 'Ready',
      taskState: 'PENDING',
      updatedAt: nowIso,
    });
  });

  // 4. Update extensionTasks (mark synced + append auto-looped nextTask if any)
  const syncedTask: ExtensionPromptTask = {
    ...task,
    status: 'SYNCED',
    ingestedSummary: {
      entitiesCreated,
      entitiesUpdated,
      workItemsCreated: incomingWorkItems.length,
    },
    updatedAt: nowIso,
  };
  let nextTasks = (connectorSynced.extensionTasks || []).filter((t) => t.id !== syncedTask.id);
  nextTasks = [syncedTask, ...nextTasks];
  if (nextTask) {
    nextTasks = [nextTask, ...nextTasks.filter((t) => t.id !== nextTask.id)];
  }

  const withEntities = ensureHopfManifoldSynchronized({
    ...connectorSynced,
    entities: entitiesList,
    workItems: [...incomingWorkItems, ...(connectorSynced.workItems || [])],
    extensionTasks: nextTasks.slice(0, 40),
  });

  return {
    archive: withEntities,
    entitiesCreated,
    entitiesUpdated,
    workItemsCreated: incomingWorkItems.length,
  };
}

export async function runScoutWalkthrough(params: {
  targetGoal: string;
  targetProduct?: string;
  targetUrls?: string[];
  walkthroughNotes?: string;
  includeReddit?: boolean;
  linkedEntityId?: string;
  linkedWorkItemId?: string;
  linkedComponentName?: string;
}): Promise<ScoutGuideDossier> {
  const resp = await fetch('/api/agents/scout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Scout Agent failed (${resp.status})`);
  }
  return data.dossier as ScoutGuideDossier;
}

export async function downloadChromiumExtensionBundle(params: {
  appUrl: string;
  adapters: ExtensionSiteAdapter[];
  pairingToken?: string;
}): Promise<Blob> {
  const resp = await fetch('/api/extension/bundle.zip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || `Failed to package extension (${resp.status})`);
  }
  return resp.blob();
}

/**
 * Generates an autonomous Termux / Android Python Phone Verification Daemon.
 * Subscribes to /api/pager/events SSE, evaluates local policy rules, and posts
 * HMAC-SHA256 signed verification back to /api/pager/verify to close autonomous loops
 * without human intervention while cryptographically proving phone origin.
 */
export function generatePhoneDaemonScript(params: {
  appUrl: string;
  deviceId: string;
  deviceName: string;
  deviceSecret: string;
  autoSignRules: PhoneDaemonAutoSignRules;
}): string {
  const cleanUrl = (params.appUrl || 'http://localhost:3000').replace(/\/+$/, '');
  const allowedToolsPy = JSON.stringify(params.autoSignRules.allowedTools || []);
  // T3 Red-Line Policy: phone daemon never exceeds T2 autonomous signing
  const maxTierRank = params.autoSignRules.maxTier === 'T1' ? 1 : 2;

  return `#!/usr/bin/env python3
"""
A.D.A.M. Autonomous Phone Verification Daemon (adam_phone_daemon.py)
Device: ${params.deviceName} (${params.deviceId})
Runs inside Termux / Python 3 on your phone to close autonomous T2 verification loops
with cryptographic HMAC-SHA256 signatures while enforcing T3 Red-Line Human Lock for:
  - Financial spend / billing / payments (FINANCIAL_T3)
  - Destructive DELETE / purge operations (DESTRUCTIVE_T3)
  - Critical non-reversible architecture mutations (ARCHITECTURE_T3)
"""
import hashlib
import hmac
import json
import os
import subprocess
import time
import urllib.request
from datetime import datetime, timezone

APP_URL = "${cleanUrl}"
DEVICE_ID = "${params.deviceId}"
DEVICE_NAME = ${JSON.stringify(params.deviceName)}
DEVICE_SECRET = "${params.deviceSecret}"
AUTO_SIGN_ENABLED = ${params.autoSignRules.enabled ? 'True' : 'False'}
MAX_TIER_RANK = ${maxTierRank}
ALLOWED_TOOLS = set(${allowedToolsPy})

TIER_RANK_MAP = {"NORMAL": 1, "ELEVATED": 2, "CRITICAL": 3}
T3_RISK_CATEGORIES = {"FINANCIAL_T3", "DESTRUCTIVE_T3", "ARCHITECTURE_T3"}

def notify_phone(title: str, content: str, critical: bool = False):
    print(f"[PHONE PAGER{' - T3 LOCK' if critical else ''}] {title}: {content}")
    try:
        cmd = ["termux-notification", "--title", title, "--content", content[:220]]
        if critical:
            cmd.extend(["--priority", "high", "--vibrate", "300,150,300"])
            subprocess.run(["termux-vibrate", "-d", "450"], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.run(cmd, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:
        pass

def sign_challenge(challenge_id: str, nonce: str, decision: str, timestamp: str) -> str:
    msg = f"{challenge_id}:{nonce}:{decision}:{timestamp}".encode("utf-8")
    return hmac.new(DEVICE_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()

def is_t3_critical_gate(challenge: dict) -> bool:
    if challenge.get("requiresHumanLock"):
        return True
    if challenge.get("severity") == "CRITICAL":
        return True
    if challenge.get("riskCategory") in T3_RISK_CATEGORIES:
        return True
    return False

def evaluate_policy(challenge: dict) -> str:
    if is_t3_critical_gate(challenge):
        return "DECLINED_AUTOSIGN"
    if not AUTO_SIGN_ENABLED:
        return "HOLD"
    sev_rank = TIER_RANK_MAP.get(challenge.get("severity", "NORMAL"), 2)
    tool = challenge.get("toolName", "")
    if sev_rank > MAX_TIER_RANK:
        return "HOLD"
    if ALLOWED_TOOLS and "*" not in ALLOWED_TOOLS and tool not in ALLOWED_TOOLS:
        return "HOLD"
    return "APPROVE"

def submit_verification(challenge: dict, decision: str, telemetry_note: str = ""):
    ts = datetime.now(timezone.utc).isoformat()
    cid = challenge["challengeId"]
    nonce = challenge["nonce"]
    sig = sign_challenge(cid, nonce, decision, ts)
    payload = json.dumps({
        "challengeId": cid,
        "deviceId": DEVICE_ID,
        "decision": decision,
        "timestamp": ts,
        "signatureHex": sig,
        "telemetryNote": telemetry_note,
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{APP_URL}/api/pager/verify",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        result = json.loads(resp.read().decode("utf-8"))
        print(f"[SIGNED -> SERVER] {cid} => {decision} (sig={sig[:16]}...) | status={result.get('challenge', {}).get('status')}")

def listen_sse():
    print(f"[A.D.A.M. PHONE DAEMON] Connecting to {APP_URL}/api/pager/events as {DEVICE_NAME} (T3 Red-Line Guard ACTIVE)...")
    while True:
        try:
            req = urllib.request.Request(f"{APP_URL}/api/pager/events", headers={"Accept": "text/event-stream"})
            with urllib.request.urlopen(req, timeout=60) as resp:
                event_name = ""
                for raw_line in resp:
                    line = raw_line.decode("utf-8", errors="ignore").strip()
                    if line.startswith("event:"):
                        event_name = line[6:].strip()
                    elif line.startswith("data:") and event_name == "challenge":
                        data = json.loads(line[5:].strip())
                        verdict = evaluate_policy(data)
                        if verdict == "DECLINED_AUTOSIGN":
                            risk_cat = data.get("riskCategory", "CRITICAL_T3")
                            notify_phone(
                                f"T3 HUMAN LOCK ({risk_cat})",
                                f"Refused auto-sign: {data.get('actionSummary', 'Critical request')}",
                                critical=True,
                            )
                            submit_verification(
                                data,
                                "DECLINED_AUTOSIGN",
                                telemetry_note=f"{DEVICE_NAME} blocked auto-sign under T3 Red-Line ({risk_cat}); explicit UI confirmation required.",
                            )
                        elif verdict == "APPROVE":
                            notify_phone(f"A.D.A.M. {data.get('severity', 'PAGER')}", data.get("actionSummary", "Verification request"))
                            submit_verification(data, "APPROVE")
                        else:
                            notify_phone(f"A.D.A.M. HOLD", data.get("actionSummary", "Manual hold"))
                            print(f"[HOLD FOR MANUAL REVIEW] {data.get('challengeId')} exceeds phone auto-sign policy.")
        except Exception as err:
            print(f"[SSE RECONNECTING IN 4s] {err}")
            time.sleep(4)

if __name__ == "__main__":
    listen_sse()
`;
}

// ============================================================================
// GOOGLE CALENDAR & GOOGLE SHEETS WORKSPACE HELPERS (In-memory OAuth Bearer)
// ============================================================================

export interface WorkspaceCalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  htmlLink?: string;
}

export async function listGoogleCalendarEvents(
  accessToken: string,
  maxResults = 12
): Promise<WorkspaceCalendarEvent[]> {
  const params = new URLSearchParams({
    maxResults: String(Math.min(30, Math.max(1, maxResults))),
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  });
  const resp = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error?.message || `Google Calendar API error (${resp.status})`);
  }
  return (Array.isArray(data.items) ? data.items : []).map((ev: any) => ({
    id: String(ev.id || ''),
    summary: String(ev.summary || '(Untitled Event)'),
    start: ev.start?.dateTime || ev.start?.date || '',
    end: ev.end?.dateTime || ev.end?.date || '',
    location: ev.location || undefined,
    description: ev.description || undefined,
    htmlLink: ev.htmlLink || undefined,
  }));
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  event: {
    summary: string;
    description?: string;
    startIso: string;
    endIso: string;
    location?: string;
  }
): Promise<WorkspaceCalendarEvent> {
  const resp = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: event.summary,
      description: event.description || '',
      location: event.location || undefined,
      start: { dateTime: event.startIso },
      end: { dateTime: event.endIso },
    }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error?.message || `Failed to create Calendar event (${resp.status})`);
  }
  return {
    id: data.id,
    summary: data.summary,
    start: data.start?.dateTime || data.start?.date || '',
    end: data.end?.dateTime || data.end?.date || '',
    htmlLink: data.htmlLink,
  };
}

export function calendarEventsToConnectorItems(
  events: WorkspaceCalendarEvent[]
): ConnectorSourceItem[] {
  const now = new Date().toISOString();
  return events.map((ev) => ({
    id: `gcal-${ev.id}`,
    platform: 'google-calendar',
    externalId: ev.id,
    title: `${ev.summary} (${ev.start.slice(0, 10)})`,
    timestamp: ev.start || now,
    content: `Event: ${ev.summary}\nStart: ${ev.start}\nEnd: ${ev.end}${
      ev.location ? `\nLocation: ${ev.location}` : ''
    }${ev.description ? `\n\n${ev.description}` : ''}`,
    links: ev.htmlLink ? [ev.htmlLink] : [],
    tags: ['google-calendar'],
    ingestedAt: now,
  }));
}

export function extractSpreadsheetId(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetIdOrUrl: string
): Promise<{
  spreadsheetId: string;
  title: string;
  sheets: string[];
}> {
  const id = extractSpreadsheetId(spreadsheetIdOrUrl);
  const resp = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}?fields=spreadsheetId,properties.title,sheets.properties.title`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error?.message || `Sheets metadata error (${resp.status})`);
  }
  return {
    spreadsheetId: data.spreadsheetId || id,
    title: data.properties?.title || id,
    sheets: (data.sheets || []).map((s: any) => s.properties?.title).filter(Boolean),
  };
}

export async function readSpreadsheetRangeAsConnectorItem(
  accessToken: string,
  spreadsheetIdOrUrl: string,
  range: string,
  spreadsheetTitle?: string
): Promise<{ item: ConnectorSourceItem; rows: string[][] }> {
  const id = extractSpreadsheetId(spreadsheetIdOrUrl);
  const resp = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error?.message || `Google Sheets read error (${resp.status})`);
  }
  const rows: string[][] = Array.isArray(data.values) ? data.values : [];
  const markdownTable = rows.map((r) => r.join(' | ')).join('\n');
  const now = new Date().toISOString();
  return {
    rows,
    item: {
      id: `gsheet-${id}-${range.replace(/[^a-zA-Z0-9]/g, '-')}`,
      platform: 'google-sheets',
      externalId: `${id}!${range}`,
      title: `${spreadsheetTitle || id} — ${range}`,
      timestamp: now,
      content: markdownTable || '(Empty range)',
      links: [],
      tags: ['google-sheets'],
      ingestedAt: now,
    },
  };
}

export async function appendSpreadsheetRows(
  accessToken: string,
  spreadsheetIdOrUrl: string,
  range: string,
  values: string[][]
): Promise<{ updatedRange?: string; updatedRows?: number }> {
  const id = extractSpreadsheetId(spreadsheetIdOrUrl);
  const resp = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(
      range
    )}:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
    }
  );
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error?.message || `Google Sheets append error (${resp.status})`);
  }
  return {
    updatedRange: data.updates?.updatedRange,
    updatedRows: data.updates?.updatedRows,
  };
}
