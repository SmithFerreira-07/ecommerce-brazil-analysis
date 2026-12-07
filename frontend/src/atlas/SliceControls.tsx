import { Button } from "@ui-sdk/react/button";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import {
  Select,
  SelectClear,
  SelectContent,
  SelectEmpty,
  SelectInput,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";
import { useMemo } from "react";
import { z } from "zod";
import { apiQueryOptions, EMPTY_FILTERS, hasActiveFilter, type FilterState } from "../platform/api";
import { formatMonth, humanizeSlug } from "../platform/format";
import { categoryName } from "./names";
import { STATE_NAMES } from "./states";

export const FilterOptionsSchema = z.object({
  min_date: z.string().nullable(),
  max_date: z.string().nullable(),
  total_orders: z.number(),
  states: z.array(z.string()),
  categories: z.array(z.string()),
  statuses: z.array(z.string()),
});

export function filterOptionsQuery() {
  return apiQueryOptions(["filters", "options"], "/api/filters/options", FilterOptionsSchema, {
    gcTime: Infinity,
  });
}

type FilterOptions = z.infer<typeof FilterOptionsSchema>;

interface Option {
  value: string;
  label: string;
}

function parseYearMonth(iso: string): [number, number] | null {
  const [year, month] = iso.slice(0, 7).split("-").map(Number);
  return year !== undefined && month !== undefined && Number.isInteger(year) && Number.isInteger(month)
    ? [year, month]
    : null;
}

function monthsBetween(min: string | null, max: string | null): Option[] {
  if (!min || !max) return [];
  const start = parseYearMonth(min);
  const end = parseYearMonth(max);
  if (!start || !end) return [];
  const out: Option[] = [];
  let [y, m] = start;
  const [yEnd, mEnd] = end;
  while (y < yEnd || (y === yEnd && m <= mEnd)) {
    const value = `${y}-${String(m).padStart(2, "0")}`;
    out.push({ value, label: formatMonth(value) });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

interface FilterSelectProps {
  label: string;
  placeholder: string;
  items: Option[];
  value: string;
  onChange: (value: string) => void;
  searchLabel?: string;
}

function FilterSelect({ label, placeholder, items, value, onChange, searchLabel }: FilterSelectProps) {
  return (
    <Select
      items={items}
      placeholder={placeholder}
      value={value || null}
      onValueChange={(next) => onChange(typeof next === "string" ? next : "")}
    >
      <div className="slice" data-set={value ? "" : undefined}>
        <SelectLabel className="slice-label">{label}</SelectLabel>
        <SelectTrigger className="slice-trigger">
          <SelectValue />
          <ChevronDownIcon aria-hidden="true" className="slice-chevron" />
        </SelectTrigger>
        <SelectClear className="slice-clear" aria-label={`Clear ${label.toLowerCase()}`}>
          <XIcon aria-hidden="true" />
        </SelectClear>
      </div>
      <SelectContent className="menu">
        {searchLabel ? (
          <>
            <SelectInput className="menu-search" aria-label={searchLabel} placeholder="Type to search" />
            <SelectEmpty className="menu-empty">No matches.</SelectEmpty>
          </>
        ) : null}
        <SelectList className="menu-list">
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value} label={item.label} className="menu-item">
              {item.label}
              <SelectItemIndicator className="menu-check">
                <CheckIcon aria-hidden="true" />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectList>
      </SelectContent>
    </Select>
  );
}

interface SliceControlsProps {
  options: FilterOptions;
  filters: FilterState;
  onChange: (next: FilterState) => void;
}

// shows shared date, state, category, and order-status filters
export function SliceControls({ options, filters, onChange }: SliceControlsProps) {
  const months = useMemo(() => monthsBetween(options.min_date, options.max_date), [options]);
  const stateItems = useMemo(
    () => options.states.map((uf) => ({ value: uf, label: `${STATE_NAMES[uf] ?? uf} (${uf})` })),
    [options.states],
  );
  const categoryItems = useMemo(
    () =>
      options.categories
        .map((c) => ({ value: c, label: categoryName(c) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [options.categories],
  );
  const statusItems = useMemo(
    () => options.statuses.map((s) => ({ value: s, label: humanizeSlug(s) })),
    [options.statuses],
  );

  const fromItems = filters.toMonth ? months.filter((m) => m.value <= filters.toMonth) : months;
  const toItems = filters.fromMonth ? months.filter((m) => m.value >= filters.fromMonth) : months;
  const periodSet = Boolean(filters.fromMonth || filters.toMonth);
  const first = months[0]?.label ?? "start";
  const last = months[months.length - 1]?.label ?? "end";
  const periodText = periodSet
    ? `${filters.fromMonth ? formatMonth(filters.fromMonth) : first} to ${filters.toMonth ? formatMonth(filters.toMonth) : last}`
    : "All months";

  return (
    <div className="slices" role="group" aria-label="Global filters">
      <Popover>
        <div className="slice" data-set={periodSet ? "" : undefined}>
          <span className="slice-label" aria-hidden="true">
            Period
          </span>
          <PopoverTrigger className="slice-trigger" aria-label={`Period: ${periodText}`}>
            {periodText}
            <ChevronDownIcon aria-hidden="true" className="slice-chevron" />
          </PopoverTrigger>
          {periodSet ? (
            <Button
              className="slice-clear"
              aria-label="Clear period"
              onClick={() => onChange({ ...filters, fromMonth: "", toMonth: "" })}
            >
              <XIcon aria-hidden="true" />
            </Button>
          ) : null}
        </div>
        <PopoverContent className="menu period" side="bottom" align="start" sideOffset={8}>
          <PopoverTitle className="period-title">Purchase date</PopoverTitle>
          <div className="period-row">
            <FilterSelect
              label="From"
              placeholder={first}
              items={fromItems}
              value={filters.fromMonth}
              onChange={(fromMonth) => onChange({ ...filters, fromMonth })}
            />
            <FilterSelect
              label="To"
              placeholder={last}
              items={toItems}
              value={filters.toMonth}
              onChange={(toMonth) => onChange({ ...filters, toMonth })}
            />
          </div>
          <PopoverClose className="text-button">Done</PopoverClose>
        </PopoverContent>
      </Popover>
      <FilterSelect
        label="State"
        placeholder="All 27 states"
        items={stateItems}
        value={filters.state}
        onChange={(state) => onChange({ ...filters, state })}
        searchLabel="Search states"
      />
      <FilterSelect
        label="Category"
        placeholder="All categories"
        items={categoryItems}
        value={filters.category}
        onChange={(category) => onChange({ ...filters, category })}
        searchLabel="Search categories"
      />
      <FilterSelect
        label="Status"
        placeholder="All statuses"
        items={statusItems}
        value={filters.status}
        onChange={(status) => onChange({ ...filters, status })}
      />
      {hasActiveFilter(filters) ? (
        <Button className="text-button slices-reset" onClick={() => onChange(EMPTY_FILTERS)}>
          Clear all
        </Button>
      ) : null}
    </div>
  );
}
