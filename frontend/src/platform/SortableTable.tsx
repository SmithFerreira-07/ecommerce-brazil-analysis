import { Button } from "@ui-sdk/react/button";
import { useId, useMemo, useState } from "react";

export interface TableColumn<Row> {
  id: string;
  label: string;
  type: "text" | "number";
  align?: "left" | "right";
  value: (row: Row) => string | number;
  render?: (row: Row) => string;
}

interface SortableTableProps<Row> {
  caption: string;
  rows: readonly Row[];
  columns: readonly TableColumn<Row>[];
  rowKey: (row: Row) => string;
  initialSort?: { columnId: string; direction: "ascending" | "descending" };
  onRowClick?: (row: Row) => void;
}

const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// shows a sortable table and announces sorting changes for screen readers
export function SortableTable<Row>({
  caption,
  rows,
  columns,
  rowKey,
  initialSort,
  onRowClick,
}: SortableTableProps<Row>) {
  const captionId = useId();
  const [sort, setSort] = useState<{
    columnId: string;
    direction: "ascending" | "descending";
  } | null>(initialSort ?? null);
  const [announcement, setAnnouncement] = useState("");

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.id === sort.columnId);
    if (!col) return rows;
    const factor = sort.direction === "ascending" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = col.value(a);
      const vb = col.value(b);
      if (col.type === "number") {
        return factor * (Number(va) - Number(vb));
      }
      return factor * COLLATOR.compare(String(va), String(vb));
    });
  }, [rows, columns, sort]);

  const handleSort = (col: TableColumn<Row>) => {
    const nextDir: "ascending" | "descending" =
      sort && sort.columnId === col.id && sort.direction === "ascending"
        ? "descending"
        : "ascending";
    setSort({ columnId: col.id, direction: nextDir });
    setAnnouncement(`Sorted by ${col.label}, ${nextDir}, ${rows.length} rows`);
  };

  return (
    <div>
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-wrapper"
      >
        <div role="status" aria-live="polite" className="sr-only-live">
          {announcement}
        </div>
        <table className="data-table">
          <caption id={captionId}>{caption}</caption>
          <thead>
            <tr>
              {columns.map((col) => {
                const isSorted = sort?.columnId === col.id;
                return (
                  <th
                    key={col.id}
                    scope="col"
                    data-align={col.align ?? "left"}
                    aria-sort={isSorted ? sort.direction : undefined}
                  >
                    <Button aria-label={`Sort ${(caption.split(" ")[0] ?? caption).toLowerCase()} by ${col.label.toLowerCase()}`} onClick={() => handleSort(col)}>
                      <span>{col.label}</span>
                      <span className="sort-glyph" aria-hidden="true" />
                    </Button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                style={onRowClick ? { cursor: "pointer" } : undefined}
              >
                {columns.map((col, idx) => {
                  const display = col.render ? col.render(row) : String(col.value(row));
                  if (idx === 0) {
                    return (
                      <th key={col.id} scope="row">
                        {display}
                      </th>
                    );
                  }
                  return (
                    <td key={col.id} data-align={col.align ?? "left"} data-label={col.label}>
                      {display}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
