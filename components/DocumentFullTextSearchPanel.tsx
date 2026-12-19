import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  FileText,
  Sparkles,
  Layers,
  Loader2,
  Clock,
  Hash,
} from 'lucide-react';
import type { SourceDocument } from '../types';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useInfiniteScrollList } from '../hooks/useInfiniteScrollList';
import {
  parseSearchTokens,
  searchSourceDocuments,
  splitHighlightSegments,
} from '../services/documentSearchService';

interface DocumentFullTextSearchPanelProps {
  sourceDocuments: SourceDocument[];
  onOpenDocument: (
    fileName: string,
    tab: 'raw' | 'summary' | 'deliverables',
    searchTerm?: string
  ) => void;
  compact?: boolean;
  initialQuery?: string;
  title?: string;
}

const HighlightedText: React.FC<{
  text: string;
  tokens: string[];
  className?: string;
}> = ({ text, tokens, className }) => {
  const segments = useMemo(
    () => splitHighlightSegments(text, tokens),
    [text, tokens]
  );

  if (tokens.length === 0) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.matched ? (
          <mark
            key={idx}
            className="bg-amber-400/35 text-amber-100 px-0.5 rounded-sm font-semibold"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </span>
  );
};

export const DocumentFullTextSearchPanel: React.FC<
  DocumentFullTextSearchPanelProps
> = ({
  sourceDocuments,
  onOpenDocument,
  compact = false,
  initialQuery = '',
  title = 'Full-Text Chat Log Search',
}) => {
  const [rawQuery, setRawQuery] = useState(initialQuery);
  const [originFilter, setOriginFilter] = useState<string>('all');
  const debouncedQuery = useDebouncedValue(rawQuery, 220);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const isDebouncing = rawQuery.trim() !== debouncedQuery.trim();
  const tokens = useMemo(
    () => parseSearchTokens(debouncedQuery),
    [debouncedQuery]
  );

  const availableOrigins = useMemo(() => {
    const counts = new Map<string, number>();
    sourceDocuments.forEach((doc) => {
      const origin = doc.origin || 'local';
      counts.set(origin, (counts.get(origin) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [sourceDocuments]);

  const searchHits = useMemo(
    () =>
      searchSourceDocuments(sourceDocuments, debouncedQuery, {
        originFilter,
        maxExcerptsPerDoc: compact ? 2 : 3,
      }),
    [sourceDocuments, debouncedQuery, originFilter, compact]
  );

  const totalMatchesAcrossLogs = useMemo(
    () => searchHits.reduce((sum, hit) => sum + hit.totalMatchCount, 0),
    [searchHits]
  );

  const pagination = useInfiniteScrollList({
    items: searchHits,
    initialCount: compact ? 15 : 20,
    step: 20,
    resetKey: `${debouncedQuery}|${originFilter}|${sourceDocuments.length}`,
    rootRef: compact ? scrollContainerRef : undefined,
    rootMargin: '160px',
    enabled: true,
  });

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && rawQuery) {
      e.preventDefault();
      setRawQuery('');
    }
  };

  return (
    <section className="bg-charcoal border border-white/15 rounded-lg overflow-hidden">
      {/* Header & Search Controls */}
      <div className="p-4 border-b border-white/10 bg-[#121722] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-parchment flex items-center gap-2">
              <Search className="w-4 h-4 text-amber-300" />
              {title}
            </h3>
            <p className="text-[11px] font-mono text-slate-400">
              Instant debounced full-text indexing across{' '}
              {sourceDocuments.length.toLocaleString()} ingested source document
              {sourceDocuments.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono">
            {isDebouncing ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/15 border border-amber-400/35 text-amber-200">
                <Loader2 className="w-3 h-3 animate-spin" />
                Searching…
              </span>
            ) : tokens.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-400/35 text-emerald-200">
                <Hash className="w-3 h-3" />
                {totalMatchesAcrossLogs.toLocaleString()} hit
                {totalMatchesAcrossLogs === 1 ? '' : 's'} in{' '}
                {searchHits.length.toLocaleString()} log
                {searchHits.length === 1 ? '' : 's'}
              </span>
            ) : (
              <span className="text-slate-400">
                Showing {searchHits.length.toLocaleString()} logs
              </span>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={rawQuery}
            onChange={(e) => setRawQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder='Search all ingested chat logs (supports multiple keywords & "exact phrases")...'
            aria-label="Full-text search across source documents"
            className="w-full bg-void border border-white/15 focus:border-amber-400/60 rounded-md py-2 pl-9 pr-9 text-xs text-parchment placeholder:text-slate-500 focus:outline-none font-mono"
          />
          {rawQuery && (
            <button
              type="button"
              onClick={() => setRawQuery('')}
              aria-label="Clear search query"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Origin Filters */}
        {availableOrigins.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mr-1">
              Origin:
            </span>
            <button
              type="button"
              onClick={() => setOriginFilter('all')}
              className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                originFilter === 'all'
                  ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                  : 'bg-void border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({sourceDocuments.length})
            </button>
            {availableOrigins.map(([origin, count]) => (
              <button
                key={origin}
                type="button"
                onClick={() => setOriginFilter(origin)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                  originFilter === origin
                    ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                    : 'bg-void border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {origin} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results Body */}
      <div
        ref={compact ? scrollContainerRef : undefined}
        className={`p-4 space-y-3 ${
          compact ? 'max-h-[460px] overflow-y-auto custom-scrollbar' : ''
        }`}
      >
        {sourceDocuments.length === 0 ? (
          <div className="p-8 text-center bg-void border border-white/10 rounded-md space-y-1">
            <div className="text-xs font-medium text-slate-300">
              No ingested chat logs yet
            </div>
            <div className="text-[11px] text-slate-500 font-mono">
              Upload local files, connect Google Drive, or paste chat exports to index sourceDocuments.
            </div>
          </div>
        ) : searchHits.length === 0 ? (
          <div className="p-8 text-center bg-void border border-white/10 rounded-md space-y-2">
            <div className="text-xs font-medium text-slate-200">
              No ingested chat logs matched &ldquo;{debouncedQuery}&rdquo;
            </div>
            <div className="text-[11px] text-slate-500 font-mono">
              Try fewer keywords, check the origin filter, or clear the search input.
            </div>
            {(rawQuery || originFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setRawQuery('');
                  setOriginFilter('all');
                }}
                className="px-3 py-1 bg-charcoal border border-white/15 hover:border-amber-400/40 text-xs text-amber-200 rounded cursor-pointer"
              >
                Reset search &amp; filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 px-0.5">
              <span>
                Showing {pagination.visibleItems.length} of{' '}
                {searchHits.length.toLocaleString()} matching document
                {searchHits.length === 1 ? '' : 's'}
              </span>
              {pagination.hasMore && (
                <span className="text-amber-300/80">
                  Scroll to load next batch
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {pagination.visibleItems.map((hit) => {
                const { doc, excerpts, totalMatchCount, matchedFields } = hit;
                const openQuery = tokens.length > 0 ? debouncedQuery.trim() : undefined;
                return (
                  <article
                    key={doc.id}
                    className="p-3.5 bg-void border border-white/10 hover:border-amber-400/35 rounded-md transition-colors space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                          <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-amber-200">
                            {doc.origin || 'local'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {(doc.ingestedAt || '').slice(0, 10) || 'Archived'}
                          </span>
                          <span>{doc.content.length.toLocaleString()} chars</span>
                          {totalMatchCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                              {totalMatchCount} match{totalMatchCount === 1 ? '' : 'es'}
                            </span>
                          )}
                          {matchedFields.length > 0 && (
                            <span className="text-slate-500">
                              in {matchedFields.join(', ')}
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm font-semibold text-parchment break-words">
                          <HighlightedText text={doc.name} tokens={tokens} />
                        </h4>

                        {doc.summary?.title && (
                          <div className="text-xs text-sky-200/90">
                            Summary:{' '}
                            <HighlightedText
                              text={doc.summary.title}
                              tokens={tokens}
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDocument(doc.name, 'raw', openQuery)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-charcoal hover:bg-white/5 border border-white/15 hover:border-amber-400/45 text-xs text-slate-100 rounded cursor-pointer"
                        >
                          <FileText className="w-3 h-3 text-amber-300" />
                          Open Log
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDocument(doc.name, 'summary', openQuery)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-charcoal hover:bg-white/5 border border-white/15 text-xs text-amber-200 rounded cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          Summary
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDocument(doc.name, 'deliverables', openQuery)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-charcoal hover:bg-white/5 border border-white/15 text-xs text-emerald-300 rounded cursor-pointer"
                        >
                          <Layers className="w-3 h-3" />
                          Deliverables
                        </button>
                      </div>
                    </div>

                    {excerpts.length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-white/10">
                        {excerpts.map((ex) => (
                          <button
                            key={ex.id}
                            type="button"
                            onClick={() =>
                              onOpenDocument(doc.name, 'raw', openQuery)
                            }
                            className="w-full text-left px-2.5 py-1.5 rounded bg-charcoal/70 hover:bg-charcoal border border-white/5 hover:border-amber-400/30 transition-colors cursor-pointer block"
                          >
                            <div className="text-[10px] font-mono text-slate-500 mb-0.5">
                              {ex.field === 'summary'
                                ? 'Summary Excerpt'
                                : `Line ${ex.lineNumber}`}
                            </div>
                            <div className="text-xs font-mono text-slate-300 leading-relaxed break-words">
                              <HighlightedText text={ex.text} tokens={tokens} />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {pagination.hasMore && (
              <div
                ref={pagination.sentinelRef}
                className="py-3 flex justify-center"
              >
                <button
                  type="button"
                  onClick={pagination.loadMore}
                  className="px-3.5 py-1.5 bg-void border border-white/15 hover:border-amber-400/45 text-xs font-mono text-amber-200 rounded cursor-pointer"
                >
                  Load more logs ({pagination.remainingCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
