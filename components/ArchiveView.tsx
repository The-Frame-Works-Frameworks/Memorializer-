import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import JSZip from 'jszip';
import type {
  Archive,
  BrainEntity,
  Category,
  ConversationSnippet,
  EntityConnection,
  SubCategory,
  ModelLayerStatus,
  ConversationLogSummary,
  ConversationDeliverable,
  KnowledgeDeltaEdge,
  WorkItem,
} from '../types';
import { NetworkGraph } from './NetworkGraph';
import { DynamicWorkspaceView, type DynamicManifestId } from './DynamicWorkspaceView';
import { PropagationStudioView } from './PropagationStudioView';
import { DocumentFullTextSearchPanel } from './DocumentFullTextSearchPanel';
import { useInfiniteScrollList } from '../hooks/useInfiniteScrollList';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { ChatPanel } from './ChatPanel';
import { DashboardView } from './DashboardView';
import { RecursiveTimeline } from './RecursiveTimeline';
import { EntityInspectorModal } from './EntityInspectorModal';
import { FullDocumentModal } from './FullDocumentModal';
import { SelfModifyModal } from './SelfModifyModal';
import { MultimodalStudioModal } from './MultimodalStudioModal';
import { ThreeKnowledgeScene } from './ThreeKnowledgeScene';
import { WorkQueueView } from './WorkQueueView';
import { AgentsView } from './AgentsView';
import { VaultView } from './VaultView';
import { UpgradeNexusView } from './UpgradeNexusView';
import { AxiomaticSynthesisView } from './AxiomaticSynthesisView';
import { RiftMemoryLatticeView } from './RiftMemoryLatticeView';
import { HopfManifoldConsole } from './HopfManifoldConsole';
import { ConnectorsHubView } from './ConnectorsHubView';
import { WebAgentPagerView } from './WebAgentPagerView';
import { MasterPromptModal } from './MasterPromptModal';
import { DeliverableMonolithModal } from './DeliverableMonolithModal';
import {
  LeftIntakeStickyPanel,
  RightAgentTaskStickyPanel,
  MobileTelemetryStrip,
} from './SideTelemetryRails';
import { autoCluster, synthesizeSecondBrainFromArchive } from '../services/geminiService';
import {
  enrichCrossReferences,
  ensureSecondBrainPopulated,
} from '../services/secondBrainService';
import {
  mergeExtractedReplyIntoArchive,
  queueExtensionPromptTask,
  registerPhoneDaemonPairing,
} from '../services/agentWebCapabilitiesService';
import { 
    FolderIcon, DatabaseIcon, ListIcon, ChevronDownIcon, 
    SearchIcon, RocketIcon, TrashIcon, DownloadIcon, 
    EditIcon, PlusIcon, ChatBubbleIcon, ClockIcon, ShareIcon, 
    ChartNetworkIcon, FilterIcon, FileTextIcon, LockClosedIcon,
    SparklesIcon, LayersIcon, ZapIcon, NetworkIcon, GlobeIcon, CpuIcon, TerminalIcon
} from './Icons';

interface ArchiveViewProps {
  archive: Archive;
  userId?: string | null;
  modelStatus?: ModelLayerStatus | null;
  onRefreshModelStatus?: () => void;
  onOpenPlainJsonApi?: () => void;
  onArchiveUpdate?: (archive: Archive) => void;
  onOpenIngest?: () => void;
  onOpenRiftThreshold?: () => void;
  showRoutingOnMount?: boolean;
  initialViewMode?: 'dynamic' | 'lattice' | 'dashboard' | 'axiomatic';
  openDeliverablesSignal?: number;
  openChatSignal?: number;
  requestedManifestSignal?: { id: DynamicManifestId; nonce: number } | null;
}

const SnippetCard: React.FC<{
    snippet: ConversationSnippet;
    isEditingGlobal: boolean;
    onUpdate: (s: ConversationSnippet) => void;
    onOpenFullDoc?: (fileName: string) => void;
    searchQuery?: string;
}> = ({ snippet, isEditingGlobal, onUpdate, onOpenFullDoc, searchQuery }) => {
    const [showVersions, setShowVersions] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [text, setText] = useState(snippet.snippet);

    const getCategoryStyles = (cat: string) => {
        switch (cat) {
            case 'prompt': return 'border-emerald-500/30 bg-emerald-900/20 text-emerald-400';
            case 'response': return 'border-indigo-500/30 bg-indigo-900/20 text-indigo-400';
            case 'insight': return 'border-amber-500/30 bg-amber-900/20 text-amber-400';
            case 'code': return 'border-rose-500/30 bg-rose-900/20 font-mono text-rose-400';
            case 'white_paper': return 'border-slate-400/30 bg-slate-800/20 text-slate-300';
            case 'theory': return 'border-fuchsia-500/30 bg-fuchsia-900/20 text-fuchsia-400';
            case 'construct': return 'border-cyan-500/30 bg-cyan-900/20 text-cyan-400';
            case 'tool': return 'border-orange-500/30 bg-orange-900/20 text-orange-400';
            case 'business_idea': return 'border-lime-500/30 bg-lime-900/20 text-lime-400';
            case 'app': return 'border-sky-500/30 bg-sky-900/20 text-sky-400';
            case 'framework': return 'border-pink-500/30 bg-pink-900/20 text-pink-400';
            case 'project': return 'border-teal-500/30 bg-teal-900/20 text-teal-400';
            case 'timeline': return 'border-yellow-500/30 bg-yellow-900/20 text-yellow-400';
            case 'database': return 'border-zinc-500/30 bg-zinc-900/20 text-zinc-400';
            case 'graph': return 'border-violet-500/30 bg-violet-900/20 text-violet-400';
            default: return 'border-white/10 bg-void text-slate-300';
        }
    };

    const handleSave = () => {
        onUpdate({ ...snippet, snippet: text });
        setIsEditing(false);
    };

    const highlightText = (text: string, query?: string) => {
        if (!query) return text;
        const parts = text.split(new RegExp(`(${query})`, 'gi'));
        return parts.map((part, i) => 
            part.toLowerCase() === query.toLowerCase() ? 
            <span key={i} className="bg-gold/30 text-gold font-bold px-1 rounded-sm">{part}</span> : part
        );
    };

    return (
        <motion.div 
            layout
            draggable
            onDragStart={(e: any) => e.dataTransfer.setData('snippetId', snippet.id)}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`p-4 rounded-sm border text-xs cursor-grab active:cursor-grabbing hover:border-gold/30 transition-all ${getCategoryStyles(snippet.category)}`}
        >
            <div className="flex justify-between items-center gap-2 mb-2 opacity-80 font-mono uppercase tracking-widest">
                <span className="truncate max-w-[55%]">{snippet.sourceFile}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                    {onOpenFullDoc && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpenFullDoc(snippet.sourceFile);
                            }}
                            className="px-2 py-0.5 bg-gold/15 hover:bg-gold/25 border border-gold/40 text-gold text-[8px] font-mono uppercase tracking-widest rounded-sm flex items-center gap-1 transition-colors cursor-pointer"
                            title="View Full Document"
                        >
                            <FileTextIcon className="w-2.5 h-2.5" /> View Full Document
                        </button>
                    )}
                    {snippet.readOnly && (
                        <span className="bg-sky-950/70 border border-sky-400/50 px-1.5 py-0.5 rounded-sm text-[8px] text-sky-300">
                            READ-ONLY
                        </span>
                    )}
                    {snippet.verificationBadge === 'unverified physics claim' && (
                        <span className="bg-amber-950/80 border border-amber-400/60 px-1.5 py-0.5 rounded-sm text-[8px] text-amber-300 font-bold">
                            unverified physics claim
                        </span>
                    )}
                    <span className="bg-void border border-white/10 px-2 py-0.5 rounded-sm text-[8px] text-gold/80">{snippet.category}</span>
                    {isEditingGlobal && !snippet.readOnly && (
                        <button onClick={() => isEditing ? handleSave() : setIsEditing(true)} className="hover:text-gold transition-colors">
                            <EditIcon className="w-3 h-3" />
                        </button>
                    )}
                </div>
            </div>
            
            {isEditing ? (
                <textarea 
                    value={text} onChange={e => setText(e.target.value)} 
                    className="w-full bg-void border border-gold/30 rounded-sm p-3 text-slate-300 min-h-[100px] font-mono focus:outline-none focus:border-gold/50"
                />
            ) : (
                <p className="line-clamp-3 italic whitespace-pre-wrap font-mono text-slate-400">"{highlightText(snippet.snippet, searchQuery)}"</p>
            )}
            
            {snippet.previousVersions && snippet.previousVersions.length > 0 && (
                <div className="mt-4 border-t border-white/5 pt-3">
                    <button 
                        onClick={() => setShowVersions(!showVersions)} 
                        className="text-[10px] uppercase tracking-widest text-gold/60 hover:text-gold transition-colors font-mono flex items-center gap-1"
                    >
                        {showVersions ? 'Hide' : 'Show'} Previous Versions ({snippet.previousVersions.length})
                        <ChevronDownIcon className={`w-3 h-3 transition-transform ${showVersions ? 'rotate-180' : ''}`} />
                    </button>
                    <AnimatePresence>
                        {showVersions && (
                            <motion.div 
                                initial={{ height: 0, opacity: 0 }} 
                                animate={{ height: 'auto', opacity: 1 }} 
                                exit={{ height: 0, opacity: 0 }} 
                                className="overflow-hidden mt-3 space-y-2"
                            >
                                {snippet.previousVersions.map((v, i) => (
                                    <div key={i} className="p-3 bg-void rounded-sm text-[10px] italic whitespace-pre-wrap border border-white/5 font-mono text-slate-500">
                                        <div className="text-gold/40 mb-2 font-mono tracking-widest uppercase">Version -{i + 1}</div>
                                        {v}
                                    </div>
                                ))}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            )}
        </motion.div>
    );
};

const SubCategoryView: React.FC<{ sub: SubCategory, inventory: ConversationSnippet[], onRemove: () => void, isEditingGlobal: boolean, onUpdate: (s: SubCategory) => void, onDropSnippet: (sId: string, cId: string, subId: string) => void, catId: string, onUpdateSnippet: (s: ConversationSnippet) => void, onOpenFullDoc?: (fileName: string) => void, searchQuery?: string }> = ({ sub, inventory, onRemove, isEditingGlobal, onUpdate, onDropSnippet, catId, onUpdateSnippet, onOpenFullDoc, searchQuery }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [title, setTitle] = useState(sub.title);
    const [manifest, setManifest] = useState(sub.manifest);
    const items = useMemo(() => inventory.filter(s => sub.items.includes(s.id)), [sub.items, inventory]);
    const snippetsPagination = useInfiniteScrollList({
        items,
        initialCount: 24,
        step: 24,
        resetKey: `${sub.id}|${isOpen}|${searchQuery || ''}`,
        enabled: isOpen,
    });

    const handleSave = () => {
        onUpdate({ ...sub, title, manifest });
        setIsEditing(false);
    };

    return (
        <div 
            className="ml-6 mt-2 border-l border-gold/10 pl-4 group/sub"
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
                e.preventDefault();
                const sId = e.dataTransfer.getData('snippetId');
                if (sId) onDropSnippet(sId, catId, sub.id);
            }}
        >
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => setIsOpen(!isOpen)}
                        className="flex items-center gap-2 text-sm font-mono uppercase tracking-widest text-gold/60 hover:text-gold transition-colors"
                    >
                        <FolderIcon className="w-4 h-4" />
                        {isEditing ? <input value={title} onChange={e => setTitle(e.target.value)} onClick={e=>e.stopPropagation()} className="bg-void border border-gold/30 text-parchment px-1 rounded-sm focus:outline-none" /> : sub.title}
                        <span className="text-[10px] bg-gold/10 border border-gold/20 text-gold px-1.5 rounded-sm">{items.length}</span>
                        <ChevronDownIcon className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {sub.readOnly && (
                        <span className="text-[9px] font-mono uppercase tracking-wider bg-sky-950/70 border border-sky-400/50 text-sky-300 px-1.5 py-0.5 rounded-sm">
                            Read-Only Reference
                        </span>
                    )}
                    {sub.verificationBadge === 'unverified physics claim' && (
                        <span className="text-[9px] font-mono uppercase tracking-wider bg-amber-950/80 border border-amber-400/60 text-amber-300 font-bold px-1.5 py-0.5 rounded-sm">
                            ⚠ unverified physics claim
                        </span>
                    )}
                    {isEditingGlobal && !sub.readOnly && (
                        <button onClick={() => isEditing ? handleSave() : setIsEditing(true)} className="text-slate-500 hover:text-gold ml-2 transition-colors">
                            <EditIcon className="w-3 h-3" />
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-2 h-8">
                    {!sub.readOnly && (
                        isConfirmingDelete ? (
                            <div className="flex items-center gap-2 animate-fade-in">
                                <span className="text-[10px] text-red-400 uppercase tracking-widest font-mono">Delete?</span>
                                <button onClick={(e) => { e.stopPropagation(); onRemove(); }} className="text-[10px] bg-red-900/40 border border-red-500/50 text-red-400 px-2 py-1 rounded-sm hover:bg-red-900/60 transition-colors font-mono">Yes</button>
                                <button onClick={(e) => { e.stopPropagation(); setIsConfirmingDelete(false); }} className="text-[10px] bg-void border border-white/10 text-slate-300 px-2 py-1 rounded-sm hover:border-white/30 transition-colors font-mono">No</button>
                            </div>
                        ) : (
                            <button 
                                onClick={(e) => { e.stopPropagation(); setIsConfirmingDelete(true); }} 
                                className="opacity-0 group-hover/sub:opacity-100 p-1.5 hover:bg-red-900/20 text-slate-500 hover:text-red-400 rounded-sm transition-all"
                                title="Remove Subcategory"
                            >
                                <TrashIcon className="w-3 h-3" />
                            </button>
                        )
                    )}
                </div>
            </div>
            
            <AnimatePresence>
                {isOpen && (
                    <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="mt-4 p-4 bg-void border border-white/5 rounded-sm relative">
                            <div className="absolute inset-0 blueprint-grid opacity-5 pointer-events-none" />
                            <div className="relative z-10">
                                {isEditing ? (
                                    <textarea value={manifest} onChange={e => setManifest(e.target.value)} className="w-full h-32 bg-void border border-gold/20 text-slate-300 p-2 rounded-sm mb-4 text-xs font-mono focus:outline-none focus:border-gold/50" />
                                ) : (
                                    <div className="prose prose-invert prose-xs max-w-none mb-4 opacity-70 font-mono text-slate-400">
                                        <Markdown>{sub.manifest}</Markdown>
                                    </div>
                                )}
                                <div className="grid grid-cols-1 gap-2">
                                    {snippetsPagination.visibleItems.map(item => <SnippetCard key={item.id} snippet={item} isEditingGlobal={isEditingGlobal} onUpdate={onUpdateSnippet} onOpenFullDoc={onOpenFullDoc} searchQuery={searchQuery} />)}
                                </div>
                                {snippetsPagination.hasMore && (
                                    <div ref={snippetsPagination.sentinelRef} className="mt-3 flex justify-center">
                                        <button
                                            type="button"
                                            onClick={snippetsPagination.loadMore}
                                            className="px-3 py-1.5 bg-charcoal border border-gold/30 hover:border-gold/60 text-[10px] font-mono uppercase tracking-widest text-gold rounded-sm cursor-pointer"
                                        >
                                            Load more snippets ({snippetsPagination.remainingCount} remaining)
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

const CategoryView: React.FC<{ cat: Category, inventory: ConversationSnippet[], onRemove: () => void, onRemoveSub: (subId: string) => void, isEditingGlobal: boolean, onUpdate: (c: Category) => void, onAddSub: () => void, onDropSnippet: (sId: string, cId: string, subId?: string) => void, onUpdateSnippet: (s: ConversationSnippet) => void, onOpenFullDoc?: (fileName: string) => void, searchQuery?: string }> = ({ cat, inventory, onRemove, onRemoveSub, isEditingGlobal, onUpdate, onAddSub, onDropSnippet, onUpdateSnippet, onOpenFullDoc, searchQuery }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [title, setTitle] = useState(cat.title);
    const [manifest, setManifest] = useState(cat.manifest);
    const directItems = useMemo(() => inventory.filter(s => cat.items.includes(s.id)), [cat.items, inventory]);
    const subCategoriesPagination = useInfiniteScrollList({
        items: cat.subCategories,
        initialCount: 20,
        step: 20,
        resetKey: `${cat.id}|${isOpen}|${searchQuery || ''}`,
        enabled: isOpen,
    });
    const directItemsPagination = useInfiniteScrollList({
        items: directItems,
        initialCount: 24,
        step: 24,
        resetKey: `${cat.id}|${isOpen}|${searchQuery || ''}`,
        enabled: isOpen,
    });

    const handleSave = () => {
        onUpdate({ ...cat, title, manifest });
        setIsEditing(false);
    };

    return (
        <div 
            className="mb-6 group/cat"
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
                e.preventDefault();
                const sId = e.dataTransfer.getData('snippetId');
                if (sId) onDropSnippet(sId, cat.id);
            }}
        >
            <div className="w-full flex items-center justify-between p-4 bg-void border border-white/5 hover:border-gold/20 rounded-sm transition-all relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-r from-gold/5 to-transparent pointer-events-none" />
                <button 
                    onClick={() => setIsOpen(!isOpen)}
                    className="flex-grow flex items-center gap-4 text-left relative z-10"
                >
                    <div className="w-10 h-10 rounded-sm bg-gold/10 border border-gold/20 flex items-center justify-center text-gold">
                        <DatabaseIcon className="w-5 h-5" />
                    </div>
                    <div className="flex-grow">
                        <div className="flex flex-wrap items-center gap-2.5">
                            {isEditing && !cat.readOnly ? (
                                <input value={title} onChange={e => setTitle(e.target.value)} onClick={e=>e.stopPropagation()} className="font-display text-2xl bg-void border border-gold/30 text-parchment px-2 rounded-sm focus:outline-none" />
                            ) : (
                                <h3 className="font-display text-2xl text-parchment tracking-wide uppercase">{cat.title}</h3>
                            )}
                            {cat.readOnly && (
                                <span className="px-2 py-0.5 text-[9px] font-mono uppercase tracking-widest bg-sky-950/70 border border-sky-400/50 text-sky-300 rounded-sm">
                                    Read-Only Reference Cluster
                                </span>
                            )}
                        </div>
                        <p className="text-[10px] text-gold/60 uppercase tracking-widest font-mono mt-1">{cat.description}</p>
                    </div>
                </button>
                <div className="flex items-center gap-2 h-10 relative z-10">
                    {isEditingGlobal && !cat.readOnly && (
                        <button onClick={() => isEditing ? handleSave() : setIsEditing(true)} className="p-2 text-slate-500 hover:text-gold transition-colors">
                            <EditIcon className="w-5 h-5" />
                        </button>
                    )}
                    {!cat.readOnly && (
                        isConfirmingDelete ? (
                            <div className="flex items-center gap-2 mr-2 animate-fade-in">
                                <span className="text-[10px] text-red-400 uppercase tracking-widest font-mono">Purge Cluster?</span>
                                <button onClick={(e) => { e.stopPropagation(); onRemove(); }} className="text-[10px] bg-red-900/40 text-red-400 border border-red-500/50 px-3 py-1.5 rounded-sm hover:bg-red-900/60 font-mono transition-colors">Yes</button>
                                <button onClick={(e) => { e.stopPropagation(); setIsConfirmingDelete(false); }} className="text-[10px] bg-void border border-white/10 text-slate-300 px-3 py-1.5 rounded-sm hover:border-white/30 font-mono transition-colors">No</button>
                            </div>
                        ) : (
                            <button 
                                onClick={(e) => { e.stopPropagation(); setIsConfirmingDelete(true); }} 
                                className="opacity-0 group-hover/cat:opacity-100 p-2 hover:bg-red-900/20 text-slate-500 hover:text-red-400 rounded-sm transition-all"
                                title="Remove Category"
                            >
                                <TrashIcon className="w-5 h-5" />
                            </button>
                        )
                    )}
                    <button onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }} className="p-2 text-slate-500 hover:text-gold transition-colors">
                        <ChevronDownIcon className={`w-6 h-6 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                </div>
            </div>

            <AnimatePresence>
                {isOpen && (
                    <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="p-6 border-x border-b border-white/5 rounded-b-sm bg-void relative">
                            <div className="absolute inset-0 blueprint-grid opacity-10 pointer-events-none" />
                            <div className="relative z-10">
                                {isEditing ? (
                                    <textarea value={manifest} onChange={e => setManifest(e.target.value)} className="w-full h-32 bg-void border border-gold/20 text-slate-300 p-3 rounded-sm mb-4 text-sm font-mono focus:outline-none focus:border-gold/50" />
                                ) : (
                                    <div className="prose prose-invert prose-sm max-w-none mb-8 border-b border-white/5 pb-6 font-mono text-slate-400">
                                        <Markdown>{cat.manifest}</Markdown>
                                    </div>
                                )}
                                
                                <div className="mb-8">
                                    <div className="flex justify-between items-center mb-4">
                                        <h4 className="text-[10px] uppercase tracking-[0.2em] font-mono text-gold/80">Sub-Neural Clusters</h4>
                                        {isEditingGlobal && (
                                            <button onClick={onAddSub} className="text-[10px] flex items-center gap-1 text-gold/60 hover:text-gold font-mono uppercase tracking-widest transition-colors">
                                                <PlusIcon className="w-3 h-3" /> Add Subcategory
                                            </button>
                                        )}
                                    </div>
                                    {subCategoriesPagination.visibleItems.map(sub => (
                                        <SubCategoryView 
                                            key={sub.id} sub={sub} inventory={inventory} 
                                            onRemove={() => onRemoveSub(sub.id)} 
                                            isEditingGlobal={isEditingGlobal}
                                            onUpdate={(s) => onUpdate({ ...cat, subCategories: cat.subCategories.map(x => x.id === s.id ? s : x) })}
                                            onDropSnippet={onDropSnippet}
                                            catId={cat.id}
                                            onUpdateSnippet={onUpdateSnippet}
                                            onOpenFullDoc={onOpenFullDoc}
                                            searchQuery={searchQuery}
                                        />
                                    ))}
                                    {subCategoriesPagination.hasMore && (
                                        <div ref={subCategoriesPagination.sentinelRef} className="mt-3 flex justify-center">
                                            <button
                                                type="button"
                                                onClick={subCategoriesPagination.loadMore}
                                                className="px-3 py-1.5 bg-charcoal border border-gold/30 hover:border-gold/60 text-[10px] font-mono uppercase tracking-widest text-gold rounded-sm cursor-pointer"
                                            >
                                                Load more sub-clusters ({subCategoriesPagination.remainingCount} remaining)
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {directItems.length > 0 && (
                                    <div>
                                        <h4 className="text-[10px] uppercase tracking-[0.2em] font-mono text-gold/80 mb-4">
                                            Direct Neural Data ({directItemsPagination.visibleItems.length}/{directItems.length})
                                        </h4>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {directItemsPagination.visibleItems.map(item => <SnippetCard key={item.id} snippet={item} isEditingGlobal={isEditingGlobal} onUpdate={onUpdateSnippet} onOpenFullDoc={onOpenFullDoc} searchQuery={searchQuery} />)}
                                        </div>
                                        {directItemsPagination.hasMore && (
                                            <div ref={directItemsPagination.sentinelRef} className="mt-4 flex justify-center">
                                                <button
                                                    type="button"
                                                    onClick={directItemsPagination.loadMore}
                                                    className="px-3 py-1.5 bg-charcoal border border-gold/30 hover:border-gold/60 text-[10px] font-mono uppercase tracking-widest text-gold rounded-sm cursor-pointer"
                                                >
                                                    Load more snippets ({directItemsPagination.remainingCount} remaining)
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

const RoutingAnimation: React.FC<{ archive: Archive, onComplete: () => void }> = ({ archive, onComplete }) => {
    const [currentSnippetIdx, setCurrentSnippetIdx] = useState(0);
    const [routedItems, setRoutedItems] = useState<{ snippetId: string, categoryId: string }[]>([]);

    useEffect(() => {
        if (currentSnippetIdx >= archive.globalInventory.length) {
            const timer = setTimeout(onComplete, 1000);
            return () => clearTimeout(timer);
        }

        const snippet = archive.globalInventory[currentSnippetIdx];
        const targetCats = archive.categories.filter(c => c.items.includes(snippet.id) || c.subCategories.some(s => s.items.includes(snippet.id)));
        
        const timer = setTimeout(() => {
            setRoutedItems(prev => [
                ...prev, 
                ...targetCats.map(c => ({ snippetId: snippet.id, categoryId: c.id }))
            ]);
            setCurrentSnippetIdx(prev => prev + 1);
        }, 100);

        return () => clearTimeout(timer);
    }, [currentSnippetIdx, archive, onComplete]);

    return (
        <div className="w-full max-w-4xl mx-auto p-12 glass-panel davinci-border rounded-sm relative overflow-hidden min-h-[500px] flex flex-col items-center justify-center">
            <div className="absolute inset-0 blueprint-grid opacity-10" />
            <div className="relative z-10 w-full text-center">
                <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
                    className="w-24 h-24 border border-dashed border-gold/30 rounded-full mx-auto mb-8 flex items-center justify-center bg-gold/5"
                >
                    <RocketIcon className="w-10 h-10 text-gold" />
                </motion.div>
                <h2 className="text-3xl font-display text-parchment mb-2 uppercase tracking-widest">Neural Routing in Progress</h2>
                <p className="text-[10px] uppercase tracking-[0.3em] font-mono text-gold/60 mb-12">
                    Distributing {archive.globalInventory.length} Data Points across {archive.categories.length} Clusters
                </p>
                <div className="grid grid-cols-4 gap-8 w-full">
                    {archive.categories.map(cat => (
                        <div key={cat.id} className="flex flex-col items-center">
                            <div className="w-12 h-12 rounded-sm bg-void border border-gold/20 flex items-center justify-center text-gold/50 mb-2 relative">
                                <DatabaseIcon className="w-6 h-6" />
                                <AnimatePresence>
                                    {routedItems.filter(r => r.categoryId === cat.id).length > 0 && (
                                        <motion.div 
                                            initial={{ scale: 0, opacity: 0 }}
                                            animate={{ scale: 1, opacity: 1 }}
                                            className="absolute -top-2 -right-2 w-5 h-5 bg-gold/20 border border-gold/50 rounded-full text-[8px] font-mono flex items-center justify-center text-gold"
                                        >
                                            {routedItems.filter(r => r.categoryId === cat.id).length}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                            <span className="text-[8px] uppercase tracking-widest font-mono text-gold/60 truncate w-full">{cat.title}</span>
                        </div>
                    ))}
                </div>
                <div className="mt-12 h-1 w-full bg-void rounded-sm overflow-hidden border border-white/10">
                    <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${(currentSnippetIdx / archive.globalInventory.length) * 100}%` }}
                        className="h-full bg-gold shadow-[0_0_15px_rgba(212,175,55,0.5)]"
                    />
                </div>
            </div>
        </div>
    );
};

export const ArchiveView: React.FC<ArchiveViewProps> = ({
    archive,
    userId,
    modelStatus = null,
    onRefreshModelStatus = () => {},
    onOpenPlainJsonApi,
    onArchiveUpdate,
    onOpenIngest,
    onOpenRiftThreshold,
    showRoutingOnMount = false,
    initialViewMode = 'dynamic',
    openDeliverablesSignal = 0,
    openChatSignal = 0,
    requestedManifestSignal = null,
}) => {
    const [isRouting, setIsRouting] = useState(showRoutingOnMount && archive.globalInventory.length > 0);
    const [searchQuery, setSearchQuery] = useState('');
    const debouncedHierarchySearch = useDebouncedValue(searchQuery, 220);
    const [localArchive, setLocalArchive] = useState<Archive>(() => ensureSecondBrainPopulated(archive));
    const [viewMode, setViewMode] = useState<'dynamic' | 'propagation' | 'doc-search' | 'lattice' | 'dashboard' | 'work-queue' | 'agents' | 'axiomatic' | 'manifold' | 'connectors' | 'web-agent' | 'timeline' | 'graph' | '3d' | 'hierarchy' | 'vault' | 'upgrades'>(initialViewMode);
    const [isQuickDocSearchOpen, setIsQuickDocSearchOpen] = useState(false);
    const [showClassicTabs, setShowClassicTabs] = useState(false);
    const [isMasterPromptOpen, setIsMasterPromptOpen] = useState(false);
    const [agentInitialWorkItemId, setAgentInitialWorkItemId] = useState<string | null>(null);
    const [agentInitialSubTab, setAgentInitialSubTab] = useState<'roster' | 'api-scout' | 'scaffolds' | 'approvals' | 'history'>('roster');
    const [activeFilters, setActiveFilters] = useState<Set<string>>(new Set());
    const [isEditingGlobal, setIsEditingGlobal] = useState(false);
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [isClustering, setIsClustering] = useState(false);
    const [isSynthesizing, setIsSynthesizing] = useState(false);
    const [isSyncingLLM, setIsSyncingLLM] = useState(false);
    const [projectDumpText, setProjectDumpText] = useState('');
    const [inspectedEntityId, setInspectedEntityId] = useState<string | null>(null);
    const [statusBanner, setStatusBanner] = useState<string | null>(null);
    const [fullDocModalFileName, setFullDocModalFileName] = useState<string | undefined | null>(null);
    const [fullDocInitialTab, setFullDocInitialTab] = useState<'raw' | 'markdown' | 'summary' | 'deliverables'>('raw');
    const [fullDocInitialSearchTerm, setFullDocInitialSearchTerm] = useState<string>('');
    const [isSelfModifyOpen, setIsSelfModifyOpen] = useState(false);
    const [isMultimodalStudioOpen, setIsMultimodalStudioOpen] = useState(false);
    const [obeliskIndex, setObeliskIndex] = useState<number | null>(null);
    const [chatManifestSignal, setChatManifestSignal] = useState<{
        id: DynamicManifestId;
        nonce: number;
    } | null>(null);

    const obeliskDeliverables = useMemo<ConversationDeliverable[]>(() => {
        const list: ConversationDeliverable[] = [];
        const seen = new Set<string>();
        const collect = (summary?: ConversationLogSummary) => {
            (summary?.deliverables || []).forEach((d) => {
                const key = `${d.id}-${d.title}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    list.push(d);
                }
            });
        };
        Object.values(localArchive.conversationSummaries || {}).forEach((s) => collect(s));
        (localArchive.sourceDocuments || []).forEach((d) => collect(d.summary));

        if (list.length === 0 && (localArchive.entities || []).length > 0) {
            const topEntity = localArchive.entities[0];
            list.push({
                id: `entity-obelisk-${topEntity.id}`,
                chronologicalIndex: 1,
                title: topEntity.name,
                deliverableType: topEntity.type || 'Framework',
                shortDescription: topEntity.summary,
                contextBefore: topEntity.sourceFiles.join(', ') || 'Second Brain Archive',
                deltaFromPrevious: topEntity.versions?.[0]?.summary || 'Core structural artifact',
                contextAfter: `${topEntity.components?.length || 0} components · ${topEntity.invariants?.length || 0} invariants`,
                copyPastePayload: `# ${topEntity.name} (${topEntity.type})\n\n${topEntity.summary}\n\n## Core Components\n${(topEntity.components || []).map((c) => `- ${c}`).join('\n') || '- Core architecture'}\n\n## Invariants\n${(topEntity.invariants || []).map((inv) => `- ${inv}`).join('\n') || '- Conservation invariants'}`,
                joinAnnexIntoPayload: false,
                annex: {
                    plainLanguageDescription: topEntity.summary,
                    technicalDescription: (topEntity.components || []).join('; ') || topEntity.summary,
                    aiModel: 'A.D.A.M.S BRAIN',
                    source: topEntity.sourceFiles?.[0] || 'Archive Entity',
                    threadName: topEntity.name,
                    framework: topEntity.type || 'Core Entity',
                    category: topEntity.status || 'active',
                    domains: topEntity.invariants?.slice(0, 3).join(', ') || 'Knowledge Architecture',
                    regimes: topEntity.versions?.map((v) => v.version).join(' -> ') || 'v1.0',
                    synthesisSuggestion: 'Combine inside Axiomatic Synthesis Lab to extract governing variables.',
                    monetizationEase: '8/10',
                    tam: 'Core Infrastructure',
                    evaluation: topEntity.status || 'active',
                    asIsEvaluationPotential: 'High readiness',
                    codePassCheck: 'Conceptual / Structural',
                    honestyScale: '9/10',
                    latexFormulation: '',
                    completeCode: '',
                    excludedKeys: [],
                },
            });
        }
        return list;
    }, [localArchive.conversationSummaries, localArchive.sourceDocuments, localArchive.entities]);

    const latestArchiveRef = useRef<Archive>(localArchive);
    latestArchiveRef.current = localArchive;

    useEffect(() => {
        setLocalArchive(ensureSecondBrainPopulated(archive));
    }, [archive]);

    useEffect(() => {
        if (openDeliverablesSignal > 0) {
            setFullDocInitialTab('deliverables');
            setFullDocModalFileName('');
        }
    }, [openDeliverablesSignal]);

    useEffect(() => {
        if (openChatSignal > 0) {
            setIsChatOpen(true);
        }
    }, [openChatSignal]);

    useEffect(() => {
        if (requestedManifestSignal) {
            setViewMode('dynamic');
        }
    }, [requestedManifestSignal]);

    // Rehydrate phonePairings & QUEUED extensionTasks into server memory across restarts
    useEffect(() => {
        (localArchive.phonePairings || []).forEach((pairing) => {
            registerPhoneDaemonPairing(pairing).catch(() => {});
        });
        (localArchive.extensionTasks || [])
            .filter((t) => t.status === 'QUEUED')
            .slice(0, 12)
            .forEach((task) => {
                queueExtensionPromptTask(task).catch(() => {});
            });
    }, []);

    // Auto-ingest external LLM extension replies into Brain Entities & Work Queue regardless of active tab
    useEffect(() => {
        const es = new EventSource('/api/pager/events');
        es.addEventListener('extension_reply_ingested', (ev: any) => {
            try {
                const payload = JSON.parse(ev.data || '{}');
                if (!payload?.task) return;
                const current = latestArchiveRef.current;
                const merged = mergeExtractedReplyIntoArchive(current, payload);
                if (
                    merged.entitiesCreated > 0 ||
                    merged.entitiesUpdated > 0 ||
                    merged.workItemsCreated > 0 ||
                    payload.nextTask
                ) {
                    setLocalArchive(merged.archive);
                    if (onArchiveUpdate) {
                        onArchiveUpdate(merged.archive);
                    }
                    setStatusBanner(
                        `Auto-ingested ${payload.task.platformId} reply ("${payload.task.threadTitle}"): +${merged.entitiesCreated} Entities, +${merged.entitiesUpdated} Updated, +${merged.workItemsCreated} Work Items${
                            payload.nextTask ? ` · Chained Turn ${payload.nextTask.currentTurn}/${payload.nextTask.maxTurns}` : ''
                        }.`
                    );
                }
            } catch {
                // Ignore malformed SSE packets
            }
        });
        return () => {
            es.close();
        };
    }, [onArchiveUpdate]);

    const commitArchiveChange = (next: Archive) => {
        setLocalArchive(next);
        if (onArchiveUpdate) {
            onArchiveUpdate(next);
        }
    };

    const handleSaveConversationSummary = (fileName: string, summary: ConversationLogSummary) => {
        const nextDocs = (localArchive.sourceDocuments || []).map((doc) =>
            doc.name === fileName ? { ...doc, summary } : doc
        );
        const nextSummaries = {
            ...(localArchive.conversationSummaries || {}),
            [fileName]: summary,
        };
        commitArchiveChange({
            ...localArchive,
            sourceDocuments: nextDocs,
            conversationSummaries: nextSummaries,
        });
    };

    const handleExportSummaryActionItems = (fileName: string, summary: ConversationLogSummary) => {
        const nowIso = new Date().toISOString();
        const newWorkItems: WorkItem[] = summary.actionItems.map((item, idx) => {
            const priorityWeight = item.priority === 'High' ? 0.92 : item.priority === 'Medium' ? 0.78 : 0.65;
            return {
                id: `work-log-${Date.now()}-${idx}`,
                entityId: `log-summary-${fileName}`,
                entityName: summary.title || fileName,
                title: item.task,
                nextAction: item.context
                    ? `${item.task} (${item.context})`
                    : `Execute action item from ${fileName}`,
                suggestedAgent: item.suggestedOwner || 'A.D.A.M. — Sovereign Meta-Orchestrator',
                status: item.completed ? 'Done' : 'Ready',
                taskState: item.completed ? 'DONE' : 'PENDING',
                priority: Math.round(priorityWeight * 100),
                moneyScore: Math.round(priorityWeight * 100),
                recency: 100,
                blocked: false,
                completionPct: item.completed ? 100 : 15,
                marketFit: priorityWeight,
                readiness: 0.85,
                effort: item.priority === 'High' ? 4 : 3,
                leverage: priorityWeight,
                updatedAt: nowIso,
            };
        });

        commitArchiveChange({
            ...localArchive,
            workItems: [...newWorkItems, ...(localArchive.workItems || [])],
        });
        setStatusBanner(
            `Pushed ${newWorkItems.length} action item(s) from "${summary.title}" into the A.D.A.M.S BRAIN Work Queue.`
        );
    };

    const handlePromoteDeliverablesToBrain = (
        fileName: string,
        deliverables: ConversationDeliverable[],
        deltas: KnowledgeDeltaEdge[]
    ) => {
        const todayIso = new Date().toISOString().slice(0, 10);
        const nowFullIso = new Date().toISOString();
        const idMap = new Map<string, string>();

        const newEntities: BrainEntity[] = deliverables.map((d, idx) => {
            const entityId = `entity-deliv-${Date.now()}-${idx}`;
            idMap.set(d.id, entityId);
            return {
                id: entityId,
                name: d.title,
                type: 'Framework',
                summary: `${d.shortDescription} | Plain Language: ${d.annex.plainLanguageDescription}`,
                status: 'in progress',
                firstSeen: todayIso,
                lastSeen: todayIso,
                sourceFiles: [fileName],
                sourceSnippetIds: [],
                components: [
                    {
                        id: `comp-${entityId}-1`,
                        name: `${d.annex.framework} (${d.annex.category})`,
                        description: d.annex.technicalDescription,
                        status: 'in progress',
                    },
                ],
                invariants: [
                    {
                        id: `inv-${entityId}-1`,
                        name: d.annex.framework || 'Core Invariant',
                        rule: d.annex.latexFormulation || d.annex.synthesisSuggestion || d.deltaFromPrevious,
                        kind: 'principle',
                    },
                ],
                versions: [
                    {
                        version: `v1.${d.chronologicalIndex}`,
                        date: todayIso,
                        summary: d.deltaFromPrevious,
                        changes: [d.contextBefore, d.contextAfter].filter(Boolean),
                        sourceFile: fileName,
                    },
                ],
            };
        });

        const newConnections: EntityConnection[] = deltas
            .map((edge, idx) => {
                const srcId = idMap.get(edge.sourceDeliverableId);
                const tgtId = idMap.get(edge.targetDeliverableId);
                if (!srcId || !tgtId) return null;
                return {
                    id: `conn-delta-${Date.now()}-${idx}`,
                    sourceId: srcId,
                    targetId: tgtId,
                    relationType:
                        edge.deltaType === 'invariant_bridge'
                            ? 'shares invariant with'
                            : edge.deltaType === 'synergy_fusion'
                            ? 'builds on'
                            : 'evolved into',
                    description: `${edge.deltaLabel}: ${edge.deltaDescription}`,
                    sharedInvariant: edge.conservedInvariants[0],
                } as EntityConnection;
            })
            .filter(Boolean) as EntityConnection[];

        const newWorkItems: WorkItem[] = deliverables.map((d, idx) => ({
            id: `work-deliv-${Date.now()}-${idx}`,
            entityId: idMap.get(d.id) || `entity-deliv-${idx}`,
            entityName: d.title,
            title: `Productize Deliverable #${d.chronologicalIndex}: ${d.title}`,
            nextAction: d.annex.synthesisSuggestion || `Deploy ${d.title} (${d.annex.monetizationEase})`,
            suggestedAgent: 'A.D.A.M. — Sovereign Meta-Orchestrator',
            status: 'Ready',
            taskState: 'PENDING',
            priority: 88,
            moneyScore: 88,
            recency: 100,
            blocked: false,
            completionPct: 35,
            marketFit: 0.88,
            readiness: 0.85,
            effort: 4,
            leverage: 0.9,
            updatedAt: nowFullIso,
        }));

        const enriched = enrichCrossReferences({
            ...localArchive,
            entities: [...newEntities, ...(localArchive.entities || [])],
            connections: [...newConnections, ...(localArchive.connections || [])],
            workItems: [...newWorkItems, ...(localArchive.workItems || [])],
        });

        commitArchiveChange(enriched);
        setStatusBanner(
            `Promoted ${newEntities.length} Deliverables & ${newConnections.length} Knowledge Deltas from "${fileName}" into A.D.A.M.S BRAIN Entities & Work Queue!`
        );
    };

    const inspectedEntity = useMemo(() => {
        if (!inspectedEntityId) return null;
        return (localArchive.entities || []).find((e) => e.id === inspectedEntityId) || null;
    }, [inspectedEntityId, localArchive.entities]);

    const handleUpdateEntity = (updatedEntity: BrainEntity) => {
        const nextEntities = (localArchive.entities || []).map((e) =>
            e.id === updatedEntity.id ? updatedEntity : e
        );
        const enriched = enrichCrossReferences({
            ...localArchive,
            entities: nextEntities,
        });
        commitArchiveChange(enriched);
    };

    const handleCreateEntity = (newEntity: BrainEntity) => {
        const nextEntities = [newEntity, ...(localArchive.entities || [])];
        const enriched = enrichCrossReferences({
            ...localArchive,
            entities: nextEntities,
        });
        commitArchiveChange(enriched);
        setInspectedEntityId(newEntity.id);
    };

    const handleDeleteEntity = (entityId: string) => {
        const target = (localArchive.entities || []).find((e) => e.id === entityId);
        if (target?.readOnly) return;
        const nextEntities = (localArchive.entities || []).filter((e) => e.id !== entityId);
        const nextConnections = (localArchive.connections || []).filter(
            (c) => c.sourceId !== entityId && c.targetId !== entityId
        );
        commitArchiveChange({
            ...localArchive,
            entities: nextEntities,
            connections: nextConnections,
        });
    };

    const handleAddConnection = (conn: EntityConnection) => {
        const nextConnections = [...(localArchive.connections || []), conn];
        commitArchiveChange({
            ...localArchive,
            connections: nextConnections,
        });
    };

    const handleDeleteConnection = (connId: string) => {
        const nextConnections = (localArchive.connections || []).filter((c) => c.id !== connId);
        commitArchiveChange({
            ...localArchive,
            connections: nextConnections,
        });
    };

    const handleSynthesizeAI = async () => {
        setIsSynthesizing(true);
        setStatusBanner(null);
        try {
            const updated = await synthesizeSecondBrainFromArchive(localArchive);
            commitArchiveChange(updated);
            setStatusBanner(`Extracted ${updated.entities?.length || 0} entities and ${updated.connections?.length || 0} relationships.`);
        } catch (err) {
            console.error('AI Second Brain extraction failed:', err);
            setStatusBanner('AI extraction encountered an error. Please try again.');
        } finally {
            setIsSynthesizing(false);
        }
    };

    const handleProjectDump = () => {
        if (!projectDumpText.trim()) return;
        setIsSyncingLLM(true);

        const nowIso = new Date().toISOString().slice(0, 10);
        const newSnippet: ConversationSnippet = {
            id: `snippet-${Date.now()}`,
            sourceFile: 'External LLM Project Dump',
            snippet: projectDumpText,
            category: 'insight',
            timestamp: nowIso,
        };

        const updatedArchive: Archive = {
            ...localArchive,
            globalInventory: [newSnippet, ...localArchive.globalInventory],
            categories: [...localArchive.categories],
        };
        
        let projectsCat = updatedArchive.categories.find(c => c.title.toLowerCase().includes('current project') || c.title.toLowerCase() === 'projects');
        if (!projectsCat) {
            projectsCat = {
                id: `cat-${Date.now()}`,
                title: 'Current Projects',
                description: 'Imported lists from external LLMs tracking current projects.',
                subCategories: [],
                items: [],
                manifest: 'Projects list imported to sync memory state.'
            };
            updatedArchive.categories.push(projectsCat);
        }
        projectsCat.items = [...projectsCat.items, newSnippet.id];

        // Also create an Insight/Plan entity from the dump so it appears in the Second Brain immediately
        const firstLine = projectDumpText.trim().split('\n')[0].replace(/^[#*\-\s]+/, '').slice(0, 64) || 'Synced Project Note';
        const dumpEntity: BrainEntity = {
            id: `entity-${Date.now()}`,
            name: firstLine,
            type: 'Plan',
            summary: projectDumpText.trim().slice(0, 400),
            status: 'in progress',
            firstSeen: nowIso,
            lastSeen: nowIso,
            sourceFiles: ['External LLM Project Dump'],
            sourceSnippetIds: [newSnippet.id],
            components: [],
            invariants: [],
            versions: [
                {
                    version: 'v1.0',
                    date: nowIso,
                    summary: 'Synced from External Note',
                    changes: [projectDumpText.trim().slice(0, 240)],
                    sourceFile: 'External LLM Project Dump',
                },
            ],
        };

        const enriched = enrichCrossReferences({
            ...updatedArchive,
            entities: [dumpEntity, ...(updatedArchive.entities || [])],
        });

        commitArchiveChange(enriched);
        setProjectDumpText('');
        setIsSyncingLLM(false);
    };

    const handleAutoCluster = async () => {
        setIsClustering(true);
        setStatusBanner(null);
        try {
            const updatedArchive = await autoCluster(localArchive);
            commitArchiveChange(updatedArchive);
        } catch (error) {
            console.error("Auto-cluster failed:", error);
            setStatusBanner("Auto-cluster failed. Please try again.");
        } finally {
            setIsClustering(false);
        }
    };

    const handleRemoveCategory = (catId: string) => {
        const target = localArchive.categories.find(c => c.id === catId);
        if (target?.readOnly) return;
        commitArchiveChange({ ...localArchive, categories: localArchive.categories.filter(c => c.id !== catId) });
    };

    const handleRemoveSubCategory = (catId: string, subId: string) => {
        const targetCat = localArchive.categories.find(c => c.id === catId);
        if (targetCat?.readOnly) return;
        commitArchiveChange({
            ...localArchive,
            categories: localArchive.categories.map(c => c.id === catId ? { ...c, subCategories: c.subCategories.filter(s => s.id !== subId) } : c)
        });
    };

    const handleUpdateCategory = (updatedCat: Category) => {
        commitArchiveChange({
            ...localArchive,
            categories: localArchive.categories.map(c => c.id === updatedCat.id ? updatedCat : c)
        });
    };

    const handleUpdateSnippet = (updatedSnippet: ConversationSnippet) => {
        commitArchiveChange({
            ...localArchive,
            globalInventory: localArchive.globalInventory.map(s => s.id === updatedSnippet.id ? updatedSnippet : s)
        });
    };

    const handleAddCategory = () => {
        const newCat: Category = {
            id: `cat-${Date.now()}`, title: "New Cluster", description: "Custom Category",
            manifest: "Describe this cluster...", items: [], subCategories: []
        };
        commitArchiveChange({ ...localArchive, categories: [...localArchive.categories, newCat] });
    };

    const handleAddSubCategory = (catId: string) => {
        const newSub: SubCategory = {
            id: `sub-${Date.now()}`, title: "New Sub-Cluster", description: "",
            manifest: "Describe this sub-cluster...", items: []
        };
        commitArchiveChange({
            ...localArchive,
            categories: localArchive.categories.map(c => c.id === catId ? { ...c, subCategories: [...c.subCategories, newSub] } : c)
        });
    };

    const handleDropSnippet = (snippetId: string, targetCatId: string, targetSubId?: string) => {
        const newCats = localArchive.categories.map(cat => {
            let newItems = cat.items.filter(id => id !== snippetId);
            let newSubs = cat.subCategories.map(sub => ({ ...sub, items: sub.items.filter(id => id !== snippetId) }));
            
            if (cat.id === targetCatId) {
                if (targetSubId) {
                    newSubs = newSubs.map(sub => sub.id === targetSubId ? { ...sub, items: [...sub.items, snippetId] } : sub);
                } else {
                    newItems = [...newItems, snippetId];
                }
            }
            return { ...cat, items: newItems, subCategories: newSubs };
        });
        commitArchiveChange({ ...localArchive, categories: newCats });
    };

    const toggleFilter = (cat: string) => {
        setActiveFilters(prev => {
            const next = new Set(prev);
            if (next.has(cat)) next.delete(cat); else next.add(cat);
            return next;
        });
    };

    const exportToZip = async () => {
        const zip = new JSZip();
        zip.file("Global_Manifest.md", localArchive.globalManifest);
        zip.file("Second_Brain_Entities.json", JSON.stringify({
            entities: localArchive.entities || [],
            connections: localArchive.connections || [],
        }, null, 2));
        localArchive.categories.forEach(cat => {
            const catFolder = zip.folder(cat.title);
            if (catFolder) {
                catFolder.file("Manifest.md", cat.manifest);
                cat.subCategories.forEach(sub => {
                    const subFolder = catFolder.folder(sub.title);
                    if (subFolder) {
                        subFolder.file("Manifest.md", sub.manifest);
                        const items = localArchive.globalInventory.filter(i => sub.items.includes(i.id));
                        items.forEach((item, idx) => subFolder.file(`${item.category}_${idx}.txt`, item.snippet));
                    }
                });
                const directItems = localArchive.globalInventory.filter(i => cat.items.includes(i.id));
                directItems.forEach((item, idx) => catFolder.file(`Direct_${item.category}_${idx}.txt`, item.snippet));
            }
        });
        const blob = await zip.generateAsync({ type: "blob" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = "Second_Brain_Archive.zip"; a.click();
    };

    const exportToHTML = () => {
        const entitiesHtml = (localArchive.entities || []).map(e => `
            <div class="card">
                <h3>[${e.type}] ${e.name} — <em>${e.status}</em></h3>
                <p>${e.summary}</p>
                <p><small>First seen: ${e.firstSeen} | Last seen: ${e.lastSeen} | Sources: ${e.sourceFiles.join(', ')}</small></p>
            </div>
        `).join('');
        const html = `<!DOCTYPE html><html><head><title>A.D.A.M.S BRAIN Archive</title><style>body{font-family:sans-serif;background:#0f172a;color:#f8fafc;padding:2rem;max-width:900px;margin:0 auto;}h1,h2,h3{color:#d4af37;}.card{background:#1e293b;padding:1rem;border-radius:0.25rem;margin-bottom:1rem;border:1px solid #334155;}</style></head><body><h1>A.D.A.M.S BRAIN Knowledge System</h1><div class="card">${localArchive.globalManifest}</div><h2>Entities (${(localArchive.entities || []).length})</h2>${entitiesHtml}<h2>Clusters</h2>${localArchive.categories.map(cat => `<h3>${cat.title}</h3><div class="card">${cat.manifest}</div>`).join('')}</body></html>`;
        const blob = new Blob([html], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = "Second_Brain_Archive.html"; a.click();
    };

    const exportToJSON = () => {
        const jsonString = JSON.stringify(localArchive, null, 2);
        const blob = new Blob([jsonString], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = "Second_Brain_Archive.json"; a.click();
    };

    const exportProjectsList = () => {
        let content = `# A.D.A.M.S BRAIN — Entities, Plans & Clusters\n\n`;
        if (localArchive.entities && localArchive.entities.length > 0) {
            content += `## Tracked Entities (${localArchive.entities.length})\n\n`;
            localArchive.entities.forEach(e => {
                content += `### [${e.type}] ${e.name} (${e.status})\n`;
                content += `- **First Seen**: ${e.firstSeen} | **Last Seen**: ${e.lastSeen}\n`;
                content += `- **Summary**: ${e.summary}\n`;
                if (e.invariants.length > 0) {
                    content += `- **Invariants**: ${e.invariants.map(i => `${i.name}: ${i.rule}`).join('; ')}\n`;
                }
                if (e.components.length > 0) {
                    content += `- **Components**: ${e.components.map(c => c.name).join(', ')}\n`;
                }
                content += `\n`;
            });
            content += `---\n\n`;
        }
        localArchive.categories.forEach(cat => {
            content += `## ${cat.title}\n`;
            content += `${cat.description}\n\n`;
            if (cat.subCategories && cat.subCategories.length > 0) {
                cat.subCategories.forEach(sub => {
                    content += `### ${sub.title}\n`;
                    content += `${sub.description}\n\n`;
                });
            }
            content += `---\n\n`;
        });

        const blob = new Blob([content], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = "Second_Brain_Manifest.md"; a.click();
    };

    const filteredCategories = useMemo(() => {
        let cats = localArchive.categories;
        if (debouncedHierarchySearch) {
            const query = debouncedHierarchySearch.toLowerCase();
            cats = cats.filter(cat => cat.title.toLowerCase().includes(query) || cat.description.toLowerCase().includes(query) || cat.subCategories.some(sub => sub.title.toLowerCase().includes(query)));
        }
        if (activeFilters.size > 0) {
            cats = cats.map(cat => ({
                ...cat,
                items: cat.items.filter(id => activeFilters.has(localArchive.globalInventory.find(i => i.id === id)?.category || '')),
                subCategories: cat.subCategories.map(sub => ({
                    ...sub,
                    items: sub.items.filter(id => activeFilters.has(localArchive.globalInventory.find(i => i.id === id)?.category || ''))
                }))
            }));
        }
        return cats;
    }, [localArchive, debouncedHierarchySearch, activeFilters]);

    const activeFilterSignature = useMemo(
        () => `${debouncedHierarchySearch}|${Array.from(activeFilters).sort().join(',')}|${viewMode}`,
        [debouncedHierarchySearch, activeFilters, viewMode]
    );
    const categoriesPagination = useInfiniteScrollList({
        items: filteredCategories,
        initialCount: 16,
        step: 16,
        resetKey: activeFilterSignature,
        rootMargin: '220px',
        enabled: viewMode === 'hierarchy',
    });

    if (isRouting) return <RoutingAnimation archive={localArchive} onComplete={() => setIsRouting(false)} />;

    return (
        <div className="w-full animate-fade-in relative flex items-start gap-3 xl:gap-4">
            {/* LEFT VERY THIN STICKY SIDE PANEL: Document Intake Processing Status, Stats, Drive/Local Upload & Auditory TL;DR */}
            <LeftIntakeStickyPanel
                archive={localArchive}
                onUpdateArchive={commitArchiveChange}
                onOpenDocuments={() => {
                    setFullDocInitialTab('raw');
                    setFullDocModalFileName('');
                }}
            />

            <div className="flex-1 min-w-0">
            {(viewMode !== 'dynamic' || showClassicTabs) && (
              <>
                <MobileTelemetryStrip
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                    onOpenViewDeliverable={() => {
                        setFullDocInitialTab('deliverables');
                        setFullDocModalFileName('');
                    }}
                    onOpenChat={() => setIsChatOpen(true)}
                />
            {/* Compact Archive Utility Bar: quick full-text sourceDocuments search trigger */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            if (viewMode === 'doc-search') {
                                setViewMode('dynamic');
                            } else {
                                setIsQuickDocSearchOpen((v) => !v);
                            }
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                            isQuickDocSearchOpen || viewMode === 'doc-search'
                                ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                                : 'bg-charcoal border-white/10 hover:border-amber-400/40 text-slate-300'
                        }`}
                    >
                        <SearchIcon className="w-3.5 h-3.5" />
                        Search Chat Logs ({(localArchive.sourceDocuments || []).length})
                    </button>
                    {viewMode !== 'doc-search' && (
                        <button
                            type="button"
                            onClick={() => {
                                setIsQuickDocSearchOpen(false);
                                setViewMode('doc-search');
                            }}
                            className="px-2 py-1 bg-void border border-white/10 hover:border-white/25 text-[11px] font-mono text-slate-400 hover:text-slate-200 rounded-md cursor-pointer"
                        >
                            Full View
                        </button>
                    )}
                </div>
            </div>

            {isQuickDocSearchOpen && viewMode !== 'doc-search' && (
                <div className="mb-5">
                    <DocumentFullTextSearchPanel
                        compact
                        sourceDocuments={localArchive.sourceDocuments || []}
                        onOpenDocument={(fileName, tab, query) => {
                            setFullDocInitialTab(tab);
                            setFullDocInitialSearchTerm(query || '');
                            setFullDocModalFileName(fileName);
                        }}
                        title="Quick Full-Text Search Across sourceDocuments"
                    />
                </div>
            )}
              </>
            )}

            {/* Secondary Back / Classic Views Bar — hidden on clean Dynamic Home */}
            {(viewMode !== 'dynamic' || showClassicTabs) && (
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-white/10 text-xs">
                <div className="flex items-center gap-3">
                    {viewMode !== 'dynamic' && (
                        <button
                            type="button"
                            onClick={() => {
                                setViewMode('dynamic');
                                setShowClassicTabs(false);
                            }}
                            className="px-2.5 py-1 bg-charcoal border border-white/15 hover:border-white/30 text-slate-200 rounded-md cursor-pointer"
                        >
                            ← Back to Projects
                        </button>
                    )}
                    <span className="font-mono text-[11px] text-slate-400">
                        {viewMode}
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setViewMode(viewMode === 'propagation' ? 'dynamic' : 'propagation')}
                        className={`px-2.5 py-1 border rounded-md cursor-pointer transition-colors ${
                            viewMode === 'propagation'
                                ? 'bg-gold/20 border-gold text-gold'
                                : 'bg-charcoal border-gold/35 hover:border-gold text-gold/90'
                        }`}
                    >
                        Propagation Studio
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsChatOpen(true)}
                        className="px-2.5 py-1 bg-charcoal border border-white/15 hover:border-amber-400/50 text-slate-200 rounded-md cursor-pointer"
                    >
                        Ask AI
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowClassicTabs((v) => !v)}
                        className="px-2.5 py-1 bg-charcoal border border-white/10 hover:border-white/25 text-slate-400 hover:text-white rounded-md cursor-pointer"
                    >
                        {showClassicTabs ? 'Hide Tools Bar' : 'All Views & Exports'}
                    </button>
                </div>
            </div>
            )}

            {showClassicTabs && (
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end mb-6 gap-4 pb-5 border-b border-white/10">
                <div className="flex flex-col gap-3 w-full">
                    <div className="flex flex-wrap gap-2 justify-start">
                        <button
                            onClick={() => setViewMode('dynamic')}
                            className={`px-3 py-1.5 rounded-md text-xs font-sans flex items-center gap-2 border transition-colors cursor-pointer ${
                                viewMode === 'dynamic'
                                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200 font-medium'
                                    : 'bg-charcoal border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                        >
                            Feed
                        </button>
                        <button
                            onClick={() => setViewMode('propagation')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'propagation'
                                    ? 'bg-gold/20 border-gold text-gold shadow-[0_0_15px_rgba(212,175,55,0.2)]'
                                    : 'bg-void border-gold/25 text-gold/80 hover:border-gold/60 hover:text-gold'
                            }`}
                        >
                            <SparklesIcon className="w-4 h-4" /> Propagation Studio
                        </button>
                        <button
                            onClick={() => {
                                setIsQuickDocSearchOpen(false);
                                setViewMode('doc-search');
                            }}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'doc-search'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-300 hover:border-gold/30 hover:text-gold'
                            }`}
                        >
                            <SearchIcon className="w-4 h-4" /> Chat Log Search
                        </button>
                        <button
                            onClick={() => setViewMode('lattice')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'lattice'
                                    ? 'bg-cyan-glow/15 border-cyan-glow/60 text-cyan-glow shadow-[0_0_15px_rgba(34,211,238,0.18)]'
                                    : 'bg-void border-white/10 text-cyan-glow/80 hover:border-cyan-glow/30 hover:text-cyan-glow'
                            }`}
                        >
                            <NetworkIcon className="w-4 h-4" /> Memory Lattice
                        </button>
                        <button
                            onClick={() => setViewMode('dashboard')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'dashboard'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-400 hover:border-gold/20 hover:text-gold/80'
                            }`}
                        >
                            <DatabaseIcon className="w-4 h-4" /> Dashboard
                        </button>
                        <button
                            onClick={() => setViewMode('work-queue')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'work-queue'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-400 hover:border-gold/20 hover:text-gold/80'
                            }`}
                        >
                            <ListIcon className="w-4 h-4" /> Work Queue
                        </button>
                        <button
                            onClick={() => {
                                setAgentInitialSubTab('roster');
                                setViewMode('agents');
                            }}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'agents'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-400 hover:border-gold/20 hover:text-gold/80'
                            }`}
                        >
                            <RocketIcon className="w-4 h-4" /> Agents
                        </button>
                        <button
                            onClick={() => setViewMode('timeline')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'timeline'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-400 hover:border-gold/20 hover:text-gold/80'
                            }`}
                        >
                            <ClockIcon className="w-4 h-4" /> Recursive Timeline
                        </button>
                        <button
                            onClick={() => setViewMode('graph')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'graph'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-400 hover:border-gold/20 hover:text-gold/80'
                            }`}
                        >
                            <ChartNetworkIcon className="w-4 h-4" /> Knowledge Graph
                        </button>
                        <button
                            onClick={() => setViewMode('3d')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === '3d'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-400 hover:border-gold/20 hover:text-gold/80'
                            }`}
                        >
                            3D Monuments
                        </button>
                        <button
                            onClick={() => setViewMode('hierarchy')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'hierarchy'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-400 hover:border-gold/20 hover:text-gold/80'
                            }`}
                        >
                            <ListIcon className="w-4 h-4" /> Source Clusters
                        </button>
                        <button
                            onClick={() => setViewMode('vault')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer ${
                                viewMode === 'vault'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-400 hover:border-gold/20 hover:text-gold/80'
                            }`}
                        >
                            <LockClosedIcon className="w-4 h-4" /> Vault
                        </button>
                        <button
                            onClick={() => setViewMode('axiomatic')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                viewMode === 'axiomatic'
                                    ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                                    : 'bg-void border-white/10 text-emerald-400/90 hover:border-emerald-400/50 hover:text-emerald-300'
                            }`}
                        >
                            <ZapIcon className="w-4 h-4" /> Synthesis
                        </button>
                        <button
                            onClick={() => setViewMode('manifold')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                viewMode === 'manifold'
                                    ? 'bg-cyan-950/60 border-cyan-400 text-cyan-300 shadow-[0_0_15px_rgba(34,211,238,0.2)]'
                                    : 'bg-void border-white/10 text-cyan-300/85 hover:border-cyan-400/50 hover:text-cyan-300'
                            }`}
                        >
                            <CpuIcon className="w-4 h-4" /> Manifold &amp; Stream
                        </button>
                        <button
                            onClick={() => setViewMode('connectors')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                viewMode === 'connectors'
                                    ? 'bg-gold/15 border-gold text-gold shadow-[0_0_15px_rgba(212,175,55,0.18)]'
                                    : 'bg-void border-white/10 text-slate-300 hover:border-gold/30 hover:text-gold'
                            }`}
                        >
                            <GlobeIcon className="w-4 h-4" /> Connectors
                        </button>
                        <button
                            onClick={() => setViewMode('web-agent')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                viewMode === 'web-agent'
                                    ? 'bg-cyan-950/60 border-cyan-400 text-cyan-300 shadow-[0_0_15px_rgba(34,211,238,0.2)]'
                                    : 'bg-void border-white/10 text-cyan-300/85 hover:border-cyan-400/50 hover:text-cyan-300'
                            }`}
                        >
                            <TerminalIcon className="w-4 h-4" /> Web Agent &amp; Pager
                        </button>
                        <button
                            onClick={() => setViewMode('upgrades')}
                            className={`px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                viewMode === 'upgrades'
                                    ? 'bg-gold/15 border-gold/50 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                                    : 'bg-void border-white/10 text-slate-400 hover:border-gold/20 hover:text-gold/80'
                            }`}
                        >
                            <RocketIcon className="w-4 h-4" /> Upgrades
                        </button>
                        <button
                            onClick={() => setIsChatOpen(true)}
                            className="px-3.5 py-2 rounded-sm text-xs font-mono uppercase tracking-widest flex items-center gap-2 bg-emerald-900/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-900/40 transition-all cursor-pointer"
                        >
                            <ChatBubbleIcon className="w-4 h-4" /> Query & Modify Brain
                        </button>
                    </div>
                    <div className="flex flex-wrap gap-2 justify-start lg:justify-end">
                        <button
                            onClick={() => {
                                setFullDocInitialTab('summary');
                                setFullDocModalFileName('');
                            }}
                            className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-gold bg-gold/20 text-gold hover:bg-gold/30 transition-all flex items-center gap-1.5 cursor-pointer shadow-[0_0_12px_rgba(212,175,55,0.18)]"
                        >
                            <SparklesIcon className="w-3 h-3" /> Summarize Conversation Logs
                        </button>
                        <button
                            onClick={() => {
                                setFullDocInitialTab('deliverables');
                                setFullDocModalFileName('');
                            }}
                            className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-emerald-400/60 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-900/50 transition-all flex items-center gap-1.5 cursor-pointer shadow-[0_0_12px_rgba(16,185,129,0.18)]"
                        >
                            <LayersIcon className="w-3 h-3" /> Deliverables & Annex
                        </button>
                        {obeliskDeliverables.length > 0 && (
                            <button
                                onClick={() => setObeliskIndex(0)}
                                className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-cyan-glow/60 bg-cyan-glow/15 text-cyan-glow hover:bg-cyan-glow/25 transition-all flex items-center gap-1.5 cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.2)]"
                            >
                                <SparklesIcon className="w-3 h-3" /> Unseal Obelisk ({obeliskDeliverables.length})
                            </button>
                        )}
                        <button
                            onClick={() => {
                                setFullDocInitialTab('raw');
                                setFullDocModalFileName('');
                            }}
                            className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-gold/40 bg-gold/10 text-gold hover:bg-gold/20 transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                            <FileTextIcon className="w-3 h-3" /> View Full Documents
                        </button>
                        <button
                            onClick={() => setIsSelfModifyOpen(true)}
                            className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-emerald-500/40 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-900/40 transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                            Alter App (AI / User)
                        </button>
                        <button
                            onClick={() => setIsMultimodalStudioOpen(true)}
                            className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-sky-500/40 bg-sky-950/30 text-sky-300 hover:bg-sky-900/40 transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                            Voice &amp; Image Studio
                        </button>
                        <button
                            onClick={() => setIsMasterPromptOpen(true)}
                            className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-gold/40 bg-gold/10 text-gold hover:bg-gold/20 transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                            Master Prompt
                        </button>
                        <button onClick={exportToZip} className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-white/10 bg-void hover:border-gold/30 hover:text-gold transition-all flex items-center gap-1 cursor-pointer"><DownloadIcon className="w-3 h-3"/> ZIP</button>
                        <button onClick={exportToHTML} className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-white/10 bg-void hover:border-gold/30 hover:text-gold transition-all flex items-center gap-1 cursor-pointer"><ShareIcon className="w-3 h-3"/> HTML</button>
                        <button onClick={exportToJSON} className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-white/10 bg-void hover:border-gold/30 hover:text-gold transition-all flex items-center gap-1 cursor-pointer"><DownloadIcon className="w-3 h-3"/> JSON</button>
                        <button onClick={exportProjectsList} className="px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border border-white/10 bg-void hover:border-gold/30 hover:text-gold transition-all flex items-center gap-1 cursor-pointer"><ListIcon className="w-3 h-3"/> MANIFEST</button>
                        <button onClick={handleAutoCluster} disabled={isClustering} className={`px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border transition-all flex items-center gap-1 cursor-pointer ${isClustering ? 'bg-gold/20 border-gold/50 text-gold opacity-50 cursor-not-allowed' : 'bg-void border-white/10 hover:border-gold/30 hover:text-gold'}`}>
                            <RocketIcon className={`w-3 h-3 ${isClustering ? 'animate-spin' : ''}`}/> {isClustering ? 'Clustering...' : 'Auto-Cluster'}
                        </button>
                        {viewMode === 'hierarchy' && (
                            <button onClick={() => setIsEditingGlobal(!isEditingGlobal)} className={`px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest font-mono border transition-all flex items-center gap-1 cursor-pointer ${isEditingGlobal ? 'bg-amber-900/20 text-amber-400 border-amber-500/50' : 'bg-void border-white/10 hover:border-gold/30 hover:text-gold'}`}><EditIcon className="w-3 h-3"/> Edit Clusters</button>
                        )}
                    </div>
                </div>
            </div>
            )}

            {statusBanner && (
                <div className="mb-6 p-3 bg-charcoal border border-sky-400/40 rounded-md flex items-center justify-between text-xs font-mono text-sky-200">
                    <span>{statusBanner}</span>
                    <button onClick={() => setStatusBanner(null)} className="text-slate-400 hover:text-parchment uppercase text-[10px] tracking-widest cursor-pointer">Dismiss</button>
                </div>
            )}

            {/* VIEW -1: DYNAMIC INFINITE-SCROLL WORKSPACE (DEFAULT) */}
            {viewMode === 'dynamic' && (
                <DynamicWorkspaceView
                    archive={localArchive}
                    userId={userId}
                    modelStatus={modelStatus}
                    onRefreshModelStatus={onRefreshModelStatus}
                    onUpdateArchive={commitArchiveChange}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                    onOpenFullDoc={(fileName, initialTab = 'raw', searchTerm = '') => {
                        setFullDocInitialTab(initialTab);
                        setFullDocInitialSearchTerm(searchTerm);
                        setFullDocModalFileName(fileName ?? '');
                    }}
                    onOpenFullIngest={onOpenIngest}
                    onOpenPlainJsonApi={onOpenPlainJsonApi}
                    onOpenRiftThreshold={onOpenRiftThreshold}
                    onOpenMultimodalStudio={() => setIsMultimodalStudioOpen(true)}
                    onOpenChat={() => setIsChatOpen(true)}
                    onNavigateClassicView={(target) => setViewMode(target)}
                    requestedManifestSignal={chatManifestSignal || requestedManifestSignal}
                    belowFoldToolbar={
                      !showClassicTabs ? (
                        <div className="space-y-3">
                          <MobileTelemetryStrip
                            archive={localArchive}
                            onUpdateArchive={commitArchiveChange}
                            onOpenViewDeliverable={() => {
                              setFullDocInitialTab('deliverables');
                              setFullDocModalFileName('');
                            }}
                            onOpenChat={() => setIsChatOpen(true)}
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setIsQuickDocSearchOpen((v) => !v)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                                  isQuickDocSearchOpen
                                    ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                                    : 'bg-charcoal border-white/10 hover:border-amber-400/40 text-slate-300'
                                }`}
                              >
                                <SearchIcon className="w-3.5 h-3.5" />
                                Search Chat Logs ({(localArchive.sourceDocuments || []).length})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsQuickDocSearchOpen(false);
                                  setViewMode('doc-search');
                                }}
                                className="px-2 py-1 bg-void border border-white/10 hover:border-white/25 text-[11px] font-mono text-slate-400 hover:text-slate-200 rounded-md cursor-pointer"
                              >
                                Full View
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowClassicTabs(true)}
                              className="px-2.5 py-1 bg-charcoal border border-white/10 hover:border-white/25 text-slate-400 hover:text-white rounded-md cursor-pointer"
                            >
                              All Views &amp; Exports
                            </button>
                          </div>
                          {isQuickDocSearchOpen && (
                            <DocumentFullTextSearchPanel
                              compact
                              sourceDocuments={localArchive.sourceDocuments || []}
                              onOpenDocument={(fileName, tab, query) => {
                                setFullDocInitialTab(tab);
                                setFullDocInitialSearchTerm(query || '');
                                setFullDocModalFileName(fileName);
                              }}
                              title="Quick Full-Text Search Across sourceDocuments"
                            />
                          )}
                        </div>
                      ) : null
                    }
                />
            )}

            {/* VIEW -0.5: DEDICATED FULL-TEXT SOURCE DOCUMENTS SEARCH */}
            {viewMode === 'doc-search' && (
                <DocumentFullTextSearchPanel
                    sourceDocuments={localArchive.sourceDocuments || []}
                    initialQuery={debouncedHierarchySearch}
                    onOpenDocument={(fileName, tab, query) => {
                        setFullDocInitialTab(tab);
                        setFullDocInitialSearchTerm(query || '');
                        setFullDocModalFileName(fileName);
                    }}
                    title="Full-Text Search Across All Ingested Chat Logs"
                />
            )}

            {/* VIEW 0A: PROPAGATION & ACTUALIZATION STUDIO */}
            {viewMode === 'propagation' && (
                <PropagationStudioView
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                    onJumpManifest={(target) => {
                        if (target === 'feed') {
                            setViewMode('dynamic');
                        } else {
                            setViewMode('dynamic');
                            setChatManifestSignal({ id: target as DynamicManifestId, nonce: Date.now() });
                        }
                    }}
                />
            )}

            {/* VIEW 0: LIVE RIFT MEMORY LATTICE SCHEMATIC */}
            {viewMode === 'lattice' && (
                <RiftMemoryLatticeView
                    archive={localArchive}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                    onNavigateTab={(tab) => setViewMode(tab)}
                    onOpenFullDoc={(fileName, initialTab = 'summary') => {
                        setFullDocInitialTab(initialTab);
                        setFullDocModalFileName(fileName ?? '');
                    }}
                />
            )}

            {/* VIEW 1: SECOND BRAIN DASHBOARD */}
            {viewMode === 'dashboard' && (
                <DashboardView
                    archive={localArchive}
                    modelStatus={modelStatus}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                    onUpdateEntity={handleUpdateEntity}
                    onCreateEntity={handleCreateEntity}
                    onUpdateArchive={commitArchiveChange}
                    onNavigateView={(target) => {
                        if (target === 'approvals') {
                            setAgentInitialSubTab('approvals');
                            setViewMode('agents');
                        } else if (target === 'agents') {
                            setAgentInitialSubTab('roster');
                            setViewMode('agents');
                        } else if (target === 'work-queue') {
                            setViewMode('work-queue');
                        } else if (target === 'timeline' || target === 'graph' || target === 'hierarchy' || target === '3d') {
                            setViewMode(target);
                        }
                    }}
                    onOpenIngest={() => onOpenIngest && onOpenIngest()}
                    onSynthesizeAI={handleSynthesizeAI}
                    isSynthesizing={isSynthesizing}
                    onOpenFullDoc={(fileName) => setFullDocModalFileName(fileName ?? '')}
                    onOpenSelfModify={() => setIsSelfModifyOpen(true)}
                    onOpenMultimodalStudio={() => setIsMultimodalStudioOpen(true)}
                />
            )}

            {/* VIEW 1B: WORK QUEUE */}
            {viewMode === 'work-queue' && (
                <WorkQueueView
                    archive={localArchive}
                    userId={userId}
                    onUpdateArchive={commitArchiveChange}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                    onNavigateAgents={(workItemId) => {
                        if (workItemId) setAgentInitialWorkItemId(workItemId);
                        setAgentInitialSubTab('roster');
                        setViewMode('agents');
                    }}
                    onOpenPlainJsonApi={onOpenPlainJsonApi}
                />
            )}

            {/* VIEW 1C: THINKING AGENTS & HARNESS */}
            {viewMode === 'agents' && (
                <AgentsView
                    archive={localArchive}
                    userId={userId}
                    modelStatus={modelStatus}
                    onRefreshModelStatus={onRefreshModelStatus}
                    onUpdateArchive={commitArchiveChange}
                    initialWorkItemId={agentInitialWorkItemId}
                    initialSubTab={agentInitialSubTab}
                    onOpenVault={() => setViewMode('vault')}
                />
            )}

            {/* VIEW 2: RECURSIVE TIMELINE */}
            {viewMode === 'timeline' && (
                <RecursiveTimeline
                    archive={localArchive}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                />
            )}

            {/* VIEW 3: INTERACTIVE CONNECTIONS GRAPH */}
            {viewMode === 'graph' && (
                <NetworkGraph
                    archive={localArchive}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                    onUpdateArchive={commitArchiveChange}
                    onOpenFullDoc={(fileName) => {
                        setFullDocInitialTab('raw');
                        setFullDocModalFileName(fileName);
                    }}
                />
            )}

            {/* VIEW 4: THREE.JS 3D MONUMENT SCENE */}
            {viewMode === '3d' && (
                <ThreeKnowledgeScene
                    archive={localArchive}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                    onOpenFullDoc={(fileName) => setFullDocModalFileName(fileName)}
                />
            )}

            {/* VIEW 5: SOURCE CLUSTERS HIERARCHY */}
            {viewMode === 'hierarchy' && (
                <>
                    <div className="mb-6 p-5 bg-charcoal/50 border border-white/10 rounded-sm">
                        <div className="text-[10px] font-mono uppercase tracking-widest text-gold/70 mb-2">
                            Executive Synthesis
                        </div>
                        <div className="prose prose-invert prose-sm max-w-none font-mono text-slate-300">
                            <Markdown>{localArchive.globalManifest}</Markdown>
                        </div>
                    </div>

                    <div className="mb-8 p-4 bg-void border border-gold/20 rounded-sm relative overflow-hidden">
                        <div className="absolute inset-0 bg-gradient-to-r from-gold/5 to-transparent pointer-events-none" />
                        <h3 className="font-mono text-gold mb-3 uppercase tracking-widest text-xs flex items-center gap-2 relative z-10"><DatabaseIcon className="w-4 h-4"/> Quick Note / External LLM Project Sync</h3>
                        <textarea 
                            value={projectDumpText}
                            onChange={(e) => setProjectDumpText(e.target.value)}
                            placeholder="Paste project notes or outputs from external LLMs here to sync directly into your A.D.A.M.S BRAIN..."
                            className="w-full bg-void border border-gold/30 rounded-sm p-3 text-slate-300 font-mono text-sm focus:outline-none focus:border-gold/60 min-h-[80px] mb-3 relative z-10"
                        />
                        <div className="flex justify-end relative z-10">
                            <button
                                onClick={handleProjectDump}
                                disabled={isSyncingLLM || !projectDumpText.trim()}
                                className={`px-4 py-2 text-xs font-mono uppercase tracking-widest rounded-sm border transition-all flex items-center gap-2 ${projectDumpText.trim() ? 'bg-gold/10 hover:bg-gold/20 hover:text-gold border-gold/40 text-gold shadow-[0_0_15px_rgba(212,175,55,0.15)] cursor-pointer' : 'bg-void border-white/10 text-slate-500 cursor-not-allowed'}`}
                            >
                                <PlusIcon className="w-4 h-4"/> {isSyncingLLM ? 'Syncing...' : 'Sync to A.D.A.M.S BRAIN'}
                            </button>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-4 mb-8 items-center glass-panel davinci-border p-4 rounded-sm">
                        <div className="relative flex-grow max-w-md">
                            <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gold/50" />
                            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search Clusters & Snippets..." className="w-full bg-void border border-white/10 rounded-sm py-2 pl-10 pr-4 text-sm font-mono focus:ring-1 focus:ring-gold/50 focus:border-gold/50 focus:outline-none transition-all" />
                        </div>
                        <div className="flex gap-2 items-center flex-wrap max-w-full">
                            <span className="flex items-center gap-1"><FilterIcon className="w-4 h-4 text-gold/50" /> <span className="text-[10px] text-slate-500 uppercase font-mono tracking-widest hidden sm:inline">Filters</span></span>
                            {Array.from(new Set(['prompt', 'response', 'insight', 'code', 'white_paper', 'theory', 'construct', 'tool', 'business_idea', 'app', 'framework', 'project', 'timeline', 'database', 'graph', ...(localArchive.appConfig?.customCategories || [])])).map(cat => (
                                <button key={cat} onClick={() => toggleFilter(cat)} className={`px-2 py-1 rounded-sm text-[10px] uppercase tracking-widest font-mono border transition-all cursor-pointer ${activeFilters.has(cat) ? 'bg-gold/20 border-gold/50 text-gold' : 'border-white/10 text-slate-500 hover:text-gold/70 hover:border-gold/30'}`}>{cat.replace('_', ' ')}</button>
                            ))}
                        </div>
                        {isEditingGlobal && (
                            <button onClick={handleAddCategory} className="ml-auto px-4 py-2 bg-gold/10 hover:bg-gold/20 border border-gold/30 text-gold text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-2 transition-all cursor-pointer"><PlusIcon className="w-4 h-4"/> New Cluster</button>
                        )}
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-3 px-1">
                        <span>
                            Showing {categoriesPagination.visibleItems.length} of{' '}
                            {filteredCategories.length.toLocaleString()} organized cluster
                            {filteredCategories.length === 1 ? '' : 's'}
                        </span>
                        {categoriesPagination.hasMore && (
                            <span className="text-gold/80">Scroll to load more clusters</span>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                        <AnimatePresence>
                            {categoriesPagination.visibleItems.map(cat => (
                                <motion.div key={cat.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                                    <CategoryView 
                                        cat={cat} inventory={localArchive.globalInventory} 
                                        onRemove={() => handleRemoveCategory(cat.id)} onRemoveSub={(subId) => handleRemoveSubCategory(cat.id, subId)}
                                        isEditingGlobal={isEditingGlobal} onUpdate={handleUpdateCategory} onAddSub={() => handleAddSubCategory(cat.id)}
                                        onDropSnippet={handleDropSnippet} onUpdateSnippet={handleUpdateSnippet}
                                        onOpenFullDoc={(fileName) => {
                                            setFullDocInitialSearchTerm(debouncedHierarchySearch);
                                            setFullDocModalFileName(fileName);
                                        }}
                                        searchQuery={debouncedHierarchySearch}
                                    />
                                </motion.div>
                            ))}
                        </AnimatePresence>
                        {categoriesPagination.hasMore && (
                            <div ref={categoriesPagination.sentinelRef} className="py-5 flex justify-center">
                                <button
                                    type="button"
                                    onClick={categoriesPagination.loadMore}
                                    className="px-4 py-2 bg-charcoal border border-gold/30 hover:border-gold/60 text-xs font-mono uppercase tracking-widest text-gold rounded-sm cursor-pointer"
                                >
                                    Load more clusters ({categoriesPagination.remainingCount} remaining)
                                </button>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* VIEW 6: SECURE SECRETS VAULT */}
            {viewMode === 'vault' && (
                <VaultView
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                    modelStatus={modelStatus}
                    onOpenApiScout={() => {
                        setAgentInitialSubTab('api-scout');
                        setViewMode('agents');
                    }}
                />
            )}

            {/* VIEW 7: AXIOMATIC VARIABLE REDUCTION & GEOMETRIC FORCING LAB */}
            {viewMode === 'axiomatic' && (
                <AxiomaticSynthesisView
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                />
            )}

            {/* VIEW 7B: HOPF-T2 MANIFOLD, MATH-CHECK & LIVE STREAM CONSOLE */}
            {viewMode === 'manifold' && (
                <HopfManifoldConsole
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                    onNavigateAxiomatic={() => setViewMode('axiomatic')}
                />
            )}

            {/* VIEW 7C: MULTI-PLATFORM KNOWLEDGE CONNECTORS */}
            {viewMode === 'connectors' && (
                <ConnectorsHubView
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                    onOpenDrivePicker={onOpenIngest}
                />
            )}

            {/* VIEW 7D: CHROMIUM WEB AGENT & PHONE DAEMON PAGER */}
            {viewMode === 'web-agent' && (
                <WebAgentPagerView
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                />
            )}

            {/* VIEW 8: A.D.A.M UPGRADE NEXUS */}
            {viewMode === 'upgrades' && (
                <UpgradeNexusView
                    archive={localArchive}
                    modelStatus={modelStatus}
                    onUpdateArchive={commitArchiveChange}
                    onInspectEntity={(entity) => setInspectedEntityId(entity.id)}
                    onOpenMultimodalStudio={() => setIsMultimodalStudioOpen(true)}
                    onNavigateView={(target) => setViewMode(target)}
                />
            )}
            </div>

            {/* RIGHT VERY THIN STICKY SIDE PANEL: Agent & Process Task Completion Status, Prompting, Deliverable & Auditory TL;DR */}
            <RightAgentTaskStickyPanel
                archive={localArchive}
                onOpenViewDeliverable={() => {
                    setFullDocInitialTab('deliverables');
                    setFullDocModalFileName('');
                }}
                onOpenChat={() => setIsChatOpen(true)}
                onOpenAgents={() => {
                    setAgentInitialSubTab('roster');
                    setViewMode('agents');
                }}
            />

            {/* ENTITY INSPECTOR MODAL */}
            {inspectedEntity && (
                <EntityInspectorModal
                    entity={inspectedEntity}
                    archive={localArchive}
                    onClose={() => setInspectedEntityId(null)}
                    onSelectEntity={(entityId) => setInspectedEntityId(entityId)}
                    onUpdateEntity={handleUpdateEntity}
                    onDeleteEntity={handleDeleteEntity}
                    onAddConnection={handleAddConnection}
                    onDeleteConnection={handleDeleteConnection}
                    onOpenFullDoc={(fileName) => setFullDocModalFileName(fileName)}
                />
            )}

            {/* FULL DOCUMENT & AI CONVERSATION SUMMARIZER MODAL */}
            {fullDocModalFileName !== null && (
                <FullDocumentModal
                    archive={localArchive}
                    initialFileName={fullDocModalFileName || undefined}
                    initialTab={fullDocInitialTab}
                    initialSearchTerm={fullDocInitialSearchTerm}
                    onSaveSummary={handleSaveConversationSummary}
                    onExportActionItemsToQueue={handleExportSummaryActionItems}
                    onPromoteDeliverablesToBrain={handlePromoteDeliverablesToBrain}
                    onClose={() => {
                        setFullDocModalFileName(null);
                        setFullDocInitialTab('raw');
                        setFullDocInitialSearchTerm('');
                    }}
                />
            )}

            {/* SELF-MODIFICATION STUDIO MODAL */}
            {isSelfModifyOpen && (
                <SelfModifyModal
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                    onClose={() => setIsSelfModifyOpen(false)}
                />
            )}

            {/* MULTIMODAL VOICE, IMAGE & TRANSCRIBE STUDIO MODAL */}
            {isMultimodalStudioOpen && (
                <MultimodalStudioModal
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                    onClose={() => setIsMultimodalStudioOpen(false)}
                />
            )}

            {/* ARCHIVE QUERY & SELF-MODIFICATION CHATBOT PANEL */}
            <AnimatePresence>
                {isChatOpen && (
                    <ChatPanel
                        archive={localArchive}
                        onUpdateArchive={commitArchiveChange}
                        onNavigateManifest={(manifestId) => {
                            if (manifestId === 'feed') {
                                setViewMode('dynamic');
                                return;
                            }
                            setViewMode('dynamic');
                            setChatManifestSignal({
                                id: manifestId as DynamicManifestId,
                                nonce: Date.now(),
                            });
                        }}
                        onClose={() => setIsChatOpen(false)}
                    />
                )}
            </AnimatePresence>

            {isMasterPromptOpen && (
                <MasterPromptModal
                    archive={localArchive}
                    onUpdateArchive={commitArchiveChange}
                    onClose={() => setIsMasterPromptOpen(false)}
                />
            )}

            {obeliskIndex !== null && obeliskDeliverables[obeliskIndex] && (
                <DeliverableMonolithModal
                    deliverable={obeliskDeliverables[obeliskIndex]}
                    totalCount={obeliskDeliverables.length}
                    onPrev={
                        obeliskIndex > 0
                            ? () => setObeliskIndex((i) => (i !== null ? i - 1 : null))
                            : undefined
                    }
                    onNext={
                        obeliskIndex < obeliskDeliverables.length - 1
                            ? () => setObeliskIndex((i) => (i !== null ? i + 1 : null))
                            : undefined
                    }
                    onClose={() => setObeliskIndex(null)}
                />
            )}
        </div>
    );
};
