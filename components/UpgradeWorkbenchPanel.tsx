import React, { useMemo, useState } from 'react';
import type {
  Archive,
  BrainEntity,
  HopfRetrievalHit,
  ModelLayerStatus,
} from '../types';
import { computeBrainSynergyMatrix } from '../services/secondBrainService';
import {
  executeVaultProxiedFetch,
  verifyAgentVaultAccess,
} from '../services/agentWebCapabilitiesService';
import { retrieveHybridHopfContext } from '../services/hybridRetrievalService';
import {
  buildWhitePaperContent,
  computeEntityMonetizationScore,
  generateAndSaveBusinessCanvas,
  runAgentDreamCycle,
  runAutonomousPlaybookEvolution,
  runContentFilterHardeningScan,
  runDynamicCharterScaling,
  runEpistemicConflictResolver,
  runMonetizationOracle,
  spawnRecursiveSubHolon,
} from '../services/upgradeNexusEngine';

interface UpgradeWorkbenchPanelProps {
  upgradeId: string;
  archive: Archive;
  modelStatus?: ModelLayerStatus | null;
  onUpdateArchive: (next: Archive) => void;
  onInspectEntity?: (entity: BrainEntity) => void;
  onOpenMultimodalStudio?: () => void;
  onNavigateView?: (
    view: '3d' | 'graph' | 'lattice' | 'work-queue' | 'agents' | 'vault'
  ) => void;
  onStatusMessage: (msg: string) => void;
}

export const UpgradeWorkbenchPanel: React.FC<UpgradeWorkbenchPanelProps> = ({
  upgradeId,
  archive,
  modelStatus,
  onUpdateArchive,
  onInspectEntity,
  onOpenMultimodalStudio,
  onNavigateView,
  onStatusMessage,
}) => {
  const entities = (archive.entities || []).filter((e) => !e.readOnly);
  const [selectedEntityId, setSelectedEntityId] = useState<string>(
    entities[0]?.id || archive.entities?.[0]?.id || ''
  );

  // Recursive Holon spawner state
  const activeHolons = (archive.holonNodes || []).filter((n) => !n.archived);
  const [parentHolonId, setParentHolonId] = useState<string>(
    activeHolons[0]?.id || 'holon-workers'
  );
  const [subHolonName, setSubHolonName] = useState('');

  // Vector retrieval state
  const [vectorQuery, setVectorQuery] = useState('');
  const [vectorHits, setVectorHits] = useState<HopfRetrievalHit[]>([]);
  const [vectorLoading, setVectorLoading] = useState(false);

  // API Sandbox state
  const secrets = archive.vaultSecrets || [];
  const agents = archive.agents || [];
  const [sandboxSecretId, setSandboxSecretId] = useState<string>(secrets[0]?.id || '');
  const [sandboxAgentId, setSandboxAgentId] = useState<string>(agents[0]?.id || '');
  const [sandboxUrl, setSandboxUrl] = useState('https://api.github.com/zen');
  const [sandboxMethod, setSandboxMethod] = useState<'GET' | 'POST' | 'DELETE'>('GET');
  const [sandboxOutput, setSandboxOutput] = useState<string | null>(null);
  const [sandboxBusy, setSandboxBusy] = useState(false);

  // Mobile Capture quick note test state
  const [captureDraft, setCaptureDraft] = useState('');

  // Interactive Charter Editor state
  const [editingHolonId, setEditingHolonId] = useState<string>(
    activeHolons[0]?.id || ''
  );
  const selectedHolon =
    activeHolons.find((h) => h.id === editingHolonId) || activeHolons[0] || null;

  const synergyMatrix = useMemo(
    () => computeBrainSynergyMatrix(archive).slice(0, 12),
    [archive]
  );

  const entityMap = useMemo(
    () => new Map((archive.entities || []).map((e) => [e.id, e])),
    [archive.entities]
  );

  const rankedMonetization = useMemo(() => {
    return entities
      .map((ent) => ({ entity: ent, ...computeEntityMonetizationScore(ent) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, [entities]);

  const activeCanvases = archive.businessCanvases || [];
  const selectedCanvas =
    activeCanvases.find((c) => c.entityId === selectedEntityId) ||
    activeCanvases[0] ||
    null;

  if (upgradeId === 'synergy-heatmap') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Live Invariant Overlap & Synergy Matrix ({synergyMatrix.length} pairs)
          </h4>
          {onNavigateView && (
            <button
              type="button"
              onClick={() => onNavigateView('graph')}
              className="px-2.5 py-1 bg-void border border-white/15 hover:border-gold/50 text-[11px] font-mono text-parchment rounded-sm cursor-pointer"
            >
              Open Living Tree →
            </button>
          )}
        </div>
        {synergyMatrix.length === 0 ? (
          <p className="text-xs text-slate-400">
            Add at least two entities with components or invariants to compute pairwise synergy scores.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {synergyMatrix.map((row) => {
              const e1 = entityMap.get(row.sourceId);
              const e2 = entityMap.get(row.targetId);
              return (
                <div
                  key={`${row.sourceId}-${row.targetId}`}
                  className="p-3 bg-void border border-white/10 rounded-sm space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-parchment truncate">
                      {e1?.name || row.sourceId} × {e2?.name || row.targetId}
                    </span>
                    <span className="font-mono text-emerald-300 shrink-0">
                      {row.score}%
                    </span>
                  </div>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${row.score}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="truncate">{row.reason}</span>
                    {e1 && onInspectEntity && (
                      <button
                        type="button"
                        onClick={() => onInspectEntity(e1)}
                        className="text-gold hover:underline shrink-0 cursor-pointer"
                      >
                        Inspect
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (upgradeId === 'genealogy-map') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Invariant Genealogy Trace (Framework → Invariants → Connected Organisms)
          </h4>
          {onNavigateView && (
            <button
              type="button"
              onClick={() => onNavigateView('graph')}
              className="px-2.5 py-1 bg-void border border-white/15 hover:border-gold/50 text-[11px] font-mono text-parchment rounded-sm cursor-pointer"
            >
              View D3 Genealogy Tree →
            </button>
          )}
        </div>
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {entities.slice(0, 12).map((ent) => {
            const linked = (archive.connections || []).filter(
              (c) => c.sourceId === ent.id || c.targetId === ent.id
            );
            return (
              <div
                key={ent.id}
                className="p-3 bg-void border border-white/10 rounded-sm space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectEntity?.(ent)}
                    className="text-xs font-semibold text-parchment hover:text-gold text-left cursor-pointer"
                  >
                    [{ent.type}] {ent.name}
                  </button>
                  <span className="text-[11px] font-mono text-slate-400">
                    {(ent.invariants || []).length} inv · {linked.length} edges
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(ent.invariants || []).map((inv) => (
                    <span
                      key={inv.id}
                      className="px-2 py-0.5 bg-emerald-950/50 border border-emerald-500/30 text-[10px] font-mono text-emerald-200 rounded-sm"
                    >
                      {inv.name}
                    </span>
                  ))}
                  {linked.slice(0, 4).map((edge) => {
                    const otherId =
                      edge.sourceId === ent.id ? edge.targetId : edge.sourceId;
                    const other = entityMap.get(otherId);
                    return (
                      <span
                        key={edge.id}
                        className="px-2 py-0.5 bg-charcoal border border-white/10 text-[10px] font-mono text-amber-200 rounded-sm"
                      >
                        {edge.relationType} → {other?.name || otherId}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (upgradeId === 'monetization-oracle') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Monetization Oracle Ranking ({rankedMonetization.length} Top Commercial Targets)
          </h4>
          <button
            type="button"
            onClick={() => {
              const res = runMonetizationOracle(archive);
              onUpdateArchive(res.archive);
              onStatusMessage(res.summary);
            }}
            className="px-3 py-1.5 bg-gold/15 hover:bg-gold/25 border border-gold/50 text-gold text-xs font-mono rounded-sm cursor-pointer"
          >
            Recalculate Work Queue Scores
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {rankedMonetization.map(({ entity, score, tamTier, rationale }) => (
            <div
              key={entity.id}
              onClick={() => onInspectEntity?.(entity)}
              className="p-3 bg-void border border-white/10 hover:border-gold/40 rounded-sm cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-parchment truncate">
                  {entity.name}
                </span>
                <span className="text-xs font-mono font-bold text-gold">
                  {score}/100
                </span>
              </div>
              <div className="text-[11px] font-mono text-emerald-300">{tamTier}</div>
              <div className="text-[11px] text-slate-400 truncate">{rationale}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (upgradeId === 'recursive-holons') {
    return (
      <div className="space-y-3">
        <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
          Recursive Sub-Holon Spawner (Layer 3+ Deep Nesting)
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={parentHolonId}
            onChange={(e) => setParentHolonId(e.target.value)}
            className="bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment"
          >
            {activeHolons.map((h) => (
              <option key={h.id} value={h.id}>
                Parent: {h.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={subHolonName}
            onChange={(e) => setSubHolonName(e.target.value)}
            placeholder="Sub-holon specialty name..."
            className="bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment"
          />
          <button
            type="button"
            onClick={() => {
              const res = spawnRecursiveSubHolon(archive, parentHolonId, subHolonName);
              onUpdateArchive(res.archive);
              onStatusMessage(res.summary);
              setSubHolonName('');
            }}
            className="px-3 py-1.5 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-200 text-xs font-mono rounded-sm cursor-pointer"
          >
            + Spawn Layer-3 Sub-Holon
          </button>
        </div>
        <div className="text-[11px] font-mono text-slate-400">
          Active Holon Hierarchy Depth: {activeHolons.length} active nodes ·{' '}
          {activeHolons.filter((h) => h.charter.canSpawnOrExpandChildren).length} expansion-capable composite holons.
        </div>
      </div>
    );
  }

  if (upgradeId === 'conflict-resolver') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Epistemic Conflict Resolver (Blocked Runs & Paradox Junctions)
          </h4>
          <button
            type="button"
            onClick={() => {
              const res = runEpistemicConflictResolver(archive);
              onUpdateArchive(res.archive);
              onStatusMessage(res.summary);
            }}
            className="px-3 py-1.5 bg-red-500/15 hover:bg-red-500/25 border border-red-400/50 text-red-200 text-xs font-mono rounded-sm cursor-pointer"
          >
            Run Mediation Sweep
          </button>
        </div>
        <p className="text-xs text-slate-400">
          Scans {(archive.runs || []).length} runs and {(archive.paradoxJunctions || []).length}{' '}
          Paradox Junctions to lift invariant collisions and queue Analyst/Builder mediation tasks.
        </p>
      </div>
    );
  }

  if (upgradeId === 'playbook-evolution') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Autonomous Playbook Evolution ({(archive.playbooks || []).length} Playbooks)
          </h4>
          <button
            type="button"
            onClick={() => {
              const res = runAutonomousPlaybookEvolution(archive);
              onUpdateArchive(res.archive);
              onStatusMessage(res.summary);
            }}
            className="px-3 py-1.5 bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/50 text-purple-200 text-xs font-mono rounded-sm cursor-pointer"
          >
            Evolve Playbooks From Lessons
          </button>
        </div>
        <div className="space-y-1.5 max-h-48 overflow-y-auto">
          {(archive.playbooks || []).map((pb) => (
            <div key={pb.id} className="p-2.5 bg-void border border-white/10 rounded-sm text-xs">
              <div className="flex justify-between font-mono text-parchment">
                <span>{pb.name}</span>
                <span className="text-slate-400">{pb.updatedAt}</span>
              </div>
              <div className="text-[11px] text-slate-400 line-clamp-2 mt-1">
                {pb.markdown || 'No rules appended yet.'}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (upgradeId === 'vector-retrieval') {
    return (
      <div className="space-y-3">
        <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
          Contextual Vector & Hopf-T2 Retrieval Probe
        </h4>
        <div className="flex gap-2">
          <input
            type="text"
            value={vectorQuery}
            onChange={(e) => setVectorQuery(e.target.value)}
            placeholder="Query across entities, invariants & Hopf-T2 signatures..."
            className="flex-1 bg-void border border-white/15 rounded-sm px-3 py-1.5 text-xs text-parchment"
          />
          <button
            type="button"
            disabled={vectorLoading || !vectorQuery.trim()}
            onClick={async () => {
              setVectorLoading(true);
              try {
                const res = await retrieveHybridHopfContext(archive, vectorQuery.trim(), {
                  topK: 6,
                });
                setVectorHits(res.hits);
                onStatusMessage(
                  `Retrieved ${res.hits.length} contextual hits via ${res.modelUsed}.`
                );
              } finally {
                setVectorLoading(false);
              }
            }}
            className="px-3 py-1.5 bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-xs font-mono rounded-sm cursor-pointer disabled:opacity-40"
          >
            {vectorLoading ? 'Probing...' : 'Run Probe'}
          </button>
        </div>
        {vectorHits.length > 0 && (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {vectorHits.map((hit) => (
              <div
                key={hit.targetId}
                className="p-2.5 bg-void border border-white/10 rounded-sm text-xs space-y-1"
              >
                <div className="flex justify-between gap-2">
                  <span className="font-semibold text-parchment">{hit.title}</span>
                  <span className="font-mono text-emerald-300">
                    Resonance {(hit.toroidalResonance * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 line-clamp-2">{hit.excerpt}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (upgradeId === 'dynamic-scaling') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Dynamic Charter Scaling
          </h4>
          <button
            type="button"
            onClick={() => {
              const res = runDynamicCharterScaling(archive);
              onUpdateArchive(res.archive);
              onStatusMessage(res.summary);
            }}
            className="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-mono rounded-sm cursor-pointer"
          >
            Scale Charters To Queue Peak
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
          {activeHolons.slice(0, 6).map((h) => (
            <div key={h.id} className="p-2.5 bg-void border border-white/10 rounded-sm text-xs font-mono">
              <div className="text-parchment font-semibold">{h.name}</div>
              <div className="text-slate-400 text-[11px]">
                {h.charter.maxTokensPerTask.toLocaleString()} tok/task · $
                {h.charter.maxSpendUsdPerTask.toFixed(2)}/task · $
                {h.charter.maxSpendUsdPerDay.toFixed(2)}/day
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (upgradeId === 'holographic-render') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
              Holographic 3D Organism Renderer
            </h4>
            <p className="text-xs text-slate-400 mt-1">
              Project {entities.length} brain entities and their {(archive.connections || []).length}{' '}
              structural connections in interactive Three.js 3D space.
            </p>
          </div>
          {onNavigateView && (
            <button
              type="button"
              onClick={() => onNavigateView('3d')}
              className="px-3.5 py-2 bg-pink-500/15 hover:bg-pink-500/25 border border-pink-400/50 text-pink-200 text-xs font-mono rounded-sm cursor-pointer"
            >
              Launch 3D Holographic Field →
            </button>
          )}
        </div>
      </div>
    );
  }

  if (upgradeId === 'api-sandbox') {
    return (
      <div className="space-y-3">
        <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
          External API Sandbox (Vault T0–T3 Proxy Test)
        </h4>
        {secrets.length === 0 ? (
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>Deposit a Vault secret first to test live proxied API calls.</span>
            {onNavigateView && (
              <button
                type="button"
                onClick={() => onNavigateView('vault')}
                className="px-2.5 py-1 bg-void border border-gold/40 text-gold text-xs font-mono rounded-sm cursor-pointer"
              >
                Open Vault →
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={sandboxSecretId}
                onChange={(e) => setSandboxSecretId(e.target.value)}
                className="bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment"
              >
                {secrets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.key} ({s.accessTier || 'T1'})
                  </option>
                ))}
              </select>
              <select
                value={sandboxAgentId}
                onChange={(e) => setSandboxAgentId(e.target.value)}
                className="bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.role})
                  </option>
                ))}
              </select>
              <select
                value={sandboxMethod}
                onChange={(e) => setSandboxMethod(e.target.value as 'GET' | 'POST' | 'DELETE')}
                className="bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="DELETE">DELETE (T3 Gate)</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={sandboxUrl}
                onChange={(e) => setSandboxUrl(e.target.value)}
                className="flex-1 bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment"
              />
              <button
                type="button"
                disabled={sandboxBusy}
                onClick={async () => {
                  const sec = secrets.find((s) => s.id === sandboxSecretId);
                  const ag = agents.find((a) => a.id === sandboxAgentId) || agents[0];
                  if (!sec || !ag) return;
                  setSandboxBusy(true);
                  try {
                    const check = await verifyAgentVaultAccess({
                      agent: ag,
                      secret: sec,
                      targetUrl: sandboxUrl,
                      method: sandboxMethod,
                    });
                    if (check.decision !== 'ALLOW') {
                      setSandboxOutput(
                        `Policy ${check.decision} [${check.tierEvaluated}]: ${check.reason}`
                      );
                    } else {
                      const res = await executeVaultProxiedFetch({
                        agent: ag,
                        secret: sec,
                        targetUrl: sandboxUrl,
                        method: sandboxMethod,
                      });
                      setSandboxOutput(
                        `HTTP ${res.status} (${res.hourlyCount ?? 1} calls/hr): ${res.responsePreview}`
                      );
                    }
                  } catch (err: any) {
                    setSandboxOutput(err?.message || 'Sandbox request failed');
                  } finally {
                    setSandboxBusy(false);
                  }
                }}
                className="px-3 py-1.5 bg-gold/20 border border-gold/50 text-gold text-xs font-mono rounded-sm cursor-pointer disabled:opacity-40"
              >
                {sandboxBusy ? 'Running...' : 'Execute Sandbox Call'}
              </button>
            </div>
            {sandboxOutput && (
              <pre className="p-2.5 bg-void border border-white/10 rounded-sm text-[11px] font-mono text-slate-200 whitespace-pre-wrap max-h-40 overflow-y-auto">
                {sandboxOutput}
              </pre>
            )}
          </div>
        )}
      </div>
    );
  }

  if (upgradeId === 'canvas-generator') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEntityId}
            onChange={(e) => setSelectedEntityId(e.target.value)}
            className="flex-1 min-w-[200px] bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment"
          >
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                [{e.type}] {e.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const res = generateAndSaveBusinessCanvas(archive, selectedEntityId);
              onUpdateArchive(res.archive);
              onStatusMessage(res.summary);
            }}
            className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-mono rounded-sm cursor-pointer"
          >
            Generate Lean Canvas
          </button>
        </div>

        {selectedCanvas && (
          <div className="p-4 bg-void border border-amber-400/30 rounded-sm space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h5 className="text-sm font-semibold text-parchment">
                {selectedCanvas.title}
              </h5>
              <span className="text-xs font-mono text-emerald-300">
                Score {selectedCanvas.monetizationScore}/100
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-2 bg-charcoal/70 border border-white/10 rounded-sm">
                <div className="text-[10px] font-mono text-gold uppercase">Problem</div>
                <p className="text-slate-300 mt-1">{selectedCanvas.problem}</p>
              </div>
              <div className="p-2 bg-charcoal/70 border border-white/10 rounded-sm">
                <div className="text-[10px] font-mono text-gold uppercase">Solution</div>
                <p className="text-slate-300 mt-1">{selectedCanvas.solution}</p>
              </div>
              <div className="p-2 bg-charcoal/70 border border-white/10 rounded-sm">
                <div className="text-[10px] font-mono text-gold uppercase">Unique Value Prop</div>
                <p className="text-slate-300 mt-1">{selectedCanvas.uniqueValueProp}</p>
              </div>
              <div className="p-2 bg-charcoal/70 border border-white/10 rounded-sm">
                <div className="text-[10px] font-mono text-gold uppercase">Unfair Advantage</div>
                <p className="text-slate-300 mt-1">{selectedCanvas.unfairAdvantage}</p>
              </div>
              <div className="p-2 bg-charcoal/70 border border-white/10 rounded-sm">
                <div className="text-[10px] font-mono text-gold uppercase">Revenue Streams</div>
                <p className="text-slate-300 mt-1">{selectedCanvas.revenueStreams}</p>
              </div>
              <div className="p-2 bg-charcoal/70 border border-white/10 rounded-sm">
                <div className="text-[10px] font-mono text-gold uppercase">Customer Segments</div>
                <p className="text-slate-300 mt-1">{selectedCanvas.customerSegments}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (upgradeId === 'self-healing-infra') {
    const enabled = archive.appConfig?.featureFlags?.enableSelfHealingFailover ?? true;
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
              Self-Healing Provider Failover Telemetry
            </h4>
            <p className="text-xs text-slate-400 mt-1">
              {modelStatus?.tooltip || 'Vertex AI + Gemini API failover standby active.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const prevFlags = archive.appConfig?.featureFlags || {};
              onUpdateArchive({
                ...archive,
                appConfig: archive.appConfig
                  ? {
                      ...archive.appConfig,
                      featureFlags: { ...prevFlags, enableSelfHealingFailover: !enabled },
                    }
                  : undefined,
              });
              onStatusMessage(
                `Self-Healing Failover ${!enabled ? 'enabled' : 'paused'}.`
              );
            }}
            className={`px-3 py-1.5 text-xs font-mono rounded-sm border cursor-pointer ${
              enabled
                ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                : 'bg-void border-white/15 text-slate-300'
            }`}
          >
            {enabled ? 'Failover: ACTIVE' : 'Failover: PAUSED'}
          </button>
        </div>
      </div>
    );
  }

  if (upgradeId === 'filter-hardening') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Content Filter & Secret Redaction Scanner
          </h4>
          <button
            type="button"
            onClick={() => {
              const res = runContentFilterHardeningScan(archive);
              onUpdateArchive(res.archive);
              onStatusMessage(res.summary);
            }}
            className="px-3 py-1.5 bg-void border border-gold/40 hover:border-gold text-gold text-xs font-mono rounded-sm cursor-pointer"
          >
            Scan & Redact Archive Now
          </button>
        </div>
        <p className="text-xs text-slate-400">
          Detects sensitive legal markers and raw credential tokens across documents & snippets cleanly.
        </p>
      </div>
    );
  }

  if (upgradeId === 'gov-transparency') {
    const history = archive.holonHistory || [];
    const receipts = archive.holonReceipts || [];
    const vaultLogs = archive.vaultVerificationLogs || [];
    const challenges = archive.pagerChallenges || [];

    return (
      <div className="space-y-3">
        <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
          Governance Transparency Ledger
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
          <div className="p-2.5 bg-void border border-white/10 rounded-sm">
            <div className="text-slate-400 text-[10px]">Holon Snapshots</div>
            <div className="text-parchment font-bold">{history.length}</div>
          </div>
          <div className="p-2.5 bg-void border border-white/10 rounded-sm">
            <div className="text-slate-400 text-[10px]">Audit Receipts</div>
            <div className="text-emerald-300 font-bold">{receipts.length}</div>
          </div>
          <div className="p-2.5 bg-void border border-white/10 rounded-sm">
            <div className="text-slate-400 text-[10px]">Vault Verifications</div>
            <div className="text-amber-300 font-bold">{vaultLogs.length}</div>
          </div>
          <div className="p-2.5 bg-void border border-white/10 rounded-sm">
            <div className="text-slate-400 text-[10px]">Pager Challenges</div>
            <div className="text-sky-300 font-bold">{challenges.length}</div>
          </div>
        </div>
        <div className="max-h-52 overflow-y-auto space-y-1.5">
          {history
            .slice()
            .reverse()
            .slice(0, 12)
            .map((h) => (
              <div
                key={h.snapshotNumber}
                className="p-2 bg-void border border-white/10 rounded-sm text-xs flex justify-between gap-2"
              >
                <span className="text-slate-200 truncate">
                  #{h.snapshotNumber} [{h.actor}] {h.reason}
                </span>
                <span className="font-mono text-[10px] text-slate-500 shrink-0">
                  {h.timestamp.slice(0, 10)}
                </span>
              </div>
            ))}
        </div>
      </div>
    );
  }

  if (upgradeId === 'multimodal-resonance') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
              Multi-Modal Resonance Analyzer
            </h4>
            <p className="text-xs text-slate-400 mt-1">
              {(archive.generatedImages || []).length} generated visual artifacts tracked. Open Multimodal Studio to transcribe audio or generate diagrams.
            </p>
          </div>
          {onOpenMultimodalStudio && (
            <button
              type="button"
              onClick={onOpenMultimodalStudio}
              className="px-3.5 py-2 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/50 text-indigo-200 text-xs font-mono rounded-sm cursor-pointer"
            >
              Open Voice & Image Studio →
            </button>
          )}
        </div>
      </div>
    );
  }

  if (upgradeId === 'dream-cycle') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Agent Associative Dream Cycle
          </h4>
          <button
            type="button"
            onClick={() => {
              const res = runAgentDreamCycle(archive);
              onUpdateArchive(res.archive);
              onStatusMessage(res.summary);
            }}
            className="px-3 py-1.5 bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/50 text-purple-200 text-xs font-mono rounded-sm cursor-pointer"
          >
            Trigger Dream Cycle Now
          </button>
        </div>
        <p className="text-xs text-slate-400">
          Synthesizes latent cross-entity connections from shared invariants and creates ready synthesis work items without overwriting manual notes.
        </p>
      </div>
    );
  }

  if (upgradeId === 'vault-injection') {
    return (
      <div className="space-y-2">
        <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
          Scoped Vault Policy Injection Handles ({secrets.length} Sealed Secrets)
        </h4>
        {secrets.length === 0 ? (
          <p className="text-xs text-slate-400">
            No secrets stored in Vault yet. Deposit keys in Vault to inject scoped runtime metadata.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {secrets.map((s) => (
              <div
                key={s.id}
                className="p-2.5 bg-void border border-white/10 rounded-sm text-xs font-mono space-y-1"
              >
                <div className="flex justify-between text-parchment">
                  <span>{s.key}</span>
                  <span className="text-gold">{s.accessTier || 'T1_SCOPED_PROXY'}</span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Preview: {s.secretPreview || '••••••'} · Domains:{' '}
                  {(s.allowedDomains || []).join(', ') || '*'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (upgradeId === 'mobile-capture') {
    const swActive =
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    const shareCaptureUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?capture=${encodeURIComponent(
            captureDraft.trim() || 'Quick mobile insight'
          )}`
        : '/?capture=Quick+note';

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Mobile Capture PWA & Web Share Target
          </h4>
          <span className="text-[11px] font-mono text-emerald-300">
            {swActive ? 'Manifest + Service Worker Active' : 'Manifest Registered'}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={captureDraft}
            onChange={(e) => setCaptureDraft(e.target.value)}
            placeholder="Quick capture note or idea..."
            className="flex-1 bg-void border border-white/15 rounded-sm px-3 py-1.5 text-xs text-parchment"
          />
          <button
            type="button"
            disabled={!captureDraft.trim()}
            onClick={() => {
              const text = captureDraft.trim();
              if (!text) return;
              const nowIso = new Date().toISOString();
              const name = `Mobile Capture · ${text.slice(0, 32)}`;
              onUpdateArchive({
                ...archive,
                sourceDocuments: [
                  {
                    id: `doc-mobile-${Date.now()}`,
                    name,
                    content: text,
                    ingestedAt: nowIso,
                    origin: 'phone',
                  },
                  ...(archive.sourceDocuments || []),
                ],
              });
              setCaptureDraft('');
              onStatusMessage(`Captured mobile note "${name}" into Documents.`);
            }}
            className="px-3 py-1.5 bg-gold/20 border border-gold/50 text-gold text-xs font-mono rounded-sm cursor-pointer disabled:opacity-40"
          >
            Save Capture Now
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(shareCaptureUrl);
              onStatusMessage('Copied mobile share-capture URL to clipboard.');
            }}
            className="px-3 py-1.5 bg-void border border-white/15 text-slate-200 text-xs font-mono rounded-sm cursor-pointer"
          >
            Copy Share Link
          </button>
        </div>
      </div>
    );
  }

  if (upgradeId === 'white-paper-export') {
    const wp = buildWhitePaperContent(archive, selectedEntityId);
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEntityId}
            onChange={(e) => setSelectedEntityId(e.target.value)}
            className="flex-1 min-w-[200px] bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment"
          >
            <option value="">Entire Second Brain White Paper</option>
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                [{e.type}] {e.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const win = window.open('', '_blank');
              if (win) {
                win.document.open();
                win.document.write(wp.html);
                win.document.close();
                win.focus();
                setTimeout(() => win.print(), 250);
              }
              onStatusMessage(`Opened print-ready PDF White Paper: "${wp.title}".`);
            }}
            className="px-3 py-1.5 bg-gold/20 border border-gold/50 text-gold text-xs font-mono rounded-sm cursor-pointer"
          >
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={() => {
              const blob = new Blob([wp.markdown], { type: 'text/markdown' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${wp.title.replace(/[^a-z0-9]+/gi, '_')}.md`;
              a.click();
              URL.revokeObjectURL(url);
              onStatusMessage(`Downloaded "${wp.title}.md".`);
            }}
            className="px-3 py-1.5 bg-void border border-white/15 text-slate-200 text-xs font-mono rounded-sm cursor-pointer"
          >
            Download .MD
          </button>
        </div>
        <pre className="p-3 bg-void border border-white/10 rounded-sm text-[11px] font-mono text-slate-300 max-h-48 overflow-y-auto whitespace-pre-wrap">
          {wp.markdown.slice(0, 1400)}
          {wp.markdown.length > 1400 ? '\n...' : ''}
        </pre>
      </div>
    );
  }

  if (upgradeId === 'charter-editor' && selectedHolon) {
    const updateSelectedHolon = (patch: Partial<typeof selectedHolon.charter>) => {
      const nextNodes = (archive.holonNodes || []).map((n) =>
        n.id === selectedHolon.id
          ? {
              ...n,
              charter: { ...n.charter, ...patch },
              updatedAt: new Date().toISOString(),
            }
          : n
      );
      onUpdateArchive({ ...archive, holonNodes: nextNodes });
      onStatusMessage(`Updated charter limits for "${selectedHolon.name}".`);
    };

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-gold">
            Interactive Holon Charter Editor
          </h4>
          <select
            value={selectedHolon.id}
            onChange={(e) => setEditingHolonId(e.target.value)}
            className="bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment"
          >
            {activeHolons.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.kind})
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400">Max Tokens / Task</span>
            <input
              type="number"
              min={4000}
              max={200000}
              step={2000}
              value={selectedHolon.charter.maxTokensPerTask}
              onChange={(e) =>
                updateSelectedHolon({
                  maxTokensPerTask: Math.max(4000, Number(e.target.value) || 16000),
                })
              }
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400">Max USD / Task</span>
            <input
              type="number"
              min={0.1}
              max={50}
              step={0.25}
              value={selectedHolon.charter.maxSpendUsdPerTask}
              onChange={(e) =>
                updateSelectedHolon({
                  maxSpendUsdPerTask: Math.max(0.1, Number(e.target.value) || 0.5),
                })
              }
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400">Max USD / Day</span>
            <input
              type="number"
              min={0.5}
              max={200}
              step={0.5}
              value={selectedHolon.charter.maxSpendUsdPerDay}
              onChange={(e) =>
                updateSelectedHolon({
                  maxSpendUsdPerDay: Math.max(0.5, Number(e.target.value) || 2),
                })
              }
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3 text-xs font-mono">
          <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
            <input
              type="checkbox"
              checked={selectedHolon.charter.canSpawnOrExpandChildren}
              onChange={(e) =>
                updateSelectedHolon({ canSpawnOrExpandChildren: e.target.checked })
              }
            />
            Can Spawn Child Holons
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
            <input
              type="checkbox"
              checked={selectedHolon.charter.canTouchExternal}
              onChange={(e) =>
                updateSelectedHolon({ canTouchExternal: e.target.checked })
              }
            />
            External Network Reach (S3)
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
            <input
              type="checkbox"
              checked={selectedHolon.charter.canDelete}
              onChange={(e) =>
                updateSelectedHolon({ canDelete: e.target.checked })
              }
            />
            Delete Capability (Requires S3 Approval)
          </label>
        </div>
      </div>
    );
  }

  return null;
};
