import React, { useState, useMemo, useEffect, useRef } from 'react';
import Markdown from 'react-markdown';
import type {
  Archive,
  UploadedFile,
  ConversationLogSummary,
  ConversationDeliverable,
  DeliverableAnnex,
  KnowledgeDeltaEdge,
} from '../types';
import { summarizeConversationLog } from '../services/geminiService';
import { useInfiniteScrollList } from '../hooks/useInfiniteScrollList';
import {
  parseSearchTokens,
  splitHighlightSegments,
} from '../services/documentSearchService';
import { DeliverablesDeltaSuite } from './DeliverablesDeltaSuite';
import { DeliverableDeltasTable } from './DeliverableDeltasTable';
import { DeliverableMonolithModal } from './DeliverableMonolithModal';
import {
  XMarkIcon,
  SearchIcon,
  DownloadIcon,
  FileTextIcon,
  SparklesIcon,
  CheckIcon,
  RocketIcon,
  ListIcon,
  PlusIcon,
  TrashIcon,
  ChevronDownIcon,
  LayersIcon,
  LinkIcon,
} from './Icons';

export type DocumentModalTab = 'raw' | 'markdown' | 'summary' | 'deliverables';

interface FullDocumentModalProps {
  archive: Archive;
  initialFileName?: string;
  directFile?: UploadedFile;
  availableFileNames?: string[];
  initialTab?: DocumentModalTab;
  initialSearchTerm?: string;
  onSaveSummary?: (fileName: string, summary: ConversationLogSummary) => void;
  onExportActionItemsToQueue?: (
    fileName: string,
    summary: ConversationLogSummary
  ) => void;
  onPromoteDeliverablesToBrain?: (
    fileName: string,
    deliverables: ConversationDeliverable[],
    deltas: KnowledgeDeltaEdge[]
  ) => void;
  onClose: () => void;
}

const ANNEX_FIELD_DEFINITIONS: {
  key: keyof Omit<DeliverableAnnex, 'excludedKeys' | 'customFields'>;
  label: string;
  isCode?: boolean;
  isLatex?: boolean;
}[] = [
  { key: 'plainLanguageDescription', label: 'Plain Language Description' },
  { key: 'technicalDescription', label: 'Technical Description' },
  { key: 'aiModel', label: 'AI Model' },
  { key: 'source', label: 'Source' },
  { key: 'threadName', label: 'Conversation / Thread Name' },
  { key: 'framework', label: 'Framework' },
  { key: 'category', label: 'Category' },
  { key: 'domains', label: 'Domains' },
  { key: 'regimes', label: 'Regimes' },
  { key: 'synthesisSuggestion', label: 'Synthesis Suggestion' },
  { key: 'monetizationEase', label: 'Monetization Ease (1/10)' },
  { key: 'tam', label: 'TAM (Total Addressable Market)' },
  { key: 'evaluation', label: 'Evaluation' },
  { key: 'asIsEvaluationPotential', label: 'As-Is Evaluation Potential' },
  { key: 'codePassCheck', label: 'Code Pass Check' },
  { key: 'honestyScale', label: 'Honesty Scale (1/10)' },
  { key: 'latexFormulation', label: 'Complete LaTeX Formulation', isLatex: true },
  { key: 'completeCode', label: 'Complete Code', isCode: true },
];

export const FullDocumentModal: React.FC<FullDocumentModalProps> = ({
  archive,
  initialFileName,
  directFile,
  availableFileNames,
  initialTab = 'raw',
  initialSearchTerm = '',
  onSaveSummary,
  onExportActionItemsToQueue,
  onPromoteDeliverablesToBrain,
  onClose,
}) => {
  const fileList = useMemo(() => {
    const names = new Set<string>();
    if (directFile?.name) names.add(directFile.name);
    if (initialFileName) names.add(initialFileName);
    (availableFileNames || []).forEach((n) => names.add(n));
    (archive.sourceDocuments || []).forEach((d) => names.add(d.name));
    archive.globalInventory.forEach((s) => {
      if (s.sourceFile) names.add(s.sourceFile);
    });
    return Array.from(names);
  }, [archive, initialFileName, directFile, availableFileNames]);

  const [selectedFile, setSelectedFile] = useState<string>(
    directFile?.name || initialFileName || fileList[0] || 'Document'
  );
  const fileSwitcherScrollRef = useRef<HTMLDivElement | null>(null);
  const fileSwitcherPagination = useInfiniteScrollList({
    items: fileList,
    initialCount: 24,
    step: 24,
    resetKey: fileList.length,
    rootRef: fileSwitcherScrollRef,
    rootMargin: '80px',
  });
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm);
  const [renderMode, setRenderMode] = useState<DocumentModalTab>(initialTab);
  const [copied, setCopied] = useState(false);

  // Local cache of summaries generated during this modal session
  const [localSummaries, setLocalSummaries] = useState<
    Record<string, ConversationLogSummary>
  >({});
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [exportedQueueFeedback, setExportedQueueFeedback] = useState(false);

  // Deliverables & Annex UI state
  const [isMasterIndexOpen, setIsMasterIndexOpen] = useState(true);
  const [expandedIndexDescriptions, setExpandedIndexDescriptions] = useState<
    Record<string, boolean>
  >({});
  const [collapsedAnnexTables, setCollapsedAnnexTables] = useState<
    Record<string, boolean>
  >({});
  const [copiedDeliverableId, setCopiedDeliverableId] = useState<string | null>(
    null
  );
  const [copiedAllStatus, setCopiedAllStatus] = useState<string | null>(null);
  const [newCustomFieldLabels, setNewCustomFieldLabels] = useState<
    Record<string, string>
  >({});
  const [newCustomFieldValues, setNewCustomFieldValues] = useState<
    Record<string, string>
  >({});
  const [highlightedDeliverableId, setHighlightedDeliverableId] = useState<
    string | null
  >(null);
  const [monolithDeliverableIndex, setMonolithDeliverableIndex] = useState<
    number | null
  >(null);

  useEffect(() => {
    setRenderMode(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialSearchTerm !== undefined) {
      setSearchTerm(initialSearchTerm);
    }
  }, [initialSearchTerm, initialFileName]);

  const documentData = useMemo(() => {
    if (directFile && selectedFile === directFile.name) {
      return {
        name: directFile.name,
        content: directFile.content,
        ingestedAt: 'Staged Upload',
        origin: directFile.origin || 'local',
        isReconstructed: false,
        snippetCount: 0,
        existingSummary:
          localSummaries[directFile.name] ||
          directFile.summary ||
          archive.conversationSummaries?.[directFile.name],
      };
    }
    const normalizedTarget = selectedFile.trim().toLowerCase();
    const exactDoc = (archive.sourceDocuments || []).find(
      (d) =>
        d.name.trim().toLowerCase() === normalizedTarget ||
        d.name.toLowerCase().includes(normalizedTarget) ||
        normalizedTarget.includes(d.name.toLowerCase())
    );

    if (exactDoc && exactDoc.content) {
      return {
        name: exactDoc.name,
        content: exactDoc.content,
        ingestedAt: exactDoc.ingestedAt,
        origin: exactDoc.origin || 'local',
        isReconstructed: false,
        existingSummary:
          localSummaries[exactDoc.name] ||
          localSummaries[selectedFile] ||
          exactDoc.summary ||
          archive.conversationSummaries?.[exactDoc.name] ||
          archive.conversationSummaries?.[selectedFile],
      };
    }

    const matchingSnippets = archive.globalInventory.filter(
      (s) =>
        s.sourceFile.trim().toLowerCase() === normalizedTarget ||
        s.sourceFile.toLowerCase().includes(normalizedTarget)
    );

    if (matchingSnippets.length > 0) {
      const reconstructed = matchingSnippets
        .map((s, idx) => {
          const prevBlock =
            s.previousVersions && s.previousVersions.length > 0
              ? `\n\n[Previous Versions:\n${s.previousVersions
                  .map((v, i) => `  v-${i + 1}: ${v}`)
                  .join('\n')}]`
              : '';
          return `### Section ${idx + 1} [${s.category.toUpperCase()}]\n\n${s.snippet}${prevBlock}`;
        })
        .join('\n\n---\n\n');

      return {
        name: selectedFile,
        content: reconstructed,
        ingestedAt: matchingSnippets[0]?.timestamp || 'Archived',
        origin: 'local',
        isReconstructed: true,
        existingSummary:
          localSummaries[selectedFile] ||
          archive.conversationSummaries?.[selectedFile],
      };
    }

    return {
      name: selectedFile,
      content: 'No document content found for this source file.',
      ingestedAt: '',
      origin: 'local',
      isReconstructed: true,
      existingSummary:
        localSummaries[selectedFile] ||
        archive.conversationSummaries?.[selectedFile],
    };
  }, [archive, selectedFile, directFile, localSummaries]);

  const activeSummary = documentData.existingSummary;
  const deliverables = useMemo(
    () => activeSummary?.deliverables || [],
    [activeSummary]
  );

  const commitSummaryUpdate = (updatedSummary: ConversationLogSummary) => {
    setLocalSummaries((prev) => ({
      ...prev,
      [documentData.name]: updatedSummary,
      [selectedFile]: updatedSummary,
    }));
    if (onSaveSummary) {
      onSaveSummary(documentData.name, updatedSummary);
    }
  };

  const handleSummarizeLog = async (targetTabAfter?: DocumentModalTab) => {
    if (
      !documentData.content ||
      documentData.content === 'No document content found for this source file.'
    ) {
      return;
    }
    if (targetTabAfter) {
      setRenderMode(targetTabAfter);
    } else if (renderMode !== 'summary' && renderMode !== 'deliverables') {
      setRenderMode('summary');
    }
    setIsSummarizing(true);
    setSummaryError(null);

    try {
      const generated = await summarizeConversationLog(
        documentData.name,
        documentData.content,
        documentData.origin
      );
      commitSummaryUpdate(generated);
      if (generated.deliverables && generated.deliverables.length > 0) {
        setMonolithDeliverableIndex(0);
      }
    } catch (err: any) {
      setSummaryError(
        err?.message || 'Failed to summarize conversation log with AI.'
      );
    } finally {
      setIsSummarizing(false);
    }
  };

  // Auto-trigger summarization if opened on 'summary' or 'deliverables' tab and no summary exists yet
  useEffect(() => {
    if (
      (renderMode === 'summary' || renderMode === 'deliverables') &&
      !activeSummary &&
      !isSummarizing &&
      !summaryError &&
      documentData.content &&
      documentData.content !== 'No document content found for this source file.'
    ) {
      handleSummarizeLog(renderMode);
    }
  }, [renderMode, selectedFile]);

  // Cross-link navigation: Jump from Summary to a specific Deliverable (or vice versa)
  const jumpToDeliverable = (deliverableId: string) => {
    setRenderMode('deliverables');
    setHighlightedDeliverableId(deliverableId);
    setTimeout(() => {
      const el = document.getElementById(`deliverable-card-${deliverableId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
    setTimeout(() => {
      setHighlightedDeliverableId((prev) =>
        prev === deliverableId ? null : prev
      );
    }, 3000);
  };

  const jumpToSummaryTimelineItem = (deliverableId: string) => {
    setRenderMode('summary');
    setHighlightedDeliverableId(deliverableId);
    setTimeout(() => {
      const el = document.getElementById(
        `summary-timeline-deliv-${deliverableId}`
      );
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    setTimeout(() => {
      setHighlightedDeliverableId((prev) =>
        prev === deliverableId ? null : prev
      );
    }, 3000);
  };

  const navigateToFileTarget = (
    targetFileName: string,
    mode: 'summary' | 'deliverables',
    deliverableId: string
  ) => {
    const norm = targetFileName.trim().toLowerCase();
    const matchedFile =
      fileList.find((f) => f.trim().toLowerCase() === norm) ||
      fileList.find(
        (f) =>
          f.toLowerCase().includes(norm) || norm.includes(f.toLowerCase())
      ) ||
      targetFileName;

    setSelectedFile(matchedFile);
    setRenderMode(mode);
    setHighlightedDeliverableId(deliverableId);

    setTimeout(() => {
      const domId =
        mode === 'summary'
          ? `summary-timeline-deliv-${deliverableId}`
          : `deliverable-card-${deliverableId}`;
      const el = document.getElementById(domId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 180);

    setTimeout(() => {
      setHighlightedDeliverableId((prev) =>
        prev === deliverableId ? null : prev
      );
    }, 3500);
  };

  // Build formatted Annex Markdown table & blocks for a single deliverable based on included/excluded keys
  const buildAnnexMarkdownBlock = (deliv: ConversationDeliverable): string => {
    const excluded = new Set(deliv.annex.excludedKeys || []);
    const tableRows: string[] = [];
    let codeSection = '';
    let latexSection = '';

    for (const def of ANNEX_FIELD_DEFINITIONS) {
      if (excluded.has(def.key)) continue;
      const val = String(deliv.annex[def.key] || '').trim();
      if (!val) continue;

      if (def.isCode) {
        codeSection = `\n### Complete Code (Annex)\n\`\`\`\n${val}\n\`\`\`\n`;
      } else if (def.isLatex) {
        latexSection = `\n### Complete LaTeX / Mathematical Formulation (Annex)\n${val}\n`;
      } else {
        const safeCell = val.replace(/\n+/g, ' ').replace(/\|/g, '\\|');
        tableRows.push(`| **${def.label}** | ${safeCell} |`);
      }
    }

    for (const custom of deliv.annex.customFields || []) {
      if (!custom.included) continue;
      const safeCell = custom.value.replace(/\n+/g, ' ').replace(/\|/g, '\\|');
      tableRows.push(`| **${custom.label}** | ${safeCell} |`);
    }

    const parts: string[] = [];
    if (tableRows.length > 0) {
      parts.push(
        `### Deliverable #${deliv.chronologicalIndex} Annex Metadata Table — ${deliv.title}`,
        `| Annex Field | Specification / Evaluation |`,
        `| :--- | :--- |`,
        ...tableRows
      );
    }
    if (latexSection) parts.push(latexSection.trim());
    if (codeSection) parts.push(codeSection.trim());
    return parts.join('\n');
  };

  // Build the final copy-pasteable payload string for a Deliverable (joining the Annex Table if joinAnnexIntoPayload is enabled or forceJoin is true)
  const buildDeliverableCopyPayload = (
    deliv: ConversationDeliverable,
    forceJoin?: boolean
  ): string => {
    const shouldJoin =
      forceJoin !== undefined ? forceJoin : Boolean(deliv.joinAnnexIntoPayload);
    const header = `# DELIVERABLE #${deliv.chronologicalIndex}: ${deliv.title} [${deliv.deliverableType}]`;
    const contextBlock = [
      `> **Context Before:** ${deliv.contextBefore}`,
      `> **Delta from Previous Deliverable:** ${deliv.deltaFromPrevious}`,
      `> **Context After:** ${deliv.contextAfter}`,
    ].join('\n');

    if (!shouldJoin) {
      return `${header}\n\n${deliv.copyPastePayload}`;
    }

    const annexBlock = buildAnnexMarkdownBlock(deliv);
    return [
      header,
      contextBlock,
      annexBlock,
      `### Deliverable Copy-Pasteable Payload`,
      deliv.copyPastePayload,
    ]
      .filter(Boolean)
      .join('\n\n---\n\n');
  };

  // Toggle whether a specific Annex row is included (+) or subtracted (-) from the joined payload
  const handleToggleAnnexRow = (deliverableId: string, fieldKey: string) => {
    if (!activeSummary) return;
    const updatedDeliverables = (activeSummary.deliverables || []).map((d) => {
      if (d.id !== deliverableId) return d;
      const currentExcluded = new Set(d.annex.excludedKeys || []);
      if (currentExcluded.has(fieldKey)) {
        currentExcluded.delete(fieldKey);
      } else {
        currentExcluded.add(fieldKey);
      }
      return {
        ...d,
        annex: {
          ...d.annex,
          excludedKeys: Array.from(currentExcluded),
        },
      };
    });
    commitSummaryUpdate({
      ...activeSummary,
      deliverables: updatedDeliverables,
    });
  };

  // Include all or subtract all Annex rows for a deliverable
  const handleSetAllAnnexRows = (deliverableId: string, includeAll: boolean) => {
    if (!activeSummary) return;
    const updatedDeliverables = (activeSummary.deliverables || []).map((d) => {
      if (d.id !== deliverableId) return d;
      return {
        ...d,
        annex: {
          ...d.annex,
          excludedKeys: includeAll
            ? []
            : ANNEX_FIELD_DEFINITIONS.map((def) => def.key),
          customFields: (d.annex.customFields || []).map((cf) => ({
            ...cf,
            included: includeAll,
          })),
        },
      };
    });
    commitSummaryUpdate({
      ...activeSummary,
      deliverables: updatedDeliverables,
    });
  };

  // Add a custom row to a deliverable's Annex table
  const handleAddCustomAnnexField = (deliverableId: string) => {
    if (!activeSummary) return;
    const label = (newCustomFieldLabels[deliverableId] || '').trim();
    const value = (newCustomFieldValues[deliverableId] || '').trim();
    if (!label || !value) return;

    const updatedDeliverables = (activeSummary.deliverables || []).map((d) => {
      if (d.id !== deliverableId) return d;
      return {
        ...d,
        annex: {
          ...d.annex,
          customFields: [
            ...(d.annex.customFields || []),
            {
              id: `custom-${Date.now()}`,
              label,
              value,
              included: true,
            },
          ],
        },
      };
    });
    commitSummaryUpdate({
      ...activeSummary,
      deliverables: updatedDeliverables,
    });
    setNewCustomFieldLabels((prev) => ({ ...prev, [deliverableId]: '' }));
    setNewCustomFieldValues((prev) => ({ ...prev, [deliverableId]: '' }));
  };

  const handleToggleCustomAnnexField = (
    deliverableId: string,
    customFieldId: string
  ) => {
    if (!activeSummary) return;
    const updatedDeliverables = (activeSummary.deliverables || []).map((d) => {
      if (d.id !== deliverableId) return d;
      return {
        ...d,
        annex: {
          ...d.annex,
          customFields: (d.annex.customFields || []).map((cf) =>
            cf.id === customFieldId ? { ...cf, included: !cf.included } : cf
          ),
        },
      };
    });
    commitSummaryUpdate({
      ...activeSummary,
      deliverables: updatedDeliverables,
    });
  };

  const handleRemoveCustomAnnexField = (
    deliverableId: string,
    customFieldId: string
  ) => {
    if (!activeSummary) return;
    const updatedDeliverables = (activeSummary.deliverables || []).map((d) => {
      if (d.id !== deliverableId) return d;
      return {
        ...d,
        annex: {
          ...d.annex,
          customFields: (d.annex.customFields || []).filter(
            (cf) => cf.id !== customFieldId
          ),
        },
      };
    });
    commitSummaryUpdate({
      ...activeSummary,
      deliverables: updatedDeliverables,
    });
  };

  // Toggle "Join Annex Table into Payload" for easy 2-click copy
  const handleToggleJoinAnnexIntoPayload = (
    deliverableId: string,
    forceValue?: boolean
  ) => {
    if (!activeSummary) return;
    const updatedDeliverables = (activeSummary.deliverables || []).map((d) => {
      if (d.id !== deliverableId) return d;
      const nextVal =
        forceValue !== undefined ? forceValue : !d.joinAnnexIntoPayload;
      return {
        ...d,
        joinAnnexIntoPayload: nextVal,
      };
    });
    commitSummaryUpdate({
      ...activeSummary,
      deliverables: updatedDeliverables,
    });
  };

  // Copy single deliverable payload (either current state or forced joined state)
  const handleCopySingleDeliverable = async (
    deliv: ConversationDeliverable,
    forceJoin?: boolean
  ) => {
    try {
      if (forceJoin === true && !deliv.joinAnnexIntoPayload) {
        handleToggleJoinAnnexIntoPayload(deliv.id, true);
      }
      const text = buildDeliverableCopyPayload(deliv, forceJoin);
      await navigator.clipboard.writeText(text);
      setCopiedDeliverableId(deliv.id);
      setTimeout(() => setCopiedDeliverableId(null), 2200);
    } catch {}
  };

  // Copy ALL deliverables in chronological order (with option to join all Annex tables)
  const handleCopyAllDeliverables = async (joinAllAnnexes: boolean) => {
    if (!deliverables.length) return;
    try {
      const indexBlock = [
        `# MASTER DELIVERABLES INDEX — ${activeSummary?.title || documentData.name}`,
        `**Origin Thread:** ${documentData.name} | **Platform:** ${activeSummary?.platformDetected} | **Total Deliverables:** ${deliverables.length}`,
        '',
        ...deliverables.map(
          (d) =>
            `${d.chronologicalIndex}. **${d.title}** [${d.deliverableType}] — ${d.shortDescription}`
        ),
      ].join('\n');

      const bodyBlocks = deliverables.map((d) =>
        buildDeliverableCopyPayload(d, joinAllAnnexes ? true : undefined)
      );

      const fullExport = [indexBlock, ...bodyBlocks].join(
        '\n\n================================================================================\n\n'
      );

      await navigator.clipboard.writeText(fullExport);
      setCopiedAllStatus(
        joinAllAnnexes
          ? `Copied All ${deliverables.length} Deliverables + Joined Annex Tables!`
          : `Copied All ${deliverables.length} Deliverables!`
      );
      setTimeout(() => setCopiedAllStatus(null), 3000);
    } catch {}
  };

  const handleToggleActionItem = (actionId: string) => {
    if (!activeSummary) return;
    const updatedSummary: ConversationLogSummary = {
      ...activeSummary,
      actionItems: activeSummary.actionItems.map((item) =>
        item.id === actionId ? { ...item, completed: !item.completed } : item
      ),
    };
    commitSummaryUpdate(updatedSummary);
  };

  const formatSummaryAsMarkdown = (summary: ConversationLogSummary): string => {
    const lines: string[] = [
      `# ${summary.title}`,
      `**Platform Detected:** ${summary.platformDetected} | **Summarized At:** ${new Date(
        summary.generatedAt
      ).toLocaleString()} | **Source:** \`${documentData.name}\``,
      '',
      `## Executive Summary`,
      summary.executiveSummary,
      '',
      `## Chronological Deliverables & Delta Timeline (${(summary.deliverables || []).length})`,
      ...(summary.deliverables || []).map(
        (d) =>
          `### Deliverable #${d.chronologicalIndex}: ${d.title} [${d.deliverableType}]\n- **Summary:** ${d.shortDescription}\n- **Context Before:** ${d.contextBefore}\n- **Delta from Previous:** ${d.deltaFromPrevious}\n- **Context After:** ${d.contextAfter}`
      ),
      '',
      `## Main Points (${summary.mainPoints.length})`,
      ...summary.mainPoints.map(
        (mp, i) =>
          `${i + 1}. **${mp.topic}**${mp.category ? ` _[${mp.category}]_` : ''}: ${mp.summary}`
      ),
      '',
      `## Decisions Discussed (${summary.decisions.length})`,
      ...summary.decisions.map(
        (d, i) =>
          `### ${i + 1}. ${d.decision}\n- **Rationale:** ${d.rationale}\n- **Impact:** ${d.impact}`
      ),
      '',
      `## Action Items (${summary.actionItems.length})`,
      ...summary.actionItems.map(
        (a) =>
          `- [${a.completed ? 'x' : ' '}] **[${a.priority}]** ${a.task}${
            a.suggestedOwner ? ` _(Owner: ${a.suggestedOwner})_` : ''
          }${a.context ? ` — ${a.context}` : ''}`
      ),
    ];
    if (summary.keyEntitiesMentioned.length > 0) {
      lines.push(
        '',
        `## Key Entities & Frameworks Mentioned`,
        summary.keyEntitiesMentioned.map((e) => `\`${e}\``).join(', ')
      );
    }
    return lines.join('\n');
  };

  const highlightedRawContent = useMemo(() => {
    const tokens = parseSearchTokens(searchTerm);
    if (tokens.length === 0) return documentData.content;
    const segments = splitHighlightSegments(documentData.content, tokens);
    return segments.map((seg, idx) =>
      seg.matched ? (
        <mark
          key={idx}
          className="bg-gold/40 text-parchment px-1 rounded-sm font-bold"
        >
          {seg.text}
        </mark>
      ) : (
        <React.Fragment key={idx}>{seg.text}</React.Fragment>
      )
    );
  }, [documentData.content, searchTerm]);

  const handleCopy = async () => {
    try {
      if (renderMode === 'deliverables' && deliverables.length > 0) {
        await handleCopyAllDeliverables(true);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      }
      const textToCopy =
        renderMode === 'summary' && activeSummary
          ? formatSummaryAsMarkdown(activeSummary)
          : documentData.content;
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleDownload = () => {
    const isSummaryDownload =
      (renderMode === 'summary' || renderMode === 'deliverables') &&
      activeSummary;
    const payload =
      renderMode === 'deliverables' && deliverables.length > 0
        ? deliverables
            .map((d) => buildDeliverableCopyPayload(d, true))
            .join('\n\n========================================\n\n')
        : isSummaryDownload
        ? formatSummaryAsMarkdown(activeSummary)
        : documentData.content;
    const blob = new Blob([payload], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    if (renderMode === 'deliverables' && activeSummary) {
      a.download = `${documentData.name.replace(/\.[^/.]+$/, '')}_Deliverables_Annex.md`;
    } else if (isSummaryDownload) {
      a.download = `${documentData.name.replace(/\.[^/.]+$/, '')}_AI_Summary.md`;
    } else {
      a.download =
        documentData.name.endsWith('.txt') || documentData.name.endsWith('.md')
          ? documentData.name
          : `${documentData.name}.txt`;
    }
    a.click();
    URL.revokeObjectURL(url);
  };

  const getPriorityBadgeStyle = (priority: 'High' | 'Medium' | 'Low') => {
    if (priority === 'High') {
      return 'bg-rose-950/70 border-rose-500/50 text-rose-300';
    }
    if (priority === 'Medium') {
      return 'bg-amber-950/70 border-amber-500/50 text-amber-300';
    }
    return 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300';
  };

  // Helper to render clickable deliverable cross-link chips inside Summary items
  const renderDeliverableCrossLinks = (linkedIds?: string[]) => {
    if (!linkedIds || linkedIds.length === 0 || deliverables.length === 0) {
      return null;
    }
    const matched = deliverables.filter((d) => linkedIds.includes(d.id));
    if (matched.length === 0) return null;

    return (
      <div className="mt-2 pt-2 border-t border-white/5 flex flex-wrap items-center gap-1.5">
        <span className="text-[9px] font-mono uppercase tracking-widest text-gold/70 flex items-center gap-1">
          <LinkIcon className="w-2.5 h-2.5" /> Linked Deliverables:
        </span>
        {matched.map((deliv) => (
          <button
            key={deliv.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              jumpToDeliverable(deliv.id);
            }}
            className="px-2 py-0.5 text-[9px] font-mono uppercase tracking-wider bg-gold/15 hover:bg-gold/30 border border-gold/40 text-gold rounded-sm cursor-pointer transition-all"
          >
            → #{deliv.chronologicalIndex}: {deliv.title}
          </button>
        ))}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-7xl max-h-[94vh] bg-void border border-gold/40 rounded-sm shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-charcoal/80 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-sm bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
              <FileTextIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono uppercase tracking-widest text-gold">
                  Source Document • AI Summary • Cross-Linked Deliverables & Annex
                </span>
                {documentData.origin && (
                  <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-white/5 border border-white/10 text-slate-400 rounded-sm">
                    {documentData.origin}
                  </span>
                )}
                {activeSummary && (
                  <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 rounded-sm">
                    {activeSummary.platformDetected} • {deliverables.length} Deliverables
                  </span>
                )}
              </div>
              <h3 className="text-lg sm:text-xl font-display text-parchment truncate">
                {documentData.name}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Tabs: Raw | Markdown | AI Log Summary | Deliverables & Annex (Right Next to Summary) */}
            <div className="flex items-center bg-void border border-white/15 rounded-sm p-0.5">
              <button
                type="button"
                onClick={() => setRenderMode('raw')}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer transition-all ${
                  renderMode === 'raw'
                    ? 'bg-gold/20 text-gold border border-gold/40'
                    : 'text-slate-400 hover:text-parchment'
                }`}
              >
                Raw Text
              </button>
              <button
                type="button"
                onClick={() => setRenderMode('markdown')}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer transition-all ${
                  renderMode === 'markdown'
                    ? 'bg-gold/20 text-gold border border-gold/40'
                    : 'text-slate-400 hover:text-parchment'
                }`}
              >
                Markdown
              </button>
              <button
                type="button"
                onClick={() => setRenderMode('summary')}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 cursor-pointer transition-all ${
                  renderMode === 'summary'
                    ? 'bg-gold/25 text-gold border border-gold/50 shadow-[0_0_12px_rgba(212,175,55,0.2)]'
                    : 'text-gold/80 hover:text-gold'
                }`}
              >
                <SparklesIcon className="w-3 h-3" />
                AI Log Summary
              </button>
              <button
                type="button"
                onClick={() => setRenderMode('deliverables')}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 cursor-pointer transition-all ${
                  renderMode === 'deliverables'
                    ? 'bg-emerald-900/40 text-emerald-300 border border-emerald-400/60 shadow-[0_0_12px_rgba(16,185,129,0.25)]'
                    : 'text-emerald-400/80 hover:text-emerald-300'
                }`}
              >
                <LayersIcon className="w-3 h-3" />
                Deliverables & Annex ({deliverables.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSummarizeLog()}
              disabled={isSummarizing}
              className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest border border-gold bg-gold/15 text-gold hover:bg-gold/25 disabled:opacity-50 rounded-sm flex items-center gap-1.5 cursor-pointer shadow-[0_0_15px_rgba(212,175,55,0.15)]"
            >
              <SparklesIcon
                className={`w-3.5 h-3.5 ${isSummarizing ? 'animate-spin' : ''}`}
              />
              {isSummarizing
                ? 'Extracting Summary & Deliverables...'
                : activeSummary
                ? 'Re-Extract Summary & Deliverables'
                : 'Extract Summary & Deliverables'}
            </button>

            <button
              onClick={handleCopy}
              className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest border border-white/15 bg-void text-slate-300 hover:border-gold/40 hover:text-gold rounded-sm cursor-pointer"
            >
              {copied
                ? 'Copied!'
                : renderMode === 'deliverables'
                ? 'Copy All Deliverables'
                : renderMode === 'summary' && activeSummary
                ? 'Copy Summary'
                : 'Copy Text'}
            </button>
            <button
              onClick={handleDownload}
              className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest border border-gold/30 bg-gold/10 text-gold hover:bg-gold/20 rounded-sm flex items-center gap-1.5 cursor-pointer"
            >
              <DownloadIcon className="w-3.5 h-3.5" />
              {renderMode === 'deliverables'
                ? 'Export Deliverables'
                : renderMode === 'summary' && activeSummary
                ? 'Export Summary'
                : 'Download'}
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-parchment cursor-pointer"
              title="Close Document Reader"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* File Switcher & Search Bar */}
        <div className="p-3 px-5 border-b border-white/10 bg-void/90 flex flex-wrap items-center justify-between gap-3">
          <div
            ref={fileSwitcherScrollRef}
            className="flex items-center gap-2 overflow-x-auto max-w-full pb-1"
          >
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500 shrink-0">
              Source Files ({fileSwitcherPagination.visibleItems.length}/{fileList.length}):
            </span>
            {fileSwitcherPagination.visibleItems.map((fname) => {
              const hasFileSummary = Boolean(
                localSummaries[fname] ||
                  archive.conversationSummaries?.[fname] ||
                  (archive.sourceDocuments || []).find((d) => d.name === fname)
                    ?.summary
              );
              return (
                <button
                  key={fname}
                  onClick={() => {
                    setSelectedFile(fname);
                    setSummaryError(null);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded-sm border truncate max-w-[240px] shrink-0 cursor-pointer transition-all flex items-center gap-1.5 ${
                    selectedFile === fname
                      ? 'bg-gold/20 border-gold text-gold'
                      : 'bg-charcoal/50 border-white/10 text-slate-400 hover:text-parchment'
                  }`}
                  title={fname}
                >
                  {hasFileSummary && (
                    <SparklesIcon className="w-3 h-3 text-gold shrink-0" />
                  )}
                  <span className="truncate">{fname}</span>
                </button>
              );
            })}
            {fileSwitcherPagination.hasMore && (
              <div
                ref={fileSwitcherPagination.sentinelRef}
                className="shrink-0 flex items-center"
              >
                <button
                  type="button"
                  onClick={fileSwitcherPagination.loadMore}
                  className="px-2.5 py-1 text-[10px] font-mono rounded-sm border border-gold/30 bg-gold/10 text-gold hover:bg-gold/20 cursor-pointer shrink-0"
                >
                  +{fileSwitcherPagination.remainingCount} more
                </button>
              </div>
            )}
          </div>

          {renderMode !== 'summary' && renderMode !== 'deliverables' && (
            <div className="relative w-full sm:w-64">
              <SearchIcon className="w-3.5 h-3.5 text-gold/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Find in full document..."
                className="w-full bg-charcoal border border-white/15 rounded-sm pl-8 pr-3 py-1.5 text-xs font-mono text-parchment focus:outline-none focus:border-gold"
              />
            </div>
          )}
        </div>

        {/* Main Body */}
        <div className="flex-grow overflow-y-auto p-6 bg-void custom-scrollbar">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-widest text-slate-500 border-b border-white/5 pb-2">
            <span>
              Character Length: {documentData.content.length.toLocaleString()} chars
            </span>
            <span>
              {renderMode === 'summary'
                ? 'AI Conversation Summary (Cross-Linked to Chronological Deliverables & Delta Timeline)'
                : renderMode === 'deliverables'
                ? 'Chronological Deliverables Index • Interactive Annex Tables • 2-Click Copy Payloads'
                : documentData.isReconstructed
                ? 'Reconstructed from Complete Archive Snippets'
                : 'Complete Unabridged Source File'}
            </span>
          </div>

          {/* LOADING / ERROR STATES FOR SUMMARY & DELIVERABLES */}
          {(renderMode === 'summary' || renderMode === 'deliverables') &&
            isSummarizing && (
              <div className="p-12 border border-gold/30 bg-charcoal/40 rounded-sm flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-12 h-12 rounded-full border border-dashed border-gold flex items-center justify-center bg-gold/10 animate-spin">
                  <SparklesIcon className="w-6 h-6 text-gold" />
                </div>
                <div>
                  <h4 className="text-lg font-display uppercase tracking-widest text-parchment">
                    Extracting Cross-Linked Summary, Chronological Deliverables & Annex Tables...
                  </h4>
                  <p className="text-xs font-mono text-slate-400 mt-1">
                    Analyzing {documentData.content.length.toLocaleString()} characters from &ldquo;{documentData.name}&rdquo; to distill Main Points, Decisions, Action Items, Before/After Delta Context, and Complete Deliverable Payloads.
                  </p>
                </div>
              </div>
            )}

          {(renderMode === 'summary' || renderMode === 'deliverables') &&
            summaryError &&
            !isSummarizing && (
              <div className="p-5 border border-rose-500/40 bg-rose-950/30 rounded-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="text-xs font-mono text-rose-300">
                  {summaryError}
                </div>
                <button
                  type="button"
                  onClick={() => handleSummarizeLog()}
                  className="px-4 py-2 bg-gold/20 border border-gold text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer shrink-0"
                >
                  Retry Extraction
                </button>
              </div>
            )}

          {/* ================================================================= */}
          {/* TAB 1: AI CONVERSATION SUMMARY (WITH CROSS-LINKS & DELTA TIMELINE) */}
          {/* ================================================================= */}
          {renderMode === 'summary' && !isSummarizing && activeSummary && (
            <div className="space-y-6 animate-fade-in">
              {/* Executive Summary Banner */}
              <div className="p-5 bg-charcoal/70 border border-gold/40 rounded-sm relative overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest bg-gold/20 border border-gold/50 text-gold rounded-sm">
                      {activeSummary.platformDetected}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      Generated {new Date(activeSummary.generatedAt).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRenderMode('deliverables')}
                      className="px-3 py-1.5 bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-400/60 text-emerald-300 text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 cursor-pointer transition-all"
                    >
                      <LayersIcon className="w-3.5 h-3.5" />
                      Open Cross-Linked Deliverables & Annex ({deliverables.length}) →
                    </button>

                    {onExportActionItemsToQueue &&
                      activeSummary.actionItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onExportActionItemsToQueue(
                              documentData.name,
                              activeSummary
                            );
                            setExportedQueueFeedback(true);
                            setTimeout(
                              () => setExportedQueueFeedback(false),
                              3000
                            );
                          }}
                          className="px-3 py-1.5 bg-gold/15 hover:bg-gold/25 border border-gold/50 text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 cursor-pointer transition-all"
                        >
                          <RocketIcon className="w-3.5 h-3.5" />
                          {exportedQueueFeedback
                            ? 'Pushed Action Items to Work Queue!'
                            : `Push ${activeSummary.actionItems.length} Action Items to Work Queue`}
                        </button>
                      )}
                  </div>
                </div>

                <h2 className="text-xl sm:text-2xl font-display text-parchment uppercase tracking-wide mb-2">
                  {activeSummary.title}
                </h2>
                <p className="text-xs sm:text-sm font-mono text-slate-200 leading-relaxed">
                  {activeSummary.executiveSummary}
                </p>

                {activeSummary.keyEntitiesMentioned.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                    <span className="text-[9px] font-mono uppercase tracking-widest text-gold/80 mr-1">
                      Key Concepts & Entities:
                    </span>
                    {activeSummary.keyEntitiesMentioned.map((entity, i) => (
                      <span
                        key={i}
                        className="text-[10px] font-mono px-2 py-0.5 bg-void border border-white/10 text-slate-300 rounded-sm"
                      >
                        {entity}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* CHRONOLOGICAL DELIVERABLE EVOLUTION & DELTA TIMELINE IN SUMMARY */}
              {deliverables.length > 0 && (
                <div className="bg-charcoal/50 border border-emerald-500/30 rounded-sm p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-400">
                        Cross-Linked Deliverable Evolution Timeline
                      </span>
                      <h3 className="text-base font-display uppercase tracking-wider text-parchment">
                        Deliverables in Chronological Thread Order (Before • Delta • After)
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRenderMode('deliverables')}
                      className="px-3 py-1 text-[10px] font-mono uppercase tracking-widest bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/50 rounded-sm cursor-pointer"
                    >
                      View Full Deliverables & Annex Tables →
                    </button>
                  </div>

                  <div className="space-y-4">
                    {deliverables.map((deliv, idx) => {
                      const prevDeliv = idx > 0 ? deliverables[idx - 1] : null;
                      const nextDeliv =
                        idx < deliverables.length - 1 ? deliverables[idx + 1] : null;
                      const isHighlighted = highlightedDeliverableId === deliv.id;

                      return (
                        <div
                          key={deliv.id}
                          id={`summary-timeline-deliv-${deliv.id}`}
                          className={`p-4 rounded-sm border transition-all ${
                            isHighlighted
                              ? 'bg-emerald-950/40 border-gold shadow-[0_0_20px_rgba(212,175,55,0.25)]'
                              : 'bg-void/90 border-white/10 hover:border-emerald-500/40'
                          }`}
                        >
                          {/* Delta Connector from Previous Deliverable */}
                          <div className="mb-3 p-2.5 bg-charcoal/70 border-l-2 border-gold rounded-r-sm text-xs font-mono">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                              <span className="text-[10px] uppercase tracking-widest text-gold font-bold">
                                {prevDeliv
                                  ? `Δ Delta from Deliverable #${prevDeliv.chronologicalIndex} (${prevDeliv.title}) → Deliverable #${deliv.chronologicalIndex}`
                                  : `Δ Origin Baseline (Deliverable #1)`}
                              </span>
                              {prevDeliv && (
                                <button
                                  type="button"
                                  onClick={() => jumpToDeliverable(prevDeliv.id)}
                                  className="text-[9px] text-gold/80 hover:text-gold underline cursor-pointer"
                                >
                                  ← Inspect #{prevDeliv.chronologicalIndex}
                                </button>
                              )}
                            </div>
                            <p className="text-slate-300 text-[11px] leading-relaxed">
                              {deliv.deltaFromPrevious}
                            </p>
                          </div>

                          {/* Before -> Deliverable Card -> After */}
                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-stretch">
                            {/* Context Before */}
                            <div className="p-3 bg-charcoal/40 border border-white/10 rounded-sm flex flex-col justify-between">
                              <div>
                                <div className="text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                  1. Context Summarized Before
                                </div>
                                <p className="text-[11px] font-mono text-slate-300 leading-relaxed">
                                  {deliv.contextBefore}
                                </p>
                              </div>
                            </div>

                            {/* Central Cross-Linked Deliverable Node */}
                            <div className="p-3.5 bg-emerald-950/30 border border-emerald-500/40 rounded-sm flex flex-col justify-between">
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span className="px-2 py-0.5 text-[9px] font-mono uppercase bg-emerald-900/50 border border-emerald-400/40 text-emerald-300 rounded-sm">
                                    Deliverable #{deliv.chronologicalIndex} • {deliv.deliverableType}
                                  </span>
                                  <span className="text-[9px] font-mono text-gold">
                                    Monetization: {deliv.annex.monetizationEase.split(' ')[0]}
                                  </span>
                                </div>
                                <h4 className="text-sm font-display uppercase text-parchment mt-1">
                                  {deliv.title}
                                </h4>
                                <p className="text-[11px] font-mono text-slate-300 mt-1 leading-relaxed">
                                  {deliv.shortDescription}
                                </p>
                              </div>

                              <div className="mt-3 pt-2 border-t border-emerald-500/20 flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => jumpToDeliverable(deliv.id)}
                                  className="w-full px-3 py-1.5 bg-gold/20 hover:bg-gold/30 border border-gold text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer text-center"
                                >
                                  Open Deliverable #{deliv.chronologicalIndex}, Annex & Copy Payload →
                                </button>
                              </div>
                            </div>

                            {/* Context After */}
                            <div className="p-3 bg-charcoal/40 border border-white/10 rounded-sm flex flex-col justify-between">
                              <div>
                                <div className="text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                                  3. Context Summarized After
                                </div>
                                <p className="text-[11px] font-mono text-slate-300 leading-relaxed">
                                  {deliv.contextAfter}
                                </p>
                              </div>
                              {nextDeliv && (
                                <div className="mt-2 pt-2 border-t border-white/5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => jumpToDeliverable(nextDeliv.id)}
                                    className="text-[9px] font-mono text-emerald-400 hover:underline cursor-pointer"
                                  >
                                    Leads into Deliverable #{nextDeliv.chronologicalIndex}: {nextDeliv.title} →
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Main Points & Decisions Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* MAIN POINTS */}
                <div className="bg-charcoal/40 border border-white/10 rounded-sm p-5 flex flex-col">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
                    <div className="flex items-center gap-2">
                      <ListIcon className="w-4 h-4 text-gold" />
                      <h3 className="text-sm font-display uppercase tracking-wider text-parchment">
                        Main Points Discussed
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 bg-gold/15 border border-gold/30 text-gold rounded-sm">
                      {activeSummary.mainPoints.length} Points
                    </span>
                  </div>

                  <div className="space-y-3">
                    {activeSummary.mainPoints.map((mp, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 bg-void/90 border border-white/10 hover:border-gold/30 rounded-sm transition-all"
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <span className="text-xs font-mono font-bold text-gold">
                            {idx + 1}. {mp.topic}
                          </span>
                          {mp.category && (
                            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-charcoal border border-white/10 text-slate-400 rounded-sm shrink-0">
                              {mp.category}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-slate-300 leading-relaxed">
                          {mp.summary}
                        </p>
                        {renderDeliverableCrossLinks(mp.linkedDeliverableIds)}
                      </div>
                    ))}
                  </div>
                </div>

                {/* DECISIONS MADE */}
                <div className="bg-charcoal/40 border border-white/10 rounded-sm p-5 flex flex-col">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
                    <div className="flex items-center gap-2">
                      <CheckIcon className="w-4 h-4 text-emerald-400" />
                      <h3 className="text-sm font-display uppercase tracking-wider text-parchment">
                        Decisions & Conclusions
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 rounded-sm">
                      {activeSummary.decisions.length} Decisions
                    </span>
                  </div>

                  {activeSummary.decisions.length === 0 ? (
                    <p className="text-xs font-mono text-slate-500 italic">
                      No explicit decisions recorded in this segment.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activeSummary.decisions.map((dec, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 bg-void/90 border border-emerald-500/20 hover:border-emerald-500/40 rounded-sm transition-all space-y-1.5"
                        >
                          <div className="text-xs font-mono font-bold text-emerald-300">
                            {dec.decision}
                          </div>
                          <div className="text-[11px] font-mono text-slate-300">
                            <span className="text-slate-500 uppercase text-[9px] tracking-wider mr-1.5">
                              Rationale:
                            </span>
                            {dec.rationale}
                          </div>
                          <div className="text-[11px] font-mono text-gold/90">
                            <span className="text-slate-500 uppercase text-[9px] tracking-wider mr-1.5">
                              Impact:
                            </span>
                            {dec.impact}
                          </div>
                          {renderDeliverableCrossLinks(dec.linkedDeliverableIds)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ACTION ITEMS SECTION */}
              <div className="bg-charcoal/50 border border-gold/30 rounded-sm p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 mb-4">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-gold">
                      Executable Follow-Ups
                    </div>
                    <h3 className="text-base font-display uppercase tracking-wider text-parchment">
                      Action Items (
                      {activeSummary.actionItems.filter((a) => a.completed).length}/
                      {activeSummary.actionItems.length} Completed)
                    </h3>
                  </div>

                  <span className="text-[10px] font-mono text-slate-400">
                    Click any action item to toggle completion status
                  </span>
                </div>

                {activeSummary.actionItems.length === 0 ? (
                  <p className="text-xs font-mono text-slate-500 italic">
                    No action items extracted from this conversation log.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeSummary.actionItems.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => handleToggleActionItem(item.id)}
                        className={`p-3.5 rounded-sm border transition-all cursor-pointer flex items-start gap-3 ${
                          item.completed
                            ? 'bg-void/40 border-emerald-500/30 opacity-70'
                            : 'bg-void/90 border-white/15 hover:border-gold/40'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(item.completed)}
                          onChange={() => {}}
                          className="mt-0.5 accent-[#d4af37] w-4 h-4 shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0 flex-grow space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span
                              className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded-sm border ${getPriorityBadgeStyle(
                                item.priority
                              )}`}
                            >
                              {item.priority} Priority
                            </span>
                            {item.suggestedOwner && (
                              <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-charcoal border border-white/10 text-gold/80 rounded-sm">
                                Owner: {item.suggestedOwner}
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-xs font-mono leading-relaxed ${
                              item.completed
                                ? 'line-through text-slate-500'
                                : 'text-parchment font-medium'
                            }`}
                          >
                            {item.task}
                          </p>
                          {item.context && (
                            <p className="text-[11px] font-mono text-slate-400">
                              {item.context}
                            </p>
                          )}
                          {renderDeliverableCrossLinks(item.linkedDeliverableIds)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: DELIVERABLES & ANNEX (COLLAPSIBLE MASTER INDEX + CHRONOLOGICAL DELIVERABLES + ADD/SUBTRACT ANNEX TABLE + 2-CLICK COPY) */}
          {/* ================================================================= */}
          {renderMode === 'deliverables' && !isSummarizing && activeSummary && (
            <div className="space-y-8 animate-fade-in">
              {/* Top Global Deliverables Action Bar */}
              <div className="p-5 bg-charcoal/80 border border-gold/40 rounded-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 text-[9px] font-mono uppercase tracking-widest bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 rounded-sm">
                      Chronological Thread Extraction
                    </span>
                    <button
                      type="button"
                      onClick={() => setRenderMode('summary')}
                      className="text-[10px] font-mono uppercase tracking-widest text-gold hover:underline cursor-pointer"
                    >
                      ← Back to AI Conversation Summary
                    </button>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-display text-parchment uppercase tracking-wide mt-1">
                    Extracted Deliverables & Technical Annex ({deliverables.length})
                  </h2>
                  <p className="text-xs font-mono text-slate-400 mt-0.5">
                    Start with the collapsible Master Index below, then inspect each deliverable in chronological order of the origin thread. Add (+) or subtract (-) Annex Table rows above each payload, join the Annex Table into the payload, or copy all deliverables at once.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyAllDeliverables(false)}
                    disabled={deliverables.length === 0}
                    className="px-3.5 py-2 bg-void hover:border-gold border border-gold/40 text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer transition-all"
                  >
                    Copy All Deliverables (Payloads Only)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyAllDeliverables(true)}
                    disabled={deliverables.length === 0}
                    className="px-4 py-2 bg-emerald-900/30 hover:bg-emerald-900/50 border border-emerald-400 text-emerald-300 text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.2)] transition-all"
                  >
                    Join All Annexes & Copy All Deliverables ({deliverables.length})
                  </button>
                </div>
              </div>

              {copiedAllStatus && (
                <div className="p-3 bg-emerald-950/60 border border-emerald-400/60 rounded-sm text-xs font-mono text-emerald-300 flex items-center justify-between">
                  <span>✓ {copiedAllStatus}</span>
                  <button
                    type="button"
                    onClick={() => setCopiedAllStatus(null)}
                    className="text-[10px] uppercase tracking-widest text-slate-400 hover:text-parchment"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* INTERACTIVE DELIVERABLE TIMELINE • KNOWLEDGE DELTAS GRAPH WITH SUGGESTIONS • EXPORT SUITE */}
              <DeliverablesDeltaSuite
                summary={activeSummary}
                documentName={documentData.name}
                onUpdateSummary={commitSummaryUpdate}
                onJumpToDeliverableCard={jumpToDeliverable}
                onPromoteDeliverablesToBrain={
                  onPromoteDeliverablesToBrain
                    ? (delivs, deltas) =>
                        onPromoteDeliverablesToBrain(
                          documentData.name,
                          delivs,
                          deltas
                        )
                    : undefined
                }
              />

              {/* 1. COLLAPSIBLE MASTER INDEX OF ALL DELIVERABLES */}
              <div className="bg-charcoal/50 border border-gold/30 rounded-sm overflow-hidden">
                <div
                  onClick={() => setIsMasterIndexOpen(!isMasterIndexOpen)}
                  className="p-4 bg-charcoal/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-charcoal transition-all"
                >
                  <div className="flex items-center gap-2.5">
                    <ChevronDownIcon
                      className={`w-4 h-4 text-gold transition-transform ${
                        isMasterIndexOpen ? 'rotate-180' : ''
                      }`}
                    />
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-gold">
                        Section I • Master Index
                      </span>
                      <h3 className="text-base font-display uppercase tracking-wider text-parchment">
                        Collapsible Index of All Deliverables ({deliverables.length} in Chronological Order)
                      </h3>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const allExpanded: Record<string, boolean> = {};
                        deliverables.forEach((d) => {
                          allExpanded[d.id] = true;
                        });
                        setExpandedIndexDescriptions(allExpanded);
                        setIsMasterIndexOpen(true);
                      }}
                      className="px-2.5 py-1 text-[9px] font-mono uppercase border border-white/15 text-slate-300 hover:border-gold/40 hover:text-gold rounded-sm cursor-pointer"
                    >
                      Expand All Descriptions
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedIndexDescriptions({})}
                      className="px-2.5 py-1 text-[9px] font-mono uppercase border border-white/15 text-slate-400 hover:text-parchment rounded-sm cursor-pointer"
                    >
                      Collapse All Descriptions
                    </button>
                  </div>
                </div>

                {isMasterIndexOpen && (
                  <div className="p-4 space-y-2.5 bg-void/70">
                    {deliverables.length > 0 && activeSummary && (
                      <DeliverableDeltasTable
                        summary={activeSummary}
                        archive={archive}
                        currentFileName={documentData.name}
                        sessionSummaries={localSummaries}
                        onUpdateSummary={commitSummaryUpdate}
                        onJumpToDeliverable={jumpToDeliverable}
                        onJumpToSummaryContext={jumpToSummaryTimelineItem}
                        onNavigateToFileTarget={navigateToFileTarget}
                      />
                    )}
                    {deliverables.length === 0 ? (
                      <p className="text-xs font-mono text-slate-500 italic">
                        No deliverables extracted yet. Click &ldquo;Re-Extract Summary & Deliverables&rdquo; above.
                      </p>
                    ) : (
                      deliverables.map((deliv) => {
                        const isDescOpen =
                          expandedIndexDescriptions[deliv.id] ?? true;
                        return (
                          <div
                            key={deliv.id}
                            className="p-3 bg-charcoal/50 border border-white/10 hover:border-gold/40 rounded-sm transition-all"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-gold/20 border border-gold/50 text-gold rounded-sm shrink-0">
                                  #{deliv.chronologicalIndex}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => jumpToDeliverable(deliv.id)}
                                  className="text-sm font-display uppercase text-parchment hover:text-gold text-left truncate cursor-pointer"
                                >
                                  {deliv.title}
                                </button>
                                <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-void border border-white/10 text-slate-400 rounded-sm">
                                  {deliv.deliverableType}
                                </span>
                                <span className="text-[9px] font-mono text-emerald-400">
                                  Monetization: {deliv.annex.monetizationEase.split(' ')[0]}
                                </span>
                                <span className="text-[9px] font-mono text-amber-300">
                                  Honesty: {deliv.annex.honestyScale.split(' ')[0]}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedIndexDescriptions((prev) => ({
                                      ...prev,
                                      [deliv.id]: !isDescOpen,
                                    }))
                                  }
                                  className="px-2 py-1 text-[9px] font-mono uppercase border border-white/10 text-slate-400 hover:text-parchment rounded-sm cursor-pointer"
                                >
                                  {isDescOpen ? 'Hide Description' : 'Show Description'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMonolithDeliverableIndex(deliv.chronologicalIndex - 1)
                                  }
                                  className="px-2.5 py-1 text-[9px] font-mono uppercase bg-cyan-glow/15 border border-cyan-glow/50 text-cyan-glow hover:bg-cyan-glow/25 rounded-sm cursor-pointer"
                                >
                                  Open in Monolith Vessel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => jumpToDeliverable(deliv.id)}
                                  className="px-2.5 py-1 text-[9px] font-mono uppercase bg-gold/15 border border-gold/40 text-gold hover:bg-gold/25 rounded-sm cursor-pointer"
                                >
                                  Jump to Deliverable #{deliv.chronologicalIndex} ↓
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopySingleDeliverable(deliv, true)
                                  }
                                  className="px-2.5 py-1 text-[9px] font-mono uppercase bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/50 rounded-sm cursor-pointer"
                                >
                                  {copiedDeliverableId === deliv.id
                                    ? 'Copied!'
                                    : 'Join Annex & Copy'}
                                </button>
                              </div>
                            </div>

                            {isDescOpen && (
                              <div className="mt-2 pt-2 border-t border-white/5 text-xs font-mono text-slate-300 space-y-1">
                                <p>{deliv.shortDescription}</p>
                                <p className="text-[11px] text-gold/80">
                                  <span className="uppercase text-[9px] text-slate-500 mr-1">
                                    Delta:
                                  </span>
                                  {deliv.deltaFromPrevious}
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* 2. CHRONOLOGICAL DELIVERABLES STREAM (EACH WITH DELTA CONTEXT + ADD/SUBTRACT ANNEX TABLE + COPY-PASTEABLE PAYLOAD) */}
              <div className="space-y-8">
                {deliverables.map((deliv, idx) => {
                  const prevDeliv = idx > 0 ? deliverables[idx - 1] : null;
                  const nextDeliv =
                    idx < deliverables.length - 1 ? deliverables[idx + 1] : null;
                  const excludedSet = new Set(deliv.annex.excludedKeys || []);
                  const includedStandardCount = ANNEX_FIELD_DEFINITIONS.filter(
                    (def) => !excludedSet.has(def.key)
                  ).length;
                  const includedCustomCount = (
                    deliv.annex.customFields || []
                  ).filter((cf) => cf.included).length;
                  const totalIncludedRows =
                    includedStandardCount + includedCustomCount;
                  const isAnnexCollapsed = Boolean(
                    collapsedAnnexTables[deliv.id]
                  );
                  const isHighlighted = highlightedDeliverableId === deliv.id;
                  const displayedPayload = buildDeliverableCopyPayload(deliv);

                  return (
                    <div
                      key={deliv.id}
                      id={`deliverable-card-${deliv.id}`}
                      className={`border rounded-sm overflow-hidden transition-all ${
                        isHighlighted
                          ? 'border-gold bg-charcoal/80 shadow-[0_0_25px_rgba(212,175,55,0.25)]'
                          : 'border-gold/30 bg-charcoal/40'
                      }`}
                    >
                      {/* Deliverable Header Bar */}
                      <div className="p-4 sm:p-5 bg-charcoal/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="px-3 py-1.5 rounded-sm bg-gold/20 border border-gold text-gold font-mono text-xs font-bold shrink-0">
                            DELIVERABLE #{deliv.chronologicalIndex}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
                                {deliv.deliverableType}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500">
                                • Origin Thread Order #{deliv.chronologicalIndex} of{' '}
                                {deliverables.length}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  jumpToSummaryTimelineItem(deliv.id)
                                }
                                className="text-[10px] font-mono text-gold hover:underline cursor-pointer"
                              >
                                ← View in Summary Context
                              </button>
                            </div>
                            <h3 className="text-lg sm:text-xl font-display uppercase text-parchment truncate">
                              {deliv.title}
                            </h3>
                          </div>
                        </div>

                        {/* Cross-Deliverable Prev/Next & Monolith Vessel Trigger */}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setMonolithDeliverableIndex(idx)}
                            className="px-2.5 py-1 text-[10px] font-mono uppercase border border-cyan-glow/50 bg-cyan-glow/15 text-cyan-glow hover:bg-cyan-glow/25 rounded-sm cursor-pointer"
                          >
                            Unseal Monolith Vessel
                          </button>
                          {prevDeliv && (
                            <button
                              type="button"
                              onClick={() => jumpToDeliverable(prevDeliv.id)}
                              className="px-2.5 py-1 text-[10px] font-mono uppercase border border-white/15 bg-void text-slate-300 hover:border-gold/40 hover:text-gold rounded-sm cursor-pointer"
                            >
                              ← Prev (#{prevDeliv.chronologicalIndex})
                            </button>
                          )}
                          {nextDeliv && (
                            <button
                              type="button"
                              onClick={() => jumpToDeliverable(nextDeliv.id)}
                              className="px-2.5 py-1 text-[10px] font-mono uppercase border border-white/15 bg-void text-slate-300 hover:border-gold/40 hover:text-gold rounded-sm cursor-pointer"
                            >
                              Next (#{nextDeliv.chronologicalIndex}) →
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="p-5 space-y-5">
                        {/* CHRONOLOGICAL CONTEXT BEFORE • DELTA • CONTEXT AFTER */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                          <div className="p-3.5 bg-void/80 border border-white/10 rounded-sm">
                            <div className="text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                              Context Summarized Before Deliverable #{deliv.chronologicalIndex}
                            </div>
                            <p className="text-xs font-mono text-slate-300 leading-relaxed">
                              {deliv.contextBefore}
                            </p>
                          </div>

                          <div className="p-3.5 bg-gold/10 border border-gold/40 rounded-sm">
                            <div className="text-[9px] font-mono uppercase tracking-widest text-gold font-bold mb-1">
                              Δ Delta Between Deliverables (
                              {prevDeliv
                                ? `#${prevDeliv.chronologicalIndex} → #${deliv.chronologicalIndex}`
                                : `Thread Start → #1`}
                              )
                            </div>
                            <p className="text-xs font-mono text-parchment leading-relaxed">
                              {deliv.deltaFromPrevious}
                            </p>
                          </div>

                          <div className="p-3.5 bg-void/80 border border-white/10 rounded-sm">
                            <div className="text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                              Context Summarized After Deliverable #{deliv.chronologicalIndex}
                            </div>
                            <p className="text-xs font-mono text-slate-300 leading-relaxed">
                              {deliv.contextAfter}
                            </p>
                          </div>
                        </div>

                        {/* ANNEX TABLE ABOVE THE COPY-PASTEABLE PAYLOAD (ADD / SUBTRACT ROWS) */}
                        <div className="border border-white/15 rounded-sm bg-void/90 overflow-hidden">
                          <div className="p-3.5 px-4 bg-charcoal/80 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                            <div
                              onClick={() =>
                                setCollapsedAnnexTables((prev) => ({
                                  ...prev,
                                  [deliv.id]: !isAnnexCollapsed,
                                }))
                              }
                              className="flex items-center gap-2 cursor-pointer"
                            >
                              <ChevronDownIcon
                                className={`w-4 h-4 text-gold transition-transform ${
                                  isAnnexCollapsed ? '' : 'rotate-180'
                                }`}
                              />
                              <div>
                                <span className="text-[10px] font-mono uppercase tracking-widest text-gold font-bold">
                                  Interactive Deliverable Annex Table ({totalIncludedRows} Active Rows Ready to Join)
                                </span>
                                <p className="text-[11px] font-mono text-slate-400">
                                  Use the [+] Add or [-] Subtract buttons on any row to control what joins into the copy-pasteable payload below.
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSetAllAnnexRows(deliv.id, true)
                                }
                                className="px-2.5 py-1 text-[9px] font-mono uppercase border border-emerald-500/40 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/40 rounded-sm cursor-pointer"
                              >
                                + Add All Annex Rows
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSetAllAnnexRows(deliv.id, false)
                                }
                                className="px-2.5 py-1 text-[9px] font-mono uppercase border border-rose-500/40 bg-rose-950/40 text-rose-300 hover:bg-rose-900/40 rounded-sm cursor-pointer"
                              >
                                - Subtract All Annex Rows
                              </button>
                            </div>
                          </div>

                          {!isAnnexCollapsed && (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse font-mono text-xs">
                                <thead>
                                  <tr className="border-b border-white/10 bg-charcoal/50 text-[10px] uppercase tracking-wider text-gold/80">
                                    <th className="py-2.5 px-3 w-32">
                                      Payload Join (+/-)
                                    </th>
                                    <th className="py-2.5 px-3 w-56">
                                      Annex Dimension
                                    </th>
                                    <th className="py-2.5 px-3">
                                      Extracted Specification / Evaluation / Code / LaTeX
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-white/10">
                                  {ANNEX_FIELD_DEFINITIONS.map((def) => {
                                    const isExcluded = excludedSet.has(def.key);
                                    const val = String(
                                      deliv.annex[def.key] || ''
                                    );
                                    return (
                                      <tr
                                        key={def.key}
                                        className={`transition-colors ${
                                          isExcluded
                                            ? 'bg-void/40 opacity-45'
                                            : 'hover:bg-white/[0.02]'
                                        }`}
                                      >
                                        <td className="py-2.5 px-3 align-top">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleToggleAnnexRow(
                                                deliv.id,
                                                def.key
                                              )
                                            }
                                            className={`px-2.5 py-1 text-[10px] font-mono uppercase rounded-sm border cursor-pointer w-full text-center transition-all ${
                                              isExcluded
                                                ? 'border-white/15 bg-charcoal text-slate-400 hover:border-emerald-400 hover:text-emerald-300'
                                                : 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300 hover:border-rose-400 hover:text-rose-300'
                                            }`}
                                          >
                                            {isExcluded
                                              ? '+ Add to Payload'
                                              : '- Subtract'}
                                          </button>
                                        </td>
                                        <td className="py-2.5 px-3 align-top font-bold text-gold/90">
                                          {def.label}
                                        </td>
                                        <td className="py-2.5 px-3 align-top text-slate-200">
                                          {def.isCode || def.isLatex ? (
                                            <pre className="whitespace-pre-wrap break-words bg-charcoal/70 border border-white/10 p-2.5 rounded-sm text-[11px] text-emerald-200 max-h-48 overflow-y-auto custom-scrollbar">
                                              {val || 'N/A'}
                                            </pre>
                                          ) : (
                                            <div className="whitespace-pre-wrap break-words leading-relaxed">
                                              {val || 'N/A'}
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}

                                  {/* Custom User-Added Annex Rows */}
                                  {(deliv.annex.customFields || []).map((cf) => (
                                    <tr
                                      key={cf.id}
                                      className={`transition-colors ${
                                        !cf.included
                                          ? 'bg-void/40 opacity-45'
                                          : 'bg-gold/[0.03]'
                                      }`}
                                    >
                                      <td className="py-2.5 px-3 align-top">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleToggleCustomAnnexField(
                                              deliv.id,
                                              cf.id
                                            )
                                          }
                                          className={`px-2.5 py-1 text-[10px] font-mono uppercase rounded-sm border cursor-pointer w-full text-center ${
                                            !cf.included
                                              ? 'border-white/15 bg-charcoal text-slate-400'
                                              : 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
                                          }`}
                                        >
                                          {!cf.included
                                            ? '+ Add to Payload'
                                            : '- Subtract'}
                                        </button>
                                      </td>
                                      <td className="py-2.5 px-3 align-top font-bold text-gold">
                                        {cf.label} (Custom)
                                      </td>
                                      <td className="py-2.5 px-3 align-top text-slate-200 flex items-start justify-between gap-2">
                                        <span className="whitespace-pre-wrap break-words">
                                          {cf.value}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveCustomAnnexField(
                                              deliv.id,
                                              cf.id
                                            )
                                          }
                                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                                          title="Delete custom row"
                                        >
                                          <TrashIcon className="w-3.5 h-3.5" />
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>

                              {/* Add Custom Row to Annex Table */}
                              <div className="p-3 bg-charcoal/60 border-t border-white/10 flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={newCustomFieldLabels[deliv.id] || ''}
                                  onChange={(e) =>
                                    setNewCustomFieldLabels((prev) => ({
                                      ...prev,
                                      [deliv.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Add custom Annex dimension (e.g. Patentability, Defensibility)..."
                                  className="bg-void border border-white/15 rounded-sm px-3 py-1.5 text-xs font-mono text-parchment flex-1 min-w-[200px]"
                                />
                                <input
                                  type="text"
                                  value={newCustomFieldValues[deliv.id] || ''}
                                  onChange={(e) =>
                                    setNewCustomFieldValues((prev) => ({
                                      ...prev,
                                      [deliv.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Value / assessment..."
                                  className="bg-void border border-white/15 rounded-sm px-3 py-1.5 text-xs font-mono text-parchment flex-1 min-w-[220px]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAddCustomAnnexField(deliv.id)
                                  }
                                  className="px-3 py-1.5 bg-gold/20 border border-gold text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center gap-1 cursor-pointer"
                                >
                                  <PlusIcon className="w-3.5 h-3.5" /> Add Row to Annex
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* COPY-PASTEABLE DELIVERABLE PAYLOAD & 2-CLICK ANNEX JOIN CONTROLS */}
                        <div className="border border-gold/40 rounded-sm bg-void p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                            <div>
                              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
                                Copy-Pasteable Deliverable Payload
                              </span>
                              <h4 className="text-sm font-display uppercase tracking-wider text-parchment">
                                {deliv.joinAnnexIntoPayload
                                  ? `Joined Payload (Includes ${totalIncludedRows} Annex Table Rows + Deliverable Artifact)`
                                  : `Standalone Deliverable Payload (Click "1. Join Annex Table into Payload" to merge Annex)`}
                              </h4>
                            </div>

                            {/* 2-Click Copy Workflow + 1-Click Combined Shortcut */}
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleJoinAnnexIntoPayload(deliv.id)
                                }
                                className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest rounded-sm border cursor-pointer transition-all ${
                                  deliv.joinAnnexIntoPayload
                                    ? 'bg-emerald-950/70 border-emerald-400 text-emerald-300'
                                    : 'bg-gold/15 border-gold text-gold hover:bg-gold/25'
                                }`}
                              >
                                {deliv.joinAnnexIntoPayload
                                  ? `✓ 1. Annex Joined (${totalIncludedRows} Rows) — Click to Unjoin`
                                  : `1. Join Annex Table into Payload (${totalIncludedRows} Rows)`}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleCopySingleDeliverable(deliv)
                                }
                                className="px-3.5 py-1.5 bg-gold/25 hover:bg-gold/35 border border-gold text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer font-bold shadow-[0_0_12px_rgba(212,175,55,0.2)]"
                              >
                                {copiedDeliverableId === deliv.id
                                  ? '✓ Copied Deliverable Payload!'
                                  : '2. Copy Payload'}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleCopySingleDeliverable(deliv, true)
                                }
                                className="px-3 py-1.5 bg-emerald-900/30 hover:bg-emerald-900/50 border border-emerald-500/50 text-emerald-300 text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer"
                                title="Joins active Annex Table rows into the payload and copies immediately"
                              >
                                Join Annex + Copy Now
                              </button>
                            </div>
                          </div>

                          <pre className="whitespace-pre-wrap break-words font-mono text-xs text-slate-200 bg-charcoal/60 border border-white/10 p-4 rounded-sm max-h-96 overflow-y-auto custom-scrollbar select-all leading-relaxed">
                            {displayedPayload}
                          </pre>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3 & 4: RAW TEXT OR MARKDOWN */}
          {/* ================================================================= */}
          {renderMode === 'raw' && (
            <pre className="whitespace-pre-wrap break-words font-mono text-xs sm:text-sm text-slate-200 leading-relaxed select-text">
              {highlightedRawContent}
            </pre>
          )}

          {renderMode === 'markdown' && (
            <div className="prose prose-invert prose-sm sm:prose-base max-w-none font-mono text-slate-200 select-text">
              <Markdown>{documentData.content}</Markdown>
            </div>
          )}
        </div>
      </div>

      {monolithDeliverableIndex !== null && deliverables[monolithDeliverableIndex] && (
        <DeliverableMonolithModal
          deliverable={deliverables[monolithDeliverableIndex]}
          totalCount={deliverables.length}
          onPrev={
            monolithDeliverableIndex > 0
              ? () => setMonolithDeliverableIndex((i) => (i !== null ? i - 1 : null))
              : undefined
          }
          onNext={
            monolithDeliverableIndex < deliverables.length - 1
              ? () => setMonolithDeliverableIndex((i) => (i !== null ? i + 1 : null))
              : undefined
          }
          onClose={() => setMonolithDeliverableIndex(null)}
        />
      )}
    </div>
  );
};
