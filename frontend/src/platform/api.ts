import {
  keepPreviousData,
  QueryClient,
  QueryClientProvider,
  queryOptions,
  useQuery,
} from "@tanstack/react-query";
import { createElement, useState, type ReactNode } from "react";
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
  | { kind: "failed"; message: string; retry: () => void };

function lastDayOfMonth(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  if (!year || !mon) return `${month}-28`;
  const day = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return `${month}-${String(day).padStart(2, "0")}`;
}

// adds selected filters to the URL used for an API request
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

export function ApiCacheProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: Infinity,
            gcTime: 30 * 60 * 1000,
            retry: false,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  return createElement(QueryClientProvider, { client }, children);
}

// builds typed TanStack Query options with structured keys and Zod validation
export function apiQueryOptions<T>(
  key: readonly unknown[],
  path: string,
  schema: ZodType<T>,
  extra?: { gcTime?: number },
) {
  return queryOptions({
    queryKey: ["api", ...key] as const,
    queryFn: ({ signal }) => fetchValidated(path, schema, signal),
    ...extra,
  });
}

// fetches API data using shared queryOptions, keeping prior data while refreshing, and exposes retry on error
export function useApiQuery<T, TSelected = T>(
  options: ReturnType<typeof apiQueryOptions<T>>,
  select?: (data: T) => TSelected,
): AsyncState<TSelected> {
  const query = useQuery({
    ...options,
    placeholderData: keepPreviousData,
    select,
  });

  if (query.isError) {
    const message = query.error instanceof Error ? query.error.message : "Unexpected API error";
    return {
      kind: "failed",
      message,
      retry: () => {
        void query.refetch();
      },
    };
  }
  if (query.data === undefined) {
    return { kind: "loading" };
  }
  return query.isPlaceholderData || query.isFetching
    ? { kind: "ok", data: query.data, refreshing: true }
    : { kind: "ok", data: query.data };
}
