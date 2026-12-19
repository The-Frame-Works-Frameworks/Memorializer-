import type {
  Archive,
  CrossAppAgentDispatchRecord,
  CrossAppSurface,
  ThinkingAgent,
  UnifiedConversationRecord,
} from '../types';
import { getAndroidBridge, isRunningInsideSelfContainedApk } from './apkBundleService';

export interface CrossAppTargetPreset {
  id: string;
  label: string;
  surface: CrossAppSurface;
  packageNameOrHost: string;
  defaultUriTemplate: string;
  description: string;
}

export const CROSS_APP_TARGET_PRESETS: CrossAppTargetPreset[] = [
  {
    id: 'android-termux-vdisplay',
    label: 'Android VirtualDisplay #1 (Off-Screen)',
    surface: 'android_virtual_display',
    packageNameOrHost: 'com.termux',
    defaultUriTemplate: 'https://aistudio.google.com',
    description: 'Runs any Android app or web URL in isolated VirtualDisplay #1 via Termux so your active screen is undisturbed.',
  },
  {
    id: 'android-intent-whatsapp',
    label: 'WhatsApp (Android Intent Deep Link)',
    surface: 'android_intent',
    packageNameOrHost: 'com.whatsapp',
    defaultUriTemplate: 'https://wa.me/?text={TEXT}',
    description: 'Opens WhatsApp directly via Android Intent / Deep Link pre-populated with agent prompt or normalized summary.',
  },
  {
    id: 'android-intent-gmail',
    label: 'Gmail / Email App (Android Intent)',
    surface: 'android_intent',
    packageNameOrHost: 'com.google.android.gm',
    defaultUriTemplate: 'mailto:?subject={TITLE}&body={TEXT}',
    description: 'Composes an email draft in the user’s native Android or desktop email client with agent context.',
  },
  {
    id: 'android-intent-docs',
    label: 'Google Docs / Drive (Android & Web)',
    surface: 'external_app_deeplink',
    packageNameOrHost: 'com.google.android.apps.docs',
    defaultUriTemplate: 'https://docs.google.com/document/u/0/',
    description: 'Opens Google Docs / Drive to receive structured normalized deliverables.',
  },
  {
    id: 'android-intent-slack',
    label: 'Slack / Team Chat',
    surface: 'external_app_deeplink',
    packageNameOrHost: 'com.Slack',
    defaultUriTemplate: 'slack://open',
    description: 'Hands off agent findings directly to Slack app via deep link + clipboard context.',
  },
  {
    id: 'android-intent-notion',
    label: 'Notion App',
    surface: 'external_app_deeplink',
    packageNameOrHost: 'notion.id',
    defaultUriTemplate: 'https://www.notion.so',
    description: 'Dispatches normalized schemas or summaries to Notion app / workspace tab.',
  },
  {
    id: 'termux-shell-action',
    label: 'Termux:API Device Command',
    surface: 'android_termux',
    packageNameOrHost: 'com.termux.api',
    defaultUriTemplate: 'termux-notification',
    description: 'Executes Android OS-level Termux:API actions (notifications, clipboard set, TTS, am start).',
  },
  {
    id: 'ext-tab-chatgpt',
    label: 'ChatGPT App / Web Tab (Extension)',
    surface: 'browser_extension_tab',
    packageNameOrHost: 'chatgpt.com',
    defaultUriTemplate: 'https://chatgpt.com',
    description: 'Queues autonomous continuation prompt into the Chromium Extension for ChatGPT.',
  },
  {
    id: 'ext-tab-gemini',
    label: 'Gemini App / Web Tab (Extension)',
    surface: 'browser_extension_tab',
    packageNameOrHost: 'gemini.google.com',
    defaultUriTemplate: 'https://gemini.google.com',
    description: 'Queues autonomous continuation prompt into the Chromium Extension for Gemini.',
  },
  {
    id: 'ext-tab-aistudio',
    label: 'Google AI Studio Tab (Extension)',
    surface: 'browser_extension_tab',
    packageNameOrHost: 'aistudio.google.com',
    defaultUriTemplate: 'https://aistudio.google.com',
    description: 'Queues autonomous prompt or code handoff into Google AI Studio.',
  },
];

export interface DispatchAgentTaskParams {
  archive: Archive;
  agent: Pick<ThinkingAgent, 'id' | 'name' | 'role'>;
  targetApp: string;
  surface: CrossAppSurface;
  packageNameOrHost?: string;
  actionType?: CrossAppAgentDispatchRecord['actionType'];
  instructionPrompt: string;
  targetUriOrUrl?: string;
  normalizedContextRecords?: UnifiedConversationRecord[];
  autoOpenUri?: boolean;
}

export interface DispatchAgentTaskResult {
  dispatch: CrossAppAgentDispatchRecord;
  archive: Archive;
  serverNotice: string;
}

function buildContextSummarySnippet(records: UnifiedConversationRecord[]): string {
  if (!records || records.length === 0) return '';
  return records
    .slice(0, 3)
    .map((r) => {
      const topTurns = r.turns
        .slice(-2)
        .map((t) => `${t.role.toUpperCase()}: ${t.content.slice(0, 220)}`)
        .join(' | ');
      return `[${r.provider.toUpperCase()} · ${r.title}] ${topTurns}`;
    })
    .join('\n');
}

function buildDeepLinkUri(
  targetApp: string,
  surface: CrossAppSurface,
  packageNameOrHost: string,
  payloadText: string,
  title: string,
  targetUriOrUrl?: string
): string {
  const encodedText = encodeURIComponent(payloadText.slice(0, 1800));
  const encodedTitle = encodeURIComponent(title.slice(0, 160));

  if (targetUriOrUrl && targetUriOrUrl.trim() && targetUriOrUrl !== 'https://') {
    const raw = targetUriOrUrl.trim();
    if (raw.includes('{TEXT}') || raw.includes('{TITLE}')) {
      return raw.replace(/\{TEXT\}/g, encodedText).replace(/\{TITLE\}/g, encodedTitle);
    }
    return raw;
  }

  if (surface === 'android_intent') {
    if (packageNameOrHost.includes('whatsapp')) {
      return `https://wa.me/?text=${encodedText}`;
    }
    if (packageNameOrHost.includes('gm') || /mail/i.test(targetApp)) {
      return `mailto:?subject=${encodedTitle}&body=${encodedText}`;
    }
    // Generic Android Intent URI fallback
    return `intent:#Intent;package=${encodeURIComponent(packageNameOrHost)};S.android.intent.extra.TEXT=${encodedText};end`;
  }

  if (packageNameOrHost.includes('.')) {
    return packageNameOrHost.startsWith('http')
      ? packageNameOrHost
      : `https://${packageNameOrHost}`;
  }
  return `https://aistudio.google.com`;
}

/**
 * Core callable agent function enabling A.D.A.M. agents to execute workflows
 * on Android (APK bridge, VirtualDisplay #1, Termux:API, Android Intent URIs)
 * and inside Other Apps (WhatsApp, Gmail, Docs, Slack, Notion, ChatGPT, Gemini, AI Studio).
 */
export async function dispatchAgentTaskToAndroidAndApps(
  params: DispatchAgentTaskParams
): Promise<DispatchAgentTaskResult> {
  const {
    archive,
    agent,
    targetApp,
    surface,
    packageNameOrHost = '',
    actionType = 'automate_task',
    instructionPrompt,
    targetUriOrUrl,
    normalizedContextRecords = [],
    autoOpenUri = false,
  } = params;

  const now = new Date().toISOString();
  const contextDigest = buildContextSummarySnippet(normalizedContextRecords);
  const fullPayload = contextDigest
    ? `${instructionPrompt.trim()}\n\n--- NORMALIZED CONTEXT (${normalizedContextRecords.length} thread(s)) ---\n${contextDigest}`
    : instructionPrompt.trim();

  const intentUri = buildDeepLinkUri(
    targetApp,
    surface,
    packageNameOrHost,
    fullPayload,
    `${agent.name} -> ${targetApp}`,
    targetUriOrUrl
  );

  // Copy payload cleanly to clipboard when helpful so any target app can immediately paste
  if (typeof navigator !== 'undefined' && navigator.clipboard && fullPayload) {
    navigator.clipboard.writeText(fullPayload).catch(() => {});
  }

  // Trigger APK native bridge if running inside self-contained Android APK
  const apkBridge = getAndroidBridge();
  const runningApk = isRunningInsideSelfContainedApk();
  if (runningApk && apkBridge && surface === 'android_apk_bridge') {
    try {
      apkBridge.setWakeLockEnabled?.(true);
    } catch {}
  }

  // Call backend universal cross-app & Android dispatcher
  let serverResponse: {
    ok?: boolean;
    status?: CrossAppAgentDispatchRecord['status'];
    receiptSummary?: string;
    shellCommand?: string;
    dispatchId?: string;
  } = {};

  try {
    const resp = await fetch('/api/agents/android-dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: agent.id,
        agentName: agent.name,
        targetApp,
        packageNameOrHost,
        surface,
        actionType,
        instructionPrompt: fullPayload,
        intentUri,
        normalizedContextIds: normalizedContextRecords.map((r) => r.id),
      }),
    });
    if (resp.ok) {
      serverResponse = await resp.json();
    } else {
      const errBody = await resp.json().catch(() => ({}));
      serverResponse = {
        ok: false,
        status: 'FAILED',
        receiptSummary: errBody.error || `Server returned HTTP ${resp.status}`,
      };
    }
  } catch (err: any) {
    serverResponse = {
      ok: false,
      status: 'DISPATCHED',
      receiptSummary: `Dispatched locally via Intent/Clipboard (${err?.message || 'offline bridge ready'}).`,
    };
  }

  // Optional direct Intent / Deep-Link launch in browser/Android WebView
  if (
    autoOpenUri &&
    typeof window !== 'undefined' &&
    (surface === 'android_intent' || surface === 'external_app_deeplink') &&
    intentUri
  ) {
    try {
      window.open(intentUri, '_blank', 'noopener,noreferrer');
    } catch {}
  }

  const dispatch: CrossAppAgentDispatchRecord = {
    id: serverResponse.dispatchId || `xapp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    agentId: agent.id,
    agentName: agent.name,
    targetApp,
    packageNameOrHost: packageNameOrHost || undefined,
    surface,
    actionType,
    instructionPrompt: instructionPrompt.trim(),
    normalizedContextIds: normalizedContextRecords.map((r) => r.id),
    intentUri,
    shellCommand: serverResponse.shellCommand,
    status: serverResponse.status || 'DISPATCHED',
    receiptSummary:
      serverResponse.receiptSummary ||
      `Agent ${agent.name} dispatched action to ${targetApp} via ${surface}.`,
    createdAt: now,
    completedAt: serverResponse.status === 'COMPLETED' ? now : undefined,
  };

  const nextDispatches = [dispatch, ...(archive.crossAppAgentDispatches || [])].slice(0, 60);

  return {
    dispatch,
    archive: {
      ...archive,
      crossAppAgentDispatches: nextDispatches,
    },
    serverNotice: dispatch.receiptSummary,
  };
}
