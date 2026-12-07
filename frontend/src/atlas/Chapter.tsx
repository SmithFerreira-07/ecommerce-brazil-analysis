import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { AsyncState } from "../platform/api";
import { EmptyNote, ErrorNote, LoadingNote } from "../platform/StateBanner";
import type { ChapterMeta } from "../platform/theme";
import { EmptyPlates } from "./Plate";

export interface Finding {
  id: string;
  plateId: string;
  text: ReactNode;
}

interface ChapterProps {
  meta: ChapterMeta;
  title: string;
  findings: readonly Finding[] | null;
  status?: ReactNode;
  refreshing?: boolean;
  children: ReactNode;
}

function useActivePlate(plateIds: readonly string[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  const key = plateIds.join("|");

  useEffect(() => {
    const ids = key ? key.split("|") : [];
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visible.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        let best: string | null = null;
        let bestRatio = 0;
        for (const id of ids) {
          const r = visible.get(id) ?? 0;
          if (r > bestRatio + 0.05) {
            best = id;
            bestRatio = r;
          }
        }
        if (best) setActive(best);
      },
      { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1], rootMargin: "-120px 0px -20% 0px" },
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [key]);

  return active && plateIds.includes(active) ? active : (plateIds[0] ?? null);
}

function scrollToPlate(plateId: string) {
  const el = document.getElementById(plateId);
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

export function Chapter({ meta, title, findings, status, refreshing, children }: ChapterProps) {
  const plateIds = findings?.map((f) => f.plateId) ?? [];
  const activePlate = useActivePlate(plateIds);

  return (
    <div className="chapter" style={{ "--tint": meta.tint } as CSSProperties}>
      <aside className="field" aria-labelledby={`title-${meta.id}`}>
        <div className="field-inner">
          <p className="numeral" aria-hidden="true">
            {meta.number}
          </p>
          <h1 id={`title-${meta.id}`} className="chapter-title">
            {title}
          </h1>
          {findings ? (
            <ol className="findings" aria-label="Findings" data-refreshing={refreshing ? "" : undefined}>
              {findings.map((finding) => (
                <li
                  key={finding.id}
                  className="finding"
                  data-active={activePlate === finding.plateId ? "" : undefined}
                >
                  <a
                    className="finding-ref"
                    href={`#${finding.plateId}`}
                    aria-label={`Jump to chart ${finding.id}`}
                    onClick={(event) => {
                      event.preventDefault();
                      scrollToPlate(finding.plateId);
                    }}
                  >
                    <span className="finding-marker" aria-hidden="true" />
                    {finding.id}
                  </a>
                  <p className="finding-text">{finding.text}</p>
                </li>
              ))}
            </ol>
          ) : (
            status
          )}
        </div>
      </aside>
      <div className="plates" data-refreshing={refreshing ? "" : undefined}>
        {children}
      </div>
    </div>
  );
}

interface ChapterGateProps<T> {
  meta: ChapterMeta;
  title: string;
  state: AsyncState<T>;
  loadingLabel: string;
  emptyTitles: readonly string[];
  isEmpty: (data: T) => boolean;
  onClearFilters: () => void;
  children: (data: T, refreshing: boolean) => ReactNode;
}

export function ChapterGate<T>({
  meta, title, state, loadingLabel, emptyTitles, isEmpty, onClearFilters, children,
}: ChapterGateProps<T>) {
  if (state.kind === "loading")
    return <Chapter meta={meta} title={title} findings={null} status={<LoadingNote label={loadingLabel} />}>{null}</Chapter>;
  if (state.kind === "failed")
    return (
      <Chapter
        meta={meta}
        title={title}
        findings={null}
        status={<ErrorNote message={state.message} onRetry={state.retry} />}
      >
        {null}
      </Chapter>
    );
  if (isEmpty(state.data))
    return (
      <Chapter meta={meta} title={title} findings={null} status={<EmptyNote onClear={onClearFilters} />}>
        <EmptyPlates chapter={String(meta.number)} titles={emptyTitles} />
      </Chapter>
    );
  return children(state.data, Boolean(state.refreshing));
}
