import type { CSSProperties, ReactNode } from "react";

export const GRID_COLUMNS = ["A", "B", "C", "D", "E", "F"] as const;
export const GRID_ROWS = ["1", "2", "3", "4", "5"] as const;

interface PlateProps {
  id: string;
  number: string;
  title: string;
  note?: ReactNode;
  tools?: ReactNode;
  foot?: ReactNode;
  gridded?: boolean;
  children: ReactNode;
}

export function Plate({ id, number, title, note, tools, foot, gridded = true, children }: PlateProps) {
  return (
    <figure id={id} className="plate" aria-labelledby={`${id}-title`}>
      <header className="plate-head">
        <div className="plate-heading">
          <h2 id={`${id}-title`} className="plate-title">
            <span className="plate-no">Plate {number}</span>
            {title}
          </h2>
          {note ? <p className="plate-note">{note}</p> : null}
        </div>
        {tools ? <div className="plate-tools">{tools}</div> : null}
      </header>
      <div className="plate-frame" data-gridded={gridded ? "" : undefined}>
        {gridded ? (
          <>
            <div className="grid-ticks grid-ticks-x" aria-hidden="true">
              {GRID_COLUMNS.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
            <div className="grid-ticks grid-ticks-y" aria-hidden="true">
              {GRID_ROWS.map((r) => (
                <span key={r}>{r}</span>
              ))}
            </div>
          </>
        ) : null}
        {children}
      </div>
      {foot ? <figcaption className="plate-foot">{foot}</figcaption> : null}
    </figure>
  );
}

interface LegendClass {
  color: string;
  label: string;
  mark?: "block" | "line" | "dashed";
}

interface LegendProps {
  title: string;
  classes: readonly LegendClass[];
  hint?: string;
  hollow?: string;
  placement?: "inset" | "inline";
}

export function Legend({ title, classes, hint, hollow, placement = "inset" }: LegendProps) {
  return (
    <div className="legend" data-placement={placement}>
      <p className="legend-title">{title}</p>
      <ul className="legend-rows">
        {classes.map((c) => (
          <li key={c.label} className="legend-row">
            <span
              className="legend-swatch"
              data-mark={c.mark ?? "block"}
              style={{ "--swatch": c.color } as CSSProperties}
              aria-hidden="true"
            />
            {c.label}
          </li>
        ))}
        {hollow ? (
          <li className="legend-row">
            <span className="legend-swatch legend-swatch-hollow" aria-hidden="true" />
            {hollow}
          </li>
        ) : null}
      </ul>
      {hint ? <p className="legend-hint">{hint}</p> : null}
    </div>
  );
}

interface EmptyPlatesProps {
  chapter: string;
  titles: readonly string[];
}

export function EmptyPlates({ chapter, titles }: EmptyPlatesProps) {
  return titles.map((title, i) => (
    <Plate key={title} id={`plate-${chapter}-${i + 1}`} number={`${chapter}.${i + 1}`} title={title} gridded={false}>
      <div className="plate-gap">
        <p>No matching orders</p>
      </div>
    </Plate>
  ));
}
