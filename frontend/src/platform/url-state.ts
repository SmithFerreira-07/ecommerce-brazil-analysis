import { useMemo, useSyncExternalStore, type SetStateAction } from "react";
import type { FilterState } from "./api";
import { isChapterId, type ChapterId } from "./theme";

interface AtlasLocation {
  chapter: ChapterId;
  filters: FilterState;
}

const MONTH_RE = /^\d{4}-\d{2}$/;
const STATE_RE = /^[A-Z]{2}$/;
const listeners = new Set<() => void>();

function readLocation(search: string): AtlasLocation {
  const params = new URLSearchParams(search);
  const chapter = params.get("chapter");
  const pick = (key: string, valid: (v: string) => boolean) => {
    const value = params.get(key) ?? "";
    return valid(value) ? value : "";
  };
  return {
    chapter: isChapterId(chapter) ? chapter : "overview",
    filters: {
      fromMonth: pick("from", (v) => MONTH_RE.test(v)),
      toMonth: pick("to", (v) => MONTH_RE.test(v)),
      state: pick("state", (v) => STATE_RE.test(v)),
      category: pick("category", (v) => v.length > 0 && v.length <= 120),
      status: pick("status", (v) => v.length > 0 && v.length <= 40),
    },
  };
}

function writeLocation({ chapter, filters }: AtlasLocation): void {
  const params = new URLSearchParams();
  if (chapter !== "overview") params.set("chapter", chapter);
  if (filters.fromMonth) params.set("from", filters.fromMonth);
  if (filters.toMonth) params.set("to", filters.toMonth);
  if (filters.state) params.set("state", filters.state);
  if (filters.category) params.set("category", filters.category);
  if (filters.status) params.set("status", filters.status);
  const query = params.toString();
  const next = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    window.history.replaceState(null, "", next);
    for (const listener of listeners) listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

function getSearchSnapshot(): string {
  return window.location.search;
}

function setChapter(next: SetStateAction<ChapterId>): void {
  const current = readLocation(window.location.search);
  const chapter = typeof next === "function" ? next(current.chapter) : next;
  writeLocation({ chapter, filters: current.filters });
}

function setFilters(next: SetStateAction<FilterState>): void {
  const current = readLocation(window.location.search);
  const filters = typeof next === "function" ? next(current.filters) : next;
  writeLocation({ chapter: current.chapter, filters });
}

// keeps the selected section and filters in sync with the browser URL
export function useAtlasLocation() {
  const search = useSyncExternalStore(subscribe, getSearchSnapshot);
  const { chapter, filters } = useMemo(() => readLocation(search), [search]);
  return { chapter, setChapter, filters, setFilters };
}
