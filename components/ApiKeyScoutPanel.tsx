import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  Archive,
  FreeApiCatalogEntry,
  VaultSecret,
} from '../types';
import {
  detectSkillApiGaps,
  discoverFreeApis,
  isSafeExternalHttpUrl,
  parseAndSealBatchEnvKeys,
  probeApiEndpoint,
  wireSealedKeyApiIntoArchive,
  wireZeroKeyApiIntoArchive,
} from '../services/apiScoutService';
import {
  VAULT_TIER_META,
  sealVaultSecretClient,
} from '../services/agentWebCapabilitiesService';
import { useInfiniteScrollList } from '../hooks/useInfiniteScrollList';
import {
  Activity,
  CheckCircle2,
  Compass,
  ExternalLink,
  KeyRound,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  Wrench,
  Zap,
} from 'lucide-react';

interface ApiKeyScoutPanelProps {
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
  onOpenVault?: () => void;
}

export const ApiKeyScoutPanel: React.FC<ApiKeyScoutPanelProps> = ({
  archive,
  onUpdateArchive,
  onOpenVault,
}) => {
  const [query, setQuery] = useState('');
  const [zeroKeyOnly, setZeroKeyOnly] = useState(false);
  const [includeFreeTierKey, setIncludeFreeTierKey] = useState(true);
  const [useWebGrounding, setUseWebGrounding] = useState(true);

  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isAutoGrabbing, setIsAutoGrabbing] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [citations, setCitations] = useState<{ title: string; uri: string }[]>([]);

  // Per-entry probing, sealing, previews, and agent routing
  const [probingId, setProbingId] = useState<string | null>(null);
  const [sealingId, setSealingId] = useState<string | null>(null);
  const [openPreviewId, setOpenPreviewId] = useState<string | null>(null);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [selectedAgentOverrides, setSelectedAgentOverrides] = useState<
    Record<string, string[]>
  >({});

  // Batch .env / Clipboard Importer
  const [showBatchImport, setShowBatchImport] = useState(false);
  const [batchRawText, setBatchRawText] = useState('');
  const [isBatchSealing, setIsBatchSealing] = useState(false);

  // Managed handle ping feedback
  const [pingingSecretId, setPingingSecretId] = useState<string | null>(null);
  const [secretPingStatus, setSecretPingStatus] = useState<
    Record<string, { ok: boolean; label: string }>
  >({});

  const discoveredApis = archive.discoveredApis || [];
  const vaultSecrets = archive.vaultSecrets || [];
  const agents = archive.agents || [];

  const detectedGaps = useMemo(() => detectSkillApiGaps(archive), [archive]);

  const vaultKeySet = useMemo(
    () => new Set(vaultSecrets.map((s) => s.key.toUpperCase())),
    [vaultSecrets]
  );

  const handleDiscover = useCallback(
    async (overrideQuery?: string) => {
      const effectiveQuery =
        overrideQuery !== undefined ? overrideQuery : query.trim();
      setIsDiscovering(true);
      setDiscoveryError(null);
      setStatusBanner(null);
      try {
        const res = await discoverFreeApis({
          goalOrSkill: effectiveQuery,
          entityNames: (archive.entities || []).slice(0, 8).map((e) => e.name),
          existingSecretKeys: vaultSecrets.map((s) => s.key),
          includeZeroKey: true,
          includeFreeTierKey: zeroKeyOnly ? false : includeFreeTierKey,
          useWebGrounding,
        });

        // Merge with previously probed/wired states cleanly
        const existingMap = new Map<string, FreeApiCatalogEntry>();
        discoveredApis.forEach((item) => existingMap.set(item.id, item));

        const merged = res.apis.map((incoming) => {
          const prev = existingMap.get(incoming.id);
          const alreadyInVault = vaultKeySet.has(incoming.envVarName.toUpperCase());
          const linkedSecret = vaultSecrets.find(
            (s) => s.key.toUpperCase() === incoming.envVarName.toUpperCase()
          );
          if (prev) {
            return {
              ...incoming,
              status: alreadyInVault ? ('WIRED_VAULT' as const) : prev.status,
              lastLatencyMs: prev.lastLatencyMs,
              lastHttpStatus: prev.lastHttpStatus,
              lastProbePreview: prev.lastProbePreview,
              lastProbedAt: prev.lastProbedAt,
              linkedSecretId: linkedSecret?.id || prev.linkedSecretId,
            };
          }
          return {
            ...incoming,
            status: alreadyInVault ? ('WIRED_VAULT' as const) : incoming.status,
            linkedSecretId: linkedSecret?.id,
          };
        });

        setCitations(res.citations);
        onUpdateArchive({
          ...archive,
          discoveredApis: merged,
        });
        setStatusBanner(
          `Scout discovered ${merged.length} free API endpoints${
            effectiveQuery ? ` matching "${effectiveQuery}"` : ''
          }.`
        );
      } catch (err: any) {
        setDiscoveryError(err?.message || 'Failed to discover free APIs.');
      } finally {
        setIsDiscovering(false);
      }
    },
    [
      archive,
      discoveredApis,
      includeFreeTierKey,
      onUpdateArchive,
      query,
      useWebGrounding,
      vaultKeySet,
      vaultSecrets,
      zeroKeyOnly,
    ]
  );

  // Auto-seed catalog on first mount if empty
  useEffect(() => {
    if (discoveredApis.length === 0 && !isDiscovering) {
      handleDiscover('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredApis = useMemo(() => {
    const q = query.trim().toLowerCase();
    return discoveredApis.filter((entry) => {
      if (zeroKeyOnly && entry.authMode !== 'none') return false;
      if (!includeFreeTierKey && entry.authMode !== 'none') return false;
      if (!q) return true;
      const haystack = [
        entry.name,
        entry.category,
        entry.description,
        entry.envVarName,
        entry.allowedDomain,
        ...(entry.recommendedSkills || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [discoveredApis, includeFreeTierKey, query, zeroKeyOnly]);

  const apiPagination = useInfiniteScrollList({
    items: filteredApis,
    initialCount: 12,
    step: 12,
    resetKey: `${query}|${zeroKeyOnly}|${includeFreeTierKey}`,
    enabled: true,
  });

  const getTargetAgents = (entry: FreeApiCatalogEntry): string[] => {
    return (
      selectedAgentOverrides[entry.id] ||
      (entry.recommendedAgentIds.length > 0
        ? entry.recommendedAgentIds
        : ['agent-api-keymaster', 'agent-builder'])
    );
  };

  const toggleTargetAgent = (entry: FreeApiCatalogEntry, agentId: string) => {
    const current = getTargetAgents(entry);
    const next = current.includes(agentId)
      ? current.filter((id) => id !== agentId)
      : [...current, agentId];
    setSelectedAgentOverrides((prev) => ({
      ...prev,
      [entry.id]: next.length > 0 ? next : [agentId],
    }));
  };

  const handleProbeEntry = async (entry: FreeApiCatalogEntry) => {
    setProbingId(entry.id);
    setDiscoveryError(null);
    try {
      const linkedSecret = vaultSecrets.find(
        (s) =>
          s.id === entry.linkedSecretId ||
          s.key.toUpperCase() === entry.envVarName.toUpperCase()
      );
      const res = await probeApiEndpoint({
        url: entry.testEndpoint,
        method: 'GET',
        secret:
          linkedSecret && linkedSecret.sealedEnvelope ? linkedSecret : undefined,
        authHeaderName: entry.authHeaderName,
        authPrefix: entry.authPrefix,
      });

      const nextStatus: FreeApiCatalogEntry['status'] =
        entry.status === 'WIRED_VAULT'
          ? 'WIRED_VAULT'
          : res.ok
          ? 'PROBED_OK'
          : 'PROBED_FAIL';

      const updatedList = discoveredApis.map((item) =>
        item.id === entry.id
          ? {
              ...item,
              status: nextStatus,
              lastLatencyMs: res.latencyMs,
              lastHttpStatus: res.httpStatus,
              lastProbePreview: res.preview,
              lastProbedAt: res.probedAt,
            }
          : item
      );
      onUpdateArchive({
        ...archive,
        discoveredApis: updatedList,
      });
      setOpenPreviewId(entry.id);
    } catch (err: any) {
      setDiscoveryError(err?.message || `Probe failed for ${entry.name}.`);
    } finally {
      setProbingId(null);
    }
  };

  const handleAutoWireZeroKey = async (entry: FreeApiCatalogEntry) => {
    setProbingId(entry.id);
    setDiscoveryError(null);
    try {
      const probe = await probeApiEndpoint({
        url: entry.testEndpoint,
        method: 'GET',
      });
      const targetAgents = getTargetAgents(entry);
      const enrichedEntry: FreeApiCatalogEntry = {
        ...entry,
        status: probe.ok ? 'WIRED_VAULT' : 'PROBED_FAIL',
        lastLatencyMs: probe.latencyMs,
        lastHttpStatus: probe.httpStatus,
        lastProbePreview: probe.preview,
        lastProbedAt: probe.probedAt,
      };
      if (!probe.ok) {
        onUpdateArchive({
          ...archive,
          discoveredApis: discoveredApis.map((d) =>
            d.id === entry.id ? enrichedEntry : d
          ),
        });
        setOpenPreviewId(entry.id);
        setStatusBanner(
          `${entry.name} returned HTTP ${probe.httpStatus || 'ERR'} during probe; check preview before wiring.`
        );
        return;
      }

      const nextArchive = wireZeroKeyApiIntoArchive(
        archive,
        enrichedEntry,
        targetAgents
      );
      onUpdateArchive(nextArchive);
      setOpenPreviewId(entry.id);
      setStatusBanner(
        `Wired ${entry.name} (Zero-Key T0) into Vault and ${targetAgents.length} agent skill(s).`
      );
    } catch (err: any) {
      setDiscoveryError(err?.message || `Failed to wire ${entry.name}.`);
    } finally {
      setProbingId(null);
    }
  };

  const handleAutoGrabAllZeroKey = async () => {
    const zeroKeyEntries = filteredApis.filter((e) => e.authMode === 'none');
    if (zeroKeyEntries.length === 0) {
      setStatusBanner('No zero-key APIs visible in current filter.');
      return;
    }

    setIsAutoGrabbing(true);
    setDiscoveryError(null);
    let workingArchive = archive;
    let wiredCount = 0;
    let failedCount = 0;

    try {
      for (const entry of zeroKeyEntries) {
        try {
          const probe = await probeApiEndpoint({
            url: entry.testEndpoint,
            method: 'GET',
          });
          const probedEntry: FreeApiCatalogEntry = {
            ...entry,
            lastLatencyMs: probe.latencyMs,
            lastHttpStatus: probe.httpStatus,
            lastProbePreview: probe.preview,
            lastProbedAt: probe.probedAt,
            status: probe.ok ? 'PROBED_OK' : 'PROBED_FAIL',
          };
          if (probe.ok) {
            workingArchive = wireZeroKeyApiIntoArchive(
              workingArchive,
              probedEntry,
              getTargetAgents(entry)
            );
            wiredCount++;
          } else {
            failedCount++;
            workingArchive = {
              ...workingArchive,
              discoveredApis: (workingArchive.discoveredApis || []).map((d) =>
                d.id === entry.id ? probedEntry : d
              ),
            };
          }
        } catch {
          failedCount++;
        }
      }

      onUpdateArchive(workingArchive);
      setStatusBanner(
        `Auto-grab complete: verified and wired ${wiredCount} zero-key APIs into Vault & agent skills${
          failedCount > 0 ? ` (${failedCount} unreachable)` : ''
        }.`
      );
    } finally {
      setIsAutoGrabbing(false);
    }
  };

  const handleSealAndPingEntry = async (
    e: React.FormEvent,
    entry: FreeApiCatalogEntry
  ) => {
    e.preventDefault();
    const rawKey = (keyDrafts[entry.id] || '').trim();
    if (!rawKey) return;

    setSealingId(entry.id);
    setDiscoveryError(null);

    // Clear plaintext draft from React state immediately before sealing/probing
    setKeyDrafts((prev) => ({ ...prev, [entry.id]: '' }));

    try {
      const { sealedEnvelope, secretPreview } =
        await sealVaultSecretClient(rawKey);
      const targetAgents = getTargetAgents(entry);

      const newSecret: VaultSecret = {
        id: `secret-${entry.id}-${Date.now().toString(36)}`,
        key: entry.envVarName,
        value: '[SEALED_IN_VAULT]',
        sealedEnvelope,
        secretPreview,
        description: `${entry.name} (${entry.freeTierLimit}) · Test: ${entry.testEndpoint}`,
        category: 'api_key',
        updatedAt: new Date().toISOString(),
        accessTier: 'T1_SCOPED_PROXY',
        allowedAgentIds: targetAgents.length > 0 ? targetAgents : ['*'],
        allowedRoles: [],
        allowedDomains: [entry.allowedDomain.toLowerCase()],
        allowedMethods: ['GET', 'POST'],
        maxRequestsPerHour: 120,
        criticalGatePolicy: {
          blockFinancial: true,
          blockDelete: true,
          blockCoreArchitecture: true,
        },
        exceptions: [],
      };

      const probe = await probeApiEndpoint({
        url: entry.testEndpoint,
        method: 'GET',
        secret: newSecret,
        authHeaderName: entry.authHeaderName,
        authPrefix: entry.authPrefix,
      });

      const updatedEntry: FreeApiCatalogEntry = {
        ...entry,
        status: 'WIRED_VAULT',
        linkedSecretId: newSecret.id,
        lastLatencyMs: probe.latencyMs,
        lastHttpStatus: probe.httpStatus,
        lastProbePreview: probe.preview,
        lastProbedAt: probe.probedAt,
      };

      const nextArchive = wireSealedKeyApiIntoArchive(
        archive,
        updatedEntry,
        newSecret,
        targetAgents
      );
      onUpdateArchive(nextArchive);
      setOpenPreviewId(entry.id);
      setStatusBanner(
        probe.ok
          ? `Sealed ${entry.envVarName} with AES-256-GCM, verified live HTTP ${probe.httpStatus} (${probe.latencyMs}ms), and wired to ${targetAgents.length} agent(s).`
          : `Sealed ${entry.envVarName} into Vault, but live ping returned HTTP ${probe.httpStatus}. Check key scope or test endpoint.`
      );
    } catch (err: any) {
      setDiscoveryError(
        err?.message || `Failed to seal and verify ${entry.envVarName}.`
      );
    } finally {
      setSealingId(null);
    }
  };

  const handleBatchImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = batchRawText.trim();
    if (!raw) return;

    setIsBatchSealing(true);
    setDiscoveryError(null);
    // Clear plaintext immediately
    setBatchRawText('');

    try {
      const res = await parseAndSealBatchEnvKeys(raw);
      if (res.sealedCount === 0) {
        setStatusBanner(
          'No eligible API keys found in pasted text (system Gemini keys are automatically skipped).'
        );
        return;
      }

      const byKey = new Map<string, VaultSecret>();
      vaultSecrets.forEach((s) => byKey.set(s.key.toUpperCase(), s));
      res.secrets.forEach((s) => byKey.set(s.key.toUpperCase(), s));
      const mergedSecrets = Array.from(byKey.values());
      const sealedKeyNames = new Set(
        res.secrets.map((s) => s.key.toUpperCase())
      );

      const updatedDiscovered = discoveredApis.map((entry) => {
        if (!sealedKeyNames.has(entry.envVarName.toUpperCase())) return entry;
        const matchedSecret = res.secrets.find(
          (s) => s.key.toUpperCase() === entry.envVarName.toUpperCase()
        );
        return {
          ...entry,
          status: 'WIRED_VAULT' as const,
          linkedSecretId: matchedSecret?.id || entry.linkedSecretId,
        };
      });

      onUpdateArchive({
        ...archive,
        vaultSecrets: mergedSecrets,
        discoveredApis: updatedDiscovered,
      });

      setShowBatchImport(false);
      setStatusBanner(
        `Extracted and AES-256-GCM sealed ${res.sealedCount} key(s) into the Vault.`
      );
    } catch (err: any) {
      setDiscoveryError(err?.message || 'Batch key extraction failed.');
    } finally {
      setIsBatchSealing(false);
    }
  };

  const handlePingManagedSecret = async (secret: VaultSecret) => {
    setPingingSecretId(secret.id);
    try {
      const matchingCatalog = discoveredApis.find(
        (d) =>
          d.id === secret.id ||
          d.linkedSecretId === secret.id ||
          d.envVarName.toUpperCase() === secret.key.toUpperCase()
      );
      const fallbackUrl = secret.allowedDomains?.[0]
        ? `https://${secret.allowedDomains[0]}`
        : '';
      const targetUrl = matchingCatalog?.testEndpoint || fallbackUrl;
      if (!targetUrl || !isSafeExternalHttpUrl(targetUrl)) {
        setSecretPingStatus((prev) => ({
          ...prev,
          [secret.id]: { ok: false, label: 'No test URL' },
        }));
        return;
      }

      const res = await probeApiEndpoint({
        url: targetUrl,
        method: 'GET',
        secret: secret.sealedEnvelope ? secret : undefined,
        authHeaderName: matchingCatalog?.authHeaderName,
        authPrefix: matchingCatalog?.authPrefix,
      });
      setSecretPingStatus((prev) => ({
        ...prev,
        [secret.id]: {
          ok: res.ok,
          label: `HTTP ${res.httpStatus || 'ERR'} · ${res.latencyMs}ms`,
        },
      }));
    } catch {
      setSecretPingStatus((prev) => ({
        ...prev,
        [secret.id]: { ok: false, label: 'Ping error' },
      }));
    } finally {
      setPingingSecretId(null);
    }
  };

  const wiredCount = useMemo(
    () =>
      discoveredApis.filter(
        (d) =>
          d.status === 'WIRED_VAULT' ||
          vaultKeySet.has(d.envVarName.toUpperCase())
      ).length,
    [discoveredApis, vaultKeySet]
  );

  const zeroKeyCount = useMemo(
    () => discoveredApis.filter((d) => d.authMode === 'none').length,
    [discoveredApis]
  );

  return (
    <div className="w-full space-y-5 animate-fade-in">
      {/* Header Strip */}
      <div className="bg-[#0B0E14] border border-white/15 rounded-sm p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-gold shrink-0" />
            <h2 className="text-xl font-semibold text-parchment tracking-tight">
              Keymaster &amp; Free API Scout
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400 tabular-nums">
            <span>{discoveredApis.length} endpoints indexed</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400">{zeroKeyCount} zero-key ready</span>
            <span aria-hidden="true">·</span>
            <span className="text-cyan-300">{wiredCount} wired to agents</span>
            <span aria-hidden="true">·</span>
            <span>{vaultSecrets.length} vault handles</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleDiscover()}
            disabled={isDiscovering}
            className="px-4 py-2 bg-[#07090E] hover:border-cyan-400/60 border border-white/15 text-cyan-300 text-xs font-mono rounded-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isDiscovering ? 'animate-spin' : ''}`}
            />
            {isDiscovering ? 'Scouting Web...' : 'Discover Free APIs'}
          </button>

          <button
            type="button"
            onClick={handleAutoGrabAllZeroKey}
            disabled={isAutoGrabbing || zeroKeyCount === 0}
            className="px-4 py-2 bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/50 text-emerald-300 text-xs font-mono rounded-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <Zap className="w-3.5 h-3.5" />
            {isAutoGrabbing
              ? 'Probing & Wiring...'
              : 'Auto-Grab Zero-Key APIs'}
          </button>

          <button
            type="button"
            onClick={() => setShowBatchImport((v) => !v)}
            className={`px-4 py-2 border text-xs font-mono rounded-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showBatchImport
                ? 'bg-gold/20 border-gold text-gold'
                : 'bg-[#07090E] border-white/15 text-slate-200 hover:border-gold/50'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Batch .env Import
          </button>

          {onOpenVault && (
            <button
              type="button"
              onClick={onOpenVault}
              className="px-3.5 py-2 bg-[#07090E] hover:border-gold/50 border border-white/15 text-gold text-xs font-mono rounded-sm flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              Open Vault
            </button>
          )}
        </div>
      </div>

      {/* Feedback & Errors */}
      {statusBanner && (
        <div className="px-4 py-2.5 bg-emerald-950/40 border border-emerald-500/40 rounded-sm text-xs font-mono text-emerald-300 flex items-center justify-between gap-3">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-emerald-400/80 hover:text-emerald-200 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {discoveryError && (
        <div className="px-4 py-2.5 bg-rose-950/40 border border-rose-500/40 rounded-sm text-xs font-mono text-rose-300 flex items-center justify-between gap-3">
          <span>{discoveryError}</span>
          <button
            type="button"
            onClick={() => setDiscoveryError(null)}
            className="text-rose-400/80 hover:text-rose-200 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Batch .env / Notes Key Grabber */}
      {showBatchImport && (
        <form
          onSubmit={handleBatchImport}
          className="bg-[#0B0E14] border border-gold/40 rounded-sm p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-gold">
                Batch .env &amp; Clipboard Key Grabber
              </h3>
              <p className="text-xs text-slate-400">
                Paste any .env snippet or notes containing KEY=value pairs. Keys are encrypted immediately on the server, domain-scoped, and never kept in plaintext.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBatchImport(false)}
              className="text-xs font-mono text-slate-400 hover:text-white self-start cursor-pointer"
            >
              Close
            </button>
          </div>
          <textarea
            rows={4}
            value={batchRawText}
            onChange={(e) => setBatchRawText(e.target.value)}
            placeholder={`GROQ_API_KEY=gsk_...\nTAVILY_API_KEY=tvly-...\nGITHUB_TOKEN=ghp_...`}
            className="w-full bg-[#07090E] border border-white/15 rounded-sm p-3 text-xs font-mono text-parchment outline-none focus:border-gold"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono text-slate-400">
              Built-in Gemini system keys are automatically skipped.
            </span>
            <button
              type="submit"
              disabled={isBatchSealing || !batchRawText.trim()}
              className="px-4 py-2 bg-gold/20 hover:bg-gold/30 border border-gold text-gold text-xs font-mono rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              {isBatchSealing
                ? 'Encrypting & Sealing...'
                : 'Extract & Seal Keys'}
            </button>
          </div>
        </form>
      )}

      {/* Detected Skill & Project Gaps */}
      <div className="bg-[#0B0E14] border border-white/15 rounded-sm p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-medium text-slate-300">
            Detected Brain &amp; Agent Skill Gaps
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Click a gap to scout matching free APIs
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {detectedGaps.map((gap) => (
            <button
              key={gap.id}
              type="button"
              onClick={() => {
                setQuery(gap.query);
                handleDiscover(gap.query);
              }}
              className="text-left p-3 bg-[#07090E] hover:bg-white/[0.04] border border-white/10 hover:border-cyan-400/50 rounded-sm transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-parchment truncate">
                  {gap.label}
                </span>
                <span className="text-[11px] font-mono text-cyan-300 shrink-0">
                  Scout
                </span>
              </div>
              <p className="text-[11px] text-slate-400 line-clamp-2">
                {gap.reason}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-[#0B0E14] border border-white/15 rounded-sm p-4 flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleDiscover();
          }}
          className="flex-1 flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search free APIs by tool, skill, or project goal (e.g. markdown scraper, free llm, weather)..."
              className="w-full bg-[#07090E] border border-white/15 rounded-sm pl-9 pr-3 py-2 text-xs font-mono text-parchment outline-none focus:border-cyan-400"
            />
          </div>
          <button
            type="submit"
            disabled={isDiscovering}
            className="px-4 py-2 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/50 text-cyan-300 text-xs font-mono rounded-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            Search &amp; Scout
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <button
            type="button"
            onClick={() => setZeroKeyOnly((v) => !v)}
            className={`px-3 py-2 rounded-sm border cursor-pointer whitespace-nowrap ${
              zeroKeyOnly
                ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300'
                : 'bg-[#07090E] border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            Zero-Key Only
          </button>
          <button
            type="button"
            onClick={() => {
              setZeroKeyOnly(false);
              setIncludeFreeTierKey((v) => !v);
            }}
            className={`px-3 py-2 rounded-sm border cursor-pointer whitespace-nowrap ${
              !zeroKeyOnly && includeFreeTierKey
                ? 'bg-gold/15 border-gold/50 text-gold'
                : 'bg-[#07090E] border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            Free-Tier Key
          </button>
          <button
            type="button"
            onClick={() => setUseWebGrounding((v) => !v)}
            className={`px-3 py-2 rounded-sm border cursor-pointer whitespace-nowrap ${
              useWebGrounding
                ? 'bg-cyan-950/50 border-cyan-400/60 text-cyan-300'
                : 'bg-[#07090E] border-white/15 text-slate-400 hover:text-parchment'
            }`}
          >
            Live Web Search
          </button>
        </div>
      </div>

      {/* Discovered APIs List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-mono text-slate-400 px-1 tabular-nums">
          <span>
            Showing {apiPagination.visibleItems.length} of {filteredApis.length} discovered APIs
          </span>
          {citations.length > 0 && (
            <span>{citations.length} live web sources grounded</span>
          )}
        </div>

        {isDiscovering && filteredApis.length === 0 ? (
          <div className="p-10 bg-[#0B0E14] border border-white/15 rounded-sm text-center text-xs font-mono text-slate-400">
            Scouting verified zero-key and free-tier endpoints...
          </div>
        ) : filteredApis.length === 0 ? (
          <div className="p-10 bg-[#0B0E14] border border-dashed border-white/15 rounded-sm text-center space-y-3">
            <p className="text-xs font-mono text-slate-400">
              No discovered APIs match that filter yet.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setZeroKeyOnly(false);
                setIncludeFreeTierKey(true);
                handleDiscover('');
              }}
              className="px-4 py-2 bg-cyan-950/60 border border-cyan-500/50 text-cyan-300 text-xs font-mono rounded-sm cursor-pointer"
            >
              Reset Filter &amp; Load Catalog
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {apiPagination.visibleItems.map((entry) => {
              const isWired =
                entry.status === 'WIRED_VAULT' ||
                vaultKeySet.has(entry.envVarName.toUpperCase());
              const isProbing = probingId === entry.id;
              const isSealing = sealingId === entry.id;
              const previewOpen = openPreviewId === entry.id;
              const selectedTargets = getTargetAgents(entry);

              return (
                <div
                  key={entry.id}
                  className={`bg-[#0B0E14] border rounded-sm p-4 space-y-3 transition-colors ${
                    isWired
                      ? 'border-emerald-500/40'
                      : entry.status === 'PROBED_OK'
                      ? 'border-cyan-500/35'
                      : 'border-white/15'
                  }`}
                >
                  {/* Top Row: Title, Clean Unboxed Metadata, Action Buttons */}
                  <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-parchment">
                          {entry.name}
                        </h3>
                        <span className="text-slate-600">·</span>
                        <span
                          className={`text-xs font-mono ${
                            entry.authMode === 'none'
                              ? 'text-emerald-400'
                              : 'text-gold'
                          }`}
                        >
                          {entry.authMode === 'none'
                            ? 'Zero-Key Public'
                            : entry.noCreditCard
                            ? 'Free-Tier Key (No Card)'
                            : 'Free-Tier Key'}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-xs font-mono text-slate-400">
                          {entry.category}
                        </span>
                        {isWired && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="text-xs font-mono text-emerald-400 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Wired to Vault
                            </span>
                          </>
                        )}
                        {!isWired && entry.status === 'PROBED_OK' && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="text-xs font-mono text-cyan-300 tabular-nums">
                              Probed OK · HTTP {entry.lastHttpStatus} ({entry.lastLatencyMs}ms)
                            </span>
                          </>
                        )}
                        {entry.status === 'PROBED_FAIL' && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="text-xs font-mono text-rose-400 tabular-nums">
                              Probe HTTP {entry.lastHttpStatus || 'ERR'} ({entry.lastLatencyMs}ms)
                            </span>
                          </>
                        )}
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">
                        {entry.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                        <span>Domain: {entry.allowedDomain}</span>
                        <span aria-hidden="true">·</span>
                        <span>Limit: {entry.freeTierLimit}</span>
                        <span aria-hidden="true">·</span>
                        <span>Handle: {entry.envVarName}</span>
                        {entry.sourceType === 'web_grounded' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-cyan-300">Live Web Grounded</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isSafeExternalHttpUrl(entry.docsUrl) && (
                        <a
                          href={entry.docsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-[#07090E] border border-white/15 hover:border-white/35 text-slate-300 hover:text-parchment text-xs font-mono rounded-sm inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          Docs
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      {entry.authMode !== 'none' &&
                        isSafeExternalHttpUrl(entry.keyPortalUrl) && (
                          <a
                            href={entry.keyPortalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 bg-gold/15 border border-gold/40 hover:bg-gold/25 text-gold text-xs font-mono rounded-sm inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            Get Free Key
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}

                      <button
                        type="button"
                        onClick={() => handleProbeEntry(entry)}
                        disabled={isProbing}
                        className="px-3 py-1.5 bg-[#07090E] border border-white/15 hover:border-cyan-400/60 text-cyan-300 text-xs font-mono rounded-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                      >
                        <Activity className="w-3.5 h-3.5" />
                        {isProbing ? 'Probing...' : 'Test Probe'}
                      </button>

                      {entry.authMode === 'none' && (
                        <button
                          type="button"
                          onClick={() => handleAutoWireZeroKey(entry)}
                          disabled={isProbing}
                          className={`px-3.5 py-1.5 border text-xs font-mono rounded-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                            isWired
                              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                              : 'bg-emerald-900/40 hover:bg-emerald-800/50 border-emerald-400/60 text-emerald-200'
                          }`}
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          {isWired ? 'Re-Wire Agents' : 'Auto-Wire Tool'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Agent Assignment Strip */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10 text-[11px] font-mono">
                    <span className="text-slate-400">Assign to Agents:</span>
                    {agents.slice(0, 8).map((ag) => {
                      const selected = selectedTargets.includes(ag.id);
                      return (
                        <button
                          key={ag.id}
                          type="button"
                          onClick={() => toggleTargetAgent(entry, ag.id)}
                          className={`px-2 py-1 rounded-sm border cursor-pointer whitespace-nowrap transition-colors ${
                            selected
                              ? 'bg-cyan-950/60 border-cyan-400/60 text-cyan-200'
                              : 'bg-[#07090E] border-white/10 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {ag.name}
                        </button>
                      );
                    })}
                  </div>

                  {/* Inline Paste Key -> Auto-Seal & Ping for Keyed APIs */}
                  {entry.authMode !== 'none' && (
                    <form
                      onSubmit={(e) => handleSealAndPingEntry(e, entry)}
                      className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-white/10"
                    >
                      <div className="relative flex-1">
                        <KeyRound className="w-3.5 h-3.5 text-gold absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          value={keyDrafts[entry.id] || ''}
                          onChange={(e) =>
                            setKeyDrafts((prev) => ({
                              ...prev,
                              [entry.id]: e.target.value,
                            }))
                          }
                          placeholder={`Paste ${entry.envVarName} here (encrypted server-side & cleared immediately)...`}
                          className="w-full bg-[#07090E] border border-white/15 rounded-sm pl-9 pr-3 py-1.5 text-xs font-mono text-parchment outline-none focus:border-gold"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={
                          isSealing || !(keyDrafts[entry.id] || '').trim()
                        }
                        className="px-4 py-1.5 bg-gold/20 hover:bg-gold/30 border border-gold/60 text-gold text-xs font-mono rounded-sm cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {isSealing
                          ? 'Sealing & Pinging...'
                          : isWired
                          ? 'Rotate Key & Ping'
                          : 'Auto-Seal & Ping'}
                      </button>
                    </form>
                  )}

                  {/* Collapsible Probe Telemetry Preview */}
                  {entry.lastProbePreview && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPreviewId(previewOpen ? null : entry.id)
                        }
                        className="text-[11px] font-mono text-slate-400 hover:text-cyan-300 cursor-pointer"
                      >
                        {previewOpen
                          ? 'Hide probe output'
                          : `Show probe output (HTTP ${entry.lastHttpStatus || '—'} · ${entry.lastLatencyMs || 0}ms)`}
                      </button>
                      {previewOpen && (
                        <pre className="mt-2 p-3 bg-[#07090E] border border-white/10 rounded-sm text-[11px] font-mono text-slate-300 overflow-x-auto max-h-40 whitespace-pre-wrap">
                          {entry.lastProbePreview}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {apiPagination.hasMore && (
              <div
                ref={apiPagination.sentinelRef}
                className="pt-2 flex justify-center"
              >
                <button
                  type="button"
                  onClick={apiPagination.loadMore}
                  className="px-4 py-2 bg-[#07090E] border border-gold/30 hover:border-gold text-xs font-mono text-gold rounded-sm cursor-pointer"
                >
                  Load more discovered APIs ({apiPagination.remainingCount} remaining)
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Web Grounding Citations */}
      {citations.length > 0 && (
        <div className="bg-[#0B0E14] border border-white/15 rounded-sm p-4 space-y-2">
          <div className="text-xs font-medium text-slate-300">
            Live Web Search Sources
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-mono">
            {citations.map((c, idx) =>
              isSafeExternalHttpUrl(c.uri) ? (
                <a
                  key={`${c.uri}-${idx}`}
                  href={c.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-300 hover:underline inline-flex items-center gap-1"
                >
                  {c.title}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : null
            )}
          </div>
        </div>
      )}

      {/* Active Managed Vault & Tool Handles Health Bar */}
      <div className="bg-[#0B0E14] border border-white/15 rounded-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-slate-200">
            Active Managed API Handles &amp; Vault Health
          </h3>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {vaultSecrets.length} handle{vaultSecrets.length === 1 ? '' : 's'}
          </span>
        </div>

        {vaultSecrets.length === 0 ? (
          <p className="text-xs font-mono text-slate-500">
            No handles wired yet. Click Auto-Grab Zero-Key APIs above or paste a free-tier key to seal your first credential.
          </p>
        ) : (
          <div className="divide-y divide-white/10">
            {vaultSecrets.map((secret) => {
              const tierMeta =
                VAULT_TIER_META[secret.accessTier || 'T1_SCOPED_PROXY'];
              const ping = secretPingStatus[secret.id];
              const isPinging = pingingSecretId === secret.id;

              return (
                <div
                  key={secret.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-parchment">
                        {secret.key}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="text-cyan-300">
                        {tierMeta.code} {tierMeta.label}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">
                        {secret.sealedEnvelope
                          ? 'AES-256-GCM Sealed'
                          : secret.value === '[PUBLIC_ZERO_KEY]'
                          ? 'Zero-Key Open Read'
                          : 'Legacy Stored'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Hosts: {(secret.allowedDomains || []).join(', ') || 'None'}{' '}
                      · Cap: {secret.maxRequestsPerHour || 60}/hr
                      {secret.description ? ` · ${secret.description}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {ping && (
                      <span
                        className={`text-[11px] tabular-nums ${
                          ping.ok ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {ping.label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handlePingManagedSecret(secret)}
                      disabled={isPinging}
                      className="px-3 py-1 bg-[#07090E] border border-white/15 hover:border-cyan-400/50 text-cyan-300 rounded-sm inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-40"
                    >
                      <Play className="w-3 h-3" />
                      {isPinging ? 'Pinging...' : 'Test Ping'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
