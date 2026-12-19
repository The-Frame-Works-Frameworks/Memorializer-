import React, { useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileJson,
  Filter,
  Layers,
  Loader2,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import JSZip from 'jszip';
import type {
  Archive,
  CrossAppAgentDispatchRecord,
  CrossAppSurface,
  ExportProviderId,
  UnifiedConversationRecord,
  UnifiedTurnRole,
} from '../types';
import {
  buildSampleExportPayloads,
  formatUnifiedRecordAsTranscript,
  ingestNormalizedExportsIntoArchive,
  normalizeRawExport,
  searchNormalizedConversations,
} from '../services/exportNormalizationService';
import {
  CROSS_APP_TARGET_PRESETS,
  dispatchAgentTaskToAndroidAndApps,
} from '../services/androidAgentBridgeService';

interface NormalizedExportsAndAndroidHubProps {
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
  onOpenTermux?: () => void;
}

const PROVIDER_BADGE: Record<ExportProviderId, { label: string; cls: string }> = {
  chatgpt: {
    label: 'ChatGPT',
    cls: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200',
  },
  gemini: {
    label: 'Gemini',
    cls: 'bg-sky-500/15 border-sky-400/40 text-sky-200',
  },
  'ai-studio': {
    label: 'AI Studio',
    cls: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
  },
  claude: {
    label: 'Claude',
    cls: 'bg-purple-500/15 border-purple-400/40 text-purple-200',
  },
  unknown: {
    label: 'Generic',
    cls: 'bg-slate-500/15 border-slate-400/40 text-slate-300',
  },
};

export const NormalizedExportsAndAndroidHub: React.FC<
  NormalizedExportsAndAndroidHubProps
> = ({ archive, onUpdateArchive, onOpenTermux }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const records = archive.normalizedConversations || [];
  const dispatches = archive.crossAppAgentDispatches || [];
  const agents = archive.agents || [];

  // Ingestion & Normalization Form State
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [rawFileName, setRawFileName] = useState('manual_export.json');
  const [syncToSourceDocs, setSyncToSourceDocs] = useState(true);
  const [ingestBusy, setIngestBusy] = useState(false);
  const [ingestNotice, setIngestNotice] = useState<string | null>(null);

  // Unified Search & Schema Inspector State
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<ExportProviderId | 'all'>('all');
  const [roleFilter, setRoleFilter] = useState<UnifiedTurnRole | 'all'>('all');
  const [selectedRecordId, setSelectedRecordId] = useState<string>(records[0]?.id || '');
  const [inspectorTab, setInspectorTab] = useState<'turns' | 'unified_json' | 'transcript'>('turns');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Android & Cross-App Agent Dispatch State
  const [selectedAgentId, setSelectedAgentId] = useState<string>(agents[0]?.id || 'agent-adam');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    CROSS_APP_TARGET_PRESETS[0].id
  );
  const [customTargetApp, setCustomTargetApp] = useState(CROSS_APP_TARGET_PRESETS[0].label);
  const [customPackageOrHost, setCustomPackageOrHost] = useState(
    CROSS_APP_TARGET_PRESETS[0].packageNameOrHost
  );
  const [customSurface, setCustomSurface] = useState<CrossAppSurface>(
    CROSS_APP_TARGET_PRESETS[0].surface
  );
  const [customUriTemplate, setCustomUriTemplate] = useState(
    CROSS_APP_TARGET_PRESETS[0].defaultUriTemplate
  );
  const [dispatchPrompt, setDispatchPrompt] = useState('');
  const [attachSelectedRecord, setAttachSelectedRecord] = useState(true);
  const [autoOpenIntent, setAutoOpenIntent] = useState(true);
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<string | null>(null);

  const searchHits = useMemo(
    () =>
      searchNormalizedConversations(records, searchQuery, {
        provider: providerFilter,
        role: roleFilter,
      }),
    [records, searchQuery, providerFilter, roleFilter]
  );

  const selectedRecord: UnifiedConversationRecord | null =
    records.find((r) => r.id === selectedRecordId) ||
    searchHits[0]?.record ||
    null;

  const providerCounts = useMemo(() => {
    const counts: Record<ExportProviderId, number> = {
      chatgpt: 0,
      gemini: 0,
      'ai-studio': 0,
      claude: 0,
      unknown: 0,
    };
    for (const r of records) counts[r.provider] = (counts[r.provider] || 0) + 1;
    return counts;
  }, [records]);

  const handleNormalizeText = (
    name: string,
    content: string,
    showSuccessPrefix = 'Normalized'
  ) => {
    const res = normalizeRawExport(name, content);
    if (res.records.length === 0) {
      setIngestNotice(res.warnings[0] || 'No matching ChatGPT, Gemini, or AI Studio conversations detected.');
      return;
    }
    const merged = ingestNormalizedExportsIntoArchive(archive, res.records, {
      alsoSyncSourceDocuments: syncToSourceDocs,
    });
    onUpdateArchive(merged.archive);
    setSelectedRecordId(res.records[0].id);
    setIngestNotice(
      `${showSuccessPrefix} ${res.records.length} thread(s) (${res.stats.totalTurns} turns, ${res.stats.totalWords.toLocaleString()} words) · Formats: ${res.stats.detectedFormats.join(', ')}. Added ${merged.addedCount}, updated ${merged.updatedCount}.`
    );
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIngestBusy(true);
    setIngestNotice(null);
    try {
      const collected: UnifiedConversationRecord[] = [];
      const formats = new Set<string>();
      const warnings: string[] = [];

      for (const file of Array.from(files)) {
        if (file.name.toLowerCase().endsWith('.zip')) {
          const buf = await file.arrayBuffer();
          const zip = await JSZip.loadAsync(buf);
          for (const entryName of Object.keys(zip.files)) {
            const entry = zip.files[entryName];
            if (entry.dir || !/\.(json|txt|md)$/i.test(entryName)) continue;
            const txt = await entry.async('string');
            const norm = normalizeRawExport(entryName.split('/').pop() || entryName, txt);
            collected.push(...norm.records);
            norm.stats.detectedFormats.forEach((f) => formats.add(f));
            warnings.push(...norm.warnings);
          }
        } else {
          const txt = await file.text();
          const norm = normalizeRawExport(file.name, txt);
          collected.push(...norm.records);
          norm.stats.detectedFormats.forEach((f) => formats.add(f));
          warnings.push(...norm.warnings);
        }
      }

      if (collected.length === 0) {
        setIngestNotice(warnings[0] || 'No ChatGPT, Gemini, or AI Studio exports found inside uploaded files.');
        return;
      }

      const merged = ingestNormalizedExportsIntoArchive(archive, collected, {
        alsoSyncSourceDocuments: syncToSourceDocs,
      });
      onUpdateArchive(merged.archive);
      setSelectedRecordId(collected[0].id);
      setIngestNotice(
        `Ingested ${collected.length} normalized conversation(s) across ${Array.from(formats).join(', ')} (${merged.addedCount} new, ${merged.updatedCount} updated).`
      );
    } catch (err: any) {
      setIngestNotice(err?.message || 'Failed to parse uploaded export file(s).');
    } finally {
      setIngestBusy(false);
    }
  };

  const handleLoadSample = (provider: ExportProviderId) => {
    const sample = buildSampleExportPayloads().find((s) => s.provider === provider);
    if (!sample) return;
    setRawFileName(sample.fileName);
    setRawJsonInput(sample.jsonString);
    handleNormalizeText(sample.fileName, sample.jsonString, `Loaded & normalized ${sample.label}:`);
  };

  const handleDeleteRecord = (id: string) => {
    const next = records.filter((r) => r.id !== id);
    onUpdateArchive({
      ...archive,
      normalizedConversations: next,
    });
    if (selectedRecordId === id) {
      setSelectedRecordId(next[0]?.id || '');
    }
  };

  const handleExportUnifiedJson = () => {
    const subset = searchHits.map((h) => h.record);
    const blob = new Blob([JSON.stringify(subset, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unified-ai-exports-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = CROSS_APP_TARGET_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setCustomTargetApp(preset.label);
    setCustomPackageOrHost(preset.packageNameOrHost);
    setCustomSurface(preset.surface);
    setCustomUriTemplate(preset.defaultUriTemplate);
  };

  const handleDispatchToAndroidAndApps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchPrompt.trim() || dispatchBusy) return;
    setDispatchBusy(true);
    setDispatchNotice(null);
    try {
      const pickedAgent =
        agents.find((a) => a.id === selectedAgentId) || {
          id: 'agent-adam',
          name: 'A.D.A.M. Cross-App Coordinator',
          role: 'Builder' as const,
        };
      const res = await dispatchAgentTaskToAndroidAndApps({
        archive,
        agent: pickedAgent,
        targetApp: customTargetApp,
        surface: customSurface,
        packageNameOrHost: customPackageOrHost,
        instructionPrompt: dispatchPrompt,
        targetUriOrUrl: customUriTemplate,
        normalizedContextRecords:
          attachSelectedRecord && selectedRecord ? [selectedRecord] : [],
        autoOpenUri: autoOpenIntent,
      });
      onUpdateArchive(res.archive);
      setDispatchNotice(res.serverNotice);
      setDispatchPrompt('');
    } catch (err: any) {
      setDispatchNotice(err?.message || 'Cross-app dispatch failed.');
    } finally {
      setDispatchBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-parchment">
      {/* HEADER & STATS */}
      <div className="p-4 rounded-lg border border-gold/30 bg-gradient-to-r from-[#0E131E] via-[#121828] to-[#0A0E17] flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-gold">
            <FileJson className="w-4 h-4" />
            <span>Unified AI Export Normalizer &amp; Android Cross-App Agent Bridge</span>
          </div>
          <h2 className="text-lg sm:text-xl font-display font-semibold text-parchment">
            ChatGPT · Gemini · AI Studio → Single Unified Searchable Schema
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Ingests ChatGPT DAG <code className="text-emerald-300">mapping</code>, AI Studio{' '}
            <code className="text-amber-300">chunkedPrompt.chunks</code>, and Gemini{' '}
            <code className="text-sky-300">contents[] / Takeout</code> into one uniform schema, and lets your agents dispatch work directly into Android &amp; external apps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="px-2.5 py-1 rounded border border-emerald-400/35 bg-emerald-500/10 text-emerald-200">
            ChatGPT: {providerCounts.chatgpt}
          </span>
          <span className="px-2.5 py-1 rounded border border-sky-400/35 bg-sky-500/10 text-sky-200">
            Gemini: {providerCounts.gemini}
          </span>
          <span className="px-2.5 py-1 rounded border border-amber-400/35 bg-amber-500/10 text-amber-200">
            AI Studio: {providerCounts['ai-studio']}
          </span>
          <button
            type="button"
            disabled={records.length === 0}
            onClick={handleExportUnifiedJson}
            className="px-3 py-1.5 rounded bg-gold/15 hover:bg-gold/25 border border-gold/50 text-gold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Unified JSON
          </button>
        </div>
      </div>

      {/* PIPELINE INGESTION & ANDROID AGENT DISPATCH GRID */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* LEFT: RAW JSON NORMALIZATION INGEST */}
        <div className="xl:col-span-6 p-4 rounded-lg bg-charcoal/90 border border-white/15 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Upload className="w-4 h-4" />
              1. Normalize Raw Exports (JSON / ZIP)
            </h3>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => handleLoadSample('chatgpt')}
                className="px-2 py-1 rounded text-[10px] font-mono bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 cursor-pointer"
              >
                + Sample ChatGPT
              </button>
              <button
                type="button"
                onClick={() => handleLoadSample('ai-studio')}
                className="px-2 py-1 rounded text-[10px] font-mono bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/35 text-amber-200 cursor-pointer"
              >
                + Sample AI Studio
              </button>
              <button
                type="button"
                onClick={() => handleLoadSample('gemini')}
                className="px-2 py-1 rounded text-[10px] font-mono bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/35 text-sky-200 cursor-pointer"
              >
                + Sample Gemini
              </button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".json,.zip,.txt"
            onChange={(e) => handleFilesSelected(e.target.files)}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={ingestBusy}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-mono inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {ingestBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              Upload conversations.json / Takeout ZIP
            </button>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={syncToSourceDocs}
                onChange={(e) => setSyncToSourceDocs(e.target.checked)}
                className="accent-amber-400"
              />
              Also sync into Source Documents &amp; Living Tree
            </label>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              value={rawFileName}
              onChange={(e) => setRawFileName(e.target.value)}
              placeholder="Source filename (e.g. conversations.json or prompt.json)"
              className="w-full bg-void border border-white/15 rounded px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:border-amber-400/60 focus:outline-none"
            />
            <textarea
              rows={4}
              value={rawJsonInput}
              onChange={(e) => setRawJsonInput(e.target.value)}
              placeholder='Paste raw ChatGPT (`{"mapping": ...}`), Gemini (`{"contents": ...}`), or AI Studio (`{"chunkedPrompt": ...}`) JSON here...'
              className="w-full bg-void border border-white/15 rounded px-2.5 py-2 text-xs font-mono text-slate-200 focus:border-amber-400/60 focus:outline-none"
            />
            <button
              type="button"
              disabled={!rawJsonInput.trim()}
              onClick={() => handleNormalizeText(rawFileName, rawJsonInput)}
              className="px-4 py-2 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-xs font-mono inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Parse &amp; Normalize JSON into Unified Schema
            </button>
          </div>

          {ingestNotice && (
            <div className="p-2.5 rounded bg-void/80 border border-emerald-400/35 text-xs font-mono text-emerald-200 flex items-center justify-between gap-2">
              <span>{ingestNotice}</span>
              <button
                type="button"
                onClick={() => setIngestNotice(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* RIGHT: ANDROID & CROSS-APP AGENT DISPATCH FUNCTION */}
        <form
          onSubmit={handleDispatchToAndroidAndApps}
          className="xl:col-span-6 p-4 rounded-lg bg-charcoal/90 border border-cyan-400/30 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-mono uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4" />
              2. Android &amp; Cross-App Agent Dispatch Function
            </h3>
            {onOpenTermux && (
              <button
                type="button"
                onClick={onOpenTermux}
                className="text-[11px] font-mono text-cyan-200 hover:underline cursor-pointer"
              >
                Open Termux Bridge →
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-mono text-slate-400 mb-1">
                Executing Agent
              </label>
              <select
                value={selectedAgentId}
                onChange={(e) => setSelectedAgentId(e.target.value)}
                className="w-full bg-void border border-white/15 rounded px-2.5 py-2 text-xs text-parchment focus:border-cyan-400/60 focus:outline-none"
              >
                {agents.length === 0 ? (
                  <option value="agent-adam">A.D.A.M. Cross-App Coordinator</option>
                ) : (
                  agents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} ({ag.role})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono text-slate-400 mb-1">
                Target Android / External App
              </label>
              <select
                value={selectedPresetId}
                onChange={(e) => handleSelectPreset(e.target.value)}
                className="w-full bg-void border border-white/15 rounded px-2.5 py-2 text-xs text-parchment focus:border-cyan-400/60 focus:outline-none"
              >
                {CROSS_APP_TARGET_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
            <input
              type="text"
              value={customPackageOrHost}
              onChange={(e) => setCustomPackageOrHost(e.target.value)}
              placeholder="Android package (e.g. com.whatsapp) or host"
              className="bg-void border border-white/15 rounded px-2.5 py-1.5 text-cyan-200 focus:border-cyan-400/60 focus:outline-none"
            />
            <select
              value={customSurface}
              onChange={(e) => setCustomSurface(e.target.value as CrossAppSurface)}
              className="bg-void border border-white/15 rounded px-2.5 py-1.5 text-slate-200 focus:border-cyan-400/60 focus:outline-none"
            >
              <option value="android_virtual_display">Android VirtualDisplay #1 (Off-screen)</option>
              <option value="android_intent">Android Intent URI Deep Link</option>
              <option value="android_termux">Termux:API OS Command</option>
              <option value="android_apk_bridge">Self-Contained Android APK Bridge</option>
              <option value="external_app_deeplink">External App Deep Link</option>
              <option value="browser_extension_tab">Chromium Extension Background Tab</option>
            </select>
          </div>

          <textarea
            rows={3}
            value={dispatchPrompt}
            onChange={(e) => setDispatchPrompt(e.target.value)}
            placeholder="Command or workflow for the agent to run inside the target Android/other app..."
            className="w-full bg-void border border-white/15 rounded px-2.5 py-2 text-xs text-slate-200 focus:border-cyan-400/60 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={attachSelectedRecord && Boolean(selectedRecord)}
                  disabled={!selectedRecord}
                  onChange={(e) => setAttachSelectedRecord(e.target.checked)}
                  className="accent-cyan-400"
                />
                Attach Selected Thread ({selectedRecord ? selectedRecord.title.slice(0, 22) : 'None'})
              </label>

              <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoOpenIntent}
                  onChange={(e) => setAutoOpenIntent(e.target.checked)}
                  className="accent-cyan-400"
                />
                Launch Intent URI if supported
              </label>
            </div>

            <button
              type="submit"
              disabled={dispatchBusy || !dispatchPrompt.trim()}
              className="px-4 py-2 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 text-xs font-mono inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              {dispatchBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Dispatch Agent to App
            </button>
          </div>

          {dispatchNotice && (
            <div className="p-2 rounded bg-void/85 border border-cyan-400/35 text-[11px] font-mono text-cyan-200">
              {dispatchNotice}
            </div>
          )}

          {dispatches.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-1.5 max-h-28 overflow-y-auto pr-1">
              {dispatches.slice(0, 4).map((d: CrossAppAgentDispatchRecord) => (
                <div
                  key={d.id}
                  className="px-2.5 py-1.5 rounded bg-void/70 border border-white/10 text-[11px] font-mono flex items-center justify-between gap-2"
                >
                  <div className="truncate">
                    <span className="text-cyan-300">{d.agentName}</span> →{' '}
                    <span className="text-parchment">{d.targetApp}</span>{' '}
                    <span className="text-slate-400">({d.surface})</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-[10px] shrink-0">
                    {d.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* UNIFIED SEARCH, MANAGEMENT & SCHEMA INSPECTOR */}
      <div className="p-4 rounded-lg bg-charcoal/90 border border-white/15 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-parchment">
            <Search className="w-4 h-4 text-gold" />
            <span>3. Unified Conversation Search &amp; Schema Management ({searchHits.length}/{records.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {(['all', 'chatgpt', 'gemini', 'ai-studio', 'claude'] as const).map((prov) => (
              <button
                key={prov}
                type="button"
                onClick={() => setProviderFilter(prov)}
                className={`px-2.5 py-1 rounded border cursor-pointer transition-colors ${
                  providerFilter === prov
                    ? 'bg-gold/20 border-gold text-gold'
                    : 'bg-void border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {prov === 'all' ? 'All Providers' : PROVIDER_BADGE[prov].label}
              </button>
            ))}

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as UnifiedTurnRole | 'all')}
              className="bg-void border border-white/15 rounded px-2 py-1 text-[11px] text-slate-300 focus:outline-none"
            >
              <option value="all">All Roles</option>
              <option value="user">User Only</option>
              <option value="assistant">Assistant Only</option>
              <option value="thought">Thought Trace Only</option>
              <option value="tool">Tool Calls Only</option>
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search normalized ChatGPT, Gemini & AI Studio conversations by keyword, model, tag, or code..."
            className="w-full bg-void border border-white/15 focus:border-gold/60 rounded py-2 pl-9 pr-8 text-xs font-mono text-parchment focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {records.length === 0 ? (
          <div className="p-8 text-center rounded bg-void/70 border border-white/10 space-y-2">
            <div className="text-xs font-mono text-slate-300">
              No normalized export threads stored yet.
            </div>
            <div className="text-[11px] text-slate-400">
              Upload a ChatGPT <code className="text-emerald-300">conversations.json</code>, Gemini Takeout/API export, or AI Studio JSON above — or click a sample loader to verify all 3 schemas live.
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT LIST OF MATCHING THREADS */}
            <div className="lg:col-span-5 space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {searchHits.map((hit) => {
                const rec = hit.record;
                const badge = PROVIDER_BADGE[rec.provider];
                const isSelected = selectedRecord?.id === rec.id;
                return (
                  <div
                    key={rec.id}
                    onClick={() => setSelectedRecordId(rec.id)}
                    className={`p-3 rounded border cursor-pointer transition-colors space-y-1.5 ${
                      isSelected
                        ? 'bg-gold/10 border-gold/60'
                        : 'bg-void/75 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="text-slate-400">{rec.formatSignature}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteRecord(rec.id);
                        }}
                        title="Remove normalized conversation"
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-xs font-semibold text-parchment line-clamp-1">
                      {rec.title}
                    </div>

                    <div className="text-[10px] font-mono text-slate-400 flex flex-wrap gap-2">
                      <span>{rec.turnCount} turns</span>
                      <span>·</span>
                      <span>{rec.totalWords} words</span>
                      {rec.modelName && (
                        <>
                          <span>·</span>
                          <span className="text-cyan-300">{rec.modelName}</span>
                        </>
                      )}
                    </div>

                    {hit.excerpts[0] && (
                      <div className="text-[11px] font-mono text-slate-300 bg-charcoal/80 px-2 py-1 rounded line-clamp-2">
                        <span className="text-amber-300 uppercase mr-1">
                          {hit.excerpts[0].role}:
                        </span>
                        {hit.excerpts[0].snippet}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* RIGHT UNIFIED RECORD INSPECTOR */}
            <div className="lg:col-span-7 p-4 rounded bg-void/85 border border-white/15 space-y-3">
              {selectedRecord ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-2.5">
                    <div>
                      <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
                        <span className={`px-1.5 py-0.5 rounded border ${PROVIDER_BADGE[selectedRecord.provider].cls}`}>
                          {PROVIDER_BADGE[selectedRecord.provider].label}
                        </span>
                        <span>{selectedRecord.sourceFileName}</span>
                        <span>·</span>
                        <span>{selectedRecord.updatedAtIso.slice(0, 10)}</span>
                      </div>
                      <h4 className="text-sm font-semibold text-parchment mt-1">
                        {selectedRecord.title}
                      </h4>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] font-mono">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            'copy-json',
                            JSON.stringify(selectedRecord, null, 2)
                          )
                        }
                        className="px-2.5 py-1 rounded bg-charcoal border border-white/15 text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === 'copy-json' ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        Copy JSON
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] font-mono">
                    {(
                      [
                        { id: 'turns', label: `Unified Turns (${selectedRecord.turns.length})` },
                        { id: 'unified_json', label: 'Unified Schema JSON' },
                        { id: 'transcript', label: 'Clean Markdown' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setInspectorTab(t.id)}
                        className={`px-2.5 py-1 rounded border cursor-pointer ${
                          inspectorTab === t.id
                            ? 'bg-gold/15 border-gold text-gold'
                            : 'bg-charcoal border-white/10 text-slate-400'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {inspectorTab === 'turns' && (
                    <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                      {selectedRecord.systemInstruction && (
                        <div className="p-2.5 rounded bg-slate-900/70 border border-slate-700 text-[11px] font-mono text-slate-300">
                          <span className="text-amber-300 uppercase">System Instruction: </span>
                          {selectedRecord.systemInstruction}
                        </div>
                      )}
                      {selectedRecord.turns.map((turn) => (
                        <div
                          key={turn.id}
                          className="p-2.5 rounded bg-charcoal/80 border border-white/10 space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                            <span
                              className={
                                turn.role === 'user'
                                  ? 'text-sky-300 font-semibold uppercase'
                                  : turn.role === 'thought'
                                  ? 'text-purple-300 font-semibold uppercase'
                                  : turn.role === 'tool'
                                  ? 'text-amber-300 font-semibold uppercase'
                                  : 'text-emerald-300 font-semibold uppercase'
                              }
                            >
                              #{turn.turnIndex + 1} · {turn.role}
                            </span>
                            <span>
                              {turn.wordCount} words · ~{turn.tokenEstimate} tokens
                            </span>
                          </div>
                          <div className="text-slate-200 whitespace-pre-wrap leading-relaxed font-sans">
                            {turn.content}
                          </div>
                          {turn.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {turn.attachments.map((att, idx) => (
                                <span
                                  key={idx}
                                  className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-400/30 text-[10px] font-mono text-amber-200 inline-flex items-center gap-1"
                                >
                                  <Code2 className="w-3 h-3" />
                                  {att.label}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectorTab === 'unified_json' && (
                    <pre className="p-3 rounded bg-[#05070B] border border-white/10 text-[11px] font-mono text-emerald-200 max-h-[340px] overflow-auto">
                      {JSON.stringify(selectedRecord, null, 2)}
                    </pre>
                  )}

                  {inspectorTab === 'transcript' && (
                    <pre className="p-3 rounded bg-[#05070B] border border-white/10 text-[11px] font-mono text-slate-200 max-h-[340px] overflow-auto whitespace-pre-wrap">
                      {formatUnifiedRecordAsTranscript(selectedRecord)}
                    </pre>
                  )}
                </>
              ) : (
                <div className="text-xs font-mono text-slate-400 p-6 text-center">
                  Select any normalized thread on the left to inspect turns and unified JSON fields.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
