import React, { useMemo, useState } from 'react';
import type { Archive, BrainEntity, ModelLayerStatus } from '../types';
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
} from '../services/upgradeNexusEngine';
import { UpgradeWorkbenchPanel } from './UpgradeWorkbenchPanel';
import {
  RocketIcon,
  CpuIcon,
  LayersIcon,
  ShieldIcon,
  GlobeIcon,
  ZapIcon,
  NetworkIcon,
  BarChartIcon,
  EditIcon,
  SearchIcon,
  BoxIcon,
  RefreshCwIcon,
  FilterIcon,
  LockClosedIcon,
  EyeIcon,
  MoonIcon,
  KeyIcon,
  SmartphoneIcon,
  FileTextIcon,
  LayoutIcon,
  CheckIcon,
} from './Icons';

export interface UpgradeNexusViewProps {
  archive: Archive;
  modelStatus?: ModelLayerStatus | null;
  onUpdateArchive: (next: Archive) => void;
  onInspectEntity?: (entity: BrainEntity) => void;
  onOpenMultimodalStudio?: () => void;
  onNavigateView?: (
    view: '3d' | 'graph' | 'lattice' | 'work-queue' | 'agents' | 'vault'
  ) => void;
}

const UPGRADE_ICONS: Record<string, React.ReactNode> = {
  'genealogy-map': <NetworkIcon className="w-5 h-5 text-emerald-400" />,
  'monetization-oracle': <ZapIcon className="w-5 h-5 text-gold" />,
  'recursive-holons': <LayersIcon className="w-5 h-5 text-sky-400" />,
  'conflict-resolver': <ShieldIcon className="w-5 h-5 text-red-400" />,
  'playbook-evolution': <EditIcon className="w-5 h-5 text-purple-400" />,
  'vector-retrieval': <SearchIcon className="w-5 h-5 text-indigo-400" />,
  'dynamic-scaling': <CpuIcon className="w-5 h-5 text-orange-400" />,
  'holographic-render': <BoxIcon className="w-5 h-5 text-pink-400" />,
  'api-sandbox': <KeyIcon className="w-5 h-5 text-gold" />,
  'synergy-heatmap': <BarChartIcon className="w-5 h-5 text-emerald-400" />,
  'canvas-generator': <LayoutIcon className="w-5 h-5 text-amber-400" />,
  'self-healing-infra': <RefreshCwIcon className="w-5 h-5 text-emerald-500" />,
  'filter-hardening': <FilterIcon className="w-5 h-5 text-slate-400" />,
  'gov-transparency': <ShieldIcon className="w-5 h-5 text-sky-300" />,
  'multimodal-resonance': <GlobeIcon className="w-5 h-5 text-indigo-300" />,
  'dream-cycle': <MoonIcon className="w-5 h-5 text-purple-300" />,
  'vault-injection': <LockClosedIcon className="w-5 h-5 text-gold" />,
  'mobile-capture': <SmartphoneIcon className="w-5 h-5 text-slate-200" />,
  'white-paper-export': <FileTextIcon className="w-5 h-5 text-parchment" />,
  'charter-editor': <EyeIcon className="w-5 h-5 text-gold" />,
};

export const UpgradeNexusView: React.FC<UpgradeNexusViewProps> = ({
  archive,
  modelStatus,
  onUpdateArchive,
  onInspectEntity,
  onOpenMultimodalStudio,
  onNavigateView,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [selectedUpgradeId, setSelectedUpgradeId] = useState<string>('synergy-heatmap');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [batchReport, setBatchReport] = useState<string[]>([]);

  const enabledSet = useMemo(() => getEnabledUpgradeSet(archive), [archive]);
  const activeCount = enabledSet.size;
  const evolutionPct = Math.round((activeCount / UPGRADE_CATALOG.length) * 100);

  const visibleCatalog = useMemo(() => {
    if (categoryFilter === 'All') return UPGRADE_CATALOG;
    return UPGRADE_CATALOG.filter((u) => u.category === categoryFilter);
  }, [categoryFilter]);

  const activeItem =
    UPGRADE_CATALOG.find((u) => u.id === selectedUpgradeId) || UPGRADE_CATALOG[0];

  const handleInstantiateSingle = (upgradeId: string) => {
    setSelectedUpgradeId(upgradeId);

    if (upgradeId === 'monetization-oracle') {
      const res = runMonetizationOracle(archive);
      onUpdateArchive(res.archive);
      setStatusMessage(res.summary);
      return;
    }
    if (upgradeId === 'recursive-holons') {
      const res = spawnRecursiveSubHolon(archive, 'holon-workers');
      onUpdateArchive(res.archive);
      setStatusMessage(res.summary);
      return;
    }
    if (upgradeId === 'conflict-resolver') {
      const res = runEpistemicConflictResolver(archive);
      onUpdateArchive(res.archive);
      setStatusMessage(res.summary);
      return;
    }
    if (upgradeId === 'playbook-evolution') {
      const res = runAutonomousPlaybookEvolution(archive);
      onUpdateArchive(res.archive);
      setStatusMessage(res.summary);
      return;
    }
    if (upgradeId === 'dynamic-scaling') {
      const res = runDynamicCharterScaling(archive);
      onUpdateArchive(res.archive);
      setStatusMessage(res.summary);
      return;
    }
    if (upgradeId === 'canvas-generator') {
      const res = generateAndSaveBusinessCanvas(archive);
      onUpdateArchive(res.archive);
      setStatusMessage(res.summary);
      return;
    }
    if (upgradeId === 'filter-hardening') {
      const res = runContentFilterHardeningScan(archive);
      onUpdateArchive(res.archive);
      setStatusMessage(res.summary);
      return;
    }
    if (upgradeId === 'dream-cycle') {
      const res = runAgentDreamCycle(archive);
      onUpdateArchive(res.archive);
      setStatusMessage(res.summary);
      return;
    }

    const next = markUpgradeActive(archive, upgradeId);
    onUpdateArchive(next);
    const meta = UPGRADE_CATALOG.find((u) => u.id === upgradeId);
    setStatusMessage(`Activated "${meta?.title || upgradeId}" workbench.`);
  };

  const handleInstantiateAll = () => {
    const res = instantiateAllUpgrades(archive);
    onUpdateArchive(res.archive);
    setBatchReport(res.reportLines);
    setStatusMessage(
      `Instantiated all ${UPGRADE_CATALOG.length} Upgrade Nexus modules cleanly.`
    );
  };

  return (
    <div className="w-full space-y-6 animate-fade-in">
      <div className="border-b border-white/10 pb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-parchment tracking-tight flex items-center gap-3">
            <RocketIcon className="w-7 h-7 text-gold" />
            A.D.A.M Upgrade Nexus
          </h2>
          <p className="text-xs font-mono text-gold/70 mt-1 uppercase tracking-widest">
            {activeCount} of {UPGRADE_CATALOG.length} Upgrades Instantiated ({evolutionPct}%)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['All', 'Governance', 'Synthesis', 'UX', 'Security', 'Autonomous'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 text-xs font-mono rounded-sm border cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-gold/15 border-gold text-gold'
                  : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
              }`}
            >
              {cat}
            </button>
          ))}
          <button
            type="button"
            onClick={handleInstantiateAll}
            className="px-3.5 py-1.5 bg-gold/20 hover:bg-gold/30 border border-gold text-gold text-xs font-mono uppercase tracking-wider rounded-sm cursor-pointer font-semibold"
          >
            Instantiate All {UPGRADE_CATALOG.length} Upgrades
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3 bg-emerald-950/40 border border-emerald-500/40 rounded-sm flex items-center justify-between gap-3 text-xs font-mono text-emerald-200">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-white uppercase text-[10px] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {batchReport.length > 0 && (
        <div className="p-4 bg-void border border-gold/30 rounded-sm space-y-2">
          <div className="flex items-center justify-between text-xs font-mono text-gold uppercase">
            <span>Full Instantiation Execution Log</span>
            <button
              type="button"
              onClick={() => setBatchReport([])}
              className="text-slate-400 hover:text-white text-[10px] cursor-pointer"
            >
              Hide Log
            </button>
          </div>
          <ul className="space-y-1 text-xs font-mono text-slate-300">
            {batchReport.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckIcon className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ACTIVE UPGRADE INTERACTIVE WORKBENCH */}
      {activeItem && (
        <div className="p-5 bg-charcoal border border-gold/40 rounded-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 bg-void border border-white/10 rounded-sm">
                {UPGRADE_ICONS[activeItem.id]}
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-gold">
                  Active Upgrade Workbench · {activeItem.category}
                </div>
                <h3 className="text-base font-semibold text-parchment">
                  {activeItem.title}
                </h3>
              </div>
            </div>
            <span
              className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-sm border ${
                enabledSet.has(activeItem.id)
                  ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                  : 'border-white/20 text-slate-400'
              }`}
            >
              {enabledSet.has(activeItem.id) ? 'Active' : 'Available'}
            </span>
          </div>

          <UpgradeWorkbenchPanel
            upgradeId={activeItem.id}
            archive={archive}
            modelStatus={modelStatus}
            onUpdateArchive={onUpdateArchive}
            onInspectEntity={onInspectEntity}
            onOpenMultimodalStudio={onOpenMultimodalStudio}
            onNavigateView={onNavigateView}
            onStatusMessage={setStatusMessage}
          />
        </div>
      )}

      {/* UPGRADE CATALOG GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleCatalog.map((upgrade) => {
          const isActive = enabledSet.has(upgrade.id);
          const isSelected = selectedUpgradeId === upgrade.id;
          return (
            <div
              key={upgrade.id}
              onClick={() => setSelectedUpgradeId(upgrade.id)}
              className={`p-5 rounded-sm border transition-all duration-200 flex flex-col justify-between gap-4 cursor-pointer ${
                isSelected
                  ? 'bg-gold/15 border-gold'
                  : isActive
                  ? 'bg-gold/5 border-gold/35 hover:border-gold/60'
                  : 'bg-white/[0.02] border-white/10 hover:border-gold/30'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="p-2 bg-void border border-white/10 rounded-sm">
                    {UPGRADE_ICONS[upgrade.id]}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-sm border ${
                        isActive
                          ? 'border-emerald-500/50 text-emerald-300 bg-emerald-950/40'
                          : 'border-white/20 text-slate-400'
                      }`}
                    >
                      {isActive ? 'Active' : 'Available'}
                    </span>
                    <span
                      className={`text-[8px] font-mono uppercase ${
                        upgrade.impact === 'High'
                          ? 'text-amber-300'
                          : upgrade.impact === 'Medium'
                          ? 'text-gold'
                          : 'text-slate-500'
                      }`}
                    >
                      Impact: {upgrade.impact}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-parchment">
                    {upgrade.title}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-3 leading-relaxed">
                    {upgrade.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/5">
                <span className="text-[9px] font-mono text-slate-500 uppercase">
                  {upgrade.category} · {upgrade.complexity}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleInstantiateSingle(upgrade.id);
                  }}
                  className="text-[10px] font-mono text-gold hover:underline uppercase cursor-pointer"
                >
                  {isActive ? `${upgrade.actionLabel} →` : 'Initiate Build →'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* AUTONOMOUS STRATEGY BAR */}
      <div className="p-5 bg-charcoal/80 border border-gold/30 rounded-sm">
        <h3 className="text-xs font-mono text-gold uppercase tracking-[0.2em] mb-3">
          A.D.A.M Autonomous Strategy
        </h3>
        <div className="space-y-3 text-xs text-slate-300 font-mono leading-relaxed">
          <p>
            Recommended core accelerators:{' '}
            <button
              type="button"
              onClick={() => setSelectedUpgradeId('synergy-heatmap')}
              className="text-emerald-400 hover:underline cursor-pointer"
            >
              Synergy Heatmap
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => handleInstantiateSingle('canvas-generator')}
              className="text-amber-400 hover:underline cursor-pointer"
            >
              Business Canvas Generator
            </button>
            . Click any card above to open its interactive workbench or activate all modules together.
          </p>
          <div className="flex items-center gap-4 pt-1">
            <div className="h-1.5 flex-grow bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gold transition-all duration-300"
                style={{ width: `${evolutionPct}%` }}
              />
            </div>
            <span className="text-gold shrink-0">{evolutionPct}% Evolution Active</span>
          </div>
        </div>
      </div>
    </div>
  );
};
