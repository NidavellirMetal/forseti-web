import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, isAbortError } from "../api/client.ts";
import { resolveNextCursor } from "./reducer.ts";

/** Extract a localized error code string from an unknown rejection value. */
export function errorCodeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : "unknown";
}

/** Combine initial page results with cursor-appended items and error state. */
export function mergeCursorPage<Item extends { readonly id: number }>(
  initialItems: readonly Item[] | undefined,
  initialNextCursor: string | null | undefined,
  extraItems: readonly Item[],
  extraCursor: string | null | undefined,
  pageError: string | null,
  loadMoreError: string | null,
): {
  readonly items: readonly Item[];
  readonly nextCursor: string | null;
  readonly errorCode: string | null;
} {
  // Rows can move between pages while the reader pages through them.
  const byId = new Map([...(initialItems ?? []), ...extraItems].map((item) => [item.id, item]));
  const items = [...byId.values()];
  const initialCursor = resolveNextCursor(null, [], initialNextCursor ?? null).cursor;
  const nextCursor = extraCursor !== undefined ? extraCursor : initialCursor;
  const errorCode = loadMoreError ?? pageError;
  return { items, nextCursor, errorCode };
}

/** Result returned by `useAsyncData`. */
export interface AsyncDataState<T> {
  readonly data: T | null;
  readonly loading: boolean;
  readonly errorCode: string | null;
  readonly reload: () => void;
}

/**
 * Load an asynchronous resource. A new loader, a reload, or an unmount cancels the running request.
 * With `keepPrevious`, the old data stays until the new data arrives.
 */
export function useAsyncData<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  { keepPrevious = false }: { readonly keepPrevious?: boolean } = {},
): AsyncDataState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    if (!keepPrevious) {
      setData(null);
    }
    setLoading(true);
    setErrorCode(null);
    loader(signal).then(
      (value) => {
        if (!signal.aborted) {
          setData(value);
          setLoading(false);
        }
      },
      (err: unknown) => {
        if (!signal.aborted && !isAbortError(err)) {
          setData(null);
          setErrorCode(errorCodeOf(err));
          setLoading(false);
        }
      },
    );
    return () => {
      controller.abort();
    };
  }, [loader, tick, keepPrevious]);

  return { data, loading, errorCode, reload };
}

/** Cursor-based "Load more" pagination state and guarded fetch helper. */
export function useCursorLoadMore<Item>(
  resetKey: unknown,
  seenCursors: readonly string[],
  fetchPage: (
    cursor: string,
    signal: AbortSignal,
  ) => Promise<{ readonly items: readonly Item[]; readonly next_cursor: string | null }>,
  onAdvance: (cursor: string) => void,
): {
  readonly extraItems: readonly Item[];
  readonly extraCursor: string | null | undefined;
  readonly loadingMore: boolean;
  readonly loadMoreError: string | null;
  readonly loadMore: (cursor: string) => Promise<void>;
} {
  const [extraItems, setExtraItems] = useState<readonly Item[]>([]);
  const [extraCursor, setExtraCursor] = useState<string | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    setExtraItems([]);
    setExtraCursor(undefined);
    setLoadMoreError(null);
    setLoadingMore(false);
    return () => {
      // A request for the previous filters must not touch the new results.
      running.current?.abort();
    };
  }, [resetKey]);

  async function loadMore(cursor: string): Promise<void> {
    if (loadingMore) {
      return;
    }
    const { signal } = (running.current = new AbortController());
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await fetchPage(cursor, signal);
      if (signal.aborted) {
        return;
      }
      setExtraItems((prev) => [...prev, ...page.items]);
      const paged = resolveNextCursor(cursor, seenCursors, page.next_cursor);
      onAdvance(cursor);
      setExtraCursor(paged.cursor);
    } catch (err) {
      if (!signal.aborted) {
        setLoadMoreError(errorCodeOf(err));
      }
    } finally {
      if (!signal.aborted) {
        setLoadingMore(false);
      }
    }
  }

  return { extraItems, extraCursor, loadingMore, loadMoreError, loadMore };
}
