import React, { useEffect, useState } from 'react';
import type {
  Archive,
  ExtensionPlatformId,
  ExtensionPromptTask,
  ExtensionSiteAdapter,
  PagerChallengeEvent,
  PhoneDaemonPairing,
} from '../types';
import {
  analyzeThreadGapAndProbe,
  downloadChromiumExtensionBundle,
  generatePhoneDaemonScript,
  getExtensionAdapters,
  mergeExtractedReplyIntoArchive,
  notifyPagerChallenge,
  queueExtensionPromptTask,
  registerPhoneDaemonPairing,
  submitExtensionTaskReply,
  verifyPagerChallengeManual,
} from '../services/agentWebCapabilitiesService';
import {
  CheckIcon,
  CodeBracketIcon,
  DownloadIcon,
  GlobeIcon,
  PlusIcon,
  RefreshCwIcon,
  SparklesIcon,
  TerminalIcon,
} from './Icons';

interface WebAgentPagerViewProps {
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
}

export const WebAgentPagerView: React.FC<WebAgentPagerViewProps> = ({
  archive,
  onUpdateArchive,
}) => {
  const [subTab, setSubTab] = useState<'extension' | 'pager'>('extension');

  // Extension Adapters & Custom Selector Form
  const adapters = getExtensionAdapters(archive);
  const [selectedAdapterId, setSelectedAdapterId] = useState<string>(adapters[0]?.id || 'ext-ai-studio');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customHosts, setCustomHosts] = useState('');
  const [customTranscriptSel, setCustomTranscriptSel] = useState('main, article');
  const [customInputSel, setCustomInputSel] = useState('textarea, [contenteditable="true"]');
  const [customSubmitSel, setCustomSubmitSel] = useState('button[type="submit"]');
  const [bundleBusy, setBundleBusy] = useState(false);

  // Gap & Compression Probe Workbench
  const [probePlatform, setProbePlatform] = useState<ExtensionPlatformId>('ai-studio');
  const [probeTitle, setProbeTitle] = useState('Unfinished Thread Probe');
  const [probeGoal, setProbeGoal] = useState('');
  const [probeTranscript, setProbeTranscript] = useState('');
  const [probeBusy, setProbeBusy] = useState(false);
  const [draftProbe, setDraftProbe] = useState<{
    diagnosedGap: string;
    missedProducts: string[];
    blockedOperator: string;
    llmGatingNote: string;
    continuationPrompt: string;
  } | null>(null);
  const [probeAutoLoop, setProbeAutoLoop] = useState<boolean>(true);
  const [probeMaxTurns, setProbeMaxTurns] = useState<number>(3);
  const [replyInputByTask, setReplyInputByTask] = useState<Record<string, string>>({});

  // Phone Daemon & Pager Loop
  const pairings = archive.phonePairings || [];
  const [deviceNameInput, setDeviceNameInput] = useState('Primary Termux Phone');
  const [autoSignEnabled, setAutoSignEnabled] = useState(true);
  const [maxTier, setMaxTier] = useState<'T1' | 'T2'>('T2');
  const [webhookInput, setWebhookInput] = useState('');
  const [liveChallenges, setLiveChallenges] = useState<PagerChallengeEvent[]>(
    archive.pagerChallenges || []
  );
  const [sseConnected, setSseConnected] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const selectedAdapter = adapters.find((a) => a.id === selectedAdapterId) || adapters[0];
  const activePairing = pairings[0] || null;
  const extensionTasks = archive.extensionTasks || [];

  // Subscribe to Live Pager SSE Stream & Pull Extension Tasks
  useEffect(() => {
    const es = new EventSource('/api/pager/events');
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);

    es.addEventListener('snapshot', (ev: any) => {
      try {
        const list = JSON.parse(ev.data || '[]');
        if (Array.isArray(list) && list.length > 0) {
          setLiveChallenges(list);
        }
      } catch {}
    });

    es.addEventListener('challenge', (ev: any) => {
      try {
        const ch = JSON.parse(ev.data);
        setLiveChallenges((prev) => [ch, ...prev.filter((p) => p.challengeId !== ch.challengeId)]);
      } catch {}
    });

    es.addEventListener('verified', (ev: any) => {
      try {
        const updated = JSON.parse(ev.data);
        setLiveChallenges((prev) =>
          prev.map((p) => (p.challengeId === updated.challengeId ? updated : p))
        );
      } catch {}
    });

    return () => {
      es.close();
    };
  }, []);

  // Keep Pairing Synced to Server Memory when present
  useEffect(() => {
    if (activePairing) {
      registerPhoneDaemonPairing(activePairing).catch(() => {});
    }
  }, [activePairing?.deviceId]);

  const handleToggleAdapter = (id: string) => {
    const updated = adapters.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a));
    onUpdateArchive({ ...archive, extensionAdapters: updated });
  };

  const handleUpdateAdapterSelectors = (
    id: string,
    patch: Partial<ExtensionSiteAdapter>
  ) => {
    const updated = adapters.map((a) => (a.id === id ? { ...a, ...patch } : a));
    onUpdateArchive({ ...archive, extensionAdapters: updated });
  };

  const handleAddCustomAdapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLabel.trim() || !customHosts.trim()) return;
    const newAdapter: ExtensionSiteAdapter = {
      id: `ext-custom-${Date.now().toString(36)}`,
      platformId: 'custom',
      label: customLabel.trim(),
      hostPatterns: customHosts
        .split(',')
        .map((h) => h.trim())
        .filter(Boolean),
      transcriptSelector: customTranscriptSel.trim() || 'main, article',
      inputSelector: customInputSel.trim() || 'textarea, [contenteditable="true"]',
      submitSelector: customSubmitSel.trim() || 'button[type="submit"]',
      enabled: true,
      isCustom: true,
    };
    const nextList = [...adapters, newAdapter];
    onUpdateArchive({ ...archive, extensionAdapters: nextList });
    setSelectedAdapterId(newAdapter.id);
    setCustomLabel('');
    setCustomHosts('');
    setShowCustomForm(false);
    setStatusNotice(`Added programmable adapter "${newAdapter.label}".`);
  };

  const handleDownloadExtensionBundle = async () => {
    setBundleBusy(true);
    setErrorNotice(null);
    try {
      const appOrigin = window.location.origin;
      const blob = await downloadChromiumExtensionBundle({
        appUrl: appOrigin,
        adapters: adapters.filter((a) => a.enabled),
        pairingToken: activePairing?.deviceId || '',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'adam-web-agent-mv3.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusNotice('Packaged Manifest V3 Chromium extension bundle (adam-web-agent-mv3.zip).');
    } catch (err: any) {
      setErrorNotice(err?.message || 'Failed to package extension bundle.');
    } finally {
      setBundleBusy(false);
    }
  };

  const handleRunGapProbe = async () => {
    if (!probeTranscript.trim()) return;
    setProbeBusy(true);
    setErrorNotice(null);
    try {
      const res = await analyzeThreadGapAndProbe({
        platformId: probePlatform,
        threadTitle: probeTitle.trim() || 'External LLM Thread',
        transcript: probeTranscript,
        goalContext:
          probeGoal.trim() ||
          (archive.workItems || [])
            .slice(0, 3)
            .map((w) => w.title)
            .join('; '),
      });
      setDraftProbe(res);
      setStatusNotice('Diagnosed thread gap and generated targeted continuation prompt.');
    } catch (err: any) {
      setErrorNotice(err?.message || 'Gap diagnosis failed.');
    } finally {
      setProbeBusy(false);
    }
  };

  const handleQueueExtensionTask = async () => {
    if (!draftProbe?.continuationPrompt.trim()) return;
    setErrorNotice(null);
    try {
      const adapter = adapters.find((a) => a.platformId === probePlatform) || selectedAdapter;
      const task = await queueExtensionPromptTask({
        platformId: probePlatform,
        targetUrlPattern: adapter?.hostPatterns?.[0] || '*',
        threadTitle: probeTitle.trim() || 'External LLM Thread',
        capturedTranscript: probeTranscript.slice(0, 6000),
        diagnosedGap: draftProbe.diagnosedGap,
        missedProducts: draftProbe.missedProducts,
        blockedOperator: draftProbe.blockedOperator,
        llmGatingNote: draftProbe.llmGatingNote,
        continuationPrompt: draftProbe.continuationPrompt,
        autoLoopEnabled: probeAutoLoop,
        maxTurns: probeMaxTurns,
        currentTurn: 1,
      });
      onUpdateArchive({
        ...archive,
        extensionTasks: [task, ...extensionTasks].slice(0, 40),
      });
      setStatusNotice(
        `Queued continuation prompt "${task.id}" for Chromium extension pickup${
          probeAutoLoop ? ` (Auto-Loop max ${probeMaxTurns} turns)` : ''
        }.`
      );
    } catch (err: any) {
      setErrorNotice(err?.message || 'Failed to queue extension task.');
    }
  };

  const handleRecordAndSyncReply = async (task: ExtensionPromptTask) => {
    const reply = (replyInputByTask[task.id] || '').trim();
    if (!reply) return;
    setErrorNotice(null);
    try {
      const res = await submitExtensionTaskReply({
        taskId: task.id,
        replyTranscript: reply,
        autoLoopEnabled: task.autoLoopEnabled,
        currentTurn: task.currentTurn,
        maxTurns: task.maxTurns,
      });
      const merged = mergeExtractedReplyIntoArchive(archive, res);
      onUpdateArchive(merged.archive);
      setStatusNotice(
        `Synced reply from ${task.platformId}: +${merged.entitiesCreated} Brain Entities, +${merged.entitiesUpdated} Updated, +${merged.workItemsCreated} Work Items${
          res.nextTask ? ` · Queued Follow-Up Turn ${res.nextTask.currentTurn}/${res.nextTask.maxTurns}` : ''
        }.`
      );
    } catch (err: any) {
      setErrorNotice(err?.message || 'Failed to record extension reply.');
    }
  };

  const handlePairNewPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorNotice(null);
    const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(18)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const pairingDraft: PhoneDaemonPairing = {
      deviceId: `phone-${Date.now().toString(36)}`,
      deviceName: deviceNameInput.trim() || 'Primary Termux Phone',
      deviceSecret: randomHex,
      pairedAt: new Date().toISOString(),
      autoSignRules: {
        enabled: autoSignEnabled,
        maxTier,
        allowedTools: ['vault_http_call', 'workspace_tool', 'github_tool', 'extension_queue_prompt', 'pager_notify_wait'],
        webhookUrl: webhookInput.trim() || undefined,
      },
    };
    try {
      const res = await registerPhoneDaemonPairing(pairingDraft);
      onUpdateArchive({
        ...archive,
        phonePairings: [res.pairing, ...pairings.filter((p) => p.deviceId !== res.pairing.deviceId)],
      });
      setStatusNotice(`Paired phone daemon "${res.pairing.deviceName}" (${res.pairing.deviceId}).`);
    } catch (err: any) {
      setErrorNotice(err?.message || 'Phone pairing failed.');
    }
  };

  const handleDownloadPhoneScript = () => {
    if (!activePairing) return;
    const script = generatePhoneDaemonScript({
      appUrl: window.location.origin,
      deviceId: activePairing.deviceId,
      deviceName: activePairing.deviceName,
      deviceSecret: activePairing.deviceSecret,
      autoSignRules: activePairing.autoSignRules,
    });
    const blob = new Blob([script], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'adam_phone_daemon.py';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusNotice('Downloaded adam_phone_daemon.py for Termux.');
  };

  const handleTriggerTestChallenge = async () => {
    setErrorNotice(null);
    try {
      const ch = await notifyPagerChallenge({
        originAgentId: 'agent-orchestrator',
        originAgentName: 'A.D.A.M. Governor',
        toolName: 'vault_http_call',
        secretKey: archive.vaultSecrets?.[0]?.key || 'DEMO_VAULT_KEY',
        targetDomain: 'api.github.com',
        actionSummary: 'Verify autonomous Vault T2 call & close Phone Daemon loop',
        details: 'Challenge dispatched across In-App Pager + Paired Termux Phone Daemon SSE channel.',
        severity: 'ELEVATED',
        webhookUrl: activePairing?.autoSignRules?.webhookUrl,
      });
      setLiveChallenges((prev) => [ch, ...prev]);
      onUpdateArchive({
        ...archive,
        pagerChallenges: [ch, ...(archive.pagerChallenges || [])].slice(0, 50),
      });
      setStatusNotice(`Dispatched Pager challenge ${ch.challengeId} to SSE subscribers.`);
    } catch (err: any) {
      setErrorNotice(err?.message || 'Failed to dispatch test challenge.');
    }
  };

  const handleManualVerify = async (challengeId: string, decision: 'APPROVE' | 'REJECT') => {
    try {
      const updated = await verifyPagerChallengeManual({ challengeId, decision });
      setLiveChallenges((prev) =>
        prev.map((c) => (c.challengeId === challengeId ? updated : c))
      );
      onUpdateArchive({
        ...archive,
        pagerChallenges: (archive.pagerChallenges || []).map((c) =>
          c.challengeId === challengeId ? updated : c
        ),
      });
    } catch (err: any) {
      setErrorNotice(err?.message || 'Manual verification failed.');
    }
  };

  const pendingPagerCount = liveChallenges.filter((c) => c.status === 'PENDING').length;

  return (
    <div className="space-y-6 text-slate-200 animate-fade-in">
      {/* Top Telemetry Header Ribbon */}
      <div className="p-4 sm:p-5 bg-[#07090E] border border-white/15 rounded-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-cyan-300">
            Active-Tab Web Agent · Gap Dialogue Injector · Signed Phone Pager Loop
          </div>
          <h2 className="font-display text-3xl text-parchment tracking-tight">
            Chromium Extension &amp; Phone Verification Console
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Configure multi-LLM DOM adapters, synthesize missing-operator continuation probes, and pair your mobile Termux verification daemon.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 bg-[#040508] border border-white/15 rounded-sm text-xs font-mono tabular-nums space-x-3">
            <span className={sseConnected ? 'text-emerald-400' : 'text-amber-400'}>
              {sseConnected ? '● Pager Stream Live' : '○ Reconnecting'}
            </span>
            <span className="text-slate-600">/</span>
            <span className="text-gold">{pendingPagerCount} Pending</span>
            <span className="text-slate-600">/</span>
            <span className="text-cyan-300">{extensionTasks.length} Probes</span>
          </div>

          <div className="flex items-center p-1 bg-[#040508] border border-white/15 rounded-sm">
            <button
              type="button"
              onClick={() => setSubTab('extension')}
              className={`px-3 py-1.5 text-xs font-mono rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'extension'
                  ? 'bg-cyan-950/70 text-cyan-300'
                  : 'text-slate-400 hover:text-parchment'
              }`}
            >
              Chromium Web Agent
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pager')}
              className={`px-3 py-1.5 text-xs font-mono rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'pager'
                  ? 'bg-gold/20 text-gold'
                  : 'text-slate-400 hover:text-parchment'
              }`}
            >
              Phone Daemon &amp; Pager ({pendingPagerCount})
            </button>
          </div>
        </div>
      </div>

      {statusNotice && (
        <div className="p-3 bg-emerald-950/35 border border-emerald-500/40 rounded-sm text-xs font-mono text-emerald-300 flex items-center justify-between">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-slate-400 hover:text-parchment cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorNotice && (
        <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-sm text-xs font-mono text-rose-300 flex items-center justify-between">
          <span>{errorNotice}</span>
          <button
            type="button"
            onClick={() => setErrorNotice(null)}
            className="text-slate-400 hover:text-parchment cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: CHROMIUM EXTENSION & GAP DIALOGUE WORKBENCH */}
      {subTab === 'extension' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 4 Cols: Platform Adapter Registry & MV3 Bundle Download */}
          <div className="lg:col-span-4 space-y-4">
            <div className="p-4 bg-[#0B0E14] border border-white/15 rounded-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-parchment flex items-center gap-2">
                  <GlobeIcon className="w-4 h-4 text-cyan-300" />
                  Extension Package &amp; Adapters
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCustomForm(!showCustomForm)}
                  className="text-xs font-mono text-gold hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <PlusIcon className="w-3.5 h-3.5" /> Add Custom Site
                </button>
              </div>

              <button
                type="button"
                onClick={handleDownloadExtensionBundle}
                disabled={bundleBusy}
                className="w-full py-2.5 px-4 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-400/60 text-cyan-300 text-xs font-mono rounded-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <DownloadIcon className="w-4 h-4" />
                {bundleBusy ? 'Packaging MV3 Zip...' : 'Download Chromium Extension (.zip)'}
              </button>

              <div className="text-[11px] font-mono text-slate-400 leading-relaxed">
                Load unpacked in <code>chrome://extensions</code>. Pre-wired to{' '}
                <span className="text-slate-300">{window.location.origin}</span>.
              </div>

              {showCustomForm && (
                <form
                  onSubmit={handleAddCustomAdapter}
                  className="p-3 bg-[#07090E] border border-gold/40 rounded-sm space-y-2.5 text-xs font-mono"
                >
                  <div className="text-gold font-semibold">Custom Programmable Adapter</div>
                  <input
                    required
                    type="text"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="Site Name (e.g. Internal n8n Agent)"
                    className="w-full bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
                  />
                  <input
                    required
                    type="text"
                    value={customHosts}
                    onChange={(e) => setCustomHosts(e.target.value)}
                    placeholder="Host patterns (e.g. my.domain.com)"
                    className="w-full bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
                  />
                  <input
                    type="text"
                    value={customTranscriptSel}
                    onChange={(e) => setCustomTranscriptSel(e.target.value)}
                    placeholder="Transcript CSS selector"
                    className="w-full bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-slate-300"
                  />
                  <input
                    type="text"
                    value={customInputSel}
                    onChange={(e) => setCustomInputSel(e.target.value)}
                    placeholder="Input composer CSS selector"
                    className="w-full bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-slate-300"
                  />
                  <button
                    type="submit"
                    className="w-full py-1.5 bg-gold/20 border border-gold text-gold rounded-sm cursor-pointer"
                  >
                    Save Programmable Adapter
                  </button>
                </form>
              )}

              <div className="divide-y divide-white/10 border border-white/10 rounded-sm bg-[#07090E] max-h-80 overflow-y-auto">
                {adapters.map((adapter) => {
                  const active = selectedAdapter?.id === adapter.id;
                  return (
                    <div
                      key={adapter.id}
                      onClick={() => setSelectedAdapterId(adapter.id)}
                      className={`px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        active ? 'bg-cyan-950/35' : 'hover:bg-white/5'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-parchment truncate">
                          {adapter.label}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 truncate">
                          {adapter.hostPatterns.join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleAdapter(adapter.id);
                        }}
                        className={`text-[11px] font-mono cursor-pointer shrink-0 ${
                          adapter.enabled ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {adapter.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  );
                })}
              </div>

              {selectedAdapter && (
                <div className="p-3 bg-[#07090E] border border-white/10 rounded-sm space-y-2 text-[11px] font-mono">
                  <div className="text-slate-300 font-semibold">
                    DOM Selectors · {selectedAdapter.label}
                  </div>
                  <input
                    type="text"
                    value={selectedAdapter.transcriptSelector}
                    onChange={(e) =>
                      handleUpdateAdapterSelectors(selectedAdapter.id, {
                        transcriptSelector: e.target.value,
                      })
                    }
                    placeholder="Transcript Selector"
                    className="w-full bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1 text-slate-300"
                  />
                  <input
                    type="text"
                    value={selectedAdapter.inputSelector}
                    onChange={(e) =>
                      handleUpdateAdapterSelectors(selectedAdapter.id, {
                        inputSelector: e.target.value,
                      })
                    }
                    placeholder="Input Selector"
                    className="w-full bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1 text-slate-300"
                  />
                  <input
                    type="text"
                    value={selectedAdapter.submitSelector}
                    onChange={(e) =>
                      handleUpdateAdapterSelectors(selectedAdapter.id, {
                        submitSelector: e.target.value,
                      })
                    }
                    placeholder="Submit Selector"
                    className="w-full bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1 text-slate-300"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right 8 Cols: Thread Gap & Compression Probe + Extension Dialogue Queue */}
          <div className="lg:col-span-8 space-y-5">
            <div className="p-5 bg-[#0B0E14] border border-white/15 rounded-sm space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-medium text-gold flex items-center gap-2">
                  <SparklesIcon className="w-4 h-4" />
                  Thread Gap &amp; Compression Probe Engine
                </h3>
                <p className="text-xs font-mono text-slate-400">
                  Analyzes external LLM threads for near-miss products, stalled compression operators, and gating friction—then synthesizes an injection prompt to open a clarifying dialogue.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Target Web Platform</label>
                  <select
                    value={probePlatform}
                    onChange={(e) => setProbePlatform(e.target.value as ExtensionPlatformId)}
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment"
                  >
                    <option value="ai-studio">Google AI Studio</option>
                    <option value="chatgpt">ChatGPT</option>
                    <option value="claude">Claude</option>
                    <option value="gemini-web">Gemini Web</option>
                    <option value="grok">Grok</option>
                    <option value="kimi">Kimi</option>
                    <option value="n8n">n8n</option>
                    <option value="jarvis">Jarvis</option>
                    <option value="manus">Manus</option>
                    <option value="custom">Custom Platform</option>
                  </select>
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] text-slate-400">Thread Title / Context</label>
                  <input
                    type="text"
                    value={probeTitle}
                    onChange={(e) => setProbeTitle(e.target.value)}
                    placeholder="e.g. Clifford Torus Compression Attempt #4"
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment"
                  />
                </div>
              </div>

              <div className="space-y-1 text-xs font-mono">
                <label className="text-[11px] text-slate-400">
                  Internal Agent Goal / Upgrade Intent (Optional)
                </label>
                <input
                  type="text"
                  value={probeGoal}
                  onChange={(e) => setProbeGoal(e.target.value)}
                  placeholder="e.g. Derive working 4D projection compression operator and export pipeline spec"
                  className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment"
                />
              </div>

              <div className="space-y-1 text-xs font-mono">
                <label className="text-[11px] text-slate-400">
                  Captured External Thread Transcript (or Paste Unfinished Conversation)
                </label>
                <textarea
                  value={probeTranscript}
                  onChange={(e) => setProbeTranscript(e.target.value)}
                  placeholder="Paste thread turns from AI Studio, ChatGPT, Claude, Grok, Kimi, n8n, Jarvis, or Manus—or click 'Capture & Diagnose Thread Gap' inside the Chromium extension popup..."
                  className="w-full h-32 bg-[#07090E] border border-white/15 rounded-sm p-3 text-slate-200 outline-none focus:border-cyan-400"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRunGapProbe}
                  disabled={probeBusy || !probeTranscript.trim()}
                  className="px-5 py-2 bg-gold/20 hover:bg-gold/30 border border-gold text-gold text-xs font-mono rounded-sm cursor-pointer disabled:opacity-40 flex items-center gap-2"
                >
                  <RefreshCwIcon className={`w-3.5 h-3.5 ${probeBusy ? 'animate-spin' : ''}`} />
                  {probeBusy ? 'Diagnosing Gap...' : 'Diagnose Unfinished Gap & Synthesize Probe'}
                </button>
              </div>

              {draftProbe && (
                <div className="p-4 bg-[#07090E] border border-cyan-500/40 rounded-sm space-y-3 text-xs font-mono">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] text-cyan-300">What the Thread Circled &amp; Missed</div>
                      <p className="text-slate-200 mt-1 leading-relaxed">{draftProbe.diagnosedGap}</p>
                    </div>
                    <div>
                      <div className="text-[11px] text-amber-300">Blocked Compression Operator / Upgrade</div>
                      <p className="text-slate-200 mt-1 leading-relaxed">{draftProbe.blockedOperator}</p>
                    </div>
                    <div>
                      <div className="text-[11px] text-emerald-300">Near-Miss Products Almost Planned</div>
                      <p className="text-slate-200 mt-1 leading-relaxed">
                        {draftProbe.missedProducts.join(' · ') || 'None isolated'}
                      </p>
                    </div>
                    <div>
                      <div className="text-[11px] text-rose-300">LLM Gating / Confusion Friction</div>
                      <p className="text-slate-200 mt-1 leading-relaxed">{draftProbe.llmGatingNote}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <label className="text-[11px] text-gold">
                      Continuation Dialogue Prompt (Editable Before Queueing to Extension)
                    </label>
                    <textarea
                      value={draftProbe.continuationPrompt}
                      onChange={(e) =>
                        setDraftProbe({ ...draftProbe, continuationPrompt: e.target.value })
                      }
                      className="w-full h-24 bg-[#040508] border border-gold/40 rounded-sm p-2.5 text-parchment outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-3 text-[11px] font-mono">
                        <button
                          type="button"
                          onClick={() => setProbeAutoLoop(!probeAutoLoop)}
                          className={`px-2.5 py-1.5 rounded-sm border cursor-pointer ${
                            probeAutoLoop
                              ? 'bg-cyan-950/60 border-cyan-400/60 text-cyan-300'
                              : 'bg-[#040508] border-white/15 text-slate-400'
                          }`}
                        >
                          {probeAutoLoop ? '● Multi-Turn Auto-Loop' : '○ Single Turn Only'}
                        </button>
                        {probeAutoLoop && (
                          <label className="flex items-center gap-2 text-slate-400">
                            Max Turns:
                            <select
                              value={probeMaxTurns}
                              onChange={(e) => setProbeMaxTurns(Number(e.target.value))}
                              className="bg-[#040508] border border-white/15 rounded-sm px-2 py-1 text-parchment tabular-nums"
                            >
                              {[2, 3, 4, 5].map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleQueueExtensionTask}
                        className="px-4 py-2 bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-400/60 text-emerald-300 rounded-sm cursor-pointer"
                      >
                        Queue for Chromium Extension Injection
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Active Extension Dialogue Queue */}
            <div className="p-5 bg-[#0B0E14] border border-white/15 rounded-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-parchment">
                  Extension Dialogue Queue &amp; Reply Sync
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {extensionTasks.length} queued tasks
                </span>
              </div>

              {extensionTasks.length === 0 ? (
                <p className="text-xs font-mono text-slate-500">
                  Diagnose an external thread or invoke internal agent tool <code>extension_queue_prompt</code> to queue continuation probes here.
                </p>
              ) : (
                <div className="space-y-3 max-h-[380px] overflow-y-auto">
                  {extensionTasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-3.5 bg-[#07090E] border border-white/10 rounded-sm space-y-2 text-xs font-mono"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-parchment font-semibold truncate">
                          {task.threadTitle}
                        </div>
                        <span className="text-[11px] text-cyan-300 shrink-0 tabular-nums">
                          {task.platformId} · Turn {task.currentTurn || 1}/{task.maxTurns || 3} · {task.status}
                        </span>
                      </div>
                      {task.diagnosedGap && (
                        <div className="text-[11px] text-slate-400">
                          Gap: {task.diagnosedGap}
                        </div>
                      )}
                      <div className="p-2.5 bg-[#040508] border border-white/10 rounded-sm text-gold/90 whitespace-pre-wrap">
                        {task.continuationPrompt}
                      </div>

                      {task.ingestedSummary && (
                        <div className="text-[11px] text-emerald-400 tabular-nums">
                          ● Auto-Ingested: +{task.ingestedSummary.entitiesCreated} Entities · +{task.ingestedSummary.entitiesUpdated} Updated · +{task.ingestedSummary.workItemsCreated} Work Queue Items
                        </div>
                      )}

                      {task.replyTranscript ? (
                        <div className="p-2.5 bg-emerald-950/25 border border-emerald-500/30 rounded-sm text-emerald-200 whitespace-pre-wrap">
                          Reply: {task.replyTranscript}
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input
                            type="text"
                            value={replyInputByTask[task.id] || ''}
                            onChange={(e) =>
                              setReplyInputByTask((prev) => ({
                                ...prev,
                                [task.id]: e.target.value,
                              }))
                            }
                            placeholder="Paste or wait for extension-captured reply from thread..."
                            className="flex-1 bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-slate-200"
                          />
                          <button
                            type="button"
                            onClick={() => handleRecordAndSyncReply(task)}
                            className="px-3 py-1.5 bg-emerald-950/60 border border-emerald-400/60 text-emerald-300 rounded-sm cursor-pointer whitespace-nowrap"
                          >
                            Sync Reply to Brain
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PHONE DAEMON & DUAL-CHANNEL PAGER LOOP */}
      {subTab === 'pager' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 5 Cols: Phone Device Pairing & Termux Daemon Script */}
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={handlePairNewPhone}
              className="p-5 bg-[#0B0E14] border border-white/15 rounded-sm space-y-4 text-xs font-mono"
            >
              <div className="space-y-1">
                <h3 className="text-base font-medium font-sans text-gold">
                  Pair Phone Verification Daemon
                </h3>
                <p className="text-slate-400 leading-relaxed">
                  Issues a unique <code>HMAC-SHA256</code> device secret so your phone Termux daemon can autonomously sign challenge nonces and close agent loops without human intervention.
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Phone Device Name</label>
                <input
                  type="text"
                  value={deviceNameInput}
                  onChange={(e) => setDeviceNameInput(e.target.value)}
                  className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Max Auto-Sign Tier</label>
                  <select
                    value={maxTier}
                    onChange={(e) => setMaxTier(e.target.value as 'T1' | 'T2')}
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-cyan-300"
                  >
                    <option value="T1">T1 · Normal Only</option>
                    <option value="T2">T2 · Elevated Research Loops</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Autonomous Phone Loop</label>
                  <button
                    type="button"
                    onClick={() => setAutoSignEnabled(!autoSignEnabled)}
                    className={`w-full py-2 px-3 border rounded-sm cursor-pointer ${
                      autoSignEnabled
                        ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300'
                        : 'bg-[#07090E] border-white/15 text-slate-400'
                    }`}
                  >
                    {autoSignEnabled ? 'Auto-Sign Active (T1–T2)' : 'Manual Phone Hold'}
                  </button>
                </div>
              </div>
              <div className="text-[11px] text-rose-300/90 leading-relaxed">
                T3 Red-Line Policy: Money/Spend, Destructive DELETE, and Core Architecture requests are strictly Human-Locked and refused by the Phone Daemon.
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Optional Pager Relay Webhook (HTTPS)</label>
                <input
                  type="text"
                  value={webhookInput}
                  onChange={(e) => setWebhookInput(e.target.value)}
                  placeholder="https://ntfy.sh/your-topic or custom HTTPS push URL"
                  className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-gold/20 hover:bg-gold/30 border border-gold text-gold rounded-sm cursor-pointer"
              >
                Pair Device &amp; Generate HMAC Secret
              </button>
            </form>

            {activePairing && (
              <div className="p-5 bg-[#0B0E14] border border-emerald-500/40 rounded-sm space-y-3 text-xs font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-emerald-300 font-semibold flex items-center gap-2">
                    <TerminalIcon className="w-4 h-4" /> Paired: {activePairing.deviceName}
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {activePairing.deviceId}
                  </span>
                </div>
                <div className="p-2.5 bg-[#07090E] border border-white/10 rounded-sm text-[11px] text-slate-300">
                  Fingerprint: {activePairing.deviceSecret.slice(0, 10)}••••{activePairing.deviceSecret.slice(-6)} · Policy: {activePairing.autoSignRules.maxTier}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPhoneScript}
                    className="flex-1 py-2 px-3 bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-400/60 text-emerald-300 rounded-sm cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <DownloadIcon className="w-3.5 h-3.5" />
                    Download adam_phone_daemon.py
                  </button>
                  <button
                    type="button"
                    onClick={handleTriggerTestChallenge}
                    className="py-2 px-3 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/50 text-cyan-300 rounded-sm cursor-pointer whitespace-nowrap"
                  >
                    Test Pager Loop
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right 7 Cols: Dual-Channel Live Pager Feed */}
          <div className="lg:col-span-7 p-5 bg-[#0B0E14] border border-white/15 rounded-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <h3 className="text-base font-medium text-parchment">
                  Live Pager Challenge &amp; Cryptographic Proof Feed
                </h3>
                <p className="text-xs font-mono text-slate-400">
                  Broadcasts simultaneously to this channel and connected Termux Phone Daemons.
                </p>
              </div>
              {!activePairing && (
                <button
                  type="button"
                  onClick={handleTriggerTestChallenge}
                  className="px-3 py-1.5 text-xs font-mono bg-cyan-950/60 border border-cyan-500/50 text-cyan-300 rounded-sm cursor-pointer"
                >
                  Dispatch Challenge
                </button>
              )}
            </div>

            {liveChallenges.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-white/15 rounded-sm bg-[#07090E] text-xs font-mono text-slate-400">
                No Pager challenges dispatched yet. Pair your phone daemon and click Test Pager Loop, or run an agent invoking T2 Vault access.
              </div>
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto">
                {liveChallenges.map((ch) => {
                  const isT3Lock = Boolean(ch.requiresHumanLock) || ch.severity === 'CRITICAL';
                  return (
                    <div
                      key={ch.challengeId}
                      className={`p-4 rounded-sm space-y-2 text-xs font-mono border ${
                        isT3Lock && ch.status === 'PENDING'
                          ? 'bg-rose-950/20 border-rose-500/50'
                          : 'bg-[#07090E] border-white/10'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={
                              ch.status === 'PHONE_SIGNED'
                                ? 'text-emerald-400 font-semibold'
                                : ch.status === 'USER_APPROVED'
                                ? 'text-cyan-300 font-semibold'
                                : ch.status === 'REJECTED'
                                ? 'text-rose-400 font-semibold'
                                : isT3Lock
                                ? 'text-rose-400 font-semibold'
                                : 'text-amber-400 font-semibold'
                            }
                          >
                            {ch.status === 'PHONE_SIGNED'
                              ? '● Phone-Origin Verified (HMAC)'
                              : ch.status === 'USER_APPROVED'
                              ? '● User Approved'
                              : ch.status === 'REJECTED'
                              ? '✖ Rejected'
                              : isT3Lock
                              ? `▲ T3 Human Lock (${ch.riskCategory || 'CRITICAL'})`
                              : '▲ Awaiting Phone / User Verification'}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-400">{ch.originAgentName}</span>
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {ch.challengeId}
                        </span>
                      </div>

                      <div className="text-parchment font-sans text-sm">{ch.actionSummary}</div>
                      <div className="text-[11px] text-slate-400">
                        Tool: {ch.toolName} · Severity: {ch.severity}
                        {ch.riskCategory ? ` · Gate: ${ch.riskCategory}` : ''}
                        {ch.targetDomain ? ` · Host: ${ch.targetDomain}` : ''}
                      </div>
                      {ch.details && (
                        <p className="text-[11px] text-slate-300 leading-relaxed">{ch.details}</p>
                      )}

                      {ch.daemonTelemetryNote && (
                        <div className="p-2 bg-rose-950/35 border border-rose-500/40 rounded-sm text-[11px] text-rose-200">
                          {ch.daemonTelemetryNote}
                        </div>
                      )}

                      {ch.signatureHex && (
                        <div className="p-2 bg-[#040508] border border-emerald-500/30 rounded-sm text-[11px] text-emerald-300 tabular-nums truncate">
                          Device {ch.deviceId} · HMAC-SHA256: {ch.signatureHex}
                        </div>
                      )}

                      {ch.status === 'PENDING' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                          {isT3Lock ? (
                            <span className="text-[11px] text-rose-300">
                              Manual Human Sign-Off Required — Phone Daemon Refused Auto-Sign
                            </span>
                          ) : (
                            <span />
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleManualVerify(ch.challengeId, 'REJECT')}
                              className="px-3 py-1 bg-rose-950/50 border border-rose-500/40 text-rose-300 rounded-sm cursor-pointer"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => handleManualVerify(ch.challengeId, 'APPROVE')}
                              className="px-3 py-1 bg-emerald-950/60 border border-emerald-400/60 text-emerald-300 rounded-sm cursor-pointer flex items-center gap-1"
                            >
                              <CheckIcon className="w-3.5 h-3.5" /> Approve Manually
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
