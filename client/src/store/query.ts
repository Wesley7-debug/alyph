import { useCallback, useEffect, useRef } from "react";
import { createStore, useStore, type StoreApi } from "zustand";

/**
 * A small zustand-backed replacement for the subset of react-query the app
 * uses: cached queries keyed by a serializable key, background refetching and
 * mutations. Every request lives in a zustand store, so components read state
 * from the store instead of a QueryClient.
 */

export type QueryKey = readonly unknown[];

export interface QueryOptions {
  /** Skip the request until this becomes true. Defaults to true. */
  enabled?: boolean;
  /** Poll while the query is mounted. */
  refetchInterval?: number | false;
  /** How long cached data is considered fresh. Defaults to 15 seconds. */
  staleTime?: number;
  /** Keep the previous key's data while a new key loads. */
  keepPreviousData?: boolean;
  /** Retained for call-site compatibility; not used by the store. */
  placeholderData?: unknown;
}

export type QueryStatus = "idle" | "pending" | "success" | "error";

interface QueryState<T> {
  data: T | undefined;
  error: Error | null;
  status: QueryStatus;
  isFetching: boolean;
  updatedAt: number;
}

interface QueryEntry<T = unknown> {
  key: QueryKey;
  keyHash: string;
  family: string;
  fetcher: (() => Promise<T>) | null;
  options: QueryOptions;
  store: StoreApi<QueryState<T>>;
  promise: Promise<T | undefined> | null;
  activeCount: number;
}

const DEFAULT_STALE_TIME = 15_000;

const registry = new Map<string, QueryEntry<unknown>>();

function serialize(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "undefined";
  }

  if (Array.isArray(value)) {
    return `[${value.map(serialize).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();

  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${serialize(record[key])}`)
    .join(",")}}`;
}

function toError(cause: unknown): Error {
  return cause instanceof Error ? cause : new Error(String(cause));
}

function matchesPrefix(key: QueryKey, prefix: QueryKey): boolean {
  if (prefix.length > key.length) return false;
  return prefix.every((part, index) => serialize(part) === serialize(key[index]));
}

function createQueryState<T>(data?: T): QueryState<T> {
  return {
    data,
    error: null,
    status: data === undefined ? "idle" : "success",
    isFetching: false,
    updatedAt: data === undefined ? 0 : Date.now(),
  };
}

function ensureEntry<T>(key: QueryKey): QueryEntry<T> {
  const keyHash = serialize(key);
  const existing = registry.get(keyHash) as QueryEntry<T> | undefined;

  if (existing) return existing;

  const entry: QueryEntry<T> = {
    key,
    keyHash,
    family: serialize(key[0]),
    fetcher: null,
    options: {},
    store: createStore<QueryState<T>>()(() => createQueryState<T>()),
    promise: null,
    activeCount: 0,
  };

  registry.set(keyHash, entry as QueryEntry<unknown>);
  return entry;
}

function getEntry<T>(
  key: QueryKey,
  fetcher: () => Promise<T>,
  options: QueryOptions,
): QueryEntry<T> {
  const entry = ensureEntry<T>(key);

  entry.fetcher = fetcher;
  entry.options = { ...entry.options, ...options };

  // `keepPreviousData` mirrors react-query's placeholder behaviour: seed a new
  // filter key with the last result from the same query family.
  if (entry.store.getState().data === undefined && options.keepPreviousData) {
    let previous: QueryEntry<unknown> | null = null;

    for (const candidate of registry.values()) {
      if (candidate === (entry as QueryEntry<unknown>)) continue;
      if (candidate.family !== entry.family) continue;
      if (candidate.store.getState().data === undefined) continue;

      if (
        !previous ||
        candidate.store.getState().updatedAt > previous.store.getState().updatedAt
      ) {
        previous = candidate;
      }
    }

    if (previous) {
      entry.store.setState({
        data: previous.store.getState().data as T,
        status: "success",
        updatedAt: previous.store.getState().updatedAt,
      });
    }
  }

  return entry;
}

function fetchEntry<T>(
  entry: QueryEntry<T>,
  force = false,
): Promise<T | undefined> {
  if (entry.promise) return entry.promise;

  const state = entry.store.getState();
  const staleTime = entry.options.staleTime ?? DEFAULT_STALE_TIME;

  if (
    !force &&
    state.status === "success" &&
    Date.now() - state.updatedAt < staleTime
  ) {
    return Promise.resolve(state.data);
  }

  const fetcher = entry.fetcher;

  if (!fetcher) return Promise.resolve(state.data);

  entry.store.setState({
    isFetching: true,
    status: state.data === undefined ? "pending" : "success",
  });

  const promise = fetcher()
    .then((data) => {
      entry.store.setState({
        data,
        error: null,
        status: "success",
        updatedAt: Date.now(),
      });
      return data;
    })
    .catch((cause: unknown) => {
      entry.store.setState({ error: toError(cause), status: "error" });
      return undefined;
    })
    .finally(() => {
      entry.store.setState({ isFetching: false });
      entry.promise = null;
    });

  entry.promise = promise;
  return promise;
}

export interface QueryResult<T> {
  data: T | undefined;
  error: Error;
  status: QueryStatus;
  isPending: boolean;
  isLoading: boolean;
  isError: boolean;
  isSuccess: boolean;
  isFetching: boolean;
  refetch: () => Promise<T | undefined>;
}

export function useQuery<T>(
  key: QueryKey,
  fetcher: () => Promise<T>,
  options: QueryOptions = {},
): QueryResult<T> {
  const entry = getEntry(key, fetcher, options);
  const state = useStore(entry.store);
  const enabled = options.enabled ?? true;
  const refetchInterval = options.refetchInterval ?? false;

  useEffect(() => {
    entry.activeCount += 1;
    return () => {
      entry.activeCount -= 1;
    };
  }, [entry]);

  useEffect(() => {
    if (!enabled) return;
    void fetchEntry(entry);
  }, [entry, enabled]);

  useEffect(() => {
    if (!enabled || !refetchInterval) return;

    const timer = window.setInterval(() => {
      void fetchEntry(entry, true);
    }, refetchInterval);

    return () => window.clearInterval(timer);
  }, [entry, enabled, refetchInterval]);

  const isPending = state.status === "idle" || state.status === "pending";

  return {
    data: state.data,
    error: state.error as Error,
    status: state.status,
    isPending,
    isLoading:
      enabled &&
      (state.status === "idle" ||
        (state.status === "pending" && state.isFetching)),
    isError: state.status === "error",
    isSuccess: state.status === "success",
    isFetching: state.isFetching,
    refetch: () => fetchEntry(entry, true),
  };
}

export interface MutationCallbacks<TData, TVars> {
  onSuccess?: (data: TData, vars: TVars) => unknown;
  onError?: (error: Error, vars: TVars) => unknown;
}

export interface MutationOptions<TData, TVars>
  extends MutationCallbacks<TData, TVars> {}

interface MutationState<TData, TVars> {
  data: TData | undefined;
  variables: TVars | undefined;
  error: Error | null;
  isPending: boolean;
  isError: boolean;
}

export interface MutationResult<TData, TVars> {
  data: TData | undefined;
  variables: TVars | undefined;
  error: Error | null;
  isPending: boolean;
  isError: boolean;
  mutate: (vars?: TVars, callbacks?: MutationCallbacks<TData, TVars>) => void;
  mutateAsync: (
    vars?: TVars,
    callbacks?: MutationCallbacks<TData, TVars>,
  ) => Promise<TData>;
  reset: () => void;
}

export function useMutation<TData, TVars>(
  mutationFn: (vars: TVars) => Promise<TData>,
  options: MutationOptions<TData, TVars> = {},
): MutationResult<TData, TVars> {
  const storeRef = useRef<StoreApi<MutationState<TData, TVars>> | null>(null);

  if (storeRef.current === null) {
    storeRef.current = createStore<MutationState<TData, TVars>>()(() => ({
      data: undefined,
      variables: undefined,
      error: null,
      isPending: false,
      isError: false,
    }));
  }

  const store = storeRef.current;
  const state = useStore(store);

  const mutationRef = useRef(mutationFn);
  mutationRef.current = mutationFn;

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const mutateAsync = useCallback(
    async (vars?: TVars, callbacks?: MutationCallbacks<TData, TVars>) => {
      store.setState({
        variables: vars,
        isPending: true,
        isError: false,
        error: null,
      });

      try {
        const data = await mutationRef.current(vars as TVars);

        store.setState({
          data,
          error: null,
          isPending: false,
          isError: false,
        });

        await optionsRef.current.onSuccess?.(data, vars as TVars);
        await callbacks?.onSuccess?.(data, vars as TVars);

        return data;
      } catch (cause) {
        const error = toError(cause);

        store.setState({ error, isPending: false, isError: true });

        await optionsRef.current.onError?.(error, vars as TVars);
        await callbacks?.onError?.(error, vars as TVars);

        throw error;
      }
    },
    [store],
  );

  const mutate = useCallback(
    (vars?: TVars, callbacks?: MutationCallbacks<TData, TVars>) => {
      void mutateAsync(vars, callbacks).catch(() => {
        // Callback-level toasts surface the failure; `mutate` never rejects.
      });
    },
    [mutateAsync],
  );

  const reset = useCallback(() => {
    store.setState({
      data: undefined,
      variables: undefined,
      error: null,
      isPending: false,
      isError: false,
    });
  }, [store]);

  return { ...state, mutate, mutateAsync, reset };
}

/**
 * Store-level helpers used outside React (or to seed/invalidate data). This is
 * the zustand equivalent of the react-query client used before.
 */
export const queryStore = {
  invalidateQueries({ queryKey }: { queryKey: QueryKey }): void {
    for (const entry of registry.values()) {
      if (!matchesPrefix(entry.key, queryKey)) continue;
      if (entry.options.enabled === false) continue;
      if (entry.activeCount > 0 && entry.fetcher) {
        void fetchEntry(entry, true);
      }
    }
  },

  setQueryData<T>(
    key: QueryKey,
    updater: T | ((current: T | undefined) => T | undefined),
  ): void {
    const entry = ensureEntry<T>(key);
    const current = entry.store.getState().data;
    const next =
      typeof updater === "function"
        ? (updater as (current: T | undefined) => T | undefined)(current)
        : updater;

    entry.store.setState({
      data: next,
      error: null,
      status: next === undefined ? "idle" : "success",
      updatedAt: Date.now(),
    });
  },

  setQueriesData<T>(
    { queryKey }: { queryKey: QueryKey },
    updater: (current: T | undefined) => T | undefined,
  ): void {
    for (const entry of registry.values()) {
      if (!matchesPrefix(entry.key, queryKey)) continue;

      const current = entry.store.getState().data as T | undefined;

      if (current === undefined) continue;

      const next = updater(current);

      entry.store.setState({
        data: next,
        status: next === undefined ? "idle" : "success",
        updatedAt: Date.now(),
      });
    }
  },

  removeQueries({ queryKey }: { queryKey: QueryKey }): void {
    for (const [hash, entry] of registry) {
      if (matchesPrefix(entry.key, queryKey)) {
        registry.delete(hash);
      }
    }
  },

  clear(): void {
    registry.clear();
  },
};
