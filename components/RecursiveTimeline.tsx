import React, { useState, useMemo } from 'react';
import type {
  Archive,
  BrainEntity,
  EntityComponent,
  EntityStatus,
  EntityType,
} from '../types';
import {
  ENTITY_STATUSES,
  ENTITY_TYPES,
  normalizeKey,
} from '../services/secondBrainService';
import { ChevronDownIcon, ClockIcon, SearchIcon } from './Icons';

interface RecursiveTimelineProps {
  archive: Archive;
  onInspectEntity: (entity: BrainEntity) => void;
}

interface RecursiveEntityNodeProps {
  entity: BrainEntity;
  allEntities: BrainEntity[];
  archive: Archive;
  depth: number;
  visitedIds: Set<string>;
  onInspectEntity: (entity: BrainEntity) => void;
}

const ComponentSubTimelineNode: React.FC<{
  component: EntityComponent;
  allEntities: BrainEntity[];
  archive: Archive;
  depth: number;
  visitedIds: Set<string>;
  onInspectEntity: (entity: BrainEntity) => void;
}> = ({
  component,
  allEntities,
  archive,
  depth,
  visitedIds,
  onInspectEntity,
}) => {
  const [expanded, setExpanded] = useState(false);

  const linkedEntity = useMemo(() => {
    if (component.entityId) {
      const byId = allEntities.find((e) => e.id === component.entityId);
      if (byId) return byId;
    }
    return allEntities.find(
      (e) => normalizeKey(e.name) === normalizeKey(component.name)
    );
  }, [component, allEntities]);

  // If this component resolves to a BrainEntity and hasn't been visited in this ancestor chain,
  // render the full RecursiveEntityNode so its versions and sub-components expand recursively!
  if (linkedEntity && !visitedIds.has(linkedEntity.id)) {
    const nextVisited = new Set(visitedIds);
    nextVisited.add(linkedEntity.id);
    return (
      <RecursiveEntityNode
        entity={linkedEntity}
        allEntities={allEntities}
        archive={archive}
        depth={depth}
        visitedIds={nextVisited}
        onInspectEntity={onInspectEntity}
      />
    );
  }

  const hasSubComponents =
    component.subComponents && component.subComponents.length > 0;

  return (
    <div className="relative pl-6 pt-3">
      <div className="p-3.5 bg-white/[0.015] border border-white/10 rounded-sm hover:border-gold/30 transition-colors">
        <div
          onClick={() => hasSubComponents && setExpanded(!expanded)}
          className={`flex items-start justify-between gap-4 ${
            hasSubComponents ? 'cursor-pointer' : ''
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400 mb-1">
              <span className="text-gold/80">Component</span>
              {component.status && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{component.status}</span>
                </>
              )}
              {component.firstSeen && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{component.firstSeen}</span>
                </>
              )}
              {hasSubComponents && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-gold">
                    {component.subComponents!.length} sub-parts
                  </span>
                </>
              )}
            </div>
            <h4 className="text-sm font-semibold text-parchment">
              {component.name}
            </h4>
            <p className="text-xs text-slate-400 mt-1">
              {component.description}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {linkedEntity && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectEntity(linkedEntity);
                }}
                className="px-2.5 py-1 text-[11px] font-mono text-gold border border-gold/30 rounded-sm hover:bg-gold/10 whitespace-nowrap"
              >
                Inspect
              </button>
            )}
            {hasSubComponents && (
              <ChevronDownIcon
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  expanded ? 'rotate-180 text-gold' : ''
                }`}
              />
            )}
          </div>
        </div>

        {expanded && hasSubComponents && (
          <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
            {component.subComponents!.map((sub) => (
              <ComponentSubTimelineNode
                key={sub.id}
                component={sub}
                allEntities={allEntities}
                archive={archive}
                depth={depth + 1}
                visitedIds={visitedIds}
                onInspectEntity={onInspectEntity}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const RecursiveEntityNode: React.FC<RecursiveEntityNodeProps> = ({
  entity,
  allEntities,
  archive,
  depth,
  visitedIds,
  onInspectEntity,
}) => {
  const [isExpanded, setIsExpanded] = useState(depth === 0 ? false : false);
  const [selectedVersionIdx, setSelectedVersionIdx] = useState<number | null>(
    null
  );

  // Combine explicit entity.components with any entities connected via `part of` or `uses`
  const derivedComponents = useMemo(() => {
    const comps: EntityComponent[] = [...(entity.components || [])];
    const existingNames = new Set(comps.map((c) => normalizeKey(c.name)));

    (archive.connections || []).forEach((conn) => {
      // If another entity is `part of` this entity, or this entity `uses` / `builds on` another entity
      let childId: string | null = null;
      if (conn.targetId === entity.id && conn.relationType === 'part of') {
        childId = conn.sourceId;
      } else if (
        conn.sourceId === entity.id &&
        (conn.relationType === 'uses' || conn.relationType === 'builds on')
      ) {
        childId = conn.targetId;
      }

      if (childId && !visitedIds.has(childId)) {
        const targetEnt = allEntities.find((e) => e.id === childId);
        if (targetEnt && !existingNames.has(normalizeKey(targetEnt.name))) {
          existingNames.add(normalizeKey(targetEnt.name));
          comps.push({
            id: `derived-${targetEnt.id}`,
            name: targetEnt.name,
            description: targetEnt.summary,
            entityId: targetEnt.id,
            status: targetEnt.status,
            firstSeen: targetEnt.firstSeen,
          });
        }
      }
    });

    return comps;
  }, [entity, archive.connections, allEntities, visitedIds]);

  const versions = entity.versions || [];

  return (
    <div className={depth > 0 ? 'relative pl-6 pt-3' : 'mb-4'}>
      <div
        className={`bg-void border rounded-sm transition-colors ${
          isExpanded
            ? 'border-gold/40 bg-white/[0.02]'
            : 'border-white/10 hover:border-white/25'
        }`}
      >
        {/* Main Entity Timeline Header */}
        <div
          onClick={() => setIsExpanded(!isExpanded)}
          className="p-4 sm:p-5 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
              <span className="text-gold font-medium">{entity.type}</span>
              <span aria-hidden="true">·</span>
              <span>Status: {entity.status}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {entity.firstSeen} → {entity.lastSeen}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {versions.length} {versions.length === 1 ? 'version' : 'versions'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-parchment">
                {derivedComponents.length}{' '}
                {derivedComponents.length === 1 ? 'component' : 'components'}
              </span>
            </div>

            <h3 className="font-display text-xl sm:text-2xl text-parchment">
              {depth > 0 && (
                <span className="text-xs font-mono text-gold/70 mr-2">
                  L{depth}
                </span>
              )}
              {entity.name}
            </h3>
            <p className="text-xs text-slate-400 line-clamp-2 max-w-3xl">
              {entity.summary}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onInspectEntity(entity);
              }}
              className="px-3 py-1.5 bg-white/5 hover:bg-gold/15 border border-white/10 hover:border-gold/40 text-xs font-mono text-slate-200 hover:text-gold rounded-sm transition-colors whitespace-nowrap"
            >
              Inspect Dossier
            </button>
            <div className="flex items-center gap-1.5 text-xs font-mono text-gold/80 whitespace-nowrap">
              <span>{isExpanded ? 'Collapse' : 'Drill Down'}</span>
              <ChevronDownIcon
                className={`w-4 h-4 transition-transform ${
                  isExpanded ? 'rotate-180 text-gold' : ''
                }`}
              />
            </div>
          </div>
        </div>

        {/* Expanded Section: Version Evolution + Recursive Component Sub-Timeline */}
        {isExpanded && (
          <div className="px-4 sm:px-6 pb-5 pt-3 border-t border-white/10 space-y-6">
            {/* 1. Version-by-Version Evolution Track */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-mono text-gold/80 uppercase tracking-widest flex items-center gap-1.5">
                  <ClockIcon className="w-3.5 h-3.5" />
                  Version Evolution History ({versions.length})
                </h4>
                {entity.invariants && entity.invariants.length > 0 && (
                  <span className="text-xs font-mono text-slate-400">
                    Conserved Invariants:{' '}
                    {entity.invariants.map((i) => i.name).join(' · ')}
                  </span>
                )}
              </div>

              {/* Version Stepper */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {versions.map((ver, idx) => {
                  const isSelected = selectedVersionIdx === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() =>
                        setSelectedVersionIdx(isSelected ? null : idx)
                      }
                      className={`p-3 rounded-sm border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-gold/10 border-gold/40'
                          : 'bg-white/[0.015] border-white/10 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono mb-1">
                        <span className="text-gold font-semibold">
                          {ver.version}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          {ver.date}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200 line-clamp-2">
                        {ver.summary}
                      </p>
                      {ver.sourceFile && (
                        <p className="text-[11px] font-mono text-slate-500 mt-1.5 truncate">
                          Source: {ver.sourceFile}
                        </p>
                      )}
                      {isSelected && ver.changes && ver.changes.length > 0 && (
                        <ul className="mt-2 pt-2 border-t border-white/10 text-[11px] text-slate-300 space-y-1 list-disc list-inside">
                          {ver.changes.map((c, cIdx) => (
                            <li key={cIdx}>{c}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. Recursive Component Sub-Timeline */}
            <div>
              <h4 className="text-xs font-mono text-gold/80 uppercase tracking-widest mb-2">
                Component Sub-Timeline ({derivedComponents.length}) — Click any component to expand recursively
              </h4>

              {derivedComponents.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">
                  Atomic entity (no child components recorded).
                </p>
              ) : (
                <div className="border-t border-white/5 pt-2 space-y-2">
                  {derivedComponents.map((comp) => (
                    <ComponentSubTimelineNode
                      key={comp.id}
                      component={comp}
                      allEntities={allEntities}
                      archive={archive}
                      depth={depth + 1}
                      visitedIds={visitedIds}
                      onInspectEntity={onInspectEntity}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const RecursiveTimeline: React.FC<RecursiveTimelineProps> = ({
  archive,
  onInspectEntity,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<EntityType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<EntityStatus | 'all'>('all');
  const [sortBy, setSortBy] = useState<'firstSeen' | 'lastSeen' | 'versions'>(
    'lastSeen'
  );

  const filteredEntities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (archive.entities || [])
      .filter((ent) => {
        if (typeFilter !== 'all' && ent.type !== typeFilter) return false;
        if (statusFilter !== 'all' && ent.status !== statusFilter) return false;
        if (q) {
          const matchesName = ent.name.toLowerCase().includes(q);
          const matchesSummary = ent.summary.toLowerCase().includes(q);
          const matchesComp = (ent.components || []).some((c) =>
            c.name.toLowerCase().includes(q)
          );
          return matchesName || matchesSummary || matchesComp;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'versions') {
          return (b.versions?.length || 0) - (a.versions?.length || 0);
        }
        if (sortBy === 'firstSeen') {
          return (a.firstSeen || '').localeCompare(b.firstSeen || '');
        }
        return (b.lastSeen || '').localeCompare(a.lastSeen || '');
      });
  }, [archive.entities, searchQuery, typeFilter, statusFilter, sortBy]);

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl text-parchment tracking-tight">
            Recursive Creation & Evolution Timeline
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Inspect how each entity evolved version by version, and click any entity to recursively drill down into the creation timeline of its components.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <SearchIcon className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter timeline..."
              className="bg-void border border-white/10 rounded-sm pl-8 pr-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-gold/50"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as EntityType | 'all')}
            className="bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs font-mono text-slate-300"
          >
            <option value="all">All Types</option>
            {ENTITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as EntityStatus | 'all')
            }
            className="bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs font-mono text-slate-300"
          >
            <option value="all">All Statuses</option>
            {ENTITY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'firstSeen' | 'lastSeen' | 'versions')
            }
            className="bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs font-mono text-gold"
          >
            <option value="lastSeen">Sort: Latest Activity</option>
            <option value="firstSeen">Sort: First Created</option>
            <option value="versions">Sort: Most Versions</option>
          </select>
        </div>
      </div>

      {filteredEntities.length === 0 ? (
        <div className="p-12 text-center bg-white/[0.01] border border-white/10 rounded-sm">
          <p className="text-sm text-slate-400">
            No timeline entities match the current filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEntities.map((ent) => (
            <RecursiveEntityNode
              key={ent.id}
              entity={ent}
              allEntities={archive.entities || []}
              archive={archive}
              depth={0}
              visitedIds={new Set([ent.id])}
              onInspectEntity={onInspectEntity}
            />
          ))}
        </div>
      )}
    </div>
  );
};
