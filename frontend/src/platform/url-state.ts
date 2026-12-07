import { useEffect, useState } from "react";
import type { FilterState } from "./api";
import { isChapterId, type ChapterId } from "./theme";

interface AtlasLocation {
  chapter: ChapterId;
  filters: FilterState;
}

const MONTH_RE = /^\d{4}-\d{2}$/;
const STATE_RE = /^[A-Z]{2}$/;

function readLocation(): AtlasLocation {
  const params = new URLSearchParams(window.location.search);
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
  }
}

// syncs active chapter and filters with the browser url query string
export function useAtlasLocation() {
  const [initial] = useState(readLocation);
  const [chapter, setChapter] = useState<ChapterId>(initial.chapter);
  const [filters, setFilters] = useState<FilterState>(initial.filters);

  useEffect(() => {
    writeLocation({ chapter, filters });
  }, [chapter, filters]);

  return { chapter, setChapter, filters, setFilters };
}
