import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import Markdown from 'react-markdown';
import {
  sendChatMessage,
  transcribeAudioBase64,
} from '../services/geminiService';
import type {
  AnticipatoryReplyPayload,
  Archive,
  AppCustomizationConfig,
  CodeEvolutionProposal,
  WorkItem,
} from '../types';
import { DEFAULT_APP_CONFIG } from './SelfModifyModal';
import { ChatBubbleIcon, XMarkIcon, RocketIcon } from './Icons';
import { AnticipatoryActionStrip } from './AnticipatoryActionStrip';
import {
  buildDeterministicAnticipatoryFallback,
  morphTaskCardIslandToSkill,
  recordEtherObservation,
} from '../services/exoskeletonService';
import {
  applyModernTaskCompletionToArchive,
  executeModernTaskCompletion,
} from '../services/karmaAgentService';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import {
  applyCodeEvolutionPatch,
  applyExpandableUpgrade,
  buildOmnicontrolArchiveSummary,
  executeControlActions,
  fetchCapabilitiesManifest,
  getUpgradeLimitationsNote,
  readWorkspaceSourceFile,
  type WorkspaceCodeFileEntry,
} from '../services/selfControlService';
import {
  UPGRADE_CATALOG,
  getEnabledUpgradeSet,
} from '../services/upgradeNexusEngine';
import {
  generateTermuxDockerUi,
  triggerTermuxInstantA2ui,
} from '../services/termuxService';

interface ChatPanelProps {
  archive: Archive;
  onUpdateArchive?: (updated: Archive) => void;
  onNavigateManifest?: (manifestId: string) => void;
  onClose: () => void;
}

interface ChatHistoryEntry {
  role: 'user' | 'ai';
  text: string;
  modelUsed?: string;
  modifiedApp?: boolean;
  receipts?: string[];
  openedManifests?: string[];
  proposals?: CodeEvolutionProposal[];
  anticipatory?: AnticipatoryReplyPayload;
}

const CHAT_ROLES = [
  {
    id: 'architect',
    label: 'Omnicontrol Self-Evolving Architect',
    instruction:
      'You are the A.D.A.M.S BRAIN Omnicontrol Co-Architect, Self-Evolving Code Engine, and Termux Orchestrator. You know your real source codebase, every upgrade in UPGRADE_CATALOG, and every honest system limitation. Activate, expand, spawn A2UI charts/buttons, control Termux, or stage code evolution proposals whenever requested.',
  },
  {
    id: 'strategist',
    label: 'Product & Build Strategist',
    instruction:
      'You are a ruthless Product & Execution Strategist. Turn frameworks, plans, and open goals into concrete builds, upgrades, tasks, and interactive A2UI widgets.',
  },
  {
    id: 'theorist',
    label: 'Invariant & Systems Theorist',
    instruction:
      'You are a First-Principles Systems Theorist. Analyze cross-entity invariants, conserved quantities, structural isomorphisms, and recursive component hierarchies across A.D.A.M.S BRAIN.',
  },
];

export const ChatPanel: React.FC<ChatPanelProps> = ({
  archive,
  onUpdateArchive,
  onNavigateManifest,
  onClose,
}) => {
  const { dispatchA2uiMessages, speakResponse, ensureAudioUnlocked } =
    useAdamRiftSession();

  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<ChatHistoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState<
    'gemini-4-argon' | 'gemini-3.8-flash' | 'gemini-3.1-flash-lite'
  >('gemini-4-argon');
  const [selectedRoleId, setSelectedRoleId] = useState<string>('architect');
  const [customRolePrompt, setCustomRolePrompt] = useState<string>('');
  const [allowSelfModify, setAllowSelfModify] = useState<boolean>(true);

  // Codebase & Self-Capabilities Inspector
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [codeFiles, setCodeFiles] = useState<WorkspaceCodeFileEntry[]>([]);
  const [selectedCodePath, setSelectedCodePath] = useState<string>('');
  const [codePreview, setCodePreview] = useState<string>('');
  const [systemLimitations, setSystemLimitations] = useState<string[]>([]);
  const [isReadingCode, setIsReadingCode] = useState(false);
  const [applyingProposalId, setApplyingProposalId] = useState<string | null>(
    null
  );
  const [patchFeedback, setPatchFeedback] = useState<
    Record<string, { ok: boolean; msg: string }>
  >({});
  const [busyParallelChat, setBusyParallelChat] = useState(false);

  // Audio transcription state in chat
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    fetchCapabilitiesManifest()
      .then((res) => {
        setCodeFiles(res.files || []);
        setSystemLimitations(res.limitations || []);
        if (res.files?.[0]) {
          setSelectedCodePath((cur) => cur || res.files[0].path);
        }
      })
      .catch(() => {});
  }, []);

  const enabledUpgrades = useMemo(
    () => getEnabledUpgradeSet(archive),
    [archive]
  );

  const activeRoleInstruction = useMemo(() => {
    const baseRole =
      selectedRoleId === 'custom'
        ? customRolePrompt || CHAT_ROLES[0].instruction
        : CHAT_ROLES.find((r) => r.id === selectedRoleId)?.instruction ||
          CHAT_ROLES[0].instruction;
    return `${baseRole}\n\n${buildOmnicontrolArchiveSummary(archive)}`;
  }, [selectedRoleId, customRolePrompt, archive]);

  const handleInspectCodeFile = async (pathToRead: string) => {
    if (!pathToRead) return;
    setSelectedCodePath(pathToRead);
    setIsReadingCode(true);
    try {
      const res = await readWorkspaceSourceFile(pathToRead, 1, 140);
      setCodePreview(res.excerpt);
    } catch (err: any) {
      setCodePreview(`Unable to read ${pathToRead}: ${err?.message || 'Error'}`);
    } finally {
      setIsReadingCode(false);
    }
  };

  const handleQuickActivateUpgrade = (upgradeId: string) => {
    if (!onUpdateArchive) return;
    const res = applyExpandableUpgrade(archive, upgradeId);
    onUpdateArchive(res.archive);
    setHistory((prev) => [
      ...prev,
      {
        role: 'ai',
        text: `${res.receipt}\n\nHonest Limit: ${getUpgradeLimitationsNote(upgradeId)}`,
        modifiedApp: true,
        receipts: [res.receipt],
      },
    ]);
  };

  const handleApplyProposal = async (proposal: CodeEvolutionProposal) => {
    setApplyingProposalId(proposal.id);
    try {
      const res = await applyCodeEvolutionPatch(proposal);
      const completedAt = new Date().toISOString();
      if (onUpdateArchive) {
        onUpdateArchive({
          ...archive,
          codeEvolutions: (archive.codeEvolutions || []).map((p) =>
            p.id === proposal.id
              ? { ...p, status: 'APPLIED', appliedAt: completedAt }
              : p
          ),
        });
      }
      setPatchFeedback((prev) => ({
        ...prev,
        [proposal.id]: {
          ok: true,
          msg: `Applied to ${res.appliedPath}${
            res.requiresRebuildNotice
              ? ' (production bundle requires rebuild to reflect source edits)'
              : ' (live in dev workspace)'
          }`,
        },
      }));
    } catch (err: any) {
      setPatchFeedback((prev) => ({
        ...prev,
        [proposal.id]: {
          ok: false,
          msg: err?.message || 'Patch failed.',
        },
      }));
    } finally {
      setApplyingProposalId(null);
    }
  };

  const handleSend = async () => {
    if (!query.trim() || isLoading) return;
    const userQ = query.trim();
    setQuery('');
    const nextHistory: ChatHistoryEntry[] = [
      ...history,
      { role: 'user', text: userQ },
    ];
    setHistory(nextHistory);
    setIsLoading(true);

    try {
      const res = await sendChatMessage(
        archive,
        userQ,
        history.map((h) => ({ role: h.role, text: h.text })),
        selectedModel,
        activeRoleInstruction,
        allowSelfModify
      );

      let workingArchive = archive;
      let didApplyModification = false;
      const receipts: string[] = [];

      if (res.didModifyApp && onUpdateArchive) {
        const currentConfig: AppCustomizationConfig = {
          ...DEFAULT_APP_CONFIG,
          ...(workingArchive.appConfig || {}),
        };
        const updatedConfig: AppCustomizationConfig = {
          ...currentConfig,
          appTitle: res.appTitle || currentConfig.appTitle,
          appSubtitle: res.appSubtitle || currentConfig.appSubtitle,
          accentColor: res.accentColor || currentConfig.accentColor,
          voidColor: res.voidColor || currentConfig.voidColor,
          customCss:
            res.customCss !== undefined
              ? `${currentConfig.customCss}\n${res.customCss}`.trim()
              : currentConfig.customCss,
          customEntityTypes: Array.from(
            new Set([
              ...currentConfig.customEntityTypes,
              ...(res.customEntityTypesToAdd || []),
            ])
          ),
          customCategories: Array.from(
            new Set([
              ...currentConfig.customCategories,
              ...(res.customCategoriesToAdd || []).map((c) => c.title),
            ])
          ),
          customModules: res.customModuleToAdd?.title
            ? [
                {
                  id: `mod-${Date.now()}`,
                  title: res.customModuleToAdd.title,
                  content: res.customModuleToAdd.content || '',
                  type: res.customModuleToAdd.type || 'markdown',
                  createdBy: 'ai',
                },
                ...currentConfig.customModules,
              ]
            : currentConfig.customModules,
        };

        const nextCategories = [...workingArchive.categories];
        (res.customCategoriesToAdd || []).forEach((cat) => {
          if (
            !nextCategories.some(
              (c) => c.title.toLowerCase() === cat.title.toLowerCase()
            )
          ) {
            nextCategories.push({
              id: `cat-ai-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              title: cat.title,
              description: cat.description || 'Added by AI Co-Architect',
              manifest: `### ${cat.title}\n${cat.description || ''}`,
              items: [],
              subCategories: [],
            });
          }
        });

        workingArchive = {
          ...workingArchive,
          categories: nextCategories,
          appConfig: updatedConfig,
        };
        didApplyModification = true;
        receipts.push('Applied live app configuration / theme / module updates');
      }

      let openedManifests: string[] = [];
      let stagedProposals: CodeEvolutionProposal[] = [];

      if (
        allowSelfModify &&
        Array.isArray(res.controlActions) &&
        res.controlActions.length > 0
      ) {
        const execResult = await executeControlActions({
          archive: workingArchive,
          actions: res.controlActions,
          dispatchA2uiMessages,
          onNavigateManifest,
        });
        workingArchive = execResult.nextArchive;
        if (execResult.didUpdateArchive) {
          didApplyModification = true;
        }
        receipts.push(...execResult.receipts);
        openedManifests = execResult.openedManifests;
        stagedProposals = execResult.stagedProposals;
      }

      // Always record chat insight into Exoskeleton E.T.H.E.R. -> SPINDLE/SPOOLS
      const observedArchive = recordEtherObservation(workingArchive, {
        source: 'chat',
        title: userQ.slice(0, 56),
        summary: `Chat Q: ${userQ} | AI: ${res.reply.slice(0, 260)}`,
        createTaskCardIsland: Boolean(res.anticipatory?.handoffSuggestion?.defaultArmed),
      });
      workingArchive = observedArchive;

      if (onUpdateArchive) {
        onUpdateArchive(workingArchive);
      }

      if (receipts.length > 0) {
        ensureAudioUnlocked();
        speakResponse(receipts[0]).catch(() => {});
      }

      setHistory((prev) => [
        ...prev,
        {
          role: 'ai',
          text: res.reply,
          modelUsed: selectedModel,
          modifiedApp: didApplyModification,
          receipts,
          openedManifests,
          proposals: stagedProposals,
          anticipatory:
            res.anticipatory ||
            buildDeterministicAnticipatoryFallback(workingArchive, userQ),
        },
      ]);
    } catch (e: any) {
      setHistory((prev) => [
        ...prev,
        {
          role: 'ai',
          text: `Error: ${e.message || 'Failed to query A.D.A.M.S BRAIN.'}`,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleMic = async () => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, {
          type: recorder.mimeType || 'audio/webm',
        });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64 = String(reader.result || '').split(',')[1];
          if (base64) {
            setIsLoading(true);
            try {
              const transcript = await transcribeAudioBase64(
                base64,
                blob.type || 'audio/webm'
              );
              setQuery((prev) => (prev ? `${prev} ${transcript}` : transcript));
            } catch {}
            setIsLoading(false);
          }
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      recorderRef.current = recorder;
      setIsRecording(true);
    } catch {}
  };

  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      className="fixed right-0 top-0 bottom-0 w-full sm:w-[500px] bg-void border-l border-gold/30 shadow-2xl z-50 flex flex-col"
    >
      {/* Header */}
      <div className="p-3.5 border-b border-gold/20 flex justify-between items-center bg-charcoal/95">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-2 rounded-sm bg-gold/15 text-gold border border-gold/30 shrink-0">
            <ChatBubbleIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-parchment text-base tracking-wide truncate">
              Omnicontrol Self-Evolving Chat
            </h3>
            <p className="text-[9px] font-mono text-gold/75 uppercase tracking-widest truncate">
              {codeFiles.length} Source Files · {enabledUpgrades.size}/
              {UPGRADE_CATALOG.length} Upgrades · Termux &amp; A2UI
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setInspectorOpen((v) => !v)}
            className={`px-2 py-1 text-[10px] font-mono uppercase rounded-sm border cursor-pointer ${
              inspectorOpen
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                : 'bg-void border-white/15 text-slate-300 hover:border-gold/40'
            }`}
          >
            {inspectorOpen ? 'Hide Core' : 'System & Code'}
          </button>
          <button
            onClick={onClose}
            aria-label="Close chat panel"
            className="text-slate-400 hover:text-white p-1.5 cursor-pointer"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Self-Awareness, Upgrades & Termux Quick Bar */}
      {inspectorOpen && (
        <div className="p-3 bg-charcoal/90 border-b border-white/15 max-h-[48vh] overflow-y-auto space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleQuickActivateUpgrade('ALL')}
              className="px-2.5 py-1 bg-amber-400/15 border border-amber-400/50 text-amber-100 rounded text-[10px] font-mono cursor-pointer"
            >
              Activate &amp; Expand All 20
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const { messages } = await triggerTermuxInstantA2ui();
                  if (messages.length > 0) dispatchA2uiMessages(messages);
                } catch {}
              }}
              className="px-2.5 py-1 bg-sky-500/15 border border-sky-400/45 text-sky-200 rounded text-[10px] font-mono cursor-pointer"
            >
              Bloom Termux A2UI
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await generateTermuxDockerUi({
                    intent:
                      'Create an intuitive Archive & Compression Studio UI for Termux (tar, zstd, zip) with level slider, paths, ratio chart, and ready-to-run commands',
                  });
                  if (res.messages.length > 0) dispatchA2uiMessages(res.messages);
                  if (onUpdateArchive) {
                    onUpdateArchive({
                      ...archive,
                      termuxContainers: [
                        res.container,
                        ...(archive.termuxContainers || []).filter(
                          (c) => c.id !== res.container.id
                        ),
                      ].slice(0, 30),
                    });
                  }
                } catch {}
              }}
              className="px-2.5 py-1 bg-amber-400/15 border border-amber-400/45 text-amber-200 rounded text-[10px] font-mono cursor-pointer"
            >
              Process UI Studio
            </button>
            {onNavigateManifest && (
              <button
                type="button"
                onClick={() => onNavigateManifest('termux')}
                className="px-2.5 py-1 bg-void border border-white/15 text-slate-200 rounded text-[10px] font-mono cursor-pointer"
              >
                Open Termux Deck
              </button>
            )}
          </div>

          {/* Upgrade Activation & Expand List */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Upgrade Engines (Click to Activate / Expand Live)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {UPGRADE_CATALOG.map((u) => {
                const isActive = enabledUpgrades.has(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    title={getUpgradeLimitationsNote(u.id)}
                    onClick={() => handleQuickActivateUpgrade(u.id)}
                    className={`text-left px-2 py-1.5 rounded border text-[10px] font-mono cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-void border-white/10 text-slate-300 hover:border-amber-400/45'
                    }`}
                  >
                    <div className="font-semibold truncate">{u.title}</div>
                    <div className="text-[9px] text-slate-400 truncate">
                      {isActive ? 'ACTIVE · Click to expand' : u.actionLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Source File Reader */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Self-Codebase Reader ({codeFiles.length} Files)
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={selectedCodePath}
                onChange={(e) => handleInspectCodeFile(e.target.value)}
                className="flex-1 bg-void border border-white/15 rounded px-2 py-1 text-[11px] font-mono text-parchment"
              >
                {codeFiles.map((f) => (
                  <option key={f.path} value={f.path}>
                    {f.path} ({f.lines}L)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleInspectCodeFile(selectedCodePath)}
                disabled={isReadingCode || !selectedCodePath}
                className="px-2.5 py-1 bg-void border border-white/15 text-[10px] font-mono text-sky-200 rounded cursor-pointer"
              >
                {isReadingCode ? 'Reading...' : 'Read'}
              </button>
            </div>
            {codePreview && (
              <pre className="p-2 bg-void border border-white/10 rounded text-[10px] font-mono text-slate-300 max-h-36 overflow-auto whitespace-pre-wrap">
                {codePreview}
              </pre>
            )}
          </div>

          {systemLimitations.length > 0 && (
            <div className="p-2 bg-void border border-amber-400/30 rounded text-[10px] font-mono text-amber-200/90 space-y-1">
              <div className="uppercase text-amber-300 font-semibold">
                Honest System Boundaries
              </div>
              {systemLimitations.map((lim, i) => (
                <div key={i}>• {lim}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Model & Persona Selector Bar */}
      <div className="p-3 bg-charcoal/50 border-b border-white/10 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
              Model Tier
            </label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value as any)}
              className="w-full bg-void border border-white/15 rounded-sm px-2 py-1.5 text-[11px] font-mono text-gold focus:outline-none focus:border-gold"
            >
              <option value="gemini-4-argon">gemini-4-argon (Complex)</option>
              <option value="gemini-3.8-flash">gemini-3.8-flash (General)</option>
              <option value="gemini-3.1-flash-lite">
                gemini-3.1-flash-lite (Fast)
              </option>
            </select>
          </div>
          <div>
            <label className="block text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
              System Persona
            </label>
            <select
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="w-full bg-void border border-white/15 rounded-sm px-2 py-1.5 text-[11px] font-mono text-parchment focus:outline-none focus:border-gold"
            >
              {CHAT_ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
              <option value="custom">Custom System Instruction...</option>
            </select>
          </div>
        </div>

        {selectedRoleId === 'custom' && (
          <input
            type="text"
            value={customRolePrompt}
            onChange={(e) => setCustomRolePrompt(e.target.value)}
            placeholder="Enter custom system instruction..."
            className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-[11px] font-mono text-parchment"
          />
        )}

        <div className="flex items-center justify-between pt-1">
          <label className="flex items-center gap-2 text-[10px] font-mono text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={allowSelfModify}
              onChange={(e) => setAllowSelfModify(e.target.checked)}
              className="accent-[#d4af37]"
            />
            Allow full app control, Termux, A2UI &amp; staged code evolution
          </label>
          {history.length > 0 && (
            <button
              onClick={() => setHistory([])}
              className="text-[10px] font-mono text-slate-500 hover:text-parchment cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Conversation Thread */}
      <div className="flex-grow overflow-y-auto p-4 space-y-4 custom-scrollbar">
        {history.length === 0 && (
          <div className="py-6 text-slate-400 font-mono text-xs space-y-3">
            <p className="text-center text-slate-500">
              Ask me to inspect our codebase, activate/expand all upgrades, connect Termux with live charts &amp; buttons, or propose self-evolving code patches.
            </p>
            <div className="space-y-1.5">
              {[
                'Act as a generative Docker for Termux: synthesize container UIs with charts, logs & controls for active processes.',
                'Inspect Termux processes and spawn a live telemetry chart with control buttons on the Rift.',
                'Activate and expand all 20 upgrades, then list your exact capabilities and honest limitations.',
                'Inspect LivingRiftPortal.tsx and propose a clean new custom module or code evolution patch.',
              ].map((suggestion, idx) => (
                <button
                  key={idx}
                  onClick={() => setQuery(suggestion)}
                  className="w-full text-left p-2.5 bg-charcoal/50 border border-white/10 hover:border-gold/40 rounded-sm text-[11px] text-slate-300 hover:text-gold transition-all cursor-pointer"
                >
                  "{suggestion}"
                </button>
              ))}
            </div>
          </div>
        )}

        {history.map((msg, i) => (
          <div
            key={i}
            className={`p-3.5 rounded-sm text-xs ${
              msg.role === 'user'
                ? 'bg-gold/10 border border-gold/30 ml-6 text-parchment'
                : 'bg-charcoal/75 border border-white/10 mr-2 text-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-widest text-gold/70 mb-1.5">
              <span>{msg.role === 'user' ? 'You' : 'Omnicontrol AI'}</span>
              {msg.modelUsed && <span>{msg.modelUsed}</span>}
            </div>

            {msg.receipts && msg.receipts.length > 0 && (
              <div className="mb-2.5 p-2 bg-emerald-950/45 border border-emerald-500/40 text-emerald-200 text-[10px] font-mono rounded-sm space-y-1">
                {msg.receipts.map((r, idx) => (
                  <div key={idx}>✓ {r}</div>
                ))}
              </div>
            )}

            {msg.openedManifests &&
              msg.openedManifests.length > 0 &&
              onNavigateManifest && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {msg.openedManifests.map((mid) => (
                    <button
                      key={mid}
                      type="button"
                      onClick={() => onNavigateManifest(mid)}
                      className="px-2 py-0.5 bg-sky-500/15 border border-sky-400/45 text-sky-200 text-[10px] font-mono rounded cursor-pointer"
                    >
                      Opened: {mid}
                    </button>
                  ))}
                </div>
              )}

            <div className="prose prose-invert prose-xs max-w-none font-mono leading-relaxed">
              <Markdown>{msg.text}</Markdown>
            </div>

            {msg.role === 'ai' && msg.anticipatory && (
              <div className="mt-2.5">
                <AnticipatoryActionStrip
                  compact
                  anticipatory={msg.anticipatory}
                  busyParallel={busyParallelChat}
                  onJumpManifest={(manifestId) => {
                    onNavigateManifest?.(manifestId);
                  }}
                  onSelectOption={(opt) => {
                    setQuery(opt.actionPrompt);
                  }}
                  onRunParallelHandoff={async (taskTitle) => {
                    if (!onUpdateArchive || busyParallelChat) return;
                    setBusyParallelChat(true);
                    try {
                      const targetWork: WorkItem = (archive.workItems || []).find(
                        (w) =>
                          w.status !== 'Done' &&
                          w.title.toLowerCase().includes(taskTitle.toLowerCase().slice(0, 14))
                      ) || {
                        id: `work-chat-${Date.now()}`,
                        entityId: archive.entities?.[0]?.id || 'exo-chat',
                        entityName: archive.entities?.[0]?.name || 'Exoskeleton',
                        title: taskTitle,
                        nextAction: taskTitle,
                        suggestedAgent: 'A.D.A.M. — Sovereign Meta-Orchestrator',
                        status: 'Ready',
                        taskState: 'PENDING',
                        priority: 95,
                        moneyScore: 88,
                        recency: 100,
                        blocked: false,
                        completionPct: 10,
                        marketFit: 0.9,
                        readiness: 0.9,
                        effort: 2,
                        leverage: 0.9,
                        updatedAt: new Date().toISOString(),
                      };
                      const baseArch = archive.workItems?.some((w) => w.id === targetWork.id)
                        ? archive
                        : { ...archive, workItems: [targetWork, ...(archive.workItems || [])] };
                      const proof = await executeModernTaskCompletion({
                        workItem: targetWork,
                        entity: (baseArch.entities || []).find((e) => e.id === targetWork.entityId) || null,
                        archive: baseArch,
                        preferPaidTier: true,
                        enableBestOf3TieBreaker: true,
                        runId: `exo-chat-${Date.now().toString(36)}`,
                      });
                      let updated = applyModernTaskCompletionToArchive(
                        baseArch,
                        targetWork.id,
                        proof,
                        targetWork.suggestedAgent
                      );
                      const activeIsland = (updated.taskCards || []).find(
                        (c) => c.islandStatus === 'active'
                      );
                      if (activeIsland) {
                        updated = morphTaskCardIslandToSkill(updated, activeIsland.cardId, [
                          `Chat Parallel Confidence: ${proof.confidenceScore}%`,
                        ]).archive;
                      }
                      onUpdateArchive(updated);
                      setHistory((prev) => [
                        ...prev,
                        {
                          role: 'ai',
                          text: `Parallel Worker completed **"${taskTitle}"** (${proof.confidenceScore}% confidence) and morphed active Task Card Island into a Skill.`,
                          receipts: [`Parallel Handoff verified (${proof.confidenceScore}%)`],
                        },
                      ]);
                    } finally {
                      setBusyParallelChat(false);
                    }
                  }}
                />
              </div>
            )}

            {msg.proposals &&
              msg.proposals.map((prop) => {
                const fb = patchFeedback[prop.id];
                return (
                  <div
                    key={prop.id}
                    className="mt-3 p-2.5 bg-void border border-amber-400/45 rounded space-y-2 font-mono text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-amber-300 font-semibold truncate">
                        Code Patch Proposal · {prop.targetPath}
                      </span>
                      <span className="text-[9px] uppercase px-1.5 py-0.5 bg-amber-400/15 border border-amber-400/40 text-amber-200 rounded">
                        {prop.patchMode}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-300">
                      {prop.description}
                    </p>
                    {prop.limitationNote && (
                      <p className="text-[10px] text-amber-200/80">
                        Limit: {prop.limitationNote}
                      </p>
                    )}
                    <pre className="p-2 bg-charcoal border border-white/10 rounded text-[10px] text-slate-200 max-h-40 overflow-auto whitespace-pre-wrap">
                      {prop.replacementCode}
                    </pre>
                    {fb ? (
                      <div
                        className={`p-2 rounded text-[10px] ${
                          fb.ok
                            ? 'bg-emerald-950/50 border border-emerald-500/40 text-emerald-200'
                            : 'bg-rose-950/50 border border-rose-500/40 text-rose-200'
                        }`}
                      >
                        {fb.msg}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={applyingProposalId === prop.id}
                          onClick={() => handleApplyProposal(prop)}
                          className="px-3 py-1 bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/60 text-amber-100 rounded text-[10px] uppercase cursor-pointer"
                        >
                          {applyingProposalId === prop.id
                            ? 'Writing File...'
                            : 'Confirm & Apply Code Patch'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        ))}

        {isLoading && (
          <div className="text-gold text-xs font-mono animate-pulse px-2">
            Thinking with {selectedModel}...
          </div>
        )}
      </div>

      {/* Input Footer */}
      <div className="p-3.5 border-t border-gold/20 bg-charcoal/80 space-y-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMic}
            title="Transcribe microphone audio"
            className={`px-3 py-2.5 rounded-sm border text-[10px] font-mono uppercase tracking-widest shrink-0 cursor-pointer ${
              isRecording
                ? 'bg-red-900/50 border-red-500 text-red-200'
                : 'bg-void border-white/15 text-slate-300 hover:border-gold/40 hover:text-gold'
            }`}
          >
            {isRecording ? 'Stop' : 'Mic'}
          </button>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Command app, Termux, upgrades, A2UI or code..."
            className="flex-grow bg-void border border-gold/30 rounded-sm px-3 py-2.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-gold"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={isLoading || !query.trim()}
            className="px-4 py-2.5 bg-gold/20 border border-gold text-gold hover:bg-gold/30 disabled:opacity-50 rounded-sm text-xs font-mono uppercase cursor-pointer"
          >
            <RocketIcon className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};
