import type {
  A2uiEnvelopeMessage,
  Archive,
  BrainEntity,
  CodeEvolutionProposal,
  EntityType,
  SandboxVerificationReport,
  WorkItem,
} from '../types';
import type { ChatControlAction } from './geminiService';
import {
  UPGRADE_CATALOG,
  generateAndSaveBusinessCanvas,
  getEnabledUpgradeSet,
  instantiateAllUpgrades,
  markUpgradeActive,
  runAgentDreamCycle,
  runAutonomousPlaybookEvolution,
  runContentFilterHardeningScan,
  runDynamicCharterScaling,
  runEpistemicConflictResolver,
  runMonetizationOracle,
  spawnRecursiveSubHolon,
} from './upgradeNexusEngine';
import { buildCustomChartA2uiMessages } from './a2uiEngine';
import {
  enqueueTermuxCommand,
  generateTermuxDockerUi,
  triggerTermuxInstantA2ui,
} from './termuxService';
import { runCorpusGapOrchestration } from './gapOrchestratorService';

export interface WorkspaceCodeFileEntry {
  path: string;
  bytes: number;
  lines: number;
}

export interface CapabilitiesManifestPayload {
  ok: boolean;
  runtimeMode: string;
  files: WorkspaceCodeFileEntry[];
  limitations: string[];
}

export async function fetchCapabilitiesManifest(): Promise<CapabilitiesManifestPayload> {
  const res = await fetch('/api/self/capabilities-manifest');
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load capabilities manifest.');
  }
  return data as CapabilitiesManifestPayload;
}

export async function readWorkspaceSourceFile(
  filePath: string,
  startLine = 1,
  endLine = 260
): Promise<{ path: string; totalLines: number; excerpt: string }> {
  const res = await fetch('/api/self/read-source', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: filePath, startLine, endLine }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Unable to read source file "${filePath}".`);
  }
  return {
    path: data.path,
    totalLines: data.totalLines,
    excerpt: data.excerpt,
  };
}

export async function applyCodeEvolutionPatch(
  proposal: CodeEvolutionProposal
): Promise<{
  appliedPath: string;
  requiresRebuildNotice: boolean;
  hasBackup: boolean;
}> {
  const res = await fetch('/api/self/apply-evolution', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetPath: proposal.targetPath,
      patchMode: proposal.patchMode === 'runtime_upgrade' ? 'create_file' : proposal.patchMode,
      searchSnippet: proposal.searchSnippet || '',
      replacementCode: proposal.replacementCode,
      userConfirmed: true,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to apply code evolution patch.');
  }
  return {
    appliedPath: data.appliedPath,
    requiresRebuildNotice: Boolean(data.requiresRebuildNotice),
    hasBackup: Boolean(data.hasBackup),
  };
}

export async function rollbackCodeEvolutionPatch(
  targetPath: string
): Promise<{ restoredPath: string }> {
  const res = await fetch('/api/self/rollback-evolution', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetPath }),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Rollback failed.');
  }
  return { restoredPath: String(data.restoredPath || targetPath) };
}

export async function runSandboxDryRunVerify(params: {
  targetPath?: string;
  patchMode?: 'replace_snippet' | 'create_file' | 'runtime_upgrade';
  searchSnippet?: string;
  replacementCode?: string;
  deliverableArtifact?: string;
  deliverableTitle?: string;
}): Promise<SandboxVerificationReport> {
  const res = await fetch('/api/sandbox/dry-run-verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetPath: params.targetPath || '',
      patchMode: params.patchMode === 'runtime_upgrade' ? 'create_file' : params.patchMode || 'create_file',
      searchSnippet: params.searchSnippet || '',
      replacementCode: params.replacementCode || '',
      deliverableArtifact: params.deliverableArtifact || '',
      deliverableTitle: params.deliverableTitle || 'Artifact',
    }),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok || !data?.report) {
    throw new Error(data?.error || 'Sandbox dry-run verification failed.');
  }
  return data.report as SandboxVerificationReport;
}

export function getUpgradeLimitationsNote(upgradeId: string): string {
  switch (upgradeId) {
    case 'genealogy-map':
      return 'Traces invariants across ingested archive entities; requires entities with shared invariant rules to display deep lineage edges.';
    case 'monetization-oracle':
      return 'Scores commercial & TAM signals deterministically from entity text and components; external live market scraping is not included unless API Scout probes an external feed.';
    case 'recursive-holons':
      return 'Spawns Layer-3+ holon sub-cells in the Archive; execution budget still respects charter token/USD ceilings.';
    case 'conflict-resolver':
      return 'Lifts Paradox Junctions and creates mediation tasks for conflicted runs; does not bypass explicit T3 human approval gates.';
    case 'playbook-evolution':
      return 'Appends distilled lessons and run provenance to Markdown playbooks; requires at least one learned lesson or completed run for bespoke heuristics.';
    case 'vector-retrieval':
      return 'Uses deterministic Hopf-T2 resonance indexing; cross-project semantic recall depends on synced entity text.';
    case 'dynamic-scaling':
      return 'Scales holon token/USD caps up to safe bounds (max $25/day, 128k tokens); cannot raise server-side billing quotas.';
    case 'holographic-render':
      return 'Renders interactive Three.js 3D topological views in WebGL; falls back cleanly if headless/low-GPU devices throttle frames.';
    case 'api-sandbox':
      return 'Probes external endpoints only within Vault-allowlisted domains and refuses unconfirmed secret mutations.';
    case 'synergy-heatmap':
      return 'Computes overlap matrices live in-browser across entities, invariants, and files.';
    case 'canvas-generator':
      return 'Synthesizes 9-block Lean Business Canvases immediately from entity metadata and components.';
    case 'self-healing-infra':
      return 'Manages Gemini/Vertex failover status server-side; live failover requires configured cloud credentials.';
    case 'filter-hardening':
      return 'Scans and redacts common secret token prefixes in ingested logs and snippets; does not decrypt already sealed external files.';
    case 'gov-transparency':
      return 'Logs holon snapshots, evolution proposals, and Vault gates within session & archive storage.';
    case 'multimodal-resonance':
      return 'Processes image/audio uploads via server-side Gemini Vision/Transcribe routes within payload size limits.';
    case 'dream-cycle':
      return 'Discovers latent cross-entity links deterministically from shared invariants/files; review generated fusion tasks before running.';
    case 'vault-injection':
      return 'Injects scoped Vault policy handles into prompts while sealing raw API keys server-side.';
    case 'mobile-capture':
      return 'Provides installable PWA manifest & Web Share capture; background OS sync on Android works best paired with the Termux daemon.';
    case 'white-paper-export':
      return 'Generates formatted Markdown & print-ready HTML/PDF views directly from entities and Lean Canvases.';
    case 'charter-editor':
      return 'Lets operators and AI tune holon token ceilings and tool scopes live.';
    default:
      return 'Runs live inside A.D.A.M.S BRAIN within configured security and charter boundaries.';
  }
}

export function buildOmnicontrolArchiveSummary(archive: Archive): string {
  const enabled = getEnabledUpgradeSet(archive);
  const upgradesSummary = UPGRADE_CATALOG.map(
    (u) =>
      `${u.id} (${enabled.has(u.id) ? 'ACTIVE' : 'off'}): ${u.title} — Limit: ${getUpgradeLimitationsNote(u.id)}`
  ).join('\n');

  const vaultHandles = (archive.vaultSecrets || []).map(
    (s) =>
      `${s.key} [${s.accessTier || 'T1'}, domains=${
        (s.allowedDomains || []).join('|') || 'any'
      }]`
  );

  const latestTmx = archive.termuxTelemetry?.[0];

  return [
    `APP CONFIG: title="${archive.appConfig?.appTitle || 'A.D.A.M.S BRAIN'}", accent=${archive.appConfig?.accentColor || '#d4af37'}, customModules=${(archive.appConfig?.customModules || []).length}`,
    `FEATURE FLAGS: ${JSON.stringify(archive.appConfig?.featureFlags || {})}`,
    `ACTIVE UPGRADES (${enabled.size}/${UPGRADE_CATALOG.length}):\n${upgradesSummary}`,
    `AGENTS (${(archive.agents || []).length}): ${(archive.agents || [])
      .slice(0, 12)
      .map((a) => `${a.name} (${a.role})`)
      .join(', ')}`,
    `VAULT SCOPED HANDLES (${vaultHandles.length}): ${vaultHandles.join(', ') || 'None yet'}`,
    `LATEST TERMUX TELEMETRY: ${latestTmx ? JSON.stringify(latestTmx).slice(0, 700) : 'None synced in Archive yet'}`,
  ].join('\n\n');
}

export function applyExpandableUpgrade(
  archive: Archive,
  upgradeId: string
): { archive: Archive; receipt: string } {
  switch (upgradeId) {
    case 'ALL': {
      const res = instantiateAllUpgrades(archive);
      return {
        archive: res.archive,
        receipt: `Activated & ran all 20 upgrades (${res.reportLines.slice(0, 3).join('; ')}...)`,
      };
    }
    case 'monetization-oracle': {
      const res = runMonetizationOracle(archive);
      return { archive: res.archive, receipt: res.summary };
    }
    case 'dream-cycle': {
      const res = runAgentDreamCycle(archive);
      return { archive: res.archive, receipt: res.summary };
    }
    case 'dynamic-scaling': {
      const res = runDynamicCharterScaling(archive);
      return { archive: res.archive, receipt: res.summary };
    }
    case 'playbook-evolution': {
      const res = runAutonomousPlaybookEvolution(archive);
      return { archive: res.archive, receipt: res.summary };
    }
    case 'conflict-resolver': {
      const res = runEpistemicConflictResolver(archive);
      return { archive: res.archive, receipt: res.summary };
    }
    case 'canvas-generator': {
      const res = generateAndSaveBusinessCanvas(archive);
      return { archive: res.archive, receipt: res.summary };
    }
    case 'filter-hardening': {
      const res = runContentFilterHardeningScan(archive);
      return { archive: res.archive, receipt: res.summary };
    }
    case 'recursive-holons': {
      const res = spawnRecursiveSubHolon(archive, 'holon-workers');
      return { archive: res.archive, receipt: res.summary };
    }
    default: {
      const found = UPGRADE_CATALOG.find((u) => u.id === upgradeId);
      const next = markUpgradeActive(archive, upgradeId);
      return {
        archive: next,
        receipt: found
          ? `Activated "${found.title}" (${found.category}). Limit: ${getUpgradeLimitationsNote(upgradeId)}`
          : `Activated upgrade "${upgradeId}".`,
      };
    }
  }
}

export interface ControlExecutionResult {
  nextArchive: Archive;
  didUpdateArchive: boolean;
  receipts: string[];
  openedManifests: string[];
  stagedProposals: CodeEvolutionProposal[];
}

export async function executeControlActions(params: {
  archive: Archive;
  actions: ChatControlAction[];
  dispatchA2uiMessages: (msgs: A2uiEnvelopeMessage[]) => void;
  onNavigateManifest?: (manifestId: string) => void;
}): Promise<ControlExecutionResult> {
  let nextArchive = params.archive;
  let didUpdateArchive = false;
  const receipts: string[] = [];
  const openedManifests: string[] = [];
  const stagedProposals: CodeEvolutionProposal[] = [];

  for (const act of params.actions) {
    if (!act || !act.type) continue;

    if (act.type === 'open_manifest' && act.target) {
      openedManifests.push(act.target);
      params.onNavigateManifest?.(act.target);
      receipts.push(`Opened workspace view "${act.target}"`);
      continue;
    }

    if (act.type === 'activate_upgrades') {
      const ids = act.upgradeIds && act.upgradeIds.length > 0 ? act.upgradeIds : ['ALL'];
      if (ids.includes('ALL') || ids.includes('all')) {
        const res = applyExpandableUpgrade(nextArchive, 'ALL');
        nextArchive = res.archive;
        didUpdateArchive = true;
        receipts.push(res.receipt);
      } else {
        ids.forEach((uid) => {
          const res = applyExpandableUpgrade(nextArchive, uid);
          nextArchive = res.archive;
          didUpdateArchive = true;
          receipts.push(res.receipt);
        });
      }
      continue;
    }

    if (act.type === 'expand_upgrade' && act.upgradeId) {
      const res = applyExpandableUpgrade(nextArchive, act.upgradeId);
      nextArchive = res.archive;
      didUpdateArchive = true;
      receipts.push(res.receipt);
      continue;
    }

    if (act.type === 'add_custom_upgrade' && act.customTitle) {
      const modId = `mod-evo-${Date.now().toString(36)}`;
      const currentCfg = nextArchive.appConfig || {
        appTitle: 'A.D.A.M.S BRAIN',
        appSubtitle: 'Dynamic Knowledge System',
        accentColor: '#d4af37',
        voidColor: '#050507',
        customEntityTypes: [],
        customCategories: [],
        customSystemInstruction: '',
        customCss: '',
        customModules: [],
      };
      nextArchive = {
        ...nextArchive,
        appConfig: {
          ...currentCfg,
          customModules: [
            {
              id: modId,
              title: act.customTitle,
              content: act.customContent || '',
              type: act.customModuleType || 'markdown',
              createdBy: 'ai',
            },
            ...(currentCfg.customModules || []),
          ],
        },
      };
      didUpdateArchive = true;
      receipts.push(`Added live custom module "${act.customTitle}"`);
      continue;
    }

    if (act.type === 'create_entity' && act.entityTitle) {
      const today = new Date().toISOString().slice(0, 10);
      const validEntityTypes: EntityType[] = [
        'Framework',
        'Product',
        'Build',
        'Plan',
        'Goal',
        'Theory',
        'Tool',
        'Insight',
        'Business Idea',
        'Organism',
      ];
      const matchedType = validEntityTypes.find(
        (t) => t.toLowerCase() === (act.entityType || '').toLowerCase()
      );
      const ent: BrainEntity = {
        id: `ent-ai-${Date.now().toString(36)}`,
        name: act.entityTitle,
        type: matchedType || 'Product',
        summary: act.entitySummary || `Created via Brain Omnicontrol AI`,
        status: 'in progress',
        firstSeen: today,
        lastSeen: today,
        sourceFiles: ['Brain Omnicontrol'],
        sourceSnippetIds: [],
        completionPct: 20,
        components: [],
        invariants: [],
        versions: [
          {
            version: 'v1.0',
            date: today,
            summary: act.entitySummary || 'Created from Brain Chat',
            changes: ['Initialized via Omnicontrol'],
          },
        ],
      };
      nextArchive = {
        ...nextArchive,
        entities: [ent, ...(nextArchive.entities || [])],
      };
      didUpdateArchive = true;
      receipts.push(`Created project/entity "${ent.name}"`);
      continue;
    }

    if (act.type === 'create_work_item' && act.entityTitle) {
      const wi: WorkItem = {
        id: `work-ai-${Date.now().toString(36)}`,
        entityId: nextArchive.entities?.[0]?.id || 'brain-root',
        entityName: act.entityTitle,
        title: act.entityTitle,
        nextAction: act.entitySummary || act.entityTitle,
        suggestedAgent: 'A.D.A.M. — Sovereign Meta-Orchestrator',
        status: 'Ready',
        taskState: 'PENDING',
        priority: 88,
        moneyScore: 80,
        recency: 100,
        blocked: false,
        completionPct: 10,
        marketFit: 0.85,
        readiness: 0.9,
        effort: 2,
        leverage: 0.85,
        updatedAt: new Date().toISOString(),
      };
      nextArchive = {
        ...nextArchive,
        workItems: [wi, ...(nextArchive.workItems || [])],
      };
      didUpdateArchive = true;
      receipts.push(`Queued task "${wi.title}"`);
      continue;
    }

    if (act.type === 'queue_termux_command' && act.termuxCommand) {
      try {
        const rec = await enqueueTermuxCommand({
          command: act.termuxCommand,
          label: act.termuxLabel || act.termuxCommand,
          category: act.termuxCategory || 'termux_api',
        });
        nextArchive = {
          ...nextArchive,
          termuxCommands: [rec, ...(nextArchive.termuxCommands || [])].slice(0, 60),
        };
        didUpdateArchive = true;
        receipts.push(
          rec.status === 'AWAITING_APPROVAL'
            ? `Staged Termux command "${rec.label}" (awaiting approval in Termux Deck)`
            : `Queued Termux command "${rec.label}" for connected Android daemon`
        );
      } catch (err: any) {
        receipts.push(`Termux queue failed: ${err?.message || 'Error'}`);
      }
      continue;
    }

    if (act.type === 'spawn_a2ui_termux') {
      try {
        const { messages } = await triggerTermuxInstantA2ui({
          title: act.a2uiTitle || 'Termux Process & API Control',
          subtitle: act.a2uiSubtitle || 'Live Android telemetry charts & controls',
        });
        if (messages.length > 0) {
          params.dispatchA2uiMessages(messages);
        }
        receipts.push('Bloomed live Termux A2UI widget + chart onto the Rift');
      } catch (err: any) {
        receipts.push(`Termux A2UI failed: ${err?.message || 'Error'}`);
      }
      continue;
    }

    if (act.type === 'spawn_termux_docker_ui') {
      try {
        const targetProc =
          typeof act.targetPid === 'number'
            ? (nextArchive.termuxTelemetry?.[0]?.processes || []).find(
                (p) => p.pid === act.targetPid
              )
            : undefined;
        const { messages, container } = await generateTermuxDockerUi({
          intent:
            act.dockerIntent ||
            act.a2uiTitle ||
            'Create an intuitive, helpful interactive UI for active Termux processes',
          process: targetProc,
        });
        if (messages.length > 0) {
          params.dispatchA2uiMessages(messages);
        }
        nextArchive = {
          ...nextArchive,
          termuxContainers: [
            container,
            ...(nextArchive.termuxContainers || []).filter(
              (c) => c.id !== container.id && c.name !== container.name
            ),
          ].slice(0, 30),
        };
        didUpdateArchive = true;
        receipts.push(
          `Built interactive Process UI "${container.name}" (${container.image})`
        );
      } catch (err: any) {
        receipts.push(`Process UI synthesis failed: ${err?.message || 'Error'}`);
      }
      continue;
    }

    if (act.type === 'spawn_a2ui_surface' && act.a2uiTitle) {
      const msgs = buildCustomChartA2uiMessages({
        title: act.a2uiTitle,
        subtitle: act.a2uiSubtitle,
        tone: act.a2uiTone || 'sky',
        summaryText: act.a2uiSummary || act.a2uiTitle,
        chartType: act.a2uiChartType || 'bar',
        chartData: (act.a2uiSteps || []).slice(0, 5).map((s, i) => ({
          label: s.slice(0, 12) || `S${i + 1}`,
          value: (i + 1) * 20,
        })),
        steps: (act.a2uiSteps || []).map((st) => ({
          label: st,
          state: 'completed',
        })),
        buttons: (act.a2uiButtons || []).map((b) => ({
          label: b.label,
          actionName: b.actionName,
          context: b.contextKey
            ? { [b.contextKey]: b.contextValue || '' }
            : undefined,
        })),
      });
      params.dispatchA2uiMessages(msgs);
      receipts.push(`Manifested A2UI surface "${act.a2uiTitle}" on the Rift`);
      continue;
    }

    if (act.type === 'run_gap_orchestration') {
      try {
        const res = await runCorpusGapOrchestration({
          archive: nextArchive,
          focusPrompt: act.gapFocusPrompt || act.a2uiSummary || act.entityTitle || '',
        });
        nextArchive = res.archive;
        didUpdateArchive = true;
        if (res.messages.length > 0) {
          params.dispatchA2uiMessages(res.messages);
        }
        openedManifests.push('gap-orchestrator');
        params.onNavigateManifest?.('gap-orchestrator');
        receipts.push(
          `Delivered gap-fill artifact "${res.run.deliverable.title}" (${res.run.granularTasks.length} parallel tasks, ${res.run.replanCycles.length} rework/reroute cycles, emergent ${res.run.emergentVariable.symbol})`
        );
      } catch (err: any) {
        receipts.push(`Gap orchestration failed: ${err?.message || 'Error'}`);
      }
      continue;
    }

    if (act.type === 'propose_code_evolution' && act.targetPath && act.replacementCode) {
      const proposal: CodeEvolutionProposal = {
        id: `prop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        title: act.customTitle || `Evolve ${act.targetPath}`,
        description:
          act.a2uiSummary ||
          `Proposed code evolution for ${act.targetPath}`,
        targetPath: act.targetPath.replace(/^\/+/, ''),
        patchMode: act.patchMode || 'replace_snippet',
        searchSnippet: act.searchSnippet,
        replacementCode: act.replacementCode,
        limitationNote:
          'Applies to workspace source only after explicit confirmation; production bundles require rebuild while dev-live reflects edits directly.',
        status: 'PENDING_REVIEW',
        createdAt: new Date().toISOString(),
      };
      stagedProposals.push(proposal);
      nextArchive = {
        ...nextArchive,
        codeEvolutions: [proposal, ...(nextArchive.codeEvolutions || [])].slice(0, 40),
      };
      didUpdateArchive = true;
      receipts.push(`Staged code patch proposal for ${proposal.targetPath} (awaiting your 1-click confirmation)`);
    }
  }

  return {
    nextArchive,
    didUpdateArchive,
    receipts,
    openedManifests,
    stagedProposals,
  };
}
