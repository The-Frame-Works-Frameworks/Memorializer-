import React, { useMemo, useState } from 'react';
import type {
  Archive,
  ConversationLogSummary,
  DeliverableConceptDeltaRow,
} from '../types';
import {
  computeDeliverableConceptDeltas,
  enrichDeliverableConceptDeltasWithAI,
} from '../services/geminiService';
import {
  ChevronDownIcon,
  SparklesIcon,
  LinkIcon,
  ChartNetworkIcon,
  LayersIcon,
  CheckIcon,
  DownloadIcon,
  FilterIcon,
  RefreshCwIcon,
} from './Icons';

interface DeliverableDeltasTableProps {
  summary: ConversationLogSummary;
  archive?: Archive;
  currentFileName?: string;
  sessionSummaries?: Record<string, ConversationLogSummary>;
  onUpdateSummary: (updated: ConversationLogSummary) => void;
  onJumpToDeliverable: (deliverableId: string) => void;
  onJumpToSummaryContext: (deliverableId: string) => void;
  onNavigateToFileTarget?: (
    fileName: string,
    mode: 'summary' | 'deliverables',
    deliverableId: string
  ) => void;
}

const EVOLUTION_LABELS: Record<
  DeliverableConceptDeltaRow['evolutionType'],
  string
> = {
  framework_version: 'Framework Version',
  invariant_refinement: 'Invariant Refinement',
  capability_expansion: 'Capability Expansion',
  synthesis_fusion: 'Cross-LLM Synthesis',
  initial_baseline: 'Baseline Origin',
};

export const DeliverableDeltasTable: React.FC<DeliverableDeltasTableProps> = ({
  summary,
  archive,
  currentFileName,
  sessionSummaries,
  onUpdateSummary,
  onJumpToDeliverable,
  onJumpToSummaryContext,
  onNavigateToFileTarget,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [scope, setScope] = useState<'cross-llm' | 'current-thread'>('cross-llm');
  const [selectedFramework, setSelectedFramework] = useState<string>('ALL');
  const [sameFrameworkOnly, setSameFrameworkOnly] = useState(false);
  const [activeChainRowId, setActiveChainRowId] = useState<string | null>(null);
  const [isAutoLinking, setIsAutoLinking] = useState(false);
  const [autoLinkError, setAutoLinkError] = useState<string | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [copiedSynthesis, setCopiedSynthesis] = useState(false);
  const [isSynthesisOpen, setIsSynthesisOpen] = useState(true);

  const activeFileKey = (
    currentFileName ||
    summary.fileName ||
    'Current Thread'
  ).trim();

  const participatingLogCount = useMemo(() => {
    const files = new Set<string>();
    files.add(activeFileKey.toLowerCase());
    Object.keys(archive?.conversationSummaries || {}).forEach((k) =>
      files.add(k.trim().toLowerCase())
    );
    Object.keys(sessionSummaries || {}).forEach((k) =>
      files.add(k.trim().toLowerCase())
    );
    (archive?.sourceDocuments || []).forEach((d) =>
      files.add(d.name.trim().toLowerCase())
    );
    return files.size;
  }, [archive, sessionSummaries, activeFileKey]);

  const rows = useMemo(
    () =>
      computeDeliverableConceptDeltas(
        summary,
        archive,
        currentFileName,
        sessionSummaries,
        scope
      ),
    [summary, archive, currentFileName, sessionSummaries, scope]
  );

  const distinctFrameworks = useMemo(() => {
    const names = new Set<string>();
    rows.forEach((r) => {
      if (r.frameworkName?.trim()) {
        names.add(r.frameworkName.trim());
      }
    });
    return Array.from(names);
  }, [rows]);

  const sameFrameworkCount = useMemo(
    () => rows.filter((r) => r.isSameFrameworkVersion).length,
    [rows]
  );

  const crossConversationCount = useMemo(
    () => rows.filter((r) => r.isCrossConversation).length,
    [rows]
  );

  const isAIEnriched = useMemo(
    () => rows.some((r) => r.aiEnriched),
    [rows]
  );

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (
        selectedFramework !== 'ALL' &&
        r.frameworkName.trim() !== selectedFramework
      ) {
        return false;
      }
      if (sameFrameworkOnly && !r.isSameFrameworkVersion) {
        return false;
      }
      return true;
    });
  }, [rows, selectedFramework, sameFrameworkOnly]);

  const handleAutoLinkWithFlash = async () => {
    if (!summary.deliverables || summary.deliverables.length === 0) return;
    setIsAutoLinking(true);
    setAutoLinkError(null);
    try {
      const { deliverableConceptDeltas, unifiedEvolutionSynthesis } =
        await enrichDeliverableConceptDeltasWithAI(
          summary,
          archive,
          currentFileName,
          sessionSummaries
        );

      if (deliverableConceptDeltas.length > 0) {
        onUpdateSummary({
          ...summary,
          deliverableConceptDeltas,
          ...(unifiedEvolutionSynthesis
            ? { unifiedEvolutionSynthesis }
            : {}),
        });
        setActiveChainRowId(deliverableConceptDeltas[0].id);
        setIsSynthesisOpen(true);
      }
    } catch (err: any) {
      setAutoLinkError(
        err?.message || 'Unable to run Gemini Flash evolution linking right now.'
      );
    } finally {
      setIsAutoLinking(false);
    }
  };

  const handleResetToLocal = () => {
    setAutoLinkError(null);
    setActiveChainRowId(null);
    const {
      deliverableConceptDeltas: _removedDeltas,
      unifiedEvolutionSynthesis: _removedSynth,
      ...rest
    } = summary;
    onUpdateSummary(rest);
  };

  const handleSelectChainNode = (rowId: string) => {
    setActiveChainRowId(rowId);
    setTimeout(() => {
      const el = document.getElementById(`delta-row-${rowId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 40);
  };

  const handleJumpToTarget = (
    targetSourceFile: string | undefined,
    mode: 'summary' | 'deliverables',
    deliverableId: string
  ) => {
    const normalizedTarget = (targetSourceFile || '').trim().toLowerCase();
    const normalizedActive = activeFileKey.trim().toLowerCase();

    if (
      normalizedTarget &&
      normalizedTarget !== normalizedActive &&
      onNavigateToFileTarget
    ) {
      onNavigateToFileTarget(targetSourceFile!, mode, deliverableId);
      return;
    }

    if (mode === 'summary') {
      onJumpToSummaryContext(deliverableId);
    } else {
      onJumpToDeliverable(deliverableId);
    }
  };

  const buildMarkdownTable = (): string => {
    const escapeCell = (text: string) =>
      String(text || '')
        .replace(/\n+/g, ' ')
        .replace(/\|/g, '\\|')
        .trim();

    const header = [
      `## Deliverable Deltas — Version Evolution Ledger`,
      `Active Log: **${summary.title || activeFileKey}**`,
      ``,
      `| Version | Key Changes | Why Changed | Context Link |`,
      `| :--- | :--- | :--- | :--- |`,
    ];

    const body = filteredRows.map((row) => {
      const versionCol = `${row.frameworkName} — ${row.coreConcept} (${
        row.versionLabel || `#${row.previousDeliverableIndex} → #${row.updatedDeliverableIndex}`
      } · ${EVOLUTION_LABELS[row.evolutionType] || row.evolutionType})`;

      const diffs =
        row.structuralDiffSummary.length > 0
          ? ` [${row.structuralDiffSummary.join('; ')}]`
          : '';
      const keyChangesCol = `${row.whatChanged}${diffs}`;

      const prevRef = `${
        row.previousDeliverableIndex > 0
          ? `#${row.previousDeliverableIndex}: ${row.previousDeliverableTitle}`
          : row.previousDeliverableTitle
      } (${row.previousPlatform || summary.platformDetected}${
        row.previousSourceFile ? ` · ${row.previousSourceFile}` : ''
      })`;

      const updRef = `#${row.updatedDeliverableIndex}: ${row.updatedDeliverableTitle} (${
        row.updatedPlatform || summary.platformDetected
      }${row.updatedSourceFile ? ` · ${row.updatedSourceFile}` : ''})`;

      const contextLinkCol = `Prev: ${prevRef} — ${row.previousContext} → Updated: ${updRef} — ${row.updatedContext}`;

      return `| ${escapeCell(versionCol)} | ${escapeCell(
        keyChangesCol
      )} | ${escapeCell(row.whyItChanged)} | ${escapeCell(contextLinkCol)} |`;
    });

    if (summary.unifiedEvolutionSynthesis) {
      const s = summary.unifiedEvolutionSynthesis;
      body.push(
        '',
        `### Unified Cross-LLM Evolution Synthesis: ${s.title}`,
        `- Participating LLMs: ${s.participatingPlatforms.join(', ')}`,
        `- Conserved Invariants: ${s.conservedInvariants.join(', ')}`,
        `- Evolution Summary: ${s.synthesizedEvolutionSummary}`,
        `- Improved Unified Architecture: ${s.improvedUnifiedArchitecture}`,
        `- Recommended Next Iteration: ${s.recommendedNextIteration}`
      );
    }

    return [...header, ...body].join('\n');
  };

  const handleCopyMarkdown = () => {
    navigator.clipboard?.writeText(buildMarkdownTable());
    setCopiedMarkdown(true);
    setTimeout(() => setCopiedMarkdown(false), 2000);
  };

  const handleCopySynthesis = () => {
    const s = summary.unifiedEvolutionSynthesis;
    if (!s) return;
    const md = [
      `# ${s.title}`,
      `Participating LLMs: ${s.participatingPlatforms.join(' · ')}`,
      `Source Conversations: ${s.participatingFiles.join(' · ')}`,
      ``,
      `## Conserved Invariants`,
      ...s.conservedInvariants.map((inv) => `- ${inv}`),
      ``,
      `## Cross-Conversation Evolution Summary`,
      s.synthesizedEvolutionSummary,
      ``,
      `## Improved Unified Architecture`,
      s.improvedUnifiedArchitecture,
      ``,
      `## Recommended Next Iteration`,
      s.recommendedNextIteration,
    ].join('\n');
    navigator.clipboard?.writeText(md);
    setCopiedSynthesis(true);
    setTimeout(() => setCopiedSynthesis(false), 2000);
  };

  if (rows.length === 0 && participatingLogCount <= 1) {
    return (
      <div className="mb-5 p-4 bg-charcoal/60 border border-white/15 rounded-sm flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-[11px] font-mono text-slate-300">
            Deliverable Deltas · Needs at least 1 extracted deliverable or multiple archive conversations to map version evolution.
          </div>
        </div>
      </div>
    );
  }

  const synthesis = summary.unifiedEvolutionSynthesis;

  return (
    <div className="mb-5 bg-charcoal/80 border border-gold/40 rounded-sm overflow-hidden">
      {/* HEADER BAR */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="px-4 py-3 bg-void/90 border-b border-gold/25 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-charcoal/90 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <ChevronDownIcon
            className={`w-4 h-4 text-gold shrink-0 transition-transform duration-150 ${
              isExpanded ? 'rotate-180' : ''
            }`}
          />
          <ChartNetworkIcon className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h4 className="text-sm font-display uppercase tracking-wider text-parchment truncate">
              Deliverable Deltas — Cross-LLM Framework Evolution
            </h4>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
              <span>{filteredRows.length} evolution transitions</span>
              <span aria-hidden="true">·</span>
              <span>{participatingLogCount} archive log(s) indexed</span>
              {crossConversationCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-300">
                    {crossConversationCount} cross-LLM links
                  </span>
                </>
              )}
              {isAIEnriched && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-gold">Gemini Flash Auto-Linked</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {isAIEnriched && (
            <button
              type="button"
              onClick={handleResetToLocal}
              title="Revert to local deterministic baseline"
              className="px-3 py-1.5 text-[10px] font-mono border border-white/15 text-slate-300 hover:text-parchment hover:border-white/30 rounded-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <RefreshCwIcon className="w-3 h-3" />
              Reset Local
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="px-3 py-1.5 text-[10px] font-mono bg-void border border-white/15 text-slate-200 hover:border-gold/50 hover:text-gold rounded-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {copiedMarkdown ? (
              <>
                <CheckIcon className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-300">Copied Table</span>
              </>
            ) : (
              <>
                <DownloadIcon className="w-3 h-3" />
                Copy Markdown
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleAutoLinkWithFlash}
            disabled={isAutoLinking}
            className="px-3.5 py-1.5 text-[10px] font-mono font-semibold bg-gold/20 border border-gold text-gold hover:bg-gold/30 disabled:opacity-50 rounded-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <SparklesIcon
              className={`w-3.5 h-3.5 ${isAutoLinking ? 'animate-spin' : ''}`}
            />
            {isAutoLinking
              ? 'Linking Path (Gemini Flash)...'
              : 'Auto-Link Evolution Path'}
          </button>
        </div>
      </div>

      {/* EXPANDED BODY */}
      {isExpanded && (
        <div className="bg-void/85">
          {/* FILTER & SCOPE TOOLBAR */}
          <div className="px-4 py-2.5 border-b border-white/10 bg-charcoal/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Scope Switch */}
              <div className="flex items-center p-0.5 bg-void border border-white/15 rounded-sm mr-2">
                <button
                  type="button"
                  onClick={() => setScope('cross-llm')}
                  className={`px-2.5 py-1 text-[10px] font-mono rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    scope === 'cross-llm'
                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/50'
                      : 'text-slate-400 hover:text-parchment'
                  }`}
                >
                  All Participating LLMs ({participatingLogCount})
                </button>
                <button
                  type="button"
                  onClick={() => setScope('current-thread')}
                  className={`px-2.5 py-1 text-[10px] font-mono rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    scope === 'current-thread'
                      ? 'bg-gold/20 text-gold border border-gold/50'
                      : 'text-slate-400 hover:text-parchment'
                  }`}
                >
                  Current Thread Only
                </button>
              </div>

              <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1 mr-1">
                <FilterIcon className="w-3 h-3 text-gold/80" />
                Framework:
              </span>
              <button
                type="button"
                onClick={() => setSelectedFramework('ALL')}
                className={`px-2.5 py-1 text-[10px] font-mono rounded-sm border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedFramework === 'ALL'
                    ? 'bg-gold/20 border-gold text-gold'
                    : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
                }`}
              >
                All ({rows.length})
              </button>
              {distinctFrameworks.map((fw) => (
                <button
                  key={fw}
                  type="button"
                  onClick={() => setSelectedFramework(fw)}
                  className={`px-2.5 py-1 text-[10px] font-mono rounded-sm border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    selectedFramework === fw
                      ? 'bg-gold/20 border-gold text-gold'
                      : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
                  }`}
                >
                  {fw}
                </button>
              ))}
            </div>

            {sameFrameworkCount > 0 && (
              <button
                type="button"
                onClick={() => setSameFrameworkOnly((v) => !v)}
                className={`px-2.5 py-1 text-[10px] font-mono rounded-sm border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  sameFrameworkOnly
                    ? 'bg-emerald-950/70 border-emerald-400 text-emerald-300'
                    : 'bg-void border-white/15 text-slate-400 hover:text-parchment'
                }`}
              >
                <LayersIcon className="w-3 h-3" />
                Same-Framework Only ({sameFrameworkCount})
              </button>
            )}
          </div>

          {autoLinkError && (
            <div className="mx-4 mt-3 px-3 py-2 bg-rose-950/40 border border-rose-500/40 rounded-sm flex items-center justify-between gap-3 text-[11px] font-mono text-rose-300">
              <span>{autoLinkError}</span>
              <button
                type="button"
                onClick={() => setAutoLinkError(null)}
                className="text-[10px] underline hover:text-white cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* LOADING SKELETON WHEN GEMINI FLASH IS LINKING */}
          {isAutoLinking && (
            <div className="px-4 py-3 border-b border-white/10 bg-gold/5 flex items-center gap-3 text-[11px] font-mono text-gold">
              <SparklesIcon className="w-4 h-4 animate-spin shrink-0" />
              <span>
                Gemini Flash is tracing cross-LLM framework lineage across {participatingLogCount} conversation log(s) and synthesizing a unified evolution path...
              </span>
            </div>
          )}

          {/* INTERACTIVE VERSION CHAIN STRIP */}
          {filteredRows.length > 0 && (
            <div className="px-4 py-3 border-b border-white/10 bg-charcoal/30">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Interactive Version Chain · Click a transition to highlight &amp; inspect row
                </span>
                <span className="text-[10px] font-mono tabular-nums text-slate-500">
                  {filteredRows.length} linked evolution step(s)
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {filteredRows.map((row, idx) => {
                  const isSelected = activeChainRowId === row.id;
                  const prevPlatform =
                    row.previousPlatform || summary.platformDetected;
                  const updPlatform =
                    row.updatedPlatform || summary.platformDetected;

                  return (
                    <React.Fragment key={`chain-${row.id}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectChainNode(row.id)}
                        className={`px-3 py-2 rounded-sm border text-left transition-colors shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-gold/20 border-gold text-parchment'
                            : row.isCrossConversation
                            ? 'bg-emerald-950/30 border-emerald-500/40 text-slate-200 hover:border-emerald-400'
                            : 'bg-void border-white/15 text-slate-300 hover:border-gold/50'
                        }`}
                      >
                        <div className="text-[10px] font-mono tabular-nums text-gold flex items-center gap-1.5 whitespace-nowrap">
                          <span>
                            {row.versionLabel ||
                              `#${row.previousDeliverableIndex} → #${row.updatedDeliverableIndex}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-400">
                            {row.frameworkName}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-parchment mt-0.5 flex items-center gap-1.5 whitespace-nowrap">
                          <span className="text-slate-300">
                            {row.previousDeliverableIndex > 0
                              ? `#${row.previousDeliverableIndex}`
                              : 'Origin'}{' '}
                            ({prevPlatform})
                          </span>
                          <span className="text-emerald-400" aria-hidden="true">
                            ──▶
                          </span>
                          <span className="text-emerald-300 font-semibold">
                            #{row.updatedDeliverableIndex} ({updPlatform})
                          </span>
                        </div>
                      </button>
                      {idx < filteredRows.length - 1 && (
                        <span
                          className="text-slate-500 font-mono text-xs shrink-0"
                          aria-hidden="true"
                        >
                          →
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          )}

          {/* EXACT 4-COLUMN DELIVERABLE DELTAS MATRIX TABLE */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-charcoal/90 border-b border-gold/25 text-[10px] font-mono uppercase tracking-wider text-gold">
                  <th className="p-3.5 w-[20%] border-r border-white/10">
                    Version
                  </th>
                  <th className="p-3.5 w-[27%] border-r border-white/10">
                    Key Changes
                  </th>
                  <th className="p-3.5 w-[25%] border-r border-white/10">
                    Why Changed
                  </th>
                  <th className="p-3.5 w-[28%]">
                    Context Link
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-[12px] font-mono">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="p-8 text-center text-slate-400 space-y-3"
                    >
                      <p>
                        No deliverable deltas match the current filter selection.
                      </p>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFramework('ALL');
                            setSameFrameworkOnly(false);
                          }}
                          className="px-3 py-1.5 text-[10px] font-mono bg-gold/15 border border-gold text-gold rounded-sm cursor-pointer"
                        >
                          Show All Frameworks
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const isHighlighted = activeChainRowId === row.id;
                    const hasPrevDeliverable = row.previousDeliverableIndex > 0;
                    const prevPlatform =
                      row.previousPlatform || summary.platformDetected;
                    const updPlatform =
                      row.updatedPlatform || summary.platformDetected;
                    const evolutionLabel =
                      EVOLUTION_LABELS[row.evolutionType] ||
                      'Framework Evolution';

                    return (
                      <tr
                        key={row.id}
                        id={`delta-row-${row.id}`}
                        className={`align-top transition-colors duration-150 ${
                          isHighlighted
                            ? 'bg-gold/10'
                            : 'hover:bg-charcoal/40'
                        }`}
                      >
                        {/* COLUMN 1: VERSION */}
                        <td className="p-3.5 border-r border-white/10 space-y-1.5">
                          <div className="text-[11px] font-mono tabular-nums text-gold font-semibold">
                            {row.versionLabel ||
                              (hasPrevDeliverable
                                ? `#${row.previousDeliverableIndex} → #${row.updatedDeliverableIndex}`
                                : `Origin → #${row.updatedDeliverableIndex}`)}
                          </div>
                          <div className="text-xs font-display uppercase text-parchment leading-snug">
                            {row.coreConcept}
                          </div>
                          <div className="text-[10px] text-slate-400 leading-relaxed">
                            <span>{row.frameworkName}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{evolutionLabel}</span>
                            {row.isCrossConversation && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="text-emerald-300">
                                  Cross-LLM
                                </span>
                              </>
                            )}
                          </div>
                          {row.conservedInvariants.length > 0 && (
                            <div className="pt-1.5 border-t border-white/5 text-[10px] text-slate-400 leading-relaxed">
                              <span className="text-slate-500">Invariants: </span>
                              <span className="text-gold/90">
                                {row.conservedInvariants.join(' · ')}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* COLUMN 2: KEY CHANGES */}
                        <td className="p-3.5 border-r border-white/10 space-y-2">
                          <p className="text-[11px] text-parchment leading-relaxed">
                            {row.whatChanged}
                          </p>
                          {row.structuralDiffSummary.length > 0 && (
                            <div className="text-[10px] text-emerald-300/90 leading-relaxed pt-1 border-t border-white/5">
                              {row.structuralDiffSummary.join(' · ')}
                            </div>
                          )}
                        </td>

                        {/* COLUMN 3: WHY CHANGED */}
                        <td className="p-3.5 border-r border-white/10 space-y-1.5">
                          <p className="text-[11px] text-amber-100/90 leading-relaxed">
                            {row.whyItChanged}
                          </p>
                          {row.linkConfidence && (
                            <div className="text-[10px] text-slate-500 pt-1">
                              Link confidence: {row.linkConfidence}
                            </div>
                          )}
                        </td>

                        {/* COLUMN 4: CONTEXT LINK (PREVIOUS CONTEXT -> UPDATED DELIVERABLE) */}
                        <td className="p-3.5 space-y-2.5 bg-void/40">
                          {/* Previous Version Context */}
                          <div className="space-y-1">
                            <div className="text-[10px] tabular-nums text-slate-400">
                              <span className="text-slate-200 font-semibold">
                                Previous:{' '}
                                {hasPrevDeliverable
                                  ? `#${row.previousDeliverableIndex} ${row.previousDeliverableTitle}`
                                  : row.previousDeliverableTitle}
                              </span>
                              <span aria-hidden="true"> · </span>
                              <span>{prevPlatform}</span>
                              {row.previousSourceFile && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="text-slate-400">
                                    {row.previousSourceFile}
                                  </span>
                                </>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {row.previousContext || 'Origin prompt state.'}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleJumpToTarget(
                                    row.previousSourceFile,
                                    'summary',
                                    row.previousDeliverableId
                                  )
                                }
                                className="px-2 py-1 text-[10px] bg-charcoal border border-white/15 text-slate-300 hover:border-sky-400/50 hover:text-sky-300 rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                              >
                                Previous Context ↗
                              </button>
                              {hasPrevDeliverable && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleJumpToTarget(
                                      row.previousSourceFile,
                                      'deliverables',
                                      row.previousDeliverableId
                                    )
                                  }
                                  className="px-2 py-1 text-[10px] bg-charcoal border border-white/15 text-slate-300 hover:border-gold/50 hover:text-gold rounded-sm flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                                >
                                  <LinkIcon className="w-2.5 h-2.5" />
                                  Prev #{row.previousDeliverableIndex} ↓
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Directional Bridge */}
                          <div className="border-t border-white/10 pt-2 space-y-1">
                            <div className="text-[10px] tabular-nums text-emerald-300">
                              <span className="font-semibold">
                                Updated: #{row.updatedDeliverableIndex}{' '}
                                {row.updatedDeliverableTitle}
                              </span>
                              <span aria-hidden="true"> · </span>
                              <span>{updPlatform}</span>
                              {row.updatedSourceFile && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="text-slate-400">
                                    {row.updatedSourceFile}
                                  </span>
                                </>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-200 leading-relaxed">
                              {row.updatedContext}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleJumpToTarget(
                                    row.updatedSourceFile,
                                    'deliverables',
                                    row.updatedDeliverableId
                                  )
                                }
                                className="px-2.5 py-1 text-[10px] bg-gold/15 border border-gold/50 text-gold hover:bg-gold/25 rounded-sm flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                              >
                                <LinkIcon className="w-2.5 h-2.5" />
                                Open Updated #{row.updatedDeliverableIndex} ↓
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleJumpToTarget(
                                    row.updatedSourceFile,
                                    'summary',
                                    row.updatedDeliverableId
                                  )
                                }
                                className="px-2 py-1 text-[10px] bg-charcoal border border-white/15 text-slate-300 hover:border-emerald-400/50 hover:text-emerald-300 rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                              >
                                Updated Context ↗
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* UNIFIED CROSS-LLM EVOLUTION SYNTHESIS PANEL (PRODUCED BY GEMINI FLASH AUTO-LINK) */}
          {synthesis && (
            <div className="border-t border-gold/30 bg-charcoal/60">
              <div
                onClick={() => setIsSynthesisOpen(!isSynthesisOpen)}
                className="px-4 py-2.5 bg-void/70 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-charcoal/80 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ChevronDownIcon
                    className={`w-3.5 h-3.5 text-emerald-400 shrink-0 transition-transform duration-150 ${
                      isSynthesisOpen ? 'rotate-180' : ''
                    }`}
                  />
                  <span className="text-xs font-display uppercase tracking-wider text-emerald-300 truncate">
                    Unified Cross-LLM Synthesis: {synthesis.title}
                  </span>
                </div>
                <div
                  className="flex items-center gap-2 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-[10px] font-mono text-slate-400">
                    {synthesis.participatingPlatforms.join(' · ')}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySynthesis}
                    className="px-2.5 py-1 text-[10px] font-mono bg-void border border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/60 rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    {copiedSynthesis ? 'Copied Synthesis' : 'Copy Synthesis'}
                  </button>
                </div>
              </div>

              {isSynthesisOpen && (
                <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-[11px] font-mono">
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-gold">
                      Cross-Chat Evolution Trajectory
                    </div>
                    <p className="text-slate-200 leading-relaxed">
                      {synthesis.synthesizedEvolutionSummary}
                    </p>
                    {synthesis.conservedInvariants.length > 0 && (
                      <div className="text-[10px] text-slate-400 pt-1">
                        Conserved Invariants:{' '}
                        <span className="text-gold/90">
                          {synthesis.conservedInvariants.join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-emerald-300">
                      Improved Combined Architecture
                    </div>
                    <p className="text-parchment leading-relaxed">
                      {synthesis.improvedUnifiedArchitecture}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-sky-300">
                      Recommended Next Synthesis Step
                    </div>
                    <p className="text-slate-200 leading-relaxed">
                      {synthesis.recommendedNextIteration}
                    </p>
                    {synthesis.participatingFiles.length > 0 && (
                      <div className="text-[10px] text-slate-400 pt-1">
                        Sources: {synthesis.participatingFiles.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
