import JSZip from 'jszip';
import type {
  Archive,
  BrainEntity,
  ConnectorPlatformId,
  ConnectorSourceItem,
  ConversationSnippet,
  EntityConnection,
  SourceDocument,
  StreamIngestEvent,
} from '../types';
import {
  computeToroidalResonance,
  ensureHopfManifoldSynchronized,
  getFeatureFlags,
  projectVectorToHopfT2Signature,
  syncAdamTurnState,
} from './hopfManifoldService';

/**
 * Parse raw NDJSON, JSONL, ChatGPT/Claude/Gemini JSON arrays, or raw Markdown/text transcript
 * into normalized StreamIngestEvent drafts ready for POST /api/ingest/stream or archive commit.
 */
export function parseNdjsonOrChatPaste(
  rawText: string,
  platform: StreamIngestEvent['platform'] = 'manual'
): Omit<StreamIngestEvent, 'id' | 'receivedAt'>[] {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return [];

  // 1. Try single JSON array or object
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const rows = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.messages)
        ? parsed.messages
        : Array.isArray(parsed.mapping ? Object.values(parsed.mapping) : null)
        ? Object.values(parsed.mapping)
        : [parsed];

      const out: Omit<StreamIngestEvent, 'id' | 'receivedAt'>[] = [];
      rows.forEach((row: any, idx: number) => {
        const msgObj = row?.message || row;
        const partsText = Array.isArray(msgObj?.content?.parts)
          ? msgObj.content.parts.join('\n')
          : typeof msgObj?.content === 'string'
          ? msgObj.content
          : typeof msgObj?.text === 'string'
          ? msgObj.text
          : '';
        const text = partsText.trim();
        if (text) {
          out.push({
            platform: (row.platform as StreamIngestEvent['platform']) || platform,
            title: String(row.title || msgObj?.author?.role || `${platform.toUpperCase()} Turn #${idx + 1}`),
            content: text,
            author: row.author || msgObj?.author?.role || platform,
          });
        }
      });
      if (out.length > 0) return out;
    } catch {
      // Fall through to NDJSON line parsing
    }
  }

  // 2. Try NDJSON (line-by-line JSON objects)
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length > 1 && lines.every((l) => l.trim().startsWith('{'))) {
    const ndOut: Omit<StreamIngestEvent, 'id' | 'receivedAt'>[] = [];
    lines.forEach((line, idx) => {
      try {
        const obj = JSON.parse(line);
        const content = String(obj.content || obj.text || obj.message || '').trim();
        if (content) {
          ndOut.push({
            platform: (obj.platform as StreamIngestEvent['platform']) || platform,
            title: String(obj.title || `Stream Line #${idx + 1}`),
            content,
            author: obj.author,
          });
        }
      } catch {}
    });
    if (ndOut.length > 0) return ndOut;
  }

  // 3. Plain markdown or chat transcript block
  const firstHeading = trimmed.match(/^#{1,3}\s+(.+)$/m)?.[1] || trimmed.split('\n')[0].slice(0, 72);
  return [
    {
      platform,
      title: firstHeading || `${platform.toUpperCase()} Live Capture`,
      content: trimmed,
      author: platform,
    },
  ];
}

/**
 * Push items to backend live stream ingest bus (POST /api/ingest/stream).
 */
export async function pushStreamIngest(
  items: { platform: StreamIngestEvent['platform']; title: string; content: string; author?: string }[]
): Promise<StreamIngestEvent[]> {
  const resp = await fetch('/api/ingest/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || `Stream ingest error (${resp.status})`);
  }
  const data = await resp.json();
  return Array.isArray(data.events) ? data.events : [];
}

/**
 * Commit incoming stream events directly into Archive sourceDocuments, globalInventory,
 * incremental Hopf-T2 resonance matches, and ADAMSecondBrain turn checkpoints.
 */
export function commitStreamEventsToArchive(
  archive: Archive,
  events: StreamIngestEvent[]
): Archive {
  if (!events || events.length === 0) return archive;
  const flags = getFeatureFlags(archive);
  const existingIndex = archive.hopfIndex || {};
  const entitySigs = (archive.entities || [])
    .map((e) => existingIndex[e.id])
    .filter(Boolean);

  const newDocs: SourceDocument[] = [];
  const newSnippets: ConversationSnippet[] = [];
  const annotatedEvents: StreamIngestEvent[] = [];

  events.forEach((ev) => {
    const docId = `stream-doc-${ev.id}`;
    const alreadyExists = (archive.sourceDocuments || []).some((d) => d.id === docId);
    const sig = projectVectorToHopfT2Signature({
      targetId: ev.id,
      targetKind: 'stream',
      title: ev.title,
      sourcePlatform: ev.platform,
      fallbackText: `${ev.title}\n${ev.content}`,
      headCount: flags.hopfHeadCount,
      attractorGain: flags.emeraldAttractorGain,
    });

    const matches = entitySigs
      .map((es) => ({
        id: es.targetId,
        score: computeToroidalResonance(sig, es).cosineResonance,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    annotatedEvents.push({
      ...ev,
      processedToBrain: true,
      resonatedEntityIds: matches.map((m) => m.id),
      topResonanceScore: matches[0]?.score ?? 0,
    });

    if (!alreadyExists) {
      newDocs.push({
        id: docId,
        name: `[LIVE:${ev.platform.toUpperCase()}] ${ev.title}`,
        content: ev.content,
        ingestedAt: ev.receivedAt,
        origin:
          ev.platform === 'gemini'
            ? 'agent-gemini'
            : ev.platform === 'claude'
            ? 'agent-claude'
            : ev.platform === 'chatgpt'
            ? 'agent-chatgpt'
            : 'paste',
      });
      newSnippets.push({
        id: `snip-${ev.id}`,
        sourceFile: `[LIVE:${ev.platform.toUpperCase()}] ${ev.title}`,
        snippet: ev.content.slice(0, 500),
        category: 'insight',
        timestamp: ev.receivedAt,
      });
    }
  });

  const existingStreamIds = new Set((archive.streamEvents || []).map((s) => s.id));
  const mergedEvents = [
    ...annotatedEvents,
    ...(archive.streamEvents || []).filter((s) => !existingStreamIds.has(s.id) && !annotatedEvents.some((a) => a.id === s.id)),
  ].slice(0, 80);

  const updated = ensureHopfManifoldSynchronized({
    ...archive,
    sourceDocuments: [...newDocs, ...(archive.sourceDocuments || [])],
    globalInventory: [...newSnippets, ...(archive.globalInventory || [])],
    streamEvents: mergedEvents,
  });

  return {
    ...updated,
    adamTurnState: syncAdamTurnState(
      updated,
      'stream',
      `Committed ${events.length} live stream turn(s) across ${Array.from(new Set(events.map((e) => e.platform))).join(', ')}`
    ),
  };
}

/**
 * Generates an honest, runnable Termux / Python companion script modeled after ADAMSecondBrain
 * & HopfT2MemoryCompressor that pushes device telemetry/notes into this web app's /api/ingest/stream.
 */
export function generateTermuxBridgeScript(appUrl: string): string {
  const cleanUrl = (appUrl || 'http://localhost:3000').replace(/\/+$/, '');
  return `#!/usr/bin/env python3
"""
A.D.A.M. Termux Companion Bridge (adam_termux_bridge.py)
Note: The hosted web app runs in a browser sandbox and cannot execute native Termux
sockets or Android Accessibility hooks directly. Run this companion script inside Termux
on your device to stream local turns/files to your A.D.A.M.S BRAIN web workspace.
"""
import json
import sys
import urllib.request
from pathlib import Path
from datetime import datetime, timezone

ENDPOINT = "${cleanUrl}/api/ingest/stream"
STATE_PATH = Path("./adam_state.json")

class ADAMSecondBrain:
    def __init__(self, state_path: Path = STATE_PATH):
        self.state_path = state_path
        self.emerald_attractor = 1.42
        if self.state_path.exists():
            self.state = json.loads(self.state_path.read_text(encoding="utf-8"))
        else:
            self.state = {
                "active_pipeline": "Hopf-T2-Toroidal",
                "node": "Termux-Edge-Node",
                "turns_elapsed": 0,
            }

    def sync_and_push(self, title: str, content: str, platform: str = "termux"):
        self.state["turns_elapsed"] += 1
        self.state["last_synced_at"] = datetime.now(timezone.utc).isoformat()
        self.state_path.write_text(json.dumps(self.state, indent=2), encoding="utf-8")

        payload = json.dumps({
            "platform": platform,
            "title": title,
            "content": content,
            "author": f"{self.state.get('node')} (turn {self.state['turns_elapsed']})"
        }).encode("utf-8")

        req = urllib.request.Request(
            ENDPOINT,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            print("[A.D.A.M.] Streamed:", resp.read().decode("utf-8"))

if __name__ == "__main__":
    title = sys.argv[1] if len(sys.argv) > 1 else "Termux Edge Observation"
    body = sys.stdin.read().strip() if not sys.stdin.isatty() else (
        sys.argv[2] if len(sys.argv) > 2 else "Heartbeat sync anchored to Emerald Attractor 1.42."
    )
    ADAMSecondBrain().sync_and_push(title=title, content=body)
`;
}

// ==========================================
// STAGE 4A: PLATFORM CONNECTOR PARSERS
// ==========================================

const extractWikilinksAndTags = (markdown: string) => {
  const wikilinks = Array.from(markdown.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)).map((m) =>
    m[1].trim()
  );
  const tags = Array.from(markdown.matchAll(/(?:^|\s)#([a-zA-Z0-9/_-]+)/g)).map((m) =>
    m[1].trim()
  );
  // Extract YAML frontmatter tags if present
  const fmMatch = markdown.match(/^---\s*\n([\s\S]*?)\n---/);
  if (fmMatch) {
    const tagLine = fmMatch[1].match(/tags:\s*\[([^\]]+)\]/i);
    if (tagLine) {
      tagLine[1].split(',').forEach((t) => {
        const clean = t.trim().replace(/^['"]|['"]$/g, '');
        if (clean) tags.push(clean);
      });
    }
  }
  return {
    links: Array.from(new Set(wikilinks)),
    tags: Array.from(new Set(tags)),
  };
};

/**
 * Parse Obsidian / Markdown vault FileList (supports .md, .txt, and .zip vaults).
 */
export async function parseMarkdownVaultFiles(files: File[]): Promise<ConnectorSourceItem[]> {
  const items: ConnectorSourceItem[] = [];
  const now = new Date().toISOString();

  for (const file of files) {
    if (file.name.toLowerCase().endsWith('.zip')) {
      const zip = await JSZip.loadAsync(file);
      const entries = Object.values(zip.files).filter(
        (z) => !z.dir && /\.(md|markdown|txt)$/i.test(z.name)
      );
      for (const entry of entries.slice(0, 120)) {
        const content = await entry.async('string');
        const baseName = entry.name.split('/').pop()?.replace(/\.(md|markdown|txt)$/i, '') || entry.name;
        const { links, tags } = extractWikilinksAndTags(content);
        items.push({
          id: `obs-${entry.name.replace(/[^a-zA-Z0-9]/g, '-')}`,
          platform: 'obsidian',
          externalId: entry.name,
          title: baseName,
          timestamp: now,
          content: content.slice(0, 20000),
          links,
          tags,
          ingestedAt: now,
          metadata: { vaultPath: entry.name },
        });
      }
    } else if (/\.(md|markdown|txt)$/i.test(file.name)) {
      const content = await file.text();
      const relPath = (file as any).webkitRelativePath || file.name;
      const baseName = file.name.replace(/\.(md|markdown|txt)$/i, '');
      const { links, tags } = extractWikilinksAndTags(content);
      items.push({
        id: `obs-${relPath.replace(/[^a-zA-Z0-9]/g, '-')}`,
        platform: 'obsidian',
        externalId: relPath,
        title: baseName,
        timestamp: new Date(file.lastModified || Date.now()).toISOString(),
        content: content.slice(0, 20000),
        links,
        tags,
        ingestedAt: now,
        metadata: { vaultPath: relPath },
      });
    }
  }
  return items;
}

/**
 * Parse Notion Markdown / CSV / Zip Workspace Exports.
 */
export async function parseNotionExportFiles(files: File[]): Promise<ConnectorSourceItem[]> {
  const items: ConnectorSourceItem[] = [];
  const now = new Date().toISOString();

  const cleanNotionTitle = (name: string) =>
    name
      .replace(/\s+[0-9a-f]{32}(?=\.|$)/i, '')
      .replace(/\.(md|markdown|csv|txt)$/i, '')
      .split('/')
      .pop() || name;

  const pushEntry = (pathName: string, content: string) => {
    const title = cleanNotionTitle(pathName);
    const mdLinks = Array.from(content.matchAll(/\[([^\]]+)\]\(([^)]+\.md)\)/g)).map((m) =>
      cleanNotionTitle(m[2])
    );
    items.push({
      id: `notion-${pathName.replace(/[^a-zA-Z0-9]/g, '-')}`,
      platform: 'notion',
      externalId: pathName,
      title,
      timestamp: now,
      content: content.slice(0, 20000),
      links: Array.from(new Set(mdLinks)),
      tags: ['notion'],
      ingestedAt: now,
      metadata: { exportPath: pathName },
    });
  };

  for (const file of files) {
    if (file.name.toLowerCase().endsWith('.zip')) {
      const zip = await JSZip.loadAsync(file);
      const entries = Object.values(zip.files).filter(
        (z) => !z.dir && /\.(md|markdown|csv|txt)$/i.test(z.name)
      );
      for (const entry of entries.slice(0, 120)) {
        pushEntry(entry.name, await entry.async('string'));
      }
    } else if (/\.(md|markdown|csv|txt)$/i.test(file.name)) {
      pushEntry(file.name, await file.text());
    }
  }
  return items;
}

/**
 * Parse DiscordChatExporter JSON or Slack channel JSON exports into thread ConnectorSourceItems.
 */
export async function parseDiscordOrSlackJson(
  files: File[],
  platformHint?: 'discord' | 'slack'
): Promise<ConnectorSourceItem[]> {
  const items: ConnectorSourceItem[] = [];
  const now = new Date().toISOString();

  for (const file of files) {
    const raw = await file.text();
    const parsed = JSON.parse(raw);

    // DiscordChatExporter shape: { guild, channel, messages: [...] }
    if (parsed && Array.isArray(parsed.messages)) {
      const channelName = parsed.channel?.name || file.name.replace(/\.json$/i, '');
      const guildName = parsed.guild?.name || 'Discord';
      const msgs = parsed.messages as any[];
      const digest = msgs
        .slice(0, 250)
        .map(
          (m) =>
            `[${String(m.timestamp || '').slice(0, 16)}] ${m.author?.nickname || m.author?.name || 'user'}: ${m.content || ''}`
        )
        .join('\n');
      items.push({
        id: `discord-${file.name.replace(/[^a-zA-Z0-9]/g, '-')}`,
        platform: 'discord',
        externalId: `${guildName}/${channelName}`,
        title: `#${channelName} (${guildName})`,
        author: guildName,
        timestamp: msgs[msgs.length - 1]?.timestamp || now,
        content: digest.slice(0, 22000),
        links: [],
        tags: ['discord', channelName],
        ingestedAt: now,
        metadata: { messageCount: String(msgs.length), guild: guildName },
      });
      continue;
    }

    // Slack export array: [ { type: 'message', user, text, ts, thread_ts } ]
    if (Array.isArray(parsed)) {
      const channelName = file.name.replace(/\.json$/i, '');
      const digest = parsed
        .filter((m) => m && m.text)
        .slice(0, 250)
        .map((m) => `[${m.ts || ''}] ${m.user_profile?.display_name || m.user || 'member'}: ${m.text}`)
        .join('\n');
      items.push({
        id: `${platformHint || 'slack'}-${file.name.replace(/[^a-zA-Z0-9]/g, '-')}`,
        platform: platformHint || 'slack',
        externalId: channelName,
        title: `Slack #${channelName}`,
        timestamp: now,
        content: digest.slice(0, 22000),
        links: [],
        tags: [platformHint || 'slack', channelName],
        ingestedAt: now,
        metadata: { messageCount: String(parsed.length) },
      });
    }
  }
  return items;
}

/**
 * GitHub OAuth & Public/Token repo ingest proxy helpers.
 */
export async function fetchGitHubOAuthUrl(): Promise<{
  configured: boolean;
  url: string | null;
  redirectUri: string;
  note?: string;
}> {
  const resp = await fetch('/api/auth/github/url');
  if (!resp.ok) throw new Error('Unable to query GitHub OAuth status.');
  return resp.json();
}

export async function ingestGitHubRepo(params: {
  repo: string;
  token?: string;
}): Promise<{ ok: boolean; repo: string; items: ConnectorSourceItem[] }> {
  const resp = await fetch('/api/connectors/github/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `GitHub ingestion failed (${resp.status})`);
  }
  return data;
}

/**
 * Normalize & commit staged ConnectorSourceItem[] into Archive:
 * adds SourceDocuments, Knowledge Entities for unmapped hubs, EntityConnection wikilink edges,
 * and increments A.D.A.M. stateful turn counter.
 */
export function ingestConnectorItemsIntoArchive(
  archive: Archive,
  items: ConnectorSourceItem[]
): { archive: Archive; addedDocs: number; addedEdges: number } {
  if (!items || items.length === 0) {
    return { archive, addedDocs: 0, addedEdges: 0 };
  }

  const today = new Date().toISOString().slice(0, 10);
  const existingDocs = archive.sourceDocuments || [];
  const existingDocNames = new Set(existingDocs.map((d) => d.name));
  const existingEntities = archive.entities || [];
  const titleToEntityId = new Map<string, string>();
  existingEntities.forEach((e) => titleToEntityId.set(e.name.trim().toLowerCase(), e.id));

  const newDocs: SourceDocument[] = [];
  const newSnippets: ConversationSnippet[] = [];
  const newEntities: BrainEntity[] = [];

  items.forEach((item) => {
    const docName = `[${item.platform.toUpperCase()}] ${item.title}`;
    if (!existingDocNames.has(docName)) {
      existingDocNames.add(docName);
      newDocs.push({
        id: `conn-doc-${item.id}`,
        name: docName,
        content: item.content,
        ingestedAt: item.ingestedAt,
        origin: item.platform.startsWith('google') ? 'drive' : 'local',
      });
      newSnippets.push({
        id: `conn-snip-${item.id}`,
        sourceFile: docName,
        snippet: item.content.slice(0, 460),
        category: item.platform === 'github' ? 'code' : 'construct',
        timestamp: item.timestamp,
      });
    }

    const lowerTitle = item.title.trim().toLowerCase();
    if (!titleToEntityId.has(lowerTitle)) {
      const entityId = `entity-conn-${item.id}`;
      titleToEntityId.set(lowerTitle, entityId);
      newEntities.push({
        id: entityId,
        name: item.title,
        type:
          item.platform === 'github'
            ? 'Build'
            : item.platform === 'obsidian' || item.platform === 'notion'
            ? 'Framework'
            : 'Insight',
        summary: item.content.replace(/\s+/g, ' ').slice(0, 240),
        status: 'in progress',
        firstSeen: today,
        lastSeen: today,
        sourceFiles: [docName],
        sourceSnippetIds: [],
        components: [],
        invariants: (item.tags || []).slice(0, 3).map((tag, idx) => ({
          id: `inv-${entityId}-${idx}`,
          name: `#${tag}`,
          rule: `Tagged invariant across ${item.platform} source ${item.externalId}`,
          kind: 'principle',
        })),
        versions: [
          {
            version: 'v1.0',
            date: today,
            summary: `Ingested via ${item.platform} connector`,
            changes: item.links.length > 0 ? [`Links: ${item.links.slice(0, 5).join(', ')}`] : [],
            sourceFile: docName,
          },
        ],
      });
    }
  });

  // Resolve [[wikilinks]] / Markdown links into EntityConnection edges
  const existingEdgeKeys = new Set(
    (archive.connections || []).map((c) => `${c.sourceId}->${c.targetId}`)
  );
  const newConnections: EntityConnection[] = [];

  items.forEach((item) => {
    const srcId = titleToEntityId.get(item.title.trim().toLowerCase());
    if (!srcId) return;
    item.links.forEach((targetTitle, idx) => {
      const tgtId = titleToEntityId.get(targetTitle.trim().toLowerCase());
      if (tgtId && tgtId !== srcId && !existingEdgeKeys.has(`${srcId}->${tgtId}`)) {
        existingEdgeKeys.add(`${srcId}->${tgtId}`);
        newConnections.push({
          id: `conn-link-${item.id}-${idx}`,
          sourceId: srcId,
          targetId: tgtId,
          relationType: 'builds on',
          description: `Linked reference [[${targetTitle}]] extracted from ${item.platform} source "${item.title}".`,
        });
      }
    });
  });

  const existingItemIds = new Set(items.map((i) => i.id));
  const mergedConnectorItems = [
    ...items,
    ...(archive.connectorItems || []).filter((old) => !existingItemIds.has(old.id)),
  ].slice(0, 200);

  const nextArchive = ensureHopfManifoldSynchronized({
    ...archive,
    sourceDocuments: [...newDocs, ...existingDocs],
    globalInventory: [...newSnippets, ...(archive.globalInventory || [])],
    entities: [...newEntities, ...existingEntities],
    connections: [...(archive.connections || []), ...newConnections],
    connectorItems: mergedConnectorItems,
  });

  return {
    archive: {
      ...nextArchive,
      adamTurnState: syncAdamTurnState(
        nextArchive,
        'connector',
        `Ingested ${items.length} items (${Array.from(new Set(items.map((i) => i.platform))).join(', ')})`
      ),
    },
    addedDocs: newDocs.length,
    addedEdges: newConnections.length,
  };
}

export const CONNECTOR_PLATFORM_META: {
  id: ConnectorPlatformId;
  label: string;
  category: string;
}[] = [
  { id: 'obsidian', label: 'Obsidian / Markdown', category: 'Local Vaults' },
  { id: 'notion', label: 'Notion Workspace', category: 'Wiki Exports' },
  { id: 'discord', label: 'Discord Archives', category: 'Thread Dumps' },
  { id: 'slack', label: 'Slack Channels', category: 'Workspace JSON' },
  { id: 'github', label: 'GitHub Repos', category: 'Code & Issues' },
  { id: 'google-drive', label: 'Google Drive', category: 'Workspace' },
  { id: 'google-docs', label: 'Google Docs', category: 'Workspace' },
  { id: 'gmail', label: 'Gmail Threads', category: 'Workspace' },
  { id: 'google-calendar', label: 'Google Calendar', category: 'Workspace' },
  { id: 'google-sheets', label: 'Google Sheets', category: 'Workspace' },
];

// ==========================================
// STAGE 4B: GOOGLE DOCS & GMAIL CLIENT SYNC
// ==========================================

export async function listGoogleDocsFiles(
  accessToken: string,
  searchQuery?: string
): Promise<{ id: string; name: string; modifiedTime?: string }[]> {
  const qParts = ["mimeType='application/vnd.google-apps.document'", 'trashed=false'];
  if (searchQuery && searchQuery.trim()) {
    const safe = searchQuery.trim().replace(/'/g, "\\'");
    qParts.push(`name contains '${safe}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime)',
    pageSize: '20',
    orderBy: 'modifiedTime desc',
  });
  const resp = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error?.message || `Failed to list Google Docs (${resp.status})`);
  }
  return Array.isArray(data.files) ? data.files : [];
}

function extractDocsText(docJson: any): string {
  const chunks: string[] = [];
  const walkElements = (elements: any[]) => {
    if (!Array.isArray(elements)) return;
    for (const el of elements) {
      if (el.paragraph?.elements) {
        const line = el.paragraph.elements
          .map((pe: any) => pe.textRun?.content || '')
          .join('');
        if (line) chunks.push(line);
      } else if (el.table?.tableRows) {
        for (const row of el.table.tableRows) {
          const cells = (row.tableCells || []).map((cell: any) => {
            const inner: string[] = [];
            (cell.content || []).forEach((ce: any) => {
              ce.paragraph?.elements?.forEach((pe: any) => {
                if (pe.textRun?.content) inner.push(pe.textRun.content.trim());
              });
            });
            return inner.join(' ');
          });
          chunks.push(cells.join(' | '));
        }
      }
    }
  };
  walkElements(docJson?.body?.content || []);
  return chunks.join('\n').trim();
}

export async function fetchGoogleDocAsConnectorItem(
  accessToken: string,
  documentId: string
): Promise<ConnectorSourceItem> {
  const cleanId = documentId
    .trim()
    .replace(/^https?:\/\/docs\.google\.com\/document\/d\//i, '')
    .split('/')[0];
  const resp = await fetch(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(cleanId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const docJson = await resp.json();
  if (!resp.ok) {
    throw new Error(docJson.error?.message || `Google Docs API error (${resp.status})`);
  }
  const now = new Date().toISOString();
  const content = extractDocsText(docJson) || '(Empty Google Doc)';
  return {
    id: `gdoc-${docJson.documentId || cleanId}`,
    platform: 'google-docs',
    externalId: docJson.documentId || cleanId,
    title: docJson.title || `Google Doc ${cleanId}`,
    timestamp: now,
    content: content.slice(0, 24000),
    links: [],
    tags: ['google-docs'],
    ingestedAt: now,
    metadata: { revisionId: String(docJson.revisionId || '') },
  };
}

function decodeBase64Url(encoded: string): string {
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
}

function extractGmailBody(payload: any): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const text = extractGmailBody(part);
      if (text) return text;
    }
  }
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data).replace(/<[^>]+>/g, ' ');
  }
  return '';
}

export async function fetchGmailMessagesAsConnectorItems(
  accessToken: string,
  query?: string,
  maxResults = 10
): Promise<ConnectorSourceItem[]> {
  const params = new URLSearchParams({
    maxResults: String(Math.min(20, Math.max(1, maxResults))),
  });
  if (query && query.trim()) params.set('q', query.trim());

  const listResp = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const listJson = await listResp.json();
  if (!listResp.ok) {
    throw new Error(listJson.error?.message || `Gmail API error (${listResp.status})`);
  }

  const refs: { id: string }[] = Array.isArray(listJson.messages) ? listJson.messages : [];
  const items: ConnectorSourceItem[] = [];
  const now = new Date().toISOString();

  for (const ref of refs.slice(0, 12)) {
    const msgResp = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!msgResp.ok) continue;
    const msgJson = await msgResp.json();
    const headers: { name: string; value: string }[] = msgJson.payload?.headers || [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

    const subject = getHeader('Subject') || '(No Subject)';
    const from = getHeader('From');
    const date = getHeader('Date') || now;
    const bodyText = extractGmailBody(msgJson.payload) || msgJson.snippet || '';

    items.push({
      id: `gmail-${msgJson.id}`,
      platform: 'gmail',
      externalId: msgJson.threadId || msgJson.id,
      title: subject,
      author: from,
      timestamp: date,
      content: `From: ${from}\nDate: ${date}\n\n${bodyText.slice(0, 12000)}`,
      links: [],
      tags: ['gmail', ...(Array.isArray(msgJson.labelIds) ? msgJson.labelIds.slice(0, 4) : [])],
      ingestedAt: now,
      metadata: { messageId: msgJson.id, threadId: msgJson.threadId || '' },
    });
  }

  return items;
}

