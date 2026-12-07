import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import type { ZodType } from "zod";

export interface FilterState {
  fromMonth: string;
  toMonth: string;
  state: string;
  category: string;
  status: string;
}

export const EMPTY_FILTERS: FilterState = {
  fromMonth: "",
  toMonth: "",
  state: "",
  category: "",
  status: "",
};

export type AsyncState<T> =
  | { kind: "loading" }
  | { kind: "ok"; data: T; refreshing?: boolean }
  | { kind: "failed"; message: string };

function lastDayOfMonth(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  if (!year || !mon) return `${month}-28`;
  const day = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return `${month}-${String(day).padStart(2, "0")}`;
}

// converts active filter state into api query parameters
export function buildFilterQuery(filters: FilterState): string {
  const params = new URLSearchParams();
  if (filters.fromMonth) params.set("start_date", `${filters.fromMonth}-01`);
  if (filters.toMonth) params.set("end_date", lastDayOfMonth(filters.toMonth));
  if (filters.state) params.set("state", filters.state);
  if (filters.category) params.set("category", filters.category);
  if (filters.status) params.set("status", filters.status);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function hasActiveFilter(filters: FilterState): boolean {
  return Object.values(filters).some(Boolean);
}

async function fetchValidated<T>(
  path: string,
  schema: ZodType<T>,
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`The API answered ${response.status} for ${path}: ${text}`);
  }
  const raw: unknown = await response.json();
  return schema.parse(raw);
}

const MAX_CACHE_ENTRIES = 64;

const ApiCacheContext = createContext<Map<string, unknown> | null>(null);

export function ApiCacheProvider({ children }: { children: ReactNode }) {
  const [cache] = useState(() => new Map<string, unknown>());
  return createElement(ApiCacheContext.Provider, { value: cache }, children);
}

function readCached<T>(cache: Map<string, unknown> | null, path: string, schema: ZodType<T>): T | undefined {
  if (!cache?.has(path)) return undefined;
  const parsed = schema.safeParse(cache.get(path));
  return parsed.success ? parsed.data : undefined;
}

function writeCached(cache: Map<string, unknown> | null, path: string, data: unknown): void {
  if (!cache) return;
  if (cache.has(path)) {
    cache.delete(path);
  } else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(path, data);
}

// fetches and caches a zod-validated api endpoint with abort cleanup
export function useApiQuery<T>(path: string, schema: ZodType<T>): AsyncState<T> {
  const cache = useContext(ApiCacheContext);
  const [state, setState] = useState<AsyncState<T>>(() => {
    const cached = readCached(cache, path, schema);
    return cached !== undefined ? { kind: "ok", data: cached } : { kind: "loading" };
  });

  useEffect(() => {
    const cached = readCached(cache, path, schema);
    if (cached !== undefined) {
      setState({ kind: "ok", data: cached });
      return;
    }
    const controller = new AbortController();
    setState((prev) =>
      prev.kind === "ok" ? { kind: "ok", data: prev.data, refreshing: true } : { kind: "loading" },
    );

    fetchValidated(path, schema, controller.signal)
      .then((data) => {
        writeCached(cache, path, data);
        setState({ kind: "ok", data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Unexpected API error";
        setState({ kind: "failed", message });
      });

    return () => controller.abort();
  }, [cache, path, schema]);

  return state;
}
