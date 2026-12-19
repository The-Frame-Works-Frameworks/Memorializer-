import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';

export interface UseInfiniteScrollListOptions<T> {
  items: readonly T[];
  initialCount?: number;
  step?: number;
  resetKey?: string | number | boolean;
  rootRef?: RefObject<HTMLElement | null>;
  rootMargin?: string;
  enabled?: boolean;
}

export interface UseInfiniteScrollListResult<T> {
  visibleItems: T[];
  visibleCount: number;
  totalCount: number;
  hasMore: boolean;
  remainingCount: number;
  loadMore: () => void;
  reset: () => void;
  sentinelRef: RefObject<HTMLDivElement | null>;
}

/**
 * Reusable incremental windowing + IntersectionObserver infinite scroll hook.
 * Works with both document/viewport scrolling (rootRef omitted) and
 * fixed-height scrollable containers (rootRef provided).
 */
export function useInfiniteScrollList<T>({
  items,
  initialCount = 24,
  step = 24,
  resetKey,
  rootRef,
  rootMargin = '160px',
  enabled = true,
}: UseInfiniteScrollListOptions<T>): UseInfiniteScrollListResult<T> {
  const [visibleCount, setVisibleCount] = useState<number>(initialCount);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const totalCount = items.length;

  useEffect(() => {
    setVisibleCount(initialCount);
  }, [resetKey, initialCount]);

  // If items grow from 0 -> N while visibleCount was already initialized, keep minimum initialCount
  useEffect(() => {
    setVisibleCount((prev) => {
      if (totalCount === 0) return initialCount;
      if (prev < initialCount) return initialCount;
      return prev;
    });
  }, [totalCount, initialCount]);

  const effectiveCount = Math.min(visibleCount, totalCount);
  const hasMore = effectiveCount < totalCount;
  const remainingCount = Math.max(0, totalCount - effectiveCount);

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(totalCount, prev + step));
  }, [totalCount, step]);

  const reset = useCallback(() => {
    setVisibleCount(initialCount);
  }, [initialCount]);

  useEffect(() => {
    if (!enabled || !hasMore) return;
    const sentinelEl = sentinelRef.current;
    if (!sentinelEl) return;

    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(totalCount, prev + step));
        }
      },
      {
        root: rootRef?.current ?? null,
        rootMargin,
        threshold: 0.01,
      }
    );

    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [enabled, hasMore, totalCount, step, rootRef, rootMargin, effectiveCount]);

  const visibleItems = useMemo(
    () => items.slice(0, effectiveCount),
    [items, effectiveCount]
  );

  return {
    visibleItems,
    visibleCount: effectiveCount,
    totalCount,
    hasMore,
    remainingCount,
    loadMore,
    reset,
    sentinelRef,
  };
}
