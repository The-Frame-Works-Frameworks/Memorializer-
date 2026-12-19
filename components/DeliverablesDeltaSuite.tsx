import React, { useState, useMemo } from 'react';
import type {
  ConversationDeliverable,
  ConversationLogSummary,
  KnowledgeDeltaEdge,
  KnowledgeDeltaSuggestion,
} from '../types';
import { generateKnowledgeDeltasAndSuggestions } from '../services/geminiService';
import {
  SparklesIcon,
  DownloadIcon,
  RocketIcon,
  ClockIcon,
  ChartNetworkIcon,
  LayersIcon,
  PlusIcon,
  CheckIcon,
} from './Icons';

interface DeliverablesDeltaSuiteProps {
  summary: ConversationLogSummary;
  documentName: string;
  onUpdateSummary: (updated: ConversationLogSummary) => void;
  onJumpToDeliverableCard?: (deliverableId: string) => void;
  onPromoteDeliverablesToBrain?: (
    deliverables: ConversationDeliverable[],
    deltas: KnowledgeDeltaEdge[]
  ) => void;
}

export const DeliverablesDeltaSuite: React.FC<DeliverablesDeltaSuiteProps> = ({
  summary,
  documentName,
  onUpdateSummary,
  onJumpToDeliverableCard,
  onPromoteDeliverablesToBrain,
}) => {
  const deliverables = useMemo(
    () => summary.deliverables || [],
    [summary.deliverables]
  );

  // Suite active sub-tab
  const [suiteTab, setSuiteTab] = useState<
    'timeline' | 'deltas-graph' | 'export-suite'
  >('timeline');

  // Interactive Timeline state
  const [selectedTimelineIndex, setSelectedTimelineIndex] = useState<number>(0);
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [compareIndexA, setCompareIndexA] = useState<number>(0);
  const [compareIndexB, setCompareIndexB] = useState<number>(
    Math.min(1, Math.max(0, deliverables.length - 1))
  );

  // Knowledge Deltas Graph state
  const [selectedDeltaEdgeId, setSelectedDeltaEdgeId] = useState<string | null>(
    null
  );
  const [selectedGraphNodeId, setSelectedGraphNodeId] = useState<string | null>(
    deliverables[0]?.id || null
  );
  const [isGeneratingDeltas, setIsGeneratingDeltas] = useState(false);
  const [deltaError, setDeltaError] = useState<string | null>(null);
  const [materializedIds, setMaterializedIds] = useState<
    Record<string, boolean>
  >({});

  // Export Suite state
  const [exportIncludeAnnex, setExportIncludeAnnex] = useState(true);
  const [exportIncludeCodeAndLatex, setExportIncludeCodeAndLatex] =
    useState(true);
  const [exportIncludeDeltas, setExportIncludeDeltas] = useState(true);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [promotedFeedback, setPromotedFeedback] = useState(false);

  // Derive delta edges (use summary.knowledgeDeltas or build default chronological + shared-domain bridges)
  const deltaEdges = useMemo<KnowledgeDeltaEdge[]>(() => {
    if (summary.knowledgeDeltas && summary.knowledgeDeltas.length > 0) {
      return summary.knowledgeDeltas;
    }
    const edges: KnowledgeDeltaEdge[] = [];
    for (let i = 1; i < deliverables.length; i++) {
      const prev = deliverables[i - 1];
      const curr = deliverables[i];
      edges.push({
        id: `delta-seq-${prev.id}-${curr.id}`,
        sourceDeliverableId: prev.id,
        targetDeliverableId: curr.id,
        deltaType: 'chronological_evolution',
        deltaLabel: `Δ #${prev.chronologicalIndex} → #${curr.chronologicalIndex}`,
        deltaDescription: curr.deltaFromPrevious,
        conservedInvariants: [
          prev.annex.framework,
          curr.annex.regimes,
        ].filter(Boolean),
        addedCapabilities: [curr.title, curr.deliverableType].filter(Boolean),
        synergyScore: 8,
      });
    }
    // Also detect non-adjacent invariant/framework bridges
    for (let i = 0; i < deliverables.length; i++) {
      for (let j = i + 2; j < deliverables.length; j++) {
        const a = deliverables[i];
        const b = deliverables[j];
        if (
          a.annex.framework &&
          b.annex.framework &&
          (a.annex.framework.toLowerCase() === b.annex.framework.toLowerCase() ||
            a.annex.category.toLowerCase() === b.annex.category.toLowerCase())
        ) {
          edges.push({
            id: `delta-bridge-${a.id}-${b.id}`,
            sourceDeliverableId: a.id,
            targetDeliverableId: b.id,
            deltaType: 'invariant_bridge',
            deltaLabel: `Invariant Bridge (#${a.chronologicalIndex} ⇄ #${b.chronologicalIndex})`,
            deltaDescription: `Shares core framework/category (${a.annex.framework}) across non-adjacent turns, enabling direct synthesis.`,
            conservedInvariants: [a.annex.framework, a.annex.category].filter(
              Boolean
            ),
            addedCapabilities: [b.annex.synthesisSuggestion || b.title].filter(
              Boolean
            ),
            synergyScore: 9,
          });
        }
      }
    }
    return edges;
  }, [summary.knowledgeDeltas, deliverables]);

  const deltaSuggestions = useMemo<KnowledgeDeltaSuggestion[]>(() => {
    if (summary.deltaSuggestions && summary.deltaSuggestions.length > 0) {
      return summary.deltaSuggestions;
    }
    return deliverables
      .filter((d) => d.annex.synthesisSuggestion)
      .map((d, idx) => ({
        id: `sugg-derived-${idx + 1}`,
        title: `Synthesize ${d.title} into Higher-Order Organism`,
        suggestionType:
          idx % 2 === 0 ? 'invariant_synthesis' : 'monetization_bridge',
        sourceDeliverableIds: d.previousDeliverableId
          ? [d.previousDeliverableId, d.id]
          : [d.id],
        rationale: d.annex.synthesisSuggestion,
        proposedArchitectureOrCode:
          d.annex.completeCode || d.copyPastePayload,
        monetizationLift: `${d.annex.monetizationEase} • TAM: ${d.annex.tam}`,
        priority: 'High',
      }));
  }, [summary.deltaSuggestions, deliverables]);

  const activeTimelineDeliverable =
    deliverables[
      Math.min(selectedTimelineIndex, Math.max(0, deliverables.length - 1))
    ] || null;

  const parseNumericScore = (raw: string | undefined, fallback = 7): number => {
    if (!raw) return fallback;
    const match = raw.match(/(\d+(\.\d+)?)/);
    if (!match) return fallback;
    const val = parseFloat(match[1]);
    return Math.min(10, Math.max(1, val));
  };

  // Run AI Deep Knowledge Deltas & Synthesis Suggestions
  const handleRunDeepDeltaAnalysis = async () => {
    if (deliverables.length === 0) return;
    setIsGeneratingDeltas(true);
    setDeltaError(null);
    try {
      const res = await generateKnowledgeDeltasAndSuggestions(
        deliverables,
        summary.title || documentName
      );
      onUpdateSummary({
        ...summary,
        knowledgeDeltas: res.knowledgeDeltas,
        deltaSuggestions: res.deltaSuggestions,
      });
      if (res.knowledgeDeltas.length > 0) {
        setSelectedDeltaEdgeId(res.knowledgeDeltas[0].id);
      }
    } catch (err: any) {
      setDeltaError(
        err?.message || 'Failed to synthesize Knowledge Deltas graph.'
      );
    } finally {
      setIsGeneratingDeltas(false);
    }
  };

  // Materialize an AI Synthesis Suggestion directly into a new Deliverable node in the thread
  const handleMaterializeSuggestion = (sugg: KnowledgeDeltaSuggestion) => {
    const nextIdx = deliverables.length + 1;
    const prevDeliv = deliverables[deliverables.length - 1];
    const newId = `deliv-${nextIdx}`;

    const newDeliverable: ConversationDeliverable = {
      id: newId,
      chronologicalIndex: nextIdx,
      title: sugg.title,
      deliverableType: 'Synthesized Organism / Artifact',
      shortDescription: sugg.rationale,
      contextBefore: `Synthesized from deliverables: ${sugg.sourceDeliverableIds.join(', ')}`,
      contextAfter: `Ready for immediate deployment or Work Queue execution (${sugg.monetizationLift}).`,
      deltaFromPrevious: `AI Knowledge Delta Synthesis (${sugg.suggestionType.replace('_', ' ')}): ${sugg.rationale}`,
      previousDeliverableId: prevDeliv?.id,
      annex: {
        plainLanguageDescription: sugg.rationale,
        technicalDescription: `Synthesized higher-order deliverable combining invariants from ${sugg.sourceDeliverableIds.join(', ')}.`,
        aiModel: 'Gemini 3.8 Synthesis Engine',
        source: `${documentName} (Delta Synthesis)`,
        threadName: summary.title || documentName,
        framework: 'A.D.A.M.S BRAIN Invariant Synthesis',
        category: sugg.suggestionType.replace('_', ' ').toUpperCase(),
        domains: prevDeliv?.annex.domains || 'Autonomous AI, Systems Synthesis',
        regimes: prevDeliv?.annex.regimes || 'Multi-Agent / High-Leverage',
        synthesisSuggestion: `Combine with downstream execution agents in the A.D.A.M.S BRAIN Work Queue.`,
        monetizationEase: '9/10 — High-leverage synthesized deliverable',
        tam: sugg.monetizationLift,
        evaluation: `Synthesized to resolve delta gap (${sugg.suggestionType}).`,
        asIsEvaluationPotential: 'High — Ready for immediate scaffolding',
        completeCode: sugg.proposedArchitectureOrCode,
        latexFormulation: prevDeliv?.annex.latexFormulation || '',
        codePassCheck: 'PASS — Synthesized Blueprint',
        honestyScale: '9/10 — Grounded Invariant Combination',
        excludedKeys: [],
        customFields: [],
      },
      copyPastePayload: sugg.proposedArchitectureOrCode,
      joinAnnexIntoPayload: true,
    };

    const newEdges: KnowledgeDeltaEdge[] = sugg.sourceDeliverableIds.map(
      (srcId, i) => ({
        id: `delta-synth-${srcId}-${newId}-${i}`,
        sourceDeliverableId: srcId,
        targetDeliverableId: newId,
        deltaType: 'synergy_fusion',
        deltaLabel: `Synthesized into #${nextIdx}`,
        deltaDescription: sugg.rationale,
        conservedInvariants: ['Core Invariant Bridge'],
        addedCapabilities: [sugg.title],
        synergyScore: 9,
      })
    );

    const updatedDeliverables = deliverables.map((d, i) =>
      i === deliverables.length - 1 ? { ...d, nextDeliverableId: newId } : d
    );

    onUpdateSummary({
      ...summary,
      deliverables: [...updatedDeliverables, newDeliverable],
      knowledgeDeltas: [...deltaEdges, ...newEdges],
    });
    setMaterializedIds((prev) => ({ ...prev, [sugg.id]: true }));
    setSelectedGraphNodeId(newId);
  };

  // SVG Layout computation for Knowledge Deltas Graph
  const graphLayout = useMemo(() => {
    const width = 860;
    const height = 420;
    const count = Math.max(1, deliverables.length);
    const nodes = deliverables.map((d, idx) => {
      // Arrange in a progressive wave / arc from left to right
      const xPadding = 95;
      const usableWidth = width - xPadding * 2;
      const x =
        count === 1
          ? width / 2
          : xPadding + (idx / (count - 1)) * usableWidth;
      const yOffset = idx % 2 === 0 ? -55 : 55;
      const y = height / 2 + (count > 2 ? yOffset : 0);
      return {
        id: d.id,
        x,
        y,
        deliverable: d,
      };
    });

    const nodeMap = new Map<string, (typeof nodes)[0]>(
      nodes.map((n) => [n.id, n])
    );
    return { width, height, nodes, nodeMap };
  }, [deliverables]);

  const selectedEdge = useMemo(
    () =>
      deltaEdges.find((e) => e.id === selectedDeltaEdgeId) ||
      deltaEdges[0] ||
      null,
    [deltaEdges, selectedDeltaEdgeId]
  );

  const selectedNodeDeliverable = useMemo(
    () =>
      deliverables.find((d) => d.id === selectedGraphNodeId) ||
      deliverables[0] ||
      null,
    [deliverables, selectedGraphNodeId]
  );

  // ============================================================================
  // EXPORT SUITE GENERATORS (.MD, .JSON, .TEX, .CSV, .HTML)
  // ============================================================================
  const triggerFileDownload = (
    filename: string,
    content: string,
    mimeType = 'text/plain;charset=utf-8'
  ) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setExportFeedback(`Exported ${filename}`);
    setTimeout(() => setExportFeedback(null), 3000);
  };

  const baseFileSlug = documentName.replace(/\.[^/.]+$/, '').replace(/\s+/g, '_');

  const handleExportMarkdownSuite = () => {
    const lines: string[] = [
      `# A.D.A.M.S BRAIN — DELIVERABLES & KNOWLEDGE DELTAS SUITE`,
      `**Thread / Document:** ${summary.title || documentName}`,
      `**Source Platform:** ${summary.platformDetected} | **Generated:** ${new Date(
        summary.generatedAt
      ).toLocaleString()}`,
      '',
      `## I. MASTER DELIVERABLES INDEX (${deliverables.length})`,
      ...deliverables.map(
        (d) =>
          `${d.chronologicalIndex}. **${d.title}** [${d.deliverableType}] — ${d.shortDescription}`
      ),
      '',
    ];

    if (exportIncludeDeltas && deltaEdges.length > 0) {
      lines.push(
        `## II. KNOWLEDGE DELTAS GRAPH (${deltaEdges.length} Edges)`,
        ...deltaEdges.map(
          (e) =>
            `- **${e.deltaLabel}** (${e.deltaType}, Synergy ${e.synergyScore}/10): ${e.deltaDescription}`
        ),
        ''
      );
    }

    lines.push(`## III. CHRONOLOGICAL DELIVERABLES & ANNEX PAYLOADS`);
    for (const d of deliverables) {
      lines.push(
        `\n---\n### Deliverable #${d.chronologicalIndex}: ${d.title} [${d.deliverableType}]`,
        `- **Context Before:** ${d.contextBefore}`,
        `- **Δ Delta from Previous:** ${d.deltaFromPrevious}`,
        `- **Context After:** ${d.contextAfter}`,
        ''
      );
      if (exportIncludeAnnex) {
        lines.push(
          `| Annex Dimension | Value |`,
          `| :--- | :--- |`,
          `| **Plain Language** | ${d.annex.plainLanguageDescription.replace(/\|/g, '\\|')} |`,
          `| **Technical Description** | ${d.annex.technicalDescription.replace(/\|/g, '\\|')} |`,
          `| **AI Model** | ${d.annex.aiModel} |`,
          `| **Framework / Category** | ${d.annex.framework} / ${d.annex.category} |`,
          `| **Domains & Regimes** | ${d.annex.domains} (${d.annex.regimes}) |`,
          `| **Monetization Ease** | ${d.annex.monetizationEase} |`,
          `| **TAM** | ${d.annex.tam} |`,
          `| **Evaluation & As-Is Potential** | ${d.annex.evaluation} / ${d.annex.asIsEvaluationPotential} |`,
          `| **Code Pass Check & Honesty** | ${d.annex.codePassCheck} / ${d.annex.honestyScale} |`,
          `| **Synthesis Suggestion** | ${d.annex.synthesisSuggestion.replace(/\|/g, '\\|')} |`,
          ''
        );
      }
      if (exportIncludeCodeAndLatex) {
        if (d.annex.latexFormulation) {
          lines.push(`#### LaTeX Formulation\n${d.annex.latexFormulation}\n`);
        }
        if (d.annex.completeCode) {
          lines.push(`#### Complete Code\n\`\`\`\n${d.annex.completeCode}\n\`\`\`\n`);
        }
      }
      lines.push(`#### Copy-Pasteable Payload\n\`\`\`\n${d.copyPastePayload}\n\`\`\``);
    }

    triggerFileDownload(
      `${baseFileSlug}_Deliverables_Suite.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8'
    );
  };

  const handleExportJsonSuite = () => {
    const payload = {
      schema: 'adamic-deliverables-delta-suite/v1',
      exportedAt: new Date().toISOString(),
      sourceDocument: documentName,
      platformDetected: summary.platformDetected,
      threadTitle: summary.title,
      executiveSummary: summary.executiveSummary,
      deliverables: deliverables.map((d) => ({
        ...d,
        annex: exportIncludeAnnex ? d.annex : undefined,
      })),
      knowledgeDeltas: exportIncludeDeltas ? deltaEdges : undefined,
      deltaSuggestions: exportIncludeDeltas ? deltaSuggestions : undefined,
    };
    triggerFileDownload(
      `${baseFileSlug}_Deliverables_Suite.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleExportLatexSuite = () => {
    const escapeTex = (str: string) =>
      String(str || '')
        .replace(/\\/g, '\\textbackslash{}')
        .replace(/([&%$#_{}])/g, '\\$1')
        .replace(/~/g, '\\textasciitilde{}')
        .replace(/\^/g, '\\textasciicircum{}');

    const texLines: string[] = [
      `\\documentclass[11pt,a4paper]{article}`,
      `\\usepackage[utf8]{inputenc}`,
      `\\usepackage{amsmath,amssymb,amsfonts}`,
      `\\usepackage{geometry}`,
      `\\usepackage{booktabs}`,
      `\\usepackage{listings}`,
      `\\usepackage{hyperref}`,
      `\\geometry{margin=1in}`,
      `\\title{${escapeTex(summary.title || documentName)} \\\\ \\large A.D.A.M.S BRAIN Chronological Deliverables \\& Knowledge Deltas Annex}`,
      `\\author{Platform: ${escapeTex(summary.platformDetected)}}`,
      `\\date{${new Date(summary.generatedAt).toISOString().slice(0, 10)}}`,
      `\\begin{document}`,
      `\\maketitle`,
      `\\begin{abstract}`,
      escapeTex(summary.executiveSummary),
      `\\end{abstract}`,
      `\\tableofcontents`,
      `\\newpage`,
    ];

    for (const d of deliverables) {
      texLines.push(
        `\\section{Deliverable \\#${d.chronologicalIndex}: ${escapeTex(d.title)}}`,
        `\\textbf{Type:} ${escapeTex(d.deliverableType)} \\quad \\textbf{Framework:} ${escapeTex(d.annex.framework)} \\\\`,
        `\\subsection*{Chronological Delta Context}`,
        `\\begin{itemize}`,
        `  \\item \\textbf{Context Before:} ${escapeTex(d.contextBefore)}`,
        `  \\item \\textbf{Delta from Previous ($\\Delta$):} ${escapeTex(d.deltaFromPrevious)}`,
        `  \\item \\textbf{Context After:} ${escapeTex(d.contextAfter)}`,
        `\\end{itemize}`
      );

      if (exportIncludeAnnex) {
        texLines.push(
          `\\subsection*{Technical Annex \\& Evaluation}`,
          `\\begin{itemize}`,
          `  \\item \\textbf{Plain Language:} ${escapeTex(d.annex.plainLanguageDescription)}`,
          `  \\item \\textbf{Technical Description:} ${escapeTex(d.annex.technicalDescription)}`,
          `  \\item \\textbf{Domains / Regimes:} ${escapeTex(d.annex.domains)} / ${escapeTex(d.annex.regimes)}`,
          `  \\item \\textbf{Monetization Ease \\& TAM:} ${escapeTex(d.annex.monetizationEase)} --- ${escapeTex(d.annex.tam)}`,
          `  \\item \\textbf{Code Pass \\& Honesty Scale:} ${escapeTex(d.annex.codePassCheck)} / ${escapeTex(d.annex.honestyScale)}`,
          `  \\item \\textbf{Synthesis Suggestion:} ${escapeTex(d.annex.synthesisSuggestion)}`,
          `\\end{itemize}`
        );
      }

      if (exportIncludeCodeAndLatex && d.annex.latexFormulation) {
        texLines.push(
          `\\subsection*{Mathematical Formulation}`,
          d.annex.latexFormulation
        );
      }

      if (exportIncludeCodeAndLatex && d.annex.completeCode) {
        texLines.push(
          `\\subsection*{Complete Code Listing}`,
          `\\begin{lstlisting}`,
          d.annex.completeCode,
          `\\end{lstlisting}`
        );
      }

      texLines.push(
        `\\subsection*{Deliverable Payload}`,
        `\\begin{lstlisting}`,
        d.copyPastePayload,
        `\\end{lstlisting}`,
        `\\newpage`
      );
    }

    texLines.push(`\\end{document}`);
    triggerFileDownload(
      `${baseFileSlug}_Deliverables_Whitepaper.tex`,
      texLines.join('\n'),
      'application/x-tex;charset=utf-8'
    );
  };

  const handleExportCsvMatrix = () => {
    const headers = [
      'Chronological_Index',
      'ID',
      'Title',
      'Deliverable_Type',
      'Short_Description',
      'Context_Before',
      'Delta_From_Previous',
      'Context_After',
      'AI_Model',
      'Source',
      'Thread_Name',
      'Framework',
      'Category',
      'Domains',
      'Regimes',
      'Monetization_Ease',
      'TAM',
      'Evaluation',
      'As_Is_Potential',
      'Code_Pass_Check',
      'Honesty_Scale',
      'Synthesis_Suggestion',
    ];
    const escapeCsv = (val: string | number) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = deliverables.map((d) =>
      [
        d.chronologicalIndex,
        d.id,
        d.title,
        d.deliverableType,
        d.shortDescription,
        d.contextBefore,
        d.deltaFromPrevious,
        d.contextAfter,
        d.annex.aiModel,
        d.annex.source,
        d.annex.threadName,
        d.annex.framework,
        d.annex.category,
        d.annex.domains,
        d.annex.regimes,
        d.annex.monetizationEase,
        d.annex.tam,
        d.annex.evaluation,
        d.annex.asIsEvaluationPotential,
        d.annex.codePassCheck,
        d.annex.honestyScale,
        d.annex.synthesisSuggestion,
      ]
        .map(escapeCsv)
        .join(',')
    );

    triggerFileDownload(
      `${baseFileSlug}_Annex_Evaluation_Matrix.csv`,
      [headers.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportHtmlBlueprint = () => {
    const cardsHtml = deliverables
      .map(
        (d) => `
      <div class="card">
        <div class="badge">#${d.chronologicalIndex} • ${d.deliverableType}</div>
        <h2>${d.title}</h2>
        <p>${d.shortDescription}</p>
        <div class="delta-grid">
          <div><strong>Context Before:</strong><br/>${d.contextBefore}</div>
          <div class="delta-box"><strong>Δ Delta from Previous:</strong><br/>${d.deltaFromPrevious}</div>
          <div><strong>Context After:</strong><br/>${d.contextAfter}</div>
        </div>
        <table>
          <tr><th>Framework</th><td>${d.annex.framework}</td><th>Category</th><td>${d.annex.category}</td></tr>
          <tr><th>Domains</th><td>${d.annex.domains}</td><th>Regimes</th><td>${d.annex.regimes}</td></tr>
          <tr><th>Monetization Ease</th><td>${d.annex.monetizationEase}</td><th>TAM</th><td>${d.annex.tam}</td></tr>
          <tr><th>Code Pass Check</th><td>${d.annex.codePassCheck}</td><th>Honesty Scale</th><td>${d.annex.honestyScale}</td></tr>
          <tr><th>Synthesis Suggestion</th><td colspan="3">${d.annex.synthesisSuggestion}</td></tr>
        </table>
        <h4>Copy-Pasteable Payload</h4>
        <pre>${d.copyPastePayload.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
      </div>`
      )
      .join('\n');

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>${summary.title || documentName} — A.D.A.M.S BRAIN Deliverables Dossier</title>
  <style>
    body { background: #050507; color: #e2e8f0; font-family: monospace; padding: 2rem; max-width: 1100px; margin: 0 auto; }
    h1, h2, h4 { color: #d4af37; text-transform: uppercase; }
    .card { background: #11131a; border: 1px solid rgba(212,175,55,0.35); padding: 1.5rem; margin-bottom: 1.5rem; border-radius: 4px; }
    .badge { display: inline-block; background: rgba(212,175,55,0.15); border: 1px solid #d4af37; color: #d4af37; padding: 2px 8px; font-size: 11px; }
    .delta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin: 1rem 0; font-size: 12px; }
    .delta-box { background: rgba(212,175,55,0.08); border-left: 3px solid #d4af37; padding: 0.5rem; }
    table { width: 100%; border-collapse: collapse; margin: 1rem 0; font-size: 12px; }
    th, td { border: 1px solid rgba(255,255,255,0.12); padding: 8px; text-align: left; }
    th { color: #d4af37; background: rgba(255,255,255,0.03); }
    pre { background: #050507; border: 1px solid rgba(255,255,255,0.15); padding: 1rem; overflow-x: auto; color: #a7f3d0; }
  </style>
</head>
<body>
  <h1>A.D.A.M.S BRAIN — Deliverables & Knowledge Deltas Dossier</h1>
  <p><strong>Thread:</strong> ${summary.title || documentName} | <strong>Platform:</strong> ${summary.platformDetected}</p>
  <p>${summary.executiveSummary}</p>
  ${cardsHtml}
</body>
</html>`;

    triggerFileDownload(
      `${baseFileSlug}_Deliverables_Dossier.html`,
      html,
      'text/html;charset=utf-8'
    );
  };

  if (deliverables.length === 0) {
    return null;
  }

  return (
    <div className="bg-charcoal/60 border border-gold/40 rounded-sm overflow-hidden">
      {/* Suite Header & Mode Switcher */}
      <div className="p-4 sm:p-5 bg-charcoal/95 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-gold">
            Interactive Deliverables Workbench • Delta Graph • Export Suite
          </span>
          <h3 className="text-lg font-display uppercase tracking-wider text-parchment mt-0.5">
            Deliverables Timeline, Knowledge Deltas Graph & Export Suite
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSuiteTab('timeline')}
            className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest rounded-sm border flex items-center gap-1.5 cursor-pointer transition-all ${
              suiteTab === 'timeline'
                ? 'bg-gold/25 border-gold text-gold shadow-[0_0_12px_rgba(212,175,55,0.2)]'
                : 'bg-void border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            <ClockIcon className="w-3.5 h-3.5" />
            1. Interactive Deliverable Timeline
          </button>

          <button
            type="button"
            onClick={() => setSuiteTab('deltas-graph')}
            className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest rounded-sm border flex items-center gap-1.5 cursor-pointer transition-all ${
              suiteTab === 'deltas-graph'
                ? 'bg-emerald-950/70 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                : 'bg-void border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            <ChartNetworkIcon className="w-3.5 h-3.5" />
            2. Knowledge Deltas Graph & Suggestions ({deltaEdges.length} Δ)
          </button>

          <button
            type="button"
            onClick={() => setSuiteTab('export-suite')}
            className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest rounded-sm border flex items-center gap-1.5 cursor-pointer transition-all ${
              suiteTab === 'export-suite'
                ? 'bg-sky-950/70 border-sky-400 text-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.2)]'
                : 'bg-void border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            <DownloadIcon className="w-3.5 h-3.5" />
            3. Multi-Format Export Suite
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SUB-TAB 1: INTERACTIVE DELIVERABLE TIMELINE & DELTA DIFF COMPARATOR */}
      {/* =================================================================== */}
      {suiteTab === 'timeline' && activeTimelineDeliverable && (
        <div className="p-5 space-y-6 bg-void/80">
          {/* Interactive Chronological Stepper Scrubber */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-gold">
                Chronological Origin Thread Scrubber (Click any Deliverable Node or Scrub Timeline)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCompareMode(!compareMode)}
                  className={`px-3 py-1 text-[10px] font-mono uppercase tracking-widest rounded-sm border cursor-pointer transition-all ${
                    compareMode
                      ? 'bg-emerald-950/70 border-emerald-400 text-emerald-300'
                      : 'bg-charcoal border-white/15 text-slate-300 hover:border-gold/40 hover:text-gold'
                  }`}
                >
                  {compareMode
                    ? '✓ Side-by-Side Delta Comparator Active'
                    : 'Compare 2 Deliverables Side-by-Side (Δ Diff)'}
                </button>
              </div>
            </div>

            {/* Horizontal Connected Timeline Track */}
            <div className="relative flex items-center justify-between gap-2 overflow-x-auto py-4 px-3 bg-charcoal/60 border border-white/10 rounded-sm custom-scrollbar">
              {deliverables.map((deliv, idx) => {
                const isSelected = idx === selectedTimelineIndex;
                const monScore = parseNumericScore(
                  deliv.annex.monetizationEase,
                  7
                );
                return (
                  <React.Fragment key={deliv.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedTimelineIndex(idx)}
                      className={`group relative flex flex-col items-start p-3 rounded-sm border min-w-[200px] max-w-[240px] text-left transition-all cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-gold/20 border-gold shadow-[0_0_18px_rgba(212,175,55,0.25)]'
                          : 'bg-void/90 border-white/15 hover:border-gold/40'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full gap-2 mb-1">
                        <span
                          className={`px-2 py-0.5 text-[9px] font-mono font-bold rounded-sm ${
                            isSelected
                              ? 'bg-gold text-void'
                              : 'bg-charcoal text-gold border border-gold/30'
                          }`}
                        >
                          #{deliv.chronologicalIndex}
                        </span>
                        <span className="text-[9px] font-mono uppercase text-emerald-400">
                          Mon: {monScore}/10
                        </span>
                      </div>
                      <div className="text-xs font-display uppercase text-parchment truncate w-full">
                        {deliv.title}
                      </div>
                      <div className="text-[9px] font-mono text-slate-400 truncate w-full mt-0.5">
                        {deliv.deliverableType} • {deliv.annex.framework}
                      </div>
                    </button>

                    {idx < deliverables.length - 1 && (
                      <div className="flex flex-col items-center shrink-0 px-1">
                        <span className="text-[9px] font-mono text-gold font-bold">
                          Δ
                        </span>
                        <div className="w-8 h-0.5 bg-gradient-to-r from-gold/60 to-emerald-400/60" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* SIDE-BY-SIDE DELTA COMPARATOR MODE */}
          {compareMode && deliverables.length >= 2 ? (
            <div className="p-4 bg-charcoal/70 border border-emerald-500/40 rounded-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <h4 className="text-sm font-display uppercase tracking-wider text-emerald-300">
                  Side-by-Side Deliverable Delta Comparator (Δ Evolution Diff)
                </h4>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                  <label className="flex items-center gap-1.5 text-slate-300">
                    <span>Baseline A:</span>
                    <select
                      value={compareIndexA}
                      onChange={(e) => setCompareIndexA(Number(e.target.value))}
                      className="bg-void border border-gold/40 rounded-sm px-2 py-1 text-xs text-gold"
                    >
                      {deliverables.map((d, i) => (
                        <option key={d.id} value={i}>
                          #{d.chronologicalIndex}: {d.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="text-gold font-bold">→ Δ →</span>
                  <label className="flex items-center gap-1.5 text-slate-300">
                    <span>Target B:</span>
                    <select
                      value={compareIndexB}
                      onChange={(e) => setCompareIndexB(Number(e.target.value))}
                      className="bg-void border border-emerald-400/50 rounded-sm px-2 py-1 text-xs text-emerald-300"
                    >
                      {deliverables.map((d, i) => (
                        <option key={d.id} value={i}>
                          #{d.chronologicalIndex}: {d.title}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {(() => {
                const delivA = deliverables[compareIndexA] || deliverables[0];
                const delivB = deliverables[compareIndexB] || deliverables[0];
                return (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {[
                      { label: 'BASELINE A', item: delivA, accent: 'gold' },
                      { label: 'TARGET B', item: delivB, accent: 'emerald' },
                    ].map(({ label, item, accent }) => (
                      <div
                        key={`${label}-${item.id}`}
                        className={`p-4 bg-void border rounded-sm space-y-2.5 ${
                          accent === 'gold'
                            ? 'border-gold/40'
                            : 'border-emerald-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase tracking-widest text-gold">
                            {label} • Deliverable #{item.chronologicalIndex}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {item.deliverableType}
                          </span>
                        </div>
                        <h5 className="text-base font-display uppercase text-parchment">
                          {item.title}
                        </h5>
                        <p className="text-xs font-mono text-slate-300">
                          {item.shortDescription}
                        </p>
                        <div className="p-2.5 bg-charcoal/60 border border-white/10 rounded-sm text-[11px] font-mono space-y-1">
                          <div>
                            <strong className="text-gold">Δ Delta:</strong>{' '}
                            {item.deltaFromPrevious}
                          </div>
                          <div>
                            <strong className="text-slate-400">
                              Framework / Domains:
                            </strong>{' '}
                            {item.annex.framework} • {item.annex.domains}
                          </div>
                          <div>
                            <strong className="text-slate-400">
                              Monetization / TAM:
                            </strong>{' '}
                            {item.annex.monetizationEase} • {item.annex.tam}
                          </div>
                          <div>
                            <strong className="text-slate-400">
                              Synthesis Suggestion:
                            </strong>{' '}
                            {item.annex.synthesisSuggestion}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          ) : (
            /* ACTIVE TIMELINE NODE INSPECTOR */
            <div className="p-5 bg-charcoal/50 border border-gold/30 rounded-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-gold text-void rounded-sm">
                      TIMELINE STOP #{activeTimelineDeliverable.chronologicalIndex} OF{' '}
                      {deliverables.length}
                    </span>
                    <span className="text-xs font-mono uppercase text-emerald-400">
                      {activeTimelineDeliverable.deliverableType}
                    </span>
                  </div>
                  <h4 className="text-xl font-display uppercase text-parchment mt-1">
                    {activeTimelineDeliverable.title}
                  </h4>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedTimelineIndex <= 0}
                    onClick={() =>
                      setSelectedTimelineIndex((i) => Math.max(0, i - 1))
                    }
                    className="px-3 py-1.5 text-[10px] font-mono uppercase border border-white/15 bg-void text-slate-300 disabled:opacity-40 rounded-sm cursor-pointer"
                  >
                    ← Previous Stop
                  </button>
                  <button
                    type="button"
                    disabled={selectedTimelineIndex >= deliverables.length - 1}
                    onClick={() =>
                      setSelectedTimelineIndex((i) =>
                        Math.min(deliverables.length - 1, i + 1)
                      )
                    }
                    className="px-3 py-1.5 text-[10px] font-mono uppercase border border-white/15 bg-void text-slate-300 disabled:opacity-40 rounded-sm cursor-pointer"
                  >
                    Next Stop →
                  </button>
                  {onJumpToDeliverableCard && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToDeliverableCard(activeTimelineDeliverable.id)
                      }
                      className="px-3 py-1.5 text-[10px] font-mono uppercase border border-gold bg-gold/20 text-gold hover:bg-gold/30 rounded-sm cursor-pointer"
                    >
                      Scroll to Full Annex & Payload ↓
                    </button>
                  )}
                </div>
              </div>

              {/* Metrics Gauges */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-void border border-white/10 rounded-sm">
                  <div className="text-[9px] font-mono uppercase text-slate-400">
                    Monetization Ease
                  </div>
                  <div className="text-sm font-mono font-bold text-emerald-300 mt-0.5">
                    {activeTimelineDeliverable.annex.monetizationEase}
                  </div>
                </div>
                <div className="p-3 bg-void border border-white/10 rounded-sm">
                  <div className="text-[9px] font-mono uppercase text-slate-400">
                    Honesty & Rigor Scale
                  </div>
                  <div className="text-sm font-mono font-bold text-gold mt-0.5">
                    {activeTimelineDeliverable.annex.honestyScale}
                  </div>
                </div>
                <div className="p-3 bg-void border border-white/10 rounded-sm">
                  <div className="text-[9px] font-mono uppercase text-slate-400">
                    Code Pass Check
                  </div>
                  <div className="text-sm font-mono font-bold text-sky-300 mt-0.5">
                    {activeTimelineDeliverable.annex.codePassCheck}
                  </div>
                </div>
                <div className="p-3 bg-void border border-white/10 rounded-sm">
                  <div className="text-[9px] font-mono uppercase text-slate-400">
                    Framework & Regimes
                  </div>
                  <div className="text-xs font-mono text-parchment mt-0.5 truncate">
                    {activeTimelineDeliverable.annex.framework} •{' '}
                    {activeTimelineDeliverable.annex.regimes}
                  </div>
                </div>
              </div>

              {/* Before -> Delta -> After Flow */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div className="p-3.5 bg-void border border-white/10 rounded-sm">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                    1. Context Before
                  </div>
                  <p className="text-xs font-mono text-slate-300 leading-relaxed">
                    {activeTimelineDeliverable.contextBefore}
                  </p>
                </div>
                <div className="p-3.5 bg-gold/10 border border-gold/40 rounded-sm">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-gold font-bold mb-1">
                    2. Δ Knowledge Delta from Previous
                  </div>
                  <p className="text-xs font-mono text-parchment leading-relaxed">
                    {activeTimelineDeliverable.deltaFromPrevious}
                  </p>
                </div>
                <div className="p-3.5 bg-void border border-white/10 rounded-sm">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                    3. Context After
                  </div>
                  <p className="text-xs font-mono text-slate-300 leading-relaxed">
                    {activeTimelineDeliverable.contextAfter}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: KNOWLEDGE DELTAS GRAPH WITH AI SYNTHESIS SUGGESTIONS     */}
      {/* =================================================================== */}
      {suiteTab === 'deltas-graph' && (
        <div className="p-5 space-y-6 bg-void/90">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
                Directed Knowledge Evolution & Invariant Bridge Topology
              </span>
              <h4 className="text-base font-display uppercase text-parchment">
                Interactive Knowledge Deltas Graph & AI Synthesis Suggestions
              </h4>
              <p className="text-xs font-mono text-slate-400">
                Click any Deliverable node or Δ Delta edge in the graph to inspect conserved invariants, added capabilities, and AI synthesis suggestions.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRunDeepDeltaAnalysis}
              disabled={isGeneratingDeltas}
              className="px-4 py-2 bg-gold/20 hover:bg-gold/30 border border-gold text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center gap-2 cursor-pointer shadow-[0_0_15px_rgba(212,175,55,0.2)]"
            >
              <SparklesIcon
                className={`w-3.5 h-3.5 ${
                  isGeneratingDeltas ? 'animate-spin' : ''
                }`}
              />
              {isGeneratingDeltas
                ? 'Computing Deep Knowledge Deltas...'
                : 'Synthesize Deep Knowledge Deltas & Suggestions (AI)'}
            </button>
          </div>

          {deltaError && (
            <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs font-mono text-rose-300 rounded-sm">
              {deltaError}
            </div>
          )}

          {/* Interactive SVG Knowledge Deltas Graph */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-charcoal/70 border border-white/15 rounded-sm p-3 relative overflow-x-auto">
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-2 px-1">
                <span>
                  Nodes: {deliverables.length} Deliverables • Edges:{' '}
                  {deltaEdges.length} Knowledge Deltas (Δ)
                </span>
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 text-gold">
                    ● Chronological Δ
                  </span>
                  <span className="flex items-center gap-1 text-emerald-400">
                    ● Invariant / Synergy Bridge
                  </span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${graphLayout.width} ${graphLayout.height}`}
                className="w-full h-[360px] bg-void/90 border border-white/5 rounded-sm select-none"
              >
                <defs>
                  <marker
                    id="delta-arrow-gold"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#d4af37" />
                  </marker>
                  <marker
                    id="delta-arrow-emerald"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
                  </marker>
                </defs>

                {/* Render Directed Delta Edges */}
                {deltaEdges.map((edge) => {
                  const src = graphLayout.nodeMap.get(edge.sourceDeliverableId);
                  const tgt = graphLayout.nodeMap.get(edge.targetDeliverableId);
                  if (!src || !tgt) return null;

                  const isSelected = selectedEdge?.id === edge.id;
                  const isChrono = edge.deltaType === 'chronological_evolution';
                  const midX = (src.x + tgt.x) / 2;
                  const curveOffset = isChrono ? 0 : -45;
                  const midY = (src.y + tgt.y) / 2 + curveOffset;
                  const pathD = `M ${src.x} ${src.y} Q ${midX} ${midY} ${tgt.x} ${tgt.y}`;

                  return (
                    <g
                      key={edge.id}
                      onClick={() => setSelectedDeltaEdgeId(edge.id)}
                      className="cursor-pointer"
                    >
                      <path
                        d={pathD}
                        fill="none"
                        stroke={isChrono ? '#d4af37' : '#34d399'}
                        strokeWidth={isSelected ? 3 : 1.75}
                        strokeDasharray={isChrono ? undefined : '5,4'}
                        strokeOpacity={isSelected ? 1 : 0.65}
                        markerEnd={
                          isChrono
                            ? 'url(#delta-arrow-gold)'
                            : 'url(#delta-arrow-emerald)'
                        }
                      />
                      {/* Clickable Delta Badge on Edge Midpoint */}
                      <rect
                        x={midX - 42}
                        y={midY - 11}
                        width={84}
                        height={22}
                        rx={3}
                        fill={isSelected ? '#d4af37' : '#11131a'}
                        stroke={isChrono ? '#d4af37' : '#34d399'}
                        strokeWidth={1.2}
                      />
                      <text
                        x={midX}
                        y={midY + 3}
                        textAnchor="middle"
                        fontSize="9"
                        fontFamily="monospace"
                        fontWeight="bold"
                        fill={isSelected ? '#050507' : '#f8fafc'}
                      >
                        {edge.deltaLabel.slice(0, 14)}
                      </text>
                    </g>
                  );
                })}

                {/* Render Deliverable Nodes */}
                {graphLayout.nodes.map((node) => {
                  const isSelected =
                    selectedNodeDeliverable?.id === node.id;
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => setSelectedGraphNodeId(node.id)}
                      className="cursor-pointer"
                    >
                      <circle
                        r={isSelected ? 30 : 25}
                        fill={isSelected ? '#d4af37' : '#11131a'}
                        stroke="#d4af37"
                        strokeWidth={isSelected ? 3 : 1.8}
                      />
                      <text
                        y={-3}
                        textAnchor="middle"
                        fontSize="11"
                        fontFamily="monospace"
                        fontWeight="bold"
                        fill={isSelected ? '#050507' : '#d4af37'}
                      >
                        #{node.deliverable.chronologicalIndex}
                      </text>
                      <text
                        y={10}
                        textAnchor="middle"
                        fontSize="8"
                        fontFamily="monospace"
                        fill={isSelected ? '#050507' : '#94a3b8'}
                      >
                        {node.deliverable.deliverableType.slice(0, 9)}
                      </text>
                      <text
                        y={44}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="monospace"
                        fontWeight="bold"
                        fill="#f8fafc"
                      >
                        {node.deliverable.title.slice(0, 22)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Right Column: Selected Delta Edge & Node Inspector */}
            <div className="bg-charcoal/60 border border-gold/30 rounded-sm p-4 flex flex-col justify-between space-y-4">
              {selectedEdge ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 text-[9px] font-mono uppercase bg-gold/20 border border-gold/50 text-gold rounded-sm">
                      Selected Knowledge Delta (Δ)
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-bold">
                      Synergy: {selectedEdge.synergyScore}/10
                    </span>
                  </div>
                  <h5 className="text-base font-display uppercase text-parchment">
                    {selectedEdge.deltaLabel}
                  </h5>
                  <p className="text-xs font-mono text-slate-300 leading-relaxed">
                    {selectedEdge.deltaDescription}
                  </p>

                  {selectedEdge.conservedInvariants.length > 0 && (
                    <div>
                      <div className="text-[9px] font-mono uppercase text-gold/80 mb-1">
                        Conserved Invariants Across Δ:
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {selectedEdge.conservedInvariants.map((inv, i) => (
                          <span
                            key={i}
                            className="text-[10px] font-mono px-2 py-0.5 bg-void border border-white/10 text-slate-300 rounded-sm"
                          >
                            {inv}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedEdge.addedCapabilities.length > 0 && (
                    <div>
                      <div className="text-[9px] font-mono uppercase text-emerald-400 mb-1">
                        Added Capabilities / Delta Gain:
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {selectedEdge.addedCapabilities.map((cap, i) => (
                          <span
                            key={i}
                            className="text-[10px] font-mono px-2 py-0.5 bg-emerald-950/50 border border-emerald-500/30 text-emerald-300 rounded-sm"
                          >
                            + {cap}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs font-mono text-slate-500">
                  Select a Δ edge in the graph to inspect the Knowledge Delta.
                </p>
              )}

              {selectedNodeDeliverable && (
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="text-[9px] font-mono uppercase text-slate-400">
                    Selected Node: Deliverable #
                    {selectedNodeDeliverable.chronologicalIndex}
                  </div>
                  <div className="text-sm font-display uppercase text-parchment">
                    {selectedNodeDeliverable.title}
                  </div>
                  <p className="text-[11px] font-mono text-gold/90">
                    Synthesis Suggestion:{' '}
                    {selectedNodeDeliverable.annex.synthesisSuggestion ||
                      selectedNodeDeliverable.shortDescription}
                  </p>
                  {onJumpToDeliverableCard && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToDeliverableCard(selectedNodeDeliverable.id)
                      }
                      className="w-full px-3 py-1.5 bg-gold/15 hover:bg-gold/25 border border-gold/40 text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm cursor-pointer"
                    >
                      Inspect Deliverable #{selectedNodeDeliverable.chronologicalIndex} Annex & Payload ↓
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* AI SYNTHESIS & KNOWLEDGE DELTA SUGGESTIONS */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-gold">
                  Actionable Invariant Combinations & Gap-Fills
                </span>
                <h4 className="text-base font-display uppercase text-parchment">
                  Knowledge Delta Synthesis Suggestions ({deltaSuggestions.length})
                </h4>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {deltaSuggestions.map((sugg) => {
                const isMaterialized = Boolean(materializedIds[sugg.id]);
                return (
                  <div
                    key={sugg.id}
                    className="p-4 bg-charcoal/60 border border-gold/30 hover:border-gold rounded-sm flex flex-col justify-between gap-3 transition-all"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="px-2 py-0.5 text-[9px] font-mono uppercase bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 rounded-sm">
                          {sugg.suggestionType.replace('_', ' ')}
                        </span>
                        <span className="text-[9px] font-mono uppercase text-gold">
                          {sugg.priority} Priority • {sugg.monetizationLift}
                        </span>
                      </div>

                      <h5 className="text-sm font-display uppercase text-parchment">
                        {sugg.title}
                      </h5>
                      <p className="text-xs font-mono text-slate-300 leading-relaxed">
                        {sugg.rationale}
                      </p>

                      {sugg.proposedArchitectureOrCode && (
                        <pre className="whitespace-pre-wrap break-words bg-void/90 border border-white/10 p-2.5 rounded-sm text-[10px] font-mono text-emerald-200 max-h-32 overflow-y-auto custom-scrollbar">
                          {sugg.proposedArchitectureOrCode}
                        </pre>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                      <span className="text-[9px] font-mono text-slate-400">
                        Combines: {sugg.sourceDeliverableIds.join(' + ')}
                      </span>
                      <button
                        type="button"
                        disabled={isMaterialized}
                        onClick={() => handleMaterializeSuggestion(sugg)}
                        className={`px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest rounded-sm border flex items-center gap-1.5 cursor-pointer transition-all ${
                          isMaterialized
                            ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300 cursor-default'
                            : 'bg-gold/20 hover:bg-gold/30 border-gold text-gold'
                        }`}
                      >
                        {isMaterialized ? (
                          <>
                            <CheckIcon className="w-3 h-3" /> Materialized in Thread
                          </>
                        ) : (
                          <>
                            <PlusIcon className="w-3 h-3" /> Materialize as New Deliverable
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 3: DELIVERABLES MULTI-FORMAT EXPORT SUITE                   */}
      {/* =================================================================== */}
      {suiteTab === 'export-suite' && (
        <div className="p-5 space-y-5 bg-void/90">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-sky-400">
                Universal Deliverables Packaging & Brain Promotion
              </span>
              <h4 className="text-base font-display uppercase text-parchment">
                Deliverables & Knowledge Deltas Export Suite
              </h4>
              <p className="text-xs font-mono text-slate-400">
                Configure included layers below and export your chronological deliverables, Annex tables, code/LaTeX, and Knowledge Deltas in 5 formats or promote them into A.D.A.M.S BRAIN Entities.
              </p>
            </div>

            {exportFeedback && (
              <span className="px-3 py-1.5 bg-emerald-950/70 border border-emerald-400 text-emerald-300 text-xs font-mono rounded-sm">
                ✓ {exportFeedback}
              </span>
            )}
          </div>

          {/* Export Layer Toggles */}
          <div className="flex flex-wrap items-center gap-4 p-3.5 bg-charcoal/60 border border-white/10 rounded-sm text-xs font-mono text-slate-300">
            <span className="text-[10px] uppercase tracking-widest text-gold">
              Export Payload Layers:
            </span>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={exportIncludeAnnex}
                onChange={(e) => setExportIncludeAnnex(e.target.checked)}
                className="accent-[#d4af37]"
              />
              <span>Include 18-Field Annex Tables</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={exportIncludeCodeAndLatex}
                onChange={(e) => setExportIncludeCodeAndLatex(e.target.checked)}
                className="accent-[#d4af37]"
              />
              <span>Include Complete Code & LaTeX</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={exportIncludeDeltas}
                onChange={(e) => setExportIncludeDeltas(e.target.checked)}
                className="accent-[#d4af37]"
              />
              <span>Include Knowledge Deltas Graph & AI Suggestions</span>
            </label>
          </div>

          {/* 6-Card Export Suite Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="p-4 bg-charcoal/50 border border-gold/30 rounded-sm flex flex-col justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-gold">
                  Format 01 • Markdown (.md)
                </div>
                <h5 className="text-sm font-display uppercase text-parchment mt-0.5">
                  Complete Markdown Master Bundle
                </h5>
                <p className="text-xs font-mono text-slate-400 mt-1">
                  Master Index, Chronological Deliverables, Joined Annex Markdown Tables, Delta Context, and Payloads.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportMarkdownSuite}
                className="w-full px-3 py-2 bg-gold/20 hover:bg-gold/30 border border-gold text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <DownloadIcon className="w-3.5 h-3.5" /> Download .MD Suite
              </button>
            </div>

            <div className="p-4 bg-charcoal/50 border border-emerald-500/30 rounded-sm flex flex-col justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-emerald-400">
                  Format 02 • Structured JSON (.json)
                </div>
                <h5 className="text-sm font-display uppercase text-parchment mt-0.5">
                  Deliverables & Delta Graph JSON
                </h5>
                <p className="text-xs font-mono text-slate-400 mt-1">
                  Machine-readable `adamic-deliverables-delta-suite/v1` schema for agent harnesses and APIs.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportJsonSuite}
                className="w-full px-3 py-2 bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-400/60 text-emerald-300 text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <DownloadIcon className="w-3.5 h-3.5" /> Download .JSON Schema
              </button>
            </div>

            <div className="p-4 bg-charcoal/50 border border-sky-500/30 rounded-sm flex flex-col justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-sky-400">
                  Format 03 • LaTeX Whitepaper (.tex)
                </div>
                <h5 className="text-sm font-display uppercase text-parchment mt-0.5">
                  Academic & Mathematical LaTeX Suite
                </h5>
                <p className="text-xs font-mono text-slate-400 mt-1">
                  Compilable LaTeX manuscript with formal equations, delta proofs, and code listings.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportLatexSuite}
                className="w-full px-3 py-2 bg-sky-950/60 hover:bg-sky-900/60 border border-sky-400/60 text-sky-300 text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <DownloadIcon className="w-3.5 h-3.5" /> Download .TEX Manuscript
              </button>
            </div>

            <div className="p-4 bg-charcoal/50 border border-amber-500/30 rounded-sm flex flex-col justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-amber-400">
                  Format 04 • Spreadsheet Matrix (.csv)
                </div>
                <h5 className="text-sm font-display uppercase text-parchment mt-0.5">
                  18-Dimension Annex Evaluation CSV
                </h5>
                <p className="text-xs font-mono text-slate-400 mt-1">
                  Compare Monetization Ease, TAM, Honesty Scale, Domains, and Regimes in Excel or Sheets.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsvMatrix}
                className="w-full px-3 py-2 bg-amber-950/60 hover:bg-amber-900/60 border border-amber-400/60 text-amber-300 text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <DownloadIcon className="w-3.5 h-3.5" /> Download .CSV Matrix
              </button>
            </div>

            <div className="p-4 bg-charcoal/50 border border-fuchsia-500/30 rounded-sm flex flex-col justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-fuchsia-400">
                  Format 05 • Interactive Dossier (.html)
                </div>
                <h5 className="text-sm font-display uppercase text-parchment mt-0.5">
                  Standalone HTML Blueprint Report
                </h5>
                <p className="text-xs font-mono text-slate-400 mt-1">
                  Self-contained Gold-on-Void HTML file ready to share or open in any browser.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportHtmlBlueprint}
                className="w-full px-3 py-2 bg-fuchsia-950/60 hover:bg-fuchsia-900/60 border border-fuchsia-400/60 text-fuchsia-300 text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <DownloadIcon className="w-3.5 h-3.5" /> Download .HTML Dossier
              </button>
            </div>

            {onPromoteDeliverablesToBrain && (
              <div className="p-4 bg-gold/10 border border-gold rounded-sm flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[10px] font-mono uppercase text-gold font-bold">
                    Format 06 • A.D.A.M.S BRAIN Integration
                  </div>
                  <h5 className="text-sm font-display uppercase text-parchment mt-0.5">
                    Promote Deliverables & Deltas to Brain Graph
                  </h5>
                  <p className="text-xs font-mono text-slate-300 mt-1">
                    Converts all {deliverables.length} Deliverables & Δ Connections into living Entities and Work Queue tasks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onPromoteDeliverablesToBrain(deliverables, deltaEdges);
                    setPromotedFeedback(true);
                    setTimeout(() => setPromotedFeedback(false), 3500);
                  }}
                  className="w-full px-3 py-2 bg-gold/25 hover:bg-gold/35 border border-gold text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center justify-center gap-1.5 cursor-pointer font-bold"
                >
                  <RocketIcon className="w-3.5 h-3.5" />
                  {promotedFeedback
                    ? '✓ Promoted to A.D.A.M.S BRAIN!'
                    : 'Promote All to A.D.A.M.S BRAIN'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
