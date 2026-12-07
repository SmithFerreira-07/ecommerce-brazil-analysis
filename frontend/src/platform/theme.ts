export const INK = "#1c2326";
export const INK_SOFT = "#4a5357";
export const RULE = "rgba(28, 35, 38, 0.18)";
export const PLATE = "#fbfbf8";
export const ROAD = "#c4371f";
export const WATER = "#4d7ea8";

export const WARM_CLASSES = ["#f6e6d6", "#efc4a0", "#e19468", "#c9603a", "#98301a"] as const;
export const COOL_CLASSES = ["#e3edf3", "#b7d0e0", "#82acc8", "#4d7ea8", "#285678"] as const;

export const BODY_FONT = '"Sofia Sans", system-ui, sans-serif';
export const LABEL_FONT = '"Sofia Sans Condensed", "Sofia Sans", system-ui, sans-serif';

export type ChapterId = "overview" | "geography" | "delivery" | "categories" | "payments";

export interface ChapterMeta {
  id: ChapterId;
  number: number;
  label: string;
  tint: string;
}

export const CHAPTERS: readonly ChapterMeta[] = [
  { id: "overview", number: 1, label: "Overview", tint: "#f0dc8a" },
  { id: "geography", number: 2, label: "Geography", tint: "#d9e6c6" },
  { id: "delivery", number: 3, label: "Delivery & reviews", tint: "#e7c2bb" },
  { id: "categories", number: 4, label: "Categories", tint: "#d6d0e6" },
  { id: "payments", number: 5, label: "Payments", tint: "#c9dbe6" },
];

export function chapterById(id: ChapterId): ChapterMeta {
  const found = CHAPTERS.find((c) => c.id === id);
  if (!found) throw new Error(`Unknown chapter ${id}`);
  return found;
}

export function isChapterId(value: string | null): value is ChapterId {
  return CHAPTERS.some((c) => c.id === value);
}
