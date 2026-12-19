import type {
  Archive,
  ExportProviderId,
  SourceDocument,
  UnifiedAttachmentMeta,
  UnifiedConversationRecord,
  UnifiedConversationTurn,
  UnifiedTurnRole,
} from '../types';

export interface NormalizationBatchStats {
  totalParsed: number;
  byProvider: Record<ExportProviderId, number>;
  totalTurns: number;
  totalWords: number;
  detectedFormats: string[];
}

export interface NormalizationResult {
  records: UnifiedConversationRecord[];
  stats: NormalizationBatchStats;
  warnings: string[];
}

export interface NormalizedSearchFilters {
  provider?: ExportProviderId | 'all';
  role?: UnifiedTurnRole | 'all';
  tag?: string;
  modelFilter?: string;
  hasThinkingOnly?: boolean;
  hasAttachmentsOnly?: boolean;
}

export interface NormalizedSearchHit {
  record: UnifiedConversationRecord;
  score: number;
  matchedTurnIndices: number[];
  excerpts: Array<{
    turnIndex: number;
    role: UnifiedTurnRole;
    snippet: string;
  }>;
}

function stableHash(input: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(36).padStart(7, '0');
}

function toIsoTimestamp(value: unknown, fallbackIso: string): string {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    // Handle Unix seconds vs milliseconds
    const ms = value < 1e12 ? value * 1000 : value;
    try {
      return new Date(ms).toISOString();
    } catch {
      return fallbackIso;
    }
  }
  if (typeof value === 'string' && value.trim()) {
    const num = Number(value);
    if (!Number.isNaN(num) && num > 1e8) {
      const ms = num < 1e12 ? num * 1000 : num;
      return new Date(ms).toISOString();
    }
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return fallbackIso;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function normalizeRole(rawRole: unknown, isThought?: boolean): UnifiedTurnRole {
  if (isThought) return 'thought';
  const r = String(rawRole || '').trim().toLowerCase();
  if (r === 'user' || r === 'human') return 'user';
  if (r === 'model' || r === 'assistant' || r === 'bot' || r === 'gemini') return 'assistant';
  if (r === 'system' || r === 'developer') return 'system';
  if (r === 'tool' || r === 'function' || r === 'function_call') return 'tool';
  if (r === 'thought' || r === 'reasoning') return 'thought';
  return 'assistant';
}

function extractAutoTags(title: string, turns: UnifiedConversationTurn[], modelName?: string): string[] {
  const tags = new Set<string>();
  const combined = `${title}\n${turns.slice(0, 6).map((t) => t.content).join('\n')}`.toLowerCase();
  if (turns.some((t) => t.thinkingContent || t.role === 'thought')) tags.add('reasoning');
  if (turns.some((t) => t.attachments.some((a) => a.kind === 'code') || /```/.test(t.content))) {
    tags.add('code');
  }
  if (turns.some((t) => t.attachments.some((a) => a.kind === 'tool_call'))) tags.add('tools');
  if (turns.some((t) => t.attachments.some((a) => a.kind === 'drive_doc' || a.kind === 'file'))) {
    tags.add('files');
  }
  if (/android|termux|apk|intent|kotlin/i.test(combined)) tags.add('android');
  if (/api|schema|json|pipeline|database|norm/i.test(combined)) tags.add('architecture');
  if (/agent|swarm|workflow|automation/i.test(combined)) tags.add('agents');
  if (modelName) tags.add(modelName.replace(/^models\//, '').slice(0, 28));
  return Array.from(tags).slice(0, 8);
}

function buildRecordFromTurns(params: {
  externalConversationId: string;
  provider: ExportProviderId;
  formatSignature: string;
  title: string;
  sourceFileName: string;
  modelName?: string;
  systemInstruction?: string;
  createdAtIso: string;
  updatedAtIso: string;
  turns: UnifiedConversationTurn[];
  rawMetadata?: Record<string, string | number | boolean>;
}): UnifiedConversationRecord {
  const totalWords = params.turns.reduce((s, t) => s + t.wordCount, 0);
  const totalTokenEstimate = params.turns.reduce((s, t) => s + t.tokenEstimate, 0);
  const tags = extractAutoTags(params.title, params.turns, params.modelName);
  const searchIndexText = [
    params.title,
    params.provider,
    params.modelName || '',
    params.systemInstruction || '',
    params.sourceFileName,
    ...tags,
    ...params.turns.map((t) => `${t.role}: ${t.content} ${t.thinkingContent || ''}`),
  ]
    .join('\n')
    .toLowerCase();

  const uid = stableHash(
    `${params.provider}|${params.externalConversationId}|${params.title}|${params.turns.length}`
  );

  return {
    id: `norm-${params.provider}-${uid}`,
    externalConversationId: params.externalConversationId,
    provider: params.provider,
    formatSignature: params.formatSignature,
    title: params.title.trim() || `${params.provider.toUpperCase()} Conversation`,
    sourceFileName: params.sourceFileName,
    modelName: params.modelName,
    systemInstruction: params.systemInstruction,
    createdAtIso: params.createdAtIso,
    updatedAtIso: params.updatedAtIso,
    turnCount: params.turns.length,
    totalWords,
    totalTokenEstimate,
    tags,
    searchIndexText,
    turns: params.turns,
    rawMetadata: params.rawMetadata || {},
  };
}

// ============================================================================
// 1. CHATGPT PARSER (DAG `mapping` traversal + multi-part `content`)
// ============================================================================

function extractChatGptContent(contentObj: any): {
  text: string;
  thinkingText?: string;
  attachments: UnifiedAttachmentMeta[];
} {
  const attachments: UnifiedAttachmentMeta[] = [];
  if (!contentObj) return { text: '', attachments };
  if (typeof contentObj === 'string') return { text: contentObj, attachments };

  const ctype = String(contentObj.content_type || 'text');
  const parts = Array.isArray(contentObj.parts) ? contentObj.parts : [];
  const textChunks: string[] = [];
  const thinkingChunks: string[] = [];

  if (ctype === 'code' && typeof contentObj.text === 'string') {
    const lang = String(contentObj.language || 'python');
    textChunks.push(`\`\`\`${lang}\n${contentObj.text}\n\`\`\``);
    attachments.push({
      kind: 'code',
      label: `Code (${lang})`,
      language: lang,
      snippet: contentObj.text.slice(0, 140),
    });
  }

  if (ctype === 'execution_output' && typeof contentObj.text === 'string') {
    textChunks.push(`[Execution Output]\n${contentObj.text}`);
    attachments.push({
      kind: 'tool_call',
      label: 'Tool Execution Output',
      snippet: contentObj.text.slice(0, 140),
    });
  }

  if (ctype === 'thoughts' && Array.isArray(contentObj.thoughts)) {
    for (const th of contentObj.thoughts) {
      const summary = [th.summary, th.content].filter(Boolean).join(': ');
      if (summary) thinkingChunks.push(summary);
    }
  }

  if (ctype === 'reasoning_recap' && typeof contentObj.content === 'string') {
    thinkingChunks.push(contentObj.content);
  }

  for (const part of parts) {
    if (typeof part === 'string') {
      if (part.trim()) textChunks.push(part);
    } else if (part && typeof part === 'object') {
      if (typeof part.text === 'string' && part.text.trim()) {
        textChunks.push(part.text);
      } else if (part.content_type === 'image_asset_pointer' || part.asset_pointer) {
        const label = part.asset_pointer || 'Image Asset';
        attachments.push({
          kind: 'image',
          label: String(label),
          mimeType: 'image/*',
        });
        textChunks.push(`[Image Attachment: ${label}]`);
      } else if (part.name || part.title) {
        attachments.push({
          kind: 'file',
          label: String(part.name || part.title),
        });
      }
    }
  }

  if (textChunks.length === 0 && typeof contentObj.text === 'string') {
    textChunks.push(contentObj.text);
  }

  return {
    text: textChunks.join('\n\n').trim(),
    thinkingText: thinkingChunks.length > 0 ? thinkingChunks.join('\n') : undefined,
    attachments,
  };
}

function traverseChatGptMapping(conv: any): any[] {
  const mapping = conv.mapping;
  if (!mapping || typeof mapping !== 'object') return [];

  // Prefer reconstructing the active path from current_node backwards via parent pointers
  if (conv.current_node && mapping[conv.current_node]) {
    const chain: any[] = [];
    const seen = new Set<string>();
    let cursorId: string | null | undefined = conv.current_node;
    while (cursorId && mapping[cursorId] && !seen.has(cursorId)) {
      seen.add(cursorId);
      chain.push(mapping[cursorId]);
      cursorId = mapping[cursorId].parent;
    }
    return chain.reverse();
  }

  // Fallback: BFS from root node(s) where parent is null/undefined
  const nodes = Object.values(mapping) as any[];
  const roots = nodes.filter((n) => !n.parent || !mapping[n.parent]);
  const visited = new Set<string>();
  const ordered: any[] = [];
  const queue = [...roots];
  while (queue.length > 0) {
    const node = queue.shift();
    if (!node || visited.has(node.id)) continue;
    visited.add(node.id);
    ordered.push(node);
    const children = Array.isArray(node.children) ? node.children : [];
    for (const childId of children) {
      if (mapping[childId] && !visited.has(childId)) {
        queue.push(mapping[childId]);
      }
    }
  }
  return ordered.length > 0 ? ordered : nodes;
}

function parseChatGptConversation(
  conv: any,
  fileName: string,
  idx: number,
  nowIso: string
): UnifiedConversationRecord | null {
  const orderedNodes = traverseChatGptMapping(conv);
  const turns: UnifiedConversationTurn[] = [];
  let detectedModel = String(conv.default_model_slug || '');

  for (const node of orderedNodes) {
    const msg = node?.message;
    if (!msg) continue;
    const rawRole = msg.author?.role;
    // Skip ChatGPT hidden root system prompt unless it contains actual text
    const { text, thinkingText, attachments } = extractChatGptContent(msg.content);
    if (!text && !thinkingText && attachments.length === 0) continue;

    const modelSlug = msg.metadata?.model_slug || conv.default_model_slug || undefined;
    if (!detectedModel && modelSlug) detectedModel = String(modelSlug);

    const role = normalizeRole(rawRole);
    const wordCount = countWords(text);
    turns.push({
      id: String(msg.id || node.id || `cgpt-t-${turns.length}`),
      turnIndex: turns.length,
      role,
      content: text,
      thinkingContent: thinkingText,
      timestampIso: msg.create_time ? toIsoTimestamp(msg.create_time, nowIso) : undefined,
      modelSlug: modelSlug ? String(modelSlug) : undefined,
      attachments,
      wordCount,
      tokenEstimate: Math.max(1, Math.round(wordCount * 1.35)),
      rawNodeId: node.id ? String(node.id) : undefined,
    });
  }

  if (turns.length === 0) return null;

  return buildRecordFromTurns({
    externalConversationId: String(conv.conversation_id || conv.id || `chatgpt-${idx}`),
    provider: 'chatgpt',
    formatSignature: conv.current_node ? 'chatgpt_mapping_dag_v1' : 'chatgpt_mapping_bfs_v1',
    title: String(conv.title || `ChatGPT Thread ${idx + 1}`),
    sourceFileName: fileName,
    modelName: detectedModel || 'gpt',
    createdAtIso: toIsoTimestamp(conv.create_time, nowIso),
    updatedAtIso: toIsoTimestamp(conv.update_time || conv.create_time, nowIso),
    turns,
    rawMetadata: {
      isArchived: Boolean(conv.is_archived),
      gizmoId: conv.gizmo_id ? String(conv.gizmo_id) : '',
      nodeCount: Object.keys(conv.mapping || {}).length,
    },
  });
}

// ============================================================================
// 2. GOOGLE AI STUDIO PARSER (`chunkedPrompt.chunks` + `runSettings` + `systemInstruction`)
// ============================================================================

function parseAiStudioPayload(
  obj: any,
  fileName: string,
  idx: number,
  nowIso: string
): UnifiedConversationRecord | null {
  const chunks = Array.isArray(obj?.chunkedPrompt?.chunks)
    ? obj.chunkedPrompt.chunks
    : [];
  const pendingInputs = Array.isArray(obj?.chunkedPrompt?.pendingInputs)
    ? obj.chunkedPrompt.pendingInputs
    : [];
  const allChunks = [...chunks, ...pendingInputs];

  if (allChunks.length === 0) return null;

  const modelName = obj.runSettings?.model
    ? String(obj.runSettings.model)
    : 'gemini-ai-studio';

  let systemInstructionText = '';
  if (typeof obj.systemInstruction === 'string') {
    systemInstructionText = obj.systemInstruction;
  } else if (Array.isArray(obj.systemInstruction?.parts)) {
    systemInstructionText = obj.systemInstruction.parts
      .map((p: any) => p.text || '')
      .filter(Boolean)
      .join('\n');
  }

  const turns: UnifiedConversationTurn[] = [];
  for (let i = 0; i < allChunks.length; i++) {
    const ch = allChunks[i];
    if (!ch || typeof ch !== 'object') continue;
    const isThought = Boolean(ch.isThought || ch.thought);
    const attachments: UnifiedAttachmentMeta[] = [];

    const textParts: string[] = [];
    if (typeof ch.text === 'string' && ch.text.trim()) {
      textParts.push(ch.text);
    }
    if (Array.isArray(ch.parts)) {
      for (const p of ch.parts) {
        if (typeof p?.text === 'string' && p.text.trim()) textParts.push(p.text);
        if (p?.inlineData?.mimeType) {
          attachments.push({
            kind: 'image',
            label: `Inline Data (${p.inlineData.mimeType})`,
            mimeType: String(p.inlineData.mimeType),
          });
        }
        if (p?.executableCode?.code) {
          attachments.push({
            kind: 'code',
            label: `Executable Code (${p.executableCode.language || 'PYTHON'})`,
            language: String(p.executableCode.language || 'python'),
            snippet: String(p.executableCode.code).slice(0, 140),
          });
          textParts.push(`\`\`\`python\n${p.executableCode.code}\n\`\`\``);
        }
        if (p?.codeExecutionResult?.output) {
          attachments.push({
            kind: 'tool_call',
            label: 'Code Execution Result',
            snippet: String(p.codeExecutionResult.output).slice(0, 140),
          });
          textParts.push(`[Execution Result]\n${p.codeExecutionResult.output}`);
        }
      }
    }

    if (ch.driveDocument?.id) {
      attachments.push({
        kind: 'drive_doc',
        label: String(ch.driveDocument.title || ch.driveDocument.id),
      });
    }
    if (ch.inlineImage?.mimeType || ch.inlineData?.mimeType) {
      const mime = String(ch.inlineImage?.mimeType || ch.inlineData?.mimeType);
      attachments.push({ kind: 'image', label: `Attachment (${mime})`, mimeType: mime });
    }

    const joined = textParts.join('\n\n').trim();
    if (!joined && attachments.length === 0) continue;

    // If this is a thought chunk right before an assistant chunk, keep both traceable
    const role = normalizeRole(ch.role || 'user', isThought);
    const wordCount = countWords(joined);
    turns.push({
      id: `ais-${idx}-${i}`,
      turnIndex: turns.length,
      role,
      content: isThought ? `[Thought Trace]\n${joined}` : joined,
      thinkingContent: isThought ? joined : undefined,
      modelSlug: modelName,
      attachments,
      wordCount,
      tokenEstimate: Number(ch.tokenCount) || Math.max(1, Math.round(wordCount * 1.3)),
    });
  }

  if (turns.length === 0) return null;

  const title =
    String(obj.title || obj.name || '').trim() ||
    fileName.replace(/\.(json|txt)$/i, '') ||
    `AI Studio Prompt ${idx + 1}`;

  return buildRecordFromTurns({
    externalConversationId: String(obj.id || `${fileName}-${idx}`),
    provider: 'ai-studio',
    formatSignature: 'ai_studio_chunked_prompt_v1',
    title,
    sourceFileName: fileName,
    modelName,
    systemInstruction: systemInstructionText || undefined,
    createdAtIso: toIsoTimestamp(obj.createTime || obj.createdAt, nowIso),
    updatedAtIso: toIsoTimestamp(obj.updateTime || obj.updatedAt, nowIso),
    turns,
    rawMetadata: {
      temperature: Number(obj.runSettings?.temperature ?? 1),
      topP: Number(obj.runSettings?.topP ?? 0.95),
      safetySettingsCount: Array.isArray(obj.runSettings?.safetySettings)
        ? obj.runSettings.safetySettings.length
        : 0,
    },
  });
}

// ============================================================================
// 3. GEMINI PARSER (`contents[]`, Takeout `MyActivity.json`, `turns[]`/`messages[]`)
// ============================================================================

function parseGeminiContentsPayload(
  obj: any,
  fileName: string,
  idx: number,
  nowIso: string
): UnifiedConversationRecord | null {
  const contents = Array.isArray(obj?.contents) ? obj.contents : [];
  if (contents.length === 0) return null;

  const modelName = String(obj.model || obj.modelVersion || 'gemini');
  let systemInstructionText = '';
  if (typeof obj.systemInstruction === 'string') {
    systemInstructionText = obj.systemInstruction;
  } else if (Array.isArray(obj.systemInstruction?.parts)) {
    systemInstructionText = obj.systemInstruction.parts
      .map((p: any) => p.text || '')
      .filter(Boolean)
      .join('\n');
  }

  const turns: UnifiedConversationTurn[] = [];
  for (let i = 0; i < contents.length; i++) {
    const entry = contents[i];
    if (!entry) continue;
    const parts = Array.isArray(entry.parts) ? entry.parts : [];
    const textChunks: string[] = [];
    const thoughtChunks: string[] = [];
    const attachments: UnifiedAttachmentMeta[] = [];

    for (const part of parts) {
      if (typeof part === 'string') {
        if (part.trim()) textChunks.push(part);
        continue;
      }
      if (!part || typeof part !== 'object') continue;
      if (part.thought && typeof part.text === 'string') {
        thoughtChunks.push(part.text);
      } else if (typeof part.text === 'string' && part.text.trim()) {
        textChunks.push(part.text);
      }
      if (part.functionCall) {
        attachments.push({
          kind: 'tool_call',
          label: `fn:${part.functionCall.name || 'call'}`,
          snippet: JSON.stringify(part.functionCall.args || {}).slice(0, 140),
        });
        textChunks.push(
          `[Function Call: ${part.functionCall.name}(${JSON.stringify(part.functionCall.args || {})})]`
        );
      }
      if (part.functionResponse) {
        attachments.push({
          kind: 'tool_call',
          label: `fn_res:${part.functionResponse.name || 'response'}`,
          snippet: JSON.stringify(part.functionResponse.response || {}).slice(0, 140),
        });
        textChunks.push(
          `[Function Response: ${part.functionResponse.name}] ${JSON.stringify(part.functionResponse.response || {})}`
        );
      }
      if (part.inlineData?.mimeType) {
        attachments.push({
          kind: 'image',
          label: `Inline (${part.inlineData.mimeType})`,
          mimeType: String(part.inlineData.mimeType),
        });
      }
      if (part.fileData?.fileUri) {
        attachments.push({
          kind: 'file',
          label: String(part.fileData.fileUri),
          mimeType: part.fileData.mimeType ? String(part.fileData.mimeType) : undefined,
        });
      }
    }

    const joined = textChunks.join('\n\n').trim();
    const thoughtJoined = thoughtChunks.join('\n').trim();
    if (!joined && !thoughtJoined && attachments.length === 0) continue;

    const wordCount = countWords(joined || thoughtJoined);
    turns.push({
      id: `gem-${idx}-${i}`,
      turnIndex: turns.length,
      role: normalizeRole(entry.role || (i % 2 === 0 ? 'user' : 'model')),
      content: joined || `[Thought]\n${thoughtJoined}`,
      thinkingContent: thoughtJoined || undefined,
      modelSlug: modelName,
      attachments,
      wordCount,
      tokenEstimate: Math.max(1, Math.round(wordCount * 1.3)),
    });
  }

  if (turns.length === 0) return null;

  return buildRecordFromTurns({
    externalConversationId: String(obj.id || `gemini-contents-${idx}`),
    provider: 'gemini',
    formatSignature: 'gemini_contents_v1',
    title:
      String(obj.title || '').trim() ||
      fileName.replace(/\.(json|txt)$/i, '') ||
      `Gemini Session ${idx + 1}`,
    sourceFileName: fileName,
    modelName,
    systemInstruction: systemInstructionText || undefined,
    createdAtIso: toIsoTimestamp(obj.createTime || obj.createdAt, nowIso),
    updatedAtIso: toIsoTimestamp(obj.updateTime || obj.updatedAt, nowIso),
    turns,
  });
}

function parseGeminiTakeoutActivity(
  items: any[],
  fileName: string,
  nowIso: string
): UnifiedConversationRecord[] {
  const geminiEntries = items.filter(
    (item) =>
      item &&
      typeof item === 'object' &&
      (/gemini/i.test(String(item.header || '')) ||
        (Array.isArray(item.products) &&
          item.products.some((p: any) => /gemini/i.test(String(p)))))
  );
  if (geminiEntries.length === 0) return [];

  // Group chronologically into one searchable conversation record per export batch or thread
  const turns: UnifiedConversationTurn[] = [];
  const chronological = [...geminiEntries].reverse();
  for (let i = 0; i < chronological.length; i++) {
    const item = chronological[i];
    const promptText = String(item.title || '').replace(/^Prompted\s+/i, '').trim();
    const responseHtml = Array.isArray(item.safeHtmlItem)
      ? item.safeHtmlItem.map((s: any) => String(s.html || '')).join('\n')
      : '';
    const responsePlain = responseHtml
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+\n/g, '\n')
      .trim();

    if (promptText) {
      const wc = countWords(promptText);
      turns.push({
        id: `takeout-u-${i}`,
        turnIndex: turns.length,
        role: 'user',
        content: promptText,
        timestampIso: toIsoTimestamp(item.time, nowIso),
        attachments: [],
        wordCount: wc,
        tokenEstimate: Math.max(1, Math.round(wc * 1.3)),
      });
    }
    if (responsePlain) {
      const wc = countWords(responsePlain);
      turns.push({
        id: `takeout-a-${i}`,
        turnIndex: turns.length,
        role: 'assistant',
        content: responsePlain,
        timestampIso: toIsoTimestamp(item.time, nowIso),
        modelSlug: 'gemini-apps',
        attachments: [],
        wordCount: wc,
        tokenEstimate: Math.max(1, Math.round(wc * 1.3)),
      });
    }
  }

  if (turns.length === 0) return [];

  return [
    buildRecordFromTurns({
      externalConversationId: `takeout-${stableHash(fileName + turns.length)}`,
      provider: 'gemini',
      formatSignature: 'gemini_takeout_activity_v1',
      title: `Gemini Takeout Activity (${geminiEntries.length} prompts)`,
      sourceFileName: fileName,
      modelName: 'gemini-apps',
      createdAtIso: turns[0]?.timestampIso || nowIso,
      updatedAtIso: turns[turns.length - 1]?.timestampIso || nowIso,
      turns,
      rawMetadata: { takeoutItemCount: geminiEntries.length },
    }),
  ];
}

// ============================================================================
// 4. CLAUDE COMPATIBILITY PARSER (`chat_messages[]`)
// ============================================================================

function parseClaudeConversation(
  conv: any,
  fileName: string,
  idx: number,
  nowIso: string
): UnifiedConversationRecord | null {
  const msgs = Array.isArray(conv?.chat_messages) ? conv.chat_messages : [];
  if (msgs.length === 0) return null;

  const turns: UnifiedConversationTurn[] = [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const text =
      typeof m.text === 'string' && m.text.trim()
        ? m.text
        : Array.isArray(m.content)
        ? m.content.map((p: any) => p.text || '').filter(Boolean).join('\n')
        : '';
    if (!text.trim()) continue;
    const wc = countWords(text);
    turns.push({
      id: String(m.uuid || `claude-${idx}-${i}`),
      turnIndex: turns.length,
      role: normalizeRole(m.sender || m.role),
      content: text.trim(),
      timestampIso: m.created_at ? toIsoTimestamp(m.created_at, nowIso) : undefined,
      modelSlug: 'claude',
      attachments: [],
      wordCount: wc,
      tokenEstimate: Math.max(1, Math.round(wc * 1.3)),
    });
  }

  if (turns.length === 0) return null;

  return buildRecordFromTurns({
    externalConversationId: String(conv.uuid || conv.id || `claude-${idx}`),
    provider: 'claude',
    formatSignature: 'claude_chat_messages_v1',
    title: String(conv.name || conv.title || `Claude Thread ${idx + 1}`),
    sourceFileName: fileName,
    modelName: 'claude',
    createdAtIso: toIsoTimestamp(conv.created_at, nowIso),
    updatedAtIso: toIsoTimestamp(conv.updated_at || conv.created_at, nowIso),
    turns,
  });
}

// ============================================================================
// PUBLIC NORMALIZATION PIPELINE ENTRYPOINTS
// ============================================================================

export function normalizeRawExport(
  fileName: string,
  rawInput: string | unknown
): NormalizationResult {
  const nowIso = new Date().toISOString();
  const warnings: string[] = [];
  const records: UnifiedConversationRecord[] = [];

  let parsed: any = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return {
        records: [],
        stats: {
          totalParsed: 0,
          byProvider: { chatgpt: 0, gemini: 0, 'ai-studio': 0, claude: 0, unknown: 0 },
          totalTurns: 0,
          totalWords: 0,
          detectedFormats: [],
        },
        warnings: ['Input is empty.'],
      };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (err: any) {
      warnings.push(`Could not parse JSON (${err?.message || 'syntax error'}). Treated as plain text record.`);
      const wc = countWords(trimmed);
      records.push(
        buildRecordFromTurns({
          externalConversationId: stableHash(fileName + trimmed.slice(0, 120)),
          provider: 'unknown',
          formatSignature: 'plain_text_fallback_v1',
          title: fileName.replace(/\.[^.]+$/, '') || 'Plain Text Export',
          sourceFileName: fileName,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          turns: [
            {
              id: `plain-0`,
              turnIndex: 0,
              role: 'user',
              content: trimmed,
              attachments: [],
              wordCount: wc,
              tokenEstimate: Math.max(1, Math.round(wc * 1.3)),
            },
          ],
        })
      );
      parsed = null;
    }
  }

  if (parsed !== null && parsed !== undefined) {
    const items = Array.isArray(parsed) ? parsed : [parsed];

    // Check Google Takeout Gemini Activity Array
    if (Array.isArray(parsed)) {
      const takeout = parseGeminiTakeoutActivity(parsed, fileName, nowIso);
      if (takeout.length > 0) {
        records.push(...takeout);
      }
    }

    items.forEach((item: any, idx: number) => {
      if (!item || typeof item !== 'object') return;

      // 1. ChatGPT (`mapping` dictionary)
      if (item.mapping && typeof item.mapping === 'object') {
        const rec = parseChatGptConversation(item, fileName, idx, nowIso);
        if (rec) records.push(rec);
        return;
      }

      // 2. AI Studio (`chunkedPrompt.chunks`)
      if (item.chunkedPrompt && Array.isArray(item.chunkedPrompt.chunks)) {
        const rec = parseAiStudioPayload(item, fileName, idx, nowIso);
        if (rec) records.push(rec);
        return;
      }

      // 3. Gemini (`contents[]` or `history[]` or `messages[]`)
      if (Array.isArray(item.contents)) {
        const rec = parseGeminiContentsPayload(item, fileName, idx, nowIso);
        if (rec) records.push(rec);
        return;
      }

      if (Array.isArray(item.turns) || Array.isArray(item.messages)) {
        const rawTurns = Array.isArray(item.turns) ? item.turns : item.messages;
        const synthetic = {
          ...item,
          contents: rawTurns.map((t: any) => ({
            role: t.role || t.author || 'user',
            parts: Array.isArray(t.parts)
              ? t.parts
              : [{ text: String(t.text || t.content || '') }],
          })),
        };
        const rec = parseGeminiContentsPayload(synthetic, fileName, idx, nowIso);
        if (rec) records.push(rec);
        return;
      }

      // 4. Claude (`chat_messages[]`)
      if (Array.isArray(item.chat_messages)) {
        const rec = parseClaudeConversation(item, fileName, idx, nowIso);
        if (rec) records.push(rec);
      }
    });

    if (records.length === 0) {
      warnings.push(
        'JSON parsed cleanly, but no ChatGPT (`mapping`), Gemini (`contents`/`MyActivity`), AI Studio (`chunkedPrompt`), or Claude (`chat_messages`) schema matched.'
      );
    }
  }

  const byProvider: Record<ExportProviderId, number> = {
    chatgpt: 0,
    gemini: 0,
    'ai-studio': 0,
    claude: 0,
    unknown: 0,
  };
  const formatSet = new Set<string>();
  let totalTurns = 0;
  let totalWords = 0;

  for (const r of records) {
    byProvider[r.provider] = (byProvider[r.provider] || 0) + 1;
    formatSet.add(r.formatSignature);
    totalTurns += r.turnCount;
    totalWords += r.totalWords;
  }

  return {
    records,
    stats: {
      totalParsed: records.length,
      byProvider,
      totalTurns,
      totalWords,
      detectedFormats: Array.from(formatSet),
    },
    warnings,
  };
}

export function formatUnifiedRecordAsTranscript(record: UnifiedConversationRecord): string {
  const header = [
    `# ${record.title}`,
    `Provider: ${record.provider.toUpperCase()} (${record.formatSignature})`,
    record.modelName ? `Model: ${record.modelName}` : null,
    `Source: ${record.sourceFileName} | Turns: ${record.turnCount} | Words: ${record.totalWords}`,
    record.systemInstruction ? `System Instruction: ${record.systemInstruction}` : null,
    `---`,
  ]
    .filter(Boolean)
    .join('\n');

  const body = record.turns
    .map((t) => {
      const ts = t.timestampIso ? ` [${t.timestampIso.slice(0, 19).replace('T', ' ')}]` : '';
      const attachNote =
        t.attachments.length > 0
          ? `\n  [Attachments: ${t.attachments.map((a) => a.label).join(', ')}]`
          : '';
      return `[${t.role.toUpperCase()}]${ts}:\n${t.content}${attachNote}`;
    })
    .join('\n\n');

  return `${header}\n\n${body}`;
}

export function ingestNormalizedExportsIntoArchive(
  archive: Archive,
  newRecords: UnifiedConversationRecord[],
  options?: { alsoSyncSourceDocuments?: boolean }
): {
  archive: Archive;
  addedCount: number;
  updatedCount: number;
} {
  const existing = archive.normalizedConversations || [];
  const byId = new Map<string, UnifiedConversationRecord>(existing.map((r) => [r.id, r]));

  let addedCount = 0;
  let updatedCount = 0;

  for (const rec of newRecords) {
    if (byId.has(rec.id)) updatedCount += 1;
    else addedCount += 1;
    byId.set(rec.id, rec);
  }

  const mergedRecords = Array.from(byId.values()).sort((a, b) =>
    b.updatedAtIso.localeCompare(a.updatedAtIso)
  );

  let nextDocs: SourceDocument[] = archive.sourceDocuments || [];
  if (options?.alsoSyncSourceDocuments !== false && newRecords.length > 0) {
    const docMap = new Map<string, SourceDocument>(nextDocs.map((d) => [d.id, d]));
    for (const rec of newRecords) {
      const docId = `doc-${rec.id}`;
      const originMap: Record<ExportProviderId, SourceDocument['origin']> = {
        chatgpt: 'agent-chatgpt',
        gemini: 'agent-gemini',
        'ai-studio': 'agent-gemini',
        claude: 'agent-claude',
        unknown: 'local',
      };
      docMap.set(docId, {
        id: docId,
        name: `[${rec.provider.toUpperCase()}] ${rec.title}.md`,
        content: formatUnifiedRecordAsTranscript(rec),
        ingestedAt: rec.updatedAtIso || new Date().toISOString(),
        origin: originMap[rec.provider] || 'local',
      });
    }
    nextDocs = Array.from(docMap.values());
  }

  return {
    archive: {
      ...archive,
      normalizedConversations: mergedRecords,
      sourceDocuments: nextDocs,
    },
    addedCount,
    updatedCount,
  };
}

export function searchNormalizedConversations(
  records: readonly UnifiedConversationRecord[],
  rawQuery: string,
  filters?: NormalizedSearchFilters
): NormalizedSearchHit[] {
  const providerFilter = filters?.provider || 'all';
  const roleFilter = filters?.role || 'all';
  const tagFilter = filters?.tag?.trim().toLowerCase() || '';
  const modelFilter = filters?.modelFilter?.trim().toLowerCase() || '';

  const filtered = records.filter((rec) => {
    if (providerFilter !== 'all' && rec.provider !== providerFilter) return false;
    if (tagFilter && !rec.tags.some((t) => t.toLowerCase().includes(tagFilter))) return false;
    if (modelFilter && !(rec.modelName || '').toLowerCase().includes(modelFilter)) return false;
    if (filters?.hasThinkingOnly && !rec.turns.some((t) => Boolean(t.thinkingContent || t.role === 'thought'))) {
      return false;
    }
    if (filters?.hasAttachmentsOnly && !rec.turns.some((t) => t.attachments.length > 0)) {
      return false;
    }
    if (roleFilter !== 'all' && !rec.turns.some((t) => t.role === roleFilter)) {
      return false;
    }
    return true;
  });

  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return filtered.map((record) => ({
      record,
      score: 0,
      matchedTurnIndices: [],
      excerpts: record.turns.slice(0, 2).map((t) => ({
        turnIndex: t.turnIndex,
        role: t.role,
        snippet: t.content.slice(0, 170).replace(/\s+/g, ' '),
      })),
    }));
  }

  const hits: NormalizedSearchHit[] = [];
  for (const record of filtered) {
    if (!tokens.every((tok) => record.searchIndexText.includes(tok))) continue;

    let score = 0;
    const titleLower = record.title.toLowerCase();
    for (const tok of tokens) {
      if (titleLower.includes(tok)) score += 10;
    }

    const matchedTurnIndices: number[] = [];
    const excerpts: NormalizedSearchHit['excerpts'] = [];

    for (const turn of record.turns) {
      if (roleFilter !== 'all' && turn.role !== roleFilter) continue;
      const lower = `${turn.content}\n${turn.thinkingContent || ''}`.toLowerCase();
      const matchedCount = tokens.filter((tok) => lower.includes(tok)).length;
      if (matchedCount > 0) {
        score += matchedCount * 3;
        matchedTurnIndices.push(turn.turnIndex);
        if (excerpts.length < 3) {
          const firstTok = tokens.find((tok) => lower.includes(tok)) || tokens[0];
          const idx = Math.max(0, lower.indexOf(firstTok) - 45);
          const snippet = turn.content.slice(idx, idx + 180).replace(/\s+/g, ' ').trim();
          excerpts.push({
            turnIndex: turn.turnIndex,
            role: turn.role,
            snippet: idx > 0 ? `…${snippet}` : snippet,
          });
        }
      }
    }

    hits.push({
      record,
      score,
      matchedTurnIndices,
      excerpts,
    });
  }

  return hits.sort((a, b) => b.score - a.score || b.record.updatedAtIso.localeCompare(a.record.updatedAtIso));
}

export function buildSampleExportPayloads(): Array<{
  provider: ExportProviderId;
  fileName: string;
  label: string;
  jsonString: string;
}> {
  return [
    {
      provider: 'chatgpt',
      fileName: 'chatgpt_conversations_sample.json',
      label: 'ChatGPT DAG Export Sample',
      jsonString: JSON.stringify(
        [
          {
            id: 'cgpt-conv-demo-01',
            title: 'Android Intent Bridge & Data Normalization Architecture',
            create_time: 1765920000,
            update_time: 1765920600,
            default_model_slug: 'gpt-5',
            current_node: 'node-3',
            mapping: {
              'node-0': { id: 'node-0', parent: null, children: ['node-1'], message: null },
              'node-1': {
                id: 'node-1',
                parent: 'node-0',
                children: ['node-2'],
                message: {
                  id: 'msg-1',
                  author: { role: 'user' },
                  create_time: 1765920010,
                  content: {
                    content_type: 'text',
                    parts: ['Design a unified conversation schema across ChatGPT, Gemini, and AI Studio plus an Android intent dispatcher.'],
                  },
                },
              },
              'node-2': {
                id: 'node-2',
                parent: 'node-1',
                children: ['node-3'],
                message: {
                  id: 'msg-2',
                  author: { role: 'assistant' },
                  create_time: 1765920045,
                  metadata: { model_slug: 'gpt-5' },
                  content: {
                    content_type: 'text',
                    parts: ['Traverse ChatGPT mapping via current_node backward chain to preserve exact active branches, then emit UnifiedConversationRecord entries.'],
                  },
                },
              },
              'node-3': {
                id: 'node-3',
                parent: 'node-2',
                children: [],
                message: {
                  id: 'msg-3',
                  author: { role: 'assistant' },
                  create_time: 1765920090,
                  metadata: { model_slug: 'gpt-5' },
                  content: {
                    content_type: 'code',
                    language: 'bash',
                    text: 'am start --display 1 -a android.intent.action.SEND -t text/plain',
                  },
                },
              },
            },
          },
        ],
        null,
        2
      ),
    },
    {
      provider: 'ai-studio',
      fileName: 'ai_studio_prompt_sample.json',
      label: 'AI Studio ChunkedPrompt Sample',
      jsonString: JSON.stringify(
        {
          id: 'ais-sample-01',
          title: 'AI Studio Cross-App Agent Dispatch Spec',
          runSettings: {
            model: 'models/gemini-2.5-pro',
            temperature: 0.7,
            topP: 0.95,
          },
          systemInstruction: {
            parts: [{ text: 'You are A.D.A.M., coordinating cross-app workflows on Android and desktop browsers.' }],
          },
          chunkedPrompt: {
            chunks: [
              {
                role: 'user',
                text: 'How should agents dispatch tasks into WhatsApp, Gmail, Termux, and Chromium tabs safely?',
                tokenCount: 18,
              },
              {
                role: 'model',
                isThought: true,
                text: 'Need unified dispatch surface: Android VirtualDisplay #1 via Termux am start, native Intent URI deep links, and Chromium Extension task queue.',
                tokenCount: 24,
              },
              {
                role: 'model',
                text: 'Use dispatchAgentTaskToAndroidAndApps() with surface routing across android_virtual_display, android_intent, android_termux, and browser_extension_tab.',
                tokenCount: 31,
              },
            ],
          },
        },
        null,
        2
      ),
    },
    {
      provider: 'gemini',
      fileName: 'gemini_contents_sample.json',
      label: 'Gemini Contents / Tool Export Sample',
      jsonString: JSON.stringify(
        {
          id: 'gemini-sample-01',
          title: 'Gemini Takeout & API Search Indexing',
          model: 'gemini-2.5-flash',
          contents: [
            {
              role: 'user',
              parts: [{ text: 'Index normalized Gemini tool calls and attachments for instant search.' }],
            },
            {
              role: 'model',
              parts: [
                { thought: true, text: 'Extract functionCall, functionResponse, and inlineData metadata into UnifiedAttachmentMeta.' },
                { functionCall: { name: 'dispatchAgentTaskToAndroidAndApps', args: { targetApp: 'Termux', actionType: 'open_app' } } },
                { text: 'Normalized Gemini contents and tool calls into unified searchable turns.' },
              ],
            },
          ],
        },
        null,
        2
      ),
    },
  ];
}
