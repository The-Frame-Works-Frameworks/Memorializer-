import React, { useState, useMemo } from 'react';
import type {
  Archive,
  BrainEntity,
  EntityStatus,
  EntityType,
  ModelLayerStatus,
} from '../types';
import {
  ENTITY_STATUSES,
  ENTITY_TYPES,
} from '../services/secondBrainService';
import {
  SearchIcon,
  PlusIcon,
  ClockIcon,
  FileTextIcon,
  RocketIcon,
} from './Icons';
import { InteractiveKnowledgeScene } from './InteractiveKnowledgeScene';
import { ArchiveGrowthChartWidget } from './ArchiveGrowthChartWidget';
import { renderDescriptionToTransparentPng } from '../services/spriteGenerator';

interface DashboardViewProps {
  archive: Archive;
  onInspectEntity: (entity: BrainEntity) => void;
  onUpdateEntity: (entity: BrainEntity) => void;
  onCreateEntity: (entity: BrainEntity) => void;
  onUpdateArchive?: (archive: Archive) => void;
  onNavigateView: (
    view: 'hierarchy' | 'timeline' | 'graph' | 'entities' | '3d' | 'work-queue' | 'agents' | 'approvals'
  ) => void;
  onOpenIngest: () => void;
  onSynthesizeAI?: () => void;
  isSynthesizing?: boolean;
  onOpenFullDoc?: (fileName?: string) => void;
  onOpenSelfModify?: () => void;
  onOpenMultimodalStudio?: () => void;
  modelStatus?: ModelLayerStatus | null;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  archive,
  onInspectEntity,
  onUpdateEntity,
  onCreateEntity,
  onUpdateArchive,
  onNavigateView,
  onOpenIngest,
  onSynthesizeAI,
  isSynthesizing,
  onOpenFullDoc,
  onOpenSelfModify,
  onOpenMultimodalStudio,
  modelStatus,
}) => {
  const [globalSearch, setGlobalSearch] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<EntityStatus | 'all'>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const allEntityTypes = useMemo(() => {
    return Array.from(
      new Set([...ENTITY_TYPES, ...(archive.appConfig?.customEntityTypes || [])])
    );
  }, [archive.appConfig?.customEntityTypes]);

  // New Entity Form State
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<EntityType>('Framework');
  const [newStatus, setNewStatus] = useState<EntityStatus>('idea');
  const [newSummary, setNewSummary] = useState('');
  const [newInvariantName, setNewInvariantName] = useState('');
  const [newInvariantRule, setNewInvariantRule] = useState('');

  const entities = archive.entities || [];
  const connections = archive.connections || [];

  const openGoalsAndPlans = useMemo(() => {
    return entities.filter(
      (e) =>
        (e.type === 'Goal' || e.type === 'Plan' || e.type === 'Build') &&
        e.status !== 'done'
    );
  }, [entities]);

  const recentActivity = useMemo(() => {
    return [...entities]
      .sort((a, b) => (b.lastSeen || '').localeCompare(a.lastSeen || ''))
      .slice(0, 6);
  }, [entities]);

  // Global search results across Entities, Components, Invariants, and Source Snippets
  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return null;

    const matchedEntities = entities.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.type.toLowerCase().includes(q) ||
        (e.sourceFiles || []).some((sf) => sf.toLowerCase().includes(q))
    );

    const matchedInvariants: { entity: BrainEntity; name: string; rule: string }[] = [];
    const matchedComponents: { entity: BrainEntity; name: string; description: string }[] = [];

    entities.forEach((ent) => {
      (ent.invariants || []).forEach((inv) => {
        if (
          inv.name.toLowerCase().includes(q) ||
          inv.rule.toLowerCase().includes(q)
        ) {
          matchedInvariants.push({
            entity: ent,
            name: inv.name,
            rule: inv.rule,
          });
        }
      });
      (ent.components || []).forEach((comp) => {
        if (
          comp.name.toLowerCase().includes(q) ||
          comp.description.toLowerCase().includes(q)
        ) {
          matchedComponents.push({
            entity: ent,
            name: comp.name,
            description: comp.description,
          });
        }
      });
    });

    const matchedSnippets = (archive.globalInventory || []).filter(
      (s) =>
        s.snippet.toLowerCase().includes(q) ||
        s.sourceFile.toLowerCase().includes(q)
    );

    return {
      matchedEntities,
      matchedInvariants,
      matchedComponents,
      matchedSnippets,
    };
  }, [globalSearch, entities, archive.globalInventory]);

  const filteredEntities = useMemo(() => {
    return entities.filter((e) => {
      if (selectedType !== 'all' && e.type !== selectedType) return false;
      if (selectedStatus !== 'all' && e.status !== selectedStatus) return false;
      if (globalSearch.trim()) {
        const q = globalSearch.trim().toLowerCase();
        const inEntity =
          e.name.toLowerCase().includes(q) ||
          e.summary.toLowerCase().includes(q);
        const inComps = (e.components || []).some(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.description.toLowerCase().includes(q)
        );
        const inInvs = (e.invariants || []).some(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.rule.toLowerCase().includes(q)
        );
        return inEntity || inComps || inInvs;
      }
      return true;
    });
  }, [entities, selectedType, selectedStatus, globalSearch]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newSummary.trim()) return;
    const today = new Date().toISOString().split('T')[0];
    const id = `ent-manual-${Date.now()}`;
    const created: BrainEntity = {
      id,
      name: newName.trim(),
      type: newType,
      status: newStatus,
      summary: newSummary.trim(),
      firstSeen: today,
      lastSeen: today,
      sourceFiles: ['Direct A.D.A.M.S BRAIN Entry'],
      sourceSnippetIds: [],
      components: [],
      invariants:
        newInvariantName.trim() && newInvariantRule.trim()
          ? [
              {
                id: `inv-${Date.now()}`,
                name: newInvariantName.trim(),
                rule: newInvariantRule.trim(),
                kind: 'principle',
              },
            ]
          : [],
      versions: [
        {
          version: 'v1.0',
          date: today,
          summary: newSummary.trim(),
          changes: ['Created in A.D.A.M.S BRAIN Dashboard'],
          sourceFile: 'Direct Entry',
        },
      ],
    };
    onCreateEntity(created);
    setNewName('');
    setNewSummary('');
    setNewInvariantName('');
    setNewInvariantRule('');
    setShowCreateForm(false);
  };

  return (
    <div className="w-full space-y-8">
      {/* Top Header & Global Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-white/10 pb-6">
        <div>
          <h2 className="font-display text-4xl sm:text-5xl text-parchment tracking-tight">
            {archive.appConfig?.appTitle || 'A.D.A.M.S BRAIN'}
          </h2>
          {archive.appConfig?.appSubtitle && (
            <p className="text-xs font-mono text-gold/80 mt-1">
              {archive.appConfig.appSubtitle}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400 mt-2">
            <span className="text-gold">
              Interactive Transparent .PNG Scene
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Synthesized from entity descriptions, conserved invariants & relational interactions
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-grow sm:w-72">
            <SearchIcon className="w-4 h-4 text-gold/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search entities, invariants, components, logs..."
              className="w-full bg-void border border-white/15 rounded-sm pl-10 pr-4 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-gold"
            />
          </div>

          {onOpenFullDoc && (
            <button
              onClick={() => onOpenFullDoc()}
              className="px-3.5 py-2 bg-gold/15 hover:bg-gold/25 border border-gold/40 text-gold text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileTextIcon className="w-4 h-4" />
              View Full Documents
            </button>
          )}

          {onOpenSelfModify && (
            <button
              onClick={onOpenSelfModify}
              className="px-3.5 py-2 bg-emerald-950/30 hover:bg-emerald-900/40 border border-emerald-500/40 text-emerald-300 text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              Alter App (AI / User)
            </button>
          )}

          {onOpenMultimodalStudio && (
            <button
              onClick={onOpenMultimodalStudio}
              className="px-3.5 py-2 bg-sky-950/30 hover:bg-sky-900/40 border border-sky-500/40 text-sky-300 text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              Voice & Image Studio
            </button>
          )}

          <button
            onClick={() => setShowCreateForm(!showCreateForm)}
            className="px-3.5 py-2 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <PlusIcon className="w-4 h-4" />
            New Entity
          </button>

          <button
            onClick={onOpenIngest}
            className="px-3.5 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-mono uppercase tracking-widest rounded-sm transition-colors whitespace-nowrap cursor-pointer"
          >
            Ingest & Merge Files
          </button>

          {onSynthesizeAI && (
            <button
              onClick={onSynthesizeAI}
              disabled={isSynthesizing}
              className="px-3.5 py-2 bg-white/5 hover:bg-gold/15 border border-white/10 hover:border-gold/30 text-slate-300 hover:text-gold text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <RocketIcon className={`w-3.5 h-3.5 ${isSynthesizing ? 'animate-spin' : ''}`} />
              {isSynthesizing ? 'Synthesizing...' : 'Re-Extract Entities'}
            </button>
          )}
        </div>
      </div>

      {/* Recharts Archive Growth & Document Density Widget */}
      <ArchiveGrowthChartWidget archive={archive} />

      {/* Frameworks Overview Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-mono text-gold uppercase tracking-[0.2em]">
            Frameworks Overview
          </h3>
          <button
            onClick={() => {
               setSelectedType('Framework');
               onNavigateView('entities');
            }}
            className="text-[10px] font-mono text-gold/60 hover:text-gold uppercase transition-colors cursor-pointer"
          >
            View All {entities.filter((e) => e.type === 'Framework').length} Frameworks →
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {entities
            .filter((e) => e.type === 'Framework')
            .slice(0, 3)
            .map((fw) => (
              <div
                key={fw.id}
                onClick={() => onInspectEntity(fw)}
                className="p-4 bg-void border border-white/10 hover:border-gold/30 rounded-sm cursor-pointer transition-colors group"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-gold/5 border border-gold/20 rounded-sm flex items-center justify-center group-hover:border-gold/40 transition-colors">
                    <img
                      src={renderDescriptionToTransparentPng(fw)}
                      alt=""
                      className="w-7 h-7 object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-parchment group-hover:text-gold transition-colors truncate">
                      {fw.name}
                    </h4>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
                      <span>{fw.status}</span>
                      <span>·</span>
                      <span>{fw.completionPct || 0}%</span>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                  {fw.summary}
                </p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {(fw.invariants || []).slice(0, 2).map((inv) => (
                    <span
                      key={inv.id}
                      className="px-1.5 py-0.5 bg-white/5 border border-white/10 text-[9px] font-mono text-slate-500 rounded-xs"
                    >
                      {inv.name}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          {entities.filter((e) => e.type === 'Framework').length === 0 && (
            <div className="col-span-full py-8 text-center border border-dashed border-white/10 rounded-sm">
              <p className="text-xs text-slate-500 font-mono italic">
                No Frameworks found in A.D.A.M.S BRAIN. Ingest or create one to begin meta-orchestration.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Synthesized Organisms Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-mono text-emerald-400 uppercase tracking-[0.2em]">
            Synthesized Organisms
          </h3>
          <button
            onClick={() => {
               setSelectedType('Organism');
               onNavigateView('entities');
            }}
            className="text-[10px] font-mono text-emerald-400/60 hover:text-emerald-400 uppercase transition-colors cursor-pointer"
          >
            View All {entities.filter((e) => e.type === 'Organism').length} Organisms →
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {entities
            .filter((e) => e.type === 'Organism')
            .slice(0, 3)
            .map((org) => (
              <div
                key={org.id}
                onClick={() => onInspectEntity(org)}
                className="p-4 bg-void border border-emerald-500/20 hover:border-emerald-500/40 rounded-sm cursor-pointer transition-colors group"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-emerald-500/5 border border-emerald-500/20 rounded-sm flex items-center justify-center group-hover:border-emerald-500/40 transition-colors">
                    <img
                      src={renderDescriptionToTransparentPng(org)}
                      alt=""
                      className="w-7 h-7 object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-parchment group-hover:text-emerald-400 transition-colors truncate">
                      {org.name}
                    </h4>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
                      <span>{org.status}</span>
                      <span>·</span>
                      <span>{org.completionPct || 0}%</span>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                  {org.summary}
                </p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {(org.invariants || []).slice(0, 2).map((inv) => (
                    <span
                      key={inv.id}
                      className="px-1.5 py-0.5 bg-emerald-500/5 border border-emerald-500/10 text-[9px] font-mono text-emerald-400/70 rounded-xs"
                    >
                      {inv.name}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          {entities.filter((e) => e.type === 'Organism').length === 0 && (
            <div className="col-span-full py-8 text-center border border-dashed border-emerald-500/10 rounded-sm">
              <p className="text-xs text-slate-500 font-mono italic">
                No Synthesized Organisms active. Dispatch the Synthesis Agents to deconstruct and rebuild your frameworks.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Thinking Agents Telemetry & Approvals Strip */}
      <div className="bg-charcoal/80 border border-gold/30 rounded-sm p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-gold block">
              Thinking Agents & Work Queue Strip
            </span>
            <span className="text-xs font-mono text-slate-400">
              Tower & CLERIC Scaffolds • Vertex AI / Gemini Harness • Hive: {modelStatus?.hiveMode === 'cloud-run' ? 'Cloud Run' : 'In-App'} • A.D.A.M: Governing
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
            <button
              onClick={() => onNavigateView('agents')}
              className="px-3 py-1.5 bg-sky-950/40 border border-sky-500/40 text-sky-300 rounded-sm cursor-pointer hover:bg-sky-900/50"
            >
              Running:{' '}
              <span className="font-bold">
                {(archive.agents || []).filter((a) => a.status === 'RUNNING').length}
              </span>
            </button>

            <button
              onClick={() => onNavigateView('work-queue')}
              className="px-3 py-1.5 bg-red-950/40 border border-red-500/40 text-red-300 rounded-sm cursor-pointer hover:bg-red-900/50"
            >
              Blocked:{' '}
              <span className="font-bold">
                {(archive.workItems || []).filter((w) => w.blocked || w.taskState === 'BLOCKED').length}
              </span>
            </button>

            <button
              onClick={() => onNavigateView('approvals')}
              className="px-3 py-1.5 bg-amber-950/40 border border-amber-500/40 text-amber-300 rounded-sm cursor-pointer hover:bg-amber-900/50"
            >
              Needs Approval:{' '}
              <span className="font-bold">
                {(archive.approvals || []).filter((a) => a.status === 'PENDING').length}
              </span>
            </button>

            <button
              onClick={() => onNavigateView('work-queue')}
              className="px-3 py-1.5 bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 rounded-sm cursor-pointer hover:bg-emerald-900/50"
            >
              Done Today:{' '}
              <span className="font-bold">
                {
                  (archive.workItems || []).filter(
                    (w) =>
                      w.status === 'Done' &&
                      w.updatedAt?.startsWith(new Date().toISOString().slice(0, 10))
                  ).length
                }
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigateView('work-queue')}
            className="px-3 py-1.5 bg-void border border-gold/40 text-gold hover:bg-gold/15 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
          >
            Open Work Queue →
          </button>
          <button
            onClick={() => onNavigateView('agents')}
            className="px-3 py-1.5 bg-gold/15 border border-gold text-gold hover:bg-gold/25 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
          >
            Open Thinking Agents →
          </button>
          <button
            onClick={() => onNavigateView('approvals')}
            className="px-3 py-1.5 bg-amber-900/30 border border-amber-500/50 text-amber-300 hover:bg-amber-900/50 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer"
          >
            Approvals Inbox (
            {(archive.approvals || []).filter((a) => a.status === 'PENDING').length})
          </button>
        </div>
      </div>

      {/* Create Entity Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-6 bg-white/[0.02] border border-gold/30 rounded-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl text-parchment">
              Log New A.D.A.M.S BRAIN Entity
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs font-mono text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Entity Name (e.g. Unified Knowledge Engine)"
              className="bg-void border border-white/10 rounded-sm px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-gold/50"
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as EntityType)}
              className="bg-void border border-white/10 rounded-sm px-3 py-2 text-xs font-mono text-gold"
            >
              {allEntityTypes.map((t) => (
                <option key={t} value={t}>
                  Type: {t}
                </option>
              ))}
            </select>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as EntityStatus)}
              className="bg-void border border-white/10 rounded-sm px-3 py-2 text-xs font-mono text-slate-200"
            >
              {ENTITY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  Status: {s}
                </option>
              ))}
            </select>
          </div>
          <textarea
            required
            value={newSummary}
            onChange={(e) => setNewSummary(e.target.value)}
            placeholder="Describe this framework, product, build, plan, or goal..."
            className="w-full h-24 bg-void border border-white/10 rounded-sm p-3 text-xs text-slate-200 focus:outline-none focus:border-gold/50"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              value={newInvariantName}
              onChange={(e) => setNewInvariantName(e.target.value)}
              placeholder="Primary Invariant Name (optional)"
              className="bg-void border border-white/10 rounded-sm px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-gold/50"
            />
            <input
              type="text"
              value={newInvariantRule}
              onChange={(e) => setNewInvariantRule(e.target.value)}
              placeholder="Core rule or principle that stays invariant (optional)"
              className="bg-void border border-white/10 rounded-sm px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-gold/50"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-6 py-2 bg-gold/15 hover:bg-gold/25 border border-gold/40 text-gold text-xs font-mono uppercase tracking-widest rounded-sm"
            >
              Save to A.D.A.M.S BRAIN
            </button>
          </div>
        </form>
      )}

      {/* Global Search Cross-System Results */}
      {searchResults && (
        <div className="p-6 bg-white/[0.02] border border-gold/30 rounded-sm space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono text-gold uppercase tracking-widest">
              Global Search Results for "{globalSearch}"
            </h3>
            <button
              onClick={() => setGlobalSearch('')}
              className="text-xs font-mono text-slate-400 hover:text-white"
            >
              Clear Search
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <h4 className="text-xs font-mono text-slate-400 mb-2">
                Matching Invariants ({searchResults.matchedInvariants.length})
              </h4>
              {searchResults.matchedInvariants.length === 0 ? (
                <p className="text-xs text-slate-600 italic">No matching invariants</p>
              ) : (
                <ul className="space-y-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                  {searchResults.matchedInvariants.map((item, idx) => (
                    <li
                      key={idx}
                      onClick={() => onInspectEntity(item.entity)}
                      className="p-2.5 bg-void border border-white/10 hover:border-gold/30 rounded-sm cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-parchment">
                        {item.name}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {item.rule}
                      </p>
                      <div className="text-[10px] font-mono text-gold/70 mt-1">
                        in {item.entity.name}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h4 className="text-xs font-mono text-slate-400 mb-2">
                Matching Components ({searchResults.matchedComponents.length})
              </h4>
              {searchResults.matchedComponents.length === 0 ? (
                <p className="text-xs text-slate-600 italic">No matching components</p>
              ) : (
                <ul className="space-y-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                  {searchResults.matchedComponents.map((item, idx) => (
                    <li
                      key={idx}
                      onClick={() => onInspectEntity(item.entity)}
                      className="p-2.5 bg-void border border-white/10 hover:border-gold/30 rounded-sm cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-parchment">
                        {item.name}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {item.description}
                      </p>
                      <div className="text-[10px] font-mono text-gold/70 mt-1">
                        Part of {item.entity.name}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h4 className="text-xs font-mono text-slate-400 mb-2">
                Matching Raw Chat Snippets ({searchResults.matchedSnippets.length})
              </h4>
              {searchResults.matchedSnippets.length === 0 ? (
                <p className="text-xs text-slate-600 italic">No matching chat logs</p>
              ) : (
                <ul className="space-y-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                  {searchResults.matchedSnippets.slice(0, 10).map((snip) => (
                    <li
                      key={snip.id}
                      onClick={() => onNavigateView('hierarchy')}
                      className="p-2.5 bg-void border border-white/10 hover:border-gold/30 rounded-sm cursor-pointer"
                    >
                      <div className="text-[10px] font-mono text-gold/80">
                        {snip.sourceFile} · {snip.category}
                      </div>
                      <p className="text-[11px] text-slate-300 line-clamp-2 mt-0.5">
                        {snip.snippet}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive AI + React .PNG Scene (Replaces Static Count Matrices) */}
      <InteractiveKnowledgeScene
        archive={archive}
        selectedType={selectedType}
        selectedStatus={selectedStatus}
        onSelectType={setSelectedType}
        onSelectStatus={setSelectedStatus}
        onInspectEntity={onInspectEntity}
        onUpdateEntity={onUpdateEntity}
        onUpdateArchive={onUpdateArchive}
        onOpenFullDoc={onOpenFullDoc}
      />

      {/* Custom User / AI Dashboard Modules */}
      {archive.appConfig?.customModules && archive.appConfig.customModules.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {archive.appConfig.customModules.map((mod) => (
            <div
              key={mod.id}
              className="p-5 bg-gold/[0.03] border border-gold/30 rounded-sm space-y-2"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono text-gold uppercase tracking-widest">
                  {mod.title}
                </h3>
                <span className="text-[10px] font-mono text-slate-500 uppercase">
                  Custom Module
                </span>
              </div>
              <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed font-mono">
                {mod.content}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Open Goals & Plans + Recent Activity Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Open Goals, Plans & Active Builds */}
        <div className="p-5 bg-white/[0.015] border border-white/10 rounded-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-mono text-gold/80 uppercase tracking-widest">
                Open Goals, Plans & Active Builds
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                Click artifact to inspect · Change status live
              </span>
            </div>

            {openGoalsAndPlans.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-6">
                No open goals or plans right now.
              </p>
            ) : (
              <ul className="space-y-2.5 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
                {openGoalsAndPlans.map((item) => (
                  <li
                    key={item.id}
                    className="p-3.5 bg-void border border-white/10 hover:border-white/20 rounded-sm flex items-start justify-between gap-3"
                  >
                    <img
                      src={renderDescriptionToTransparentPng(item)}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      onClick={() => onInspectEntity(item)}
                      className="w-12 h-12 object-contain shrink-0 cursor-pointer"
                    />
                    <div
                      onClick={() => onInspectEntity(item)}
                      className="cursor-pointer flex-grow min-w-0"
                    >
                      <div className="flex items-center gap-2 text-xs font-mono text-slate-400 mb-1">
                        <span className="text-gold">{item.type}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.lastSeen}</span>
                      </div>
                      <h4 className="text-sm font-semibold text-parchment hover:text-gold transition-colors truncate">
                        {item.name}
                      </h4>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-1">
                        {item.summary}
                      </p>
                    </div>

                    <select
                      value={item.status}
                      onChange={(e) =>
                        onUpdateEntity({
                          ...item,
                          status: e.target.value as EntityStatus,
                          lastSeen: new Date().toISOString().split('T')[0],
                        })
                      }
                      className="bg-void border border-white/15 rounded-sm px-2 py-1 text-[11px] font-mono text-slate-200 shrink-0 focus:outline-none focus:border-gold"
                    >
                      {ENTITY_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Recent Activity & Evolution Stream */}
        <div className="p-5 bg-white/[0.015] border border-white/10 rounded-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-mono text-gold/80 uppercase tracking-widest flex items-center gap-1.5">
                <ClockIcon className="w-3.5 h-3.5" />
                Recent Activity & Evolution
              </h3>
              <button
                onClick={() => onNavigateView('timeline')}
                className="text-xs font-mono text-gold hover:underline cursor-pointer"
              >
                Open Recursive Timeline →
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-6">
                No recent activity recorded yet.
              </p>
            ) : (
              <ul className="space-y-2.5 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
                {recentActivity.map((ent) => {
                  const latestVersion =
                    ent.versions && ent.versions.length > 0
                      ? ent.versions[ent.versions.length - 1]
                      : null;
                  return (
                    <li
                      key={ent.id}
                      onClick={() => onInspectEntity(ent)}
                      className="p-3.5 bg-void border border-white/10 hover:border-gold/30 rounded-sm cursor-pointer transition-colors flex items-start gap-3"
                    >
                      <img
                        src={renderDescriptionToTransparentPng(ent)}
                        alt={ent.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 object-contain shrink-0"
                      />
                      <div className="flex-grow min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400 mb-1">
                          <div>
                            <span className="text-gold">{ent.type}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{ent.status}</span>
                            {latestVersion && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="text-parchment">
                                  {latestVersion.version}
                                </span>
                              </>
                            )}
                          </div>
                          <span className="tabular-nums text-slate-500">
                            {ent.lastSeen}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-parchment truncate">
                          {ent.name}
                        </h4>
                        <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                          {latestVersion ? latestVersion.summary : ent.summary}
                        </p>
                        {ent.sourceFiles && ent.sourceFiles.length > 0 && (
                          <div className="text-[11px] font-mono text-slate-500 mt-1.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 truncate">
                              <FileTextIcon className="w-3 h-3 text-gold/60 shrink-0" />
                              <span className="truncate">
                                Sources: {ent.sourceFiles.join(', ')}
                              </span>
                            </div>
                            {onOpenFullDoc && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenFullDoc(ent.sourceFiles[0]);
                                }}
                                className="px-2 py-0.5 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-[9px] uppercase tracking-widest rounded-sm shrink-0 cursor-pointer"
                              >
                                View Full Doc
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Knowledge Entities Registry */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-2xl text-parchment">
              Visual Knowledge Artifacts & Blueprints
            </h3>
            <p className="text-xs text-slate-400">
              Each artifact is rendered as a transparent-background .PNG from its description. Click any card to inspect its components, conserved invariants, version history, and full source documents.
            </p>
          </div>
        </div>

        {filteredEntities.length === 0 ? (
          <div className="p-12 text-center bg-white/[0.01] border border-white/10 rounded-sm">
            <p className="text-sm text-slate-400">
              No entities match the selected filters.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredEntities.map((ent) => (
              <div
                key={ent.id}
                onClick={() => onInspectEntity(ent)}
                className="p-5 bg-white/[0.015] border border-white/10 hover:border-gold/35 rounded-sm cursor-pointer transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <img
                    src={renderDescriptionToTransparentPng(ent)}
                    alt={ent.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 object-contain shrink-0"
                  />
                  <div className="flex-grow min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400 mb-1.5">
                      <div>
                        <span className="text-gold font-semibold">{ent.type}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{ent.status}</span>
                      </div>
                      <span className="tabular-nums text-slate-500">
                        {ent.firstSeen} → {ent.lastSeen}
                      </span>
                    </div>

                    <h4 className="font-display text-2xl text-parchment truncate">
                      {ent.name}
                    </h4>
                    <p className="text-xs text-slate-300 mt-1.5 line-clamp-3 leading-relaxed">
                      {ent.summary}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 space-y-2">
                  {ent.components && ent.components.length > 0 && (
                    <div className="text-xs text-slate-400 truncate">
                      <span className="font-mono text-gold/80">Components: </span>
                      {ent.components.map((c) => c.name).join(' · ')}
                    </div>
                  )}
                  {ent.invariants && ent.invariants.length > 0 && (
                    <div className="text-xs text-slate-400 truncate">
                      <span className="font-mono text-gold/80">Invariants: </span>
                      {ent.invariants.map((i) => i.name).join(' · ')}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 pt-1">
                    <div className="flex flex-wrap items-center gap-2 truncate">
                      <span className="truncate">
                        Sources: {(ent.sourceFiles || []).join(', ') || 'Direct Entry'}
                      </span>
                    </div>
                    {onOpenFullDoc && ent.sourceFiles && ent.sourceFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenFullDoc(ent.sourceFiles[0]);
                        }}
                        className="px-2 py-0.5 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <FileTextIcon className="w-3 h-3" /> View Full Document
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
