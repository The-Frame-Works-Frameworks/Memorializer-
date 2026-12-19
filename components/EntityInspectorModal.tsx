import React, { useState } from 'react';
import type {
  Archive,
  BrainEntity,
  EntityComponent,
  EntityConnection,
  EntityInvariant,
  EntityStatus,
  EntityType,
  RelationType,
} from '../types';
import {
  ENTITY_STATUSES,
  ENTITY_TYPES,
  RELATION_TYPES,
} from '../services/secondBrainService';
import { XMarkIcon, PlusIcon, TrashIcon, EditIcon, FileTextIcon } from './Icons';

interface EntityInspectorModalProps {
  entity: BrainEntity;
  archive: Archive;
  onClose: () => void;
  onSelectEntity: (entityId: string) => void;
  onUpdateEntity: (updated: BrainEntity) => void;
  onDeleteEntity?: (entityId: string) => void;
  onAddConnection?: (conn: EntityConnection) => void;
  onDeleteConnection?: (connId: string) => void;
  onOpenFullDoc?: (fileName: string) => void;
}

export const EntityInspectorModal: React.FC<EntityInspectorModalProps> = ({
  entity,
  archive,
  onClose,
  onSelectEntity,
  onUpdateEntity,
  onDeleteEntity,
  onAddConnection,
  onDeleteConnection,
  onOpenFullDoc,
}) => {
  const allEntityTypes = Array.from(
    new Set([...ENTITY_TYPES, ...(archive.appConfig?.customEntityTypes || [])])
  );
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [draftName, setDraftName] = useState(entity.name);
  const [draftSummary, setDraftSummary] = useState(entity.summary);
  const [draftFirstSeen, setDraftFirstSeen] = useState(entity.firstSeen);
  const [draftLastSeen, setDraftLastSeen] = useState(entity.lastSeen);

  // Add Component state
  const [newCompName, setNewCompName] = useState('');
  const [newCompDesc, setNewCompDesc] = useState('');
  const [newCompLinkedEntityId, setNewCompLinkedEntityId] = useState('');

  // Add Invariant state
  const [newInvName, setNewInvName] = useState('');
  const [newInvRule, setNewInvRule] = useState('');
  const [newInvKind, setNewInvKind] = useState<'principle' | 'rule' | 'quantity'>('principle');

  // Add Version state
  const [newVerLabel, setNewVerLabel] = useState('');
  const [newVerSummary, setNewVerSummary] = useState('');

  // Add Connection state
  const [newConnTargetId, setNewConnTargetId] = useState('');
  const [newConnType, setNewConnType] = useState<RelationType>('builds on');
  const [newConnDesc, setNewConnDesc] = useState('');

  const outgoingConnections = (archive.connections || []).filter(
    (c) => c.sourceId === entity.id
  );
  const incomingConnections = (archive.connections || []).filter(
    (c) => c.targetId === entity.id
  );
  const sourceSnippets = (archive.globalInventory || []).filter((s) =>
    entity.sourceSnippetIds?.includes(s.id)
  );

  const handleSaveBasic = () => {
    onUpdateEntity({
      ...entity,
      name: draftName.trim() || entity.name,
      summary: draftSummary.trim() || entity.summary,
      firstSeen: draftFirstSeen || entity.firstSeen,
      lastSeen: draftLastSeen || entity.lastSeen,
    });
    setIsEditingSummary(false);
  };

  const handleAddComponent = () => {
    if (!newCompName.trim()) return;
    const linked = archive.entities.find((e) => e.id === newCompLinkedEntityId);
    const comp: EntityComponent = {
      id: `comp-${Date.now()}`,
      name: newCompName.trim(),
      description: newCompDesc.trim() || linked?.summary.slice(0, 120) || 'Component module',
      entityId: newCompLinkedEntityId || undefined,
      status: linked?.status || 'in progress',
      firstSeen: linked?.firstSeen || entity.firstSeen,
    };
    onUpdateEntity({
      ...entity,
      components: [...(entity.components || []), comp],
    });
    setNewCompName('');
    setNewCompDesc('');
    setNewCompLinkedEntityId('');
  };

  const handleRemoveComponent = (compId: string) => {
    onUpdateEntity({
      ...entity,
      components: entity.components.filter((c) => c.id !== compId),
    });
  };

  const handleAddInvariant = () => {
    if (!newInvName.trim() || !newInvRule.trim()) return;
    const inv: EntityInvariant = {
      id: `inv-${Date.now()}`,
      name: newInvName.trim(),
      rule: newInvRule.trim(),
      kind: newInvKind,
    };
    onUpdateEntity({
      ...entity,
      invariants: [...(entity.invariants || []), inv],
    });
    setNewInvName('');
    setNewInvRule('');
  };

  const handleRemoveInvariant = (invId: string) => {
    onUpdateEntity({
      ...entity,
      invariants: entity.invariants.filter((i) => i.id !== invId),
    });
  };

  const handleAddVersion = () => {
    if (!newVerSummary.trim()) return;
    const today = new Date().toISOString().split('T')[0];
    const nextVer = {
      version: newVerLabel.trim() || `v${(entity.versions?.length || 0) + 1}.0`,
      date: today,
      summary: newVerSummary.trim(),
      changes: [newVerSummary.trim()],
      sourceFile: 'Manual Entry',
    };
    onUpdateEntity({
      ...entity,
      lastSeen: today,
      versions: [...(entity.versions || []), nextVer],
    });
    setNewVerLabel('');
    setNewVerSummary('');
  };

  const handleCreateConnection = () => {
    if (!newConnTargetId || !onAddConnection) return;
    onAddConnection({
      id: `conn-${entity.id}-${newConnTargetId}-${Date.now()}`,
      sourceId: entity.id,
      targetId: newConnTargetId,
      relationType: newConnType,
      description: newConnDesc.trim() || undefined,
    });
    setNewConnTargetId('');
    setNewConnDesc('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-4xl bg-void border border-white/10 rounded-sm shadow-2xl overflow-hidden my-8 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-white/10 flex items-start justify-between gap-4 bg-white/[0.01]">
          <div className="flex-grow">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400 mb-2">
              <select
                value={entity.type}
                onChange={(e) =>
                  onUpdateEntity({ ...entity, type: e.target.value as EntityType })
                }
                className="bg-void border border-white/10 text-gold px-2 py-1 rounded-sm text-xs font-mono focus:outline-none focus:border-gold/50"
              >
                {allEntityTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <span aria-hidden="true">·</span>
              <select
                value={entity.status}
                onChange={(e) =>
                  onUpdateEntity({
                    ...entity,
                    status: e.target.value as EntityStatus,
                  })
                }
                className="bg-void border border-white/10 text-slate-200 px-2 py-1 rounded-sm text-xs font-mono focus:outline-none focus:border-gold/50"
              >
                {ENTITY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    Status: {s}
                  </option>
                ))}
              </select>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">First seen {entity.firstSeen}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Last seen {entity.lastSeen}</span>
              {entity.readOnly && (
                <span className="px-2 py-0.5 text-[10px] uppercase tracking-wider bg-sky-950/70 border border-sky-400/50 text-sky-300 rounded-sm">
                  Read-Only Reference
                </span>
              )}
              {entity.verificationBadge === 'unverified physics claim' && (
                <span className="px-2 py-0.5 text-[10px] uppercase tracking-wider bg-amber-950/80 border border-amber-400/60 text-amber-300 font-bold rounded-sm">
                  ⚠ unverified physics claim
                </span>
              )}
            </div>

            {isEditingSummary && !entity.readOnly ? (
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full font-display text-2xl sm:text-3xl text-parchment bg-void border border-gold/30 px-3 py-1.5 rounded-sm focus:outline-none"
              />
            ) : (
              <h2 className="font-display text-2xl sm:text-3xl text-parchment tracking-tight">
                {entity.name}
              </h2>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!entity.readOnly && (
              <button
                onClick={() =>
                  isEditingSummary ? handleSaveBasic() : setIsEditingSummary(true)
                }
                className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-slate-300 rounded-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <EditIcon className="w-3.5 h-3.5" />
                {isEditingSummary ? 'Save' : 'Edit'}
              </button>
            )}
            {onDeleteEntity && !entity.readOnly && (
              <button
                onClick={() => {
                  onDeleteEntity(entity.id);
                  onClose();
                }}
                className="p-1.5 text-slate-500 hover:text-red-400 border border-transparent hover:border-red-500/30 rounded-sm transition-colors"
                title="Delete Entity"
              >
                <TrashIcon className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-8 custom-scrollbar">
          {/* Summary */}
          <section>
            <h3 className="text-xs font-mono text-gold/80 uppercase tracking-widest mb-2">
              Summary
            </h3>
            {isEditingSummary ? (
              <div className="space-y-3">
                <textarea
                  value={draftSummary}
                  onChange={(e) => setDraftSummary(e.target.value)}
                  className="w-full h-28 bg-void border border-gold/30 rounded-sm p-3 text-sm text-slate-200 focus:outline-none"
                />
                <div className="flex flex-wrap gap-4 text-xs font-mono">
                  <label className="flex items-center gap-2 text-slate-400">
                    First Seen:
                    <input
                      type="date"
                      value={draftFirstSeen}
                      onChange={(e) => setDraftFirstSeen(e.target.value)}
                      className="bg-void border border-white/10 px-2 py-1 rounded-sm text-slate-200"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-slate-400">
                    Last Seen:
                    <input
                      type="date"
                      value={draftLastSeen}
                      onChange={(e) => setDraftLastSeen(e.target.value)}
                      className="bg-void border border-white/10 px-2 py-1 rounded-sm text-slate-200"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                {entity.summary}
              </p>
            )}
          </section>

          {/* Completion & Agent Notes */}
          {(entity.completionPct !== undefined ||
            (entity.notes && entity.notes.length > 0)) && (
            <section className="p-4 bg-white/[0.02] border border-gold/25 rounded-sm space-y-3">
              {entity.completionPct !== undefined && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-gold uppercase tracking-widest">
                    Work Queue Completion: {entity.completionPct}%
                  </span>
                  {entity.completionEvidence && (
                    <span className="text-slate-400">
                      Evidence: {entity.completionEvidence}
                    </span>
                  )}
                </div>
              )}
              {entity.notes && entity.notes.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
                    Thinking Agent Notes ({entity.notes.length})
                  </div>
                  {entity.notes.map((n) => (
                    <div
                      key={n.id}
                      className="p-3 bg-void border border-white/10 rounded-sm text-xs font-mono text-slate-300 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] text-gold">
                        <span>{n.authorAgent || 'Thinking Agent'}</span>
                        <span className="text-slate-500">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {n.markdown}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Two-Column: Components & Invariants */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Components */}
            <section className="p-4 bg-white/[0.015] border border-white/10 rounded-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-mono text-gold/80 uppercase tracking-widest">
                    Components ({entity.components?.length || 0})
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Parts this entity is built from
                  </span>
                </div>

                {(!entity.components || entity.components.length === 0) ? (
                  <p className="text-xs text-slate-500 italic py-3">
                    No structural components recorded yet.
                  </p>
                ) : (
                  <ul className="space-y-2.5 mb-4">
                    {entity.components.map((comp) => {
                      const linkedEntity = comp.entityId
                        ? archive.entities.find((e) => e.id === comp.entityId)
                        : undefined;
                      return (
                        <li
                          key={comp.id}
                          className="p-3 bg-void border border-white/5 rounded-sm flex items-start justify-between gap-2"
                        >
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              {linkedEntity ? (
                                <button
                                  onClick={() => onSelectEntity(linkedEntity.id)}
                                  className="text-xs font-semibold text-gold hover:underline text-left"
                                >
                                  {comp.name} →
                                </button>
                              ) : (
                                <span className="text-xs font-semibold text-slate-200">
                                  {comp.name}
                                </span>
                              )}
                              {comp.status && (
                                <span className="text-[11px] font-mono text-slate-500">
                                  · {comp.status}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-400 mt-1">
                              {comp.description}
                            </p>
                            {comp.subComponents && comp.subComponents.length > 0 && (
                              <div className="mt-2 pt-2 border-t border-white/5 text-[11px] text-slate-400 space-y-1">
                                {comp.subComponents.map((sub) => (
                                  <div key={sub.id}>
                                    <span className="text-slate-300">{sub.name}</span>
                                    <span aria-hidden="true"> · </span>
                                    <span>{sub.description}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => handleRemoveComponent(comp.id)}
                            className="text-slate-600 hover:text-red-400 p-1"
                            title="Remove component"
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="pt-3 border-t border-white/10 space-y-2">
                <input
                  type="text"
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  placeholder="Add component name..."
                  className="w-full bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-gold/40"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCompDesc}
                    onChange={(e) => setNewCompDesc(e.target.value)}
                    placeholder="Description..."
                    className="flex-grow bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-gold/40"
                  />
                  <select
                    value={newCompLinkedEntityId}
                    onChange={(e) => setNewCompLinkedEntityId(e.target.value)}
                    className="bg-void border border-white/10 rounded-sm px-2 py-1.5 text-xs text-slate-300 max-w-[140px]"
                  >
                    <option value="">Link Entity (opt)</option>
                    {archive.entities
                      .filter((e) => e.id !== entity.id)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                  </select>
                  <button
                    onClick={handleAddComponent}
                    className="px-3 py-1.5 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-xs font-mono rounded-sm whitespace-nowrap"
                  >
                    Add
                  </button>
                </div>
              </div>
            </section>

            {/* Invariants */}
            <section className="p-4 bg-white/[0.015] border border-white/10 rounded-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-mono text-gold/80 uppercase tracking-widest">
                    Invariants ({entity.invariants?.length || 0})
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Conserved rules, principles & quantities
                  </span>
                </div>

                {(!entity.invariants || entity.invariants.length === 0) ? (
                  <p className="text-xs text-slate-500 italic py-3">
                    No core invariants defined yet.
                  </p>
                ) : (
                  <ul className="space-y-2.5 mb-4">
                    {entity.invariants.map((inv) => (
                      <li
                        key={inv.id}
                        className="p-3 bg-void border border-white/5 rounded-sm flex items-start justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-parchment">
                              {inv.name}
                            </span>
                            {inv.kind && (
                              <span className="text-[11px] font-mono text-gold/70">
                                · {inv.kind}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 mt-1">{inv.rule}</p>
                        </div>
                        <button
                          onClick={() => handleRemoveInvariant(inv.id)}
                          className="text-slate-600 hover:text-red-400 p-1"
                          title="Remove invariant"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newInvName}
                    onChange={(e) => setNewInvName(e.target.value)}
                    placeholder="Invariant name..."
                    className="flex-grow bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-gold/40"
                  />
                  <select
                    value={newInvKind}
                    onChange={(e) =>
                      setNewInvKind(e.target.value as 'principle' | 'rule' | 'quantity')
                    }
                    className="bg-void border border-white/10 rounded-sm px-2 py-1.5 text-xs text-slate-300"
                  >
                    <option value="principle">Principle</option>
                    <option value="rule">Rule</option>
                    <option value="quantity">Quantity</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newInvRule}
                    onChange={(e) => setNewInvRule(e.target.value)}
                    placeholder="Core invariant statement that stays constant..."
                    className="flex-grow bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-gold/40"
                  />
                  <button
                    onClick={handleAddInvariant}
                    className="px-3 py-1.5 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-xs font-mono rounded-sm whitespace-nowrap"
                  >
                    Add
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Connections */}
          <section className="p-4 bg-white/[0.015] border border-white/10 rounded-sm">
            <h3 className="text-xs font-mono text-gold/80 uppercase tracking-widest mb-3">
              Relational Connections ({outgoingConnections.length + incomingConnections.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <h4 className="text-[11px] font-mono text-slate-500 mb-2">
                  Outgoing Relations
                </h4>
                {outgoingConnections.length === 0 ? (
                  <p className="text-xs text-slate-600 italic">None</p>
                ) : (
                  <ul className="space-y-1.5">
                    {outgoingConnections.map((conn) => {
                      const target = archive.entities.find(
                        (e) => e.id === conn.targetId
                      );
                      if (!target) return null;
                      return (
                        <li
                          key={conn.id}
                          className="p-2 bg-void border border-white/5 rounded-sm flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-mono text-gold/80">
                              {conn.relationType}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <button
                              onClick={() => onSelectEntity(target.id)}
                              className="text-parchment hover:text-gold hover:underline font-medium"
                            >
                              {target.name}
                            </button>
                            {conn.description && (
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {conn.description}
                              </p>
                            )}
                          </div>
                          {onDeleteConnection && (
                            <button
                              onClick={() => onDeleteConnection(conn.id)}
                              className="text-slate-600 hover:text-red-400 p-1"
                            >
                              <TrashIcon className="w-3 h-3" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="text-[11px] font-mono text-slate-500 mb-2">
                  Incoming Relations
                </h4>
                {incomingConnections.length === 0 ? (
                  <p className="text-xs text-slate-600 italic">None</p>
                ) : (
                  <ul className="space-y-1.5">
                    {incomingConnections.map((conn) => {
                      const source = archive.entities.find(
                        (e) => e.id === conn.sourceId
                      );
                      if (!source) return null;
                      return (
                        <li
                          key={conn.id}
                          className="p-2 bg-void border border-white/5 rounded-sm flex items-center justify-between text-xs"
                        >
                          <div>
                            <button
                              onClick={() => onSelectEntity(source.id)}
                              className="text-parchment hover:text-gold hover:underline font-medium"
                            >
                              {source.name}
                            </button>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono text-gold/80">
                              {conn.relationType}
                            </span>
                            <span> this</span>
                          </div>
                          {onDeleteConnection && (
                            <button
                              onClick={() => onDeleteConnection(conn.id)}
                              className="text-slate-600 hover:text-red-400 p-1"
                            >
                              <TrashIcon className="w-3 h-3" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            {onAddConnection && (
              <div className="pt-3 border-t border-white/10 flex flex-wrap gap-2 items-center">
                <select
                  value={newConnType}
                  onChange={(e) => setNewConnType(e.target.value as RelationType)}
                  className="bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs font-mono text-gold"
                >
                  {RELATION_TYPES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={newConnTargetId}
                  onChange={(e) => setNewConnTargetId(e.target.value)}
                  className="bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs text-slate-200 flex-grow"
                >
                  <option value="">Select target entity...</option>
                  {archive.entities
                    .filter((e) => e.id !== entity.id)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.type})
                      </option>
                    ))}
                </select>
                <input
                  type="text"
                  value={newConnDesc}
                  onChange={(e) => setNewConnDesc(e.target.value)}
                  placeholder="Optional note..."
                  className="bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs text-slate-200"
                />
                <button
                  onClick={handleCreateConnection}
                  className="px-3 py-1.5 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-xs font-mono rounded-sm whitespace-nowrap"
                >
                  Connect
                </button>
              </div>
            )}
          </section>

          {/* Version History */}
          <section className="p-4 bg-white/[0.015] border border-white/10 rounded-sm">
            <h3 className="text-xs font-mono text-gold/80 uppercase tracking-widest mb-3">
              Version Evolution ({entity.versions?.length || 0})
            </h3>
            <div className="space-y-3 mb-4">
              {(entity.versions || []).map((ver, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-void border border-white/5 rounded-sm"
                >
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-400 mb-1">
                    <span className="text-gold font-semibold">{ver.version}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{ver.date}</span>
                    {ver.sourceFile && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{ver.sourceFile}</span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-200">{ver.summary}</p>
                  {ver.changes && ver.changes.length > 0 && (
                    <ul className="mt-1.5 space-y-0.5 text-[11px] text-slate-400 list-disc list-inside">
                      {ver.changes.map((ch, cIdx) => (
                        <li key={cIdx}>{ch}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-white/10 flex flex-wrap gap-2">
              <input
                type="text"
                value={newVerLabel}
                onChange={(e) => setNewVerLabel(e.target.value)}
                placeholder={`v${(entity.versions?.length || 0) + 1}.0`}
                className="w-24 bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs font-mono text-slate-200"
              />
              <input
                type="text"
                value={newVerSummary}
                onChange={(e) => setNewVerSummary(e.target.value)}
                placeholder="Log new version evolution or milestone..."
                className="flex-grow bg-void border border-white/10 rounded-sm px-2.5 py-1.5 text-xs text-slate-200"
              />
              <button
                onClick={handleAddVersion}
                className="px-3 py-1.5 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-xs font-mono rounded-sm whitespace-nowrap flex items-center gap-1"
              >
                <PlusIcon className="w-3.5 h-3.5" /> Log Version
              </button>
            </div>
          </section>

          {/* Source Files & Linked Chat Snippets */}
          <section>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-xs font-mono text-gold/80 uppercase tracking-widest">
                Source Files & Chat Logs ({entity.sourceFiles?.length || 0} files ·{' '}
                {sourceSnippets.length} snippets)
              </h3>
              {onOpenFullDoc && entity.sourceFiles && entity.sourceFiles.length > 0 && (
                <button
                  onClick={() => onOpenFullDoc(entity.sourceFiles[0])}
                  className="px-2.5 py-1 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-[10px] font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileTextIcon className="w-3 h-3" />
                  View Full Document
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-mono text-slate-400 mb-3">
              {(entity.sourceFiles || []).map((sf, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 bg-white/[0.02] border border-white/10 px-2.5 py-1 rounded-sm"
                >
                  <FileTextIcon className="w-3.5 h-3.5 text-gold/70" />
                  <span>{sf}</span>
                  {onOpenFullDoc && (
                    <button
                      onClick={() => onOpenFullDoc(sf)}
                      className="ml-1 px-1.5 py-0.5 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-[9px] uppercase tracking-widest rounded-sm transition-colors cursor-pointer"
                    >
                      View Full Doc
                    </button>
                  )}
                </div>
              ))}
            </div>
            {sourceSnippets.length > 0 && (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1 custom-scrollbar">
                {sourceSnippets.map((snip) => (
                  <div
                    key={snip.id}
                    className="p-3 bg-white/[0.02] border border-white/5 rounded-sm text-xs font-mono text-slate-400"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-1">
                      <span>
                        {snip.sourceFile} · {snip.category}
                      </span>
                      {onOpenFullDoc && (
                        <button
                          onClick={() => onOpenFullDoc(snip.sourceFile)}
                          className="text-[10px] text-gold hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <FileTextIcon className="w-3 h-3" /> View Full Document
                        </button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-slate-300">
                      {snip.snippet}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
