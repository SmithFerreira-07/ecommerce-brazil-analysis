const BRL_FULL = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

const BRL_WHOLE = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

const BRL_COMPACT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 2,
});

const INT_FMT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

const MONTH_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const MONTH_LONG_FMT = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatBrl(value: number): string {
  return BRL_FULL.format(value);
}

export function formatBrlWhole(value: number): string {
  return BRL_WHOLE.format(value);
}

export function formatBrlCompact(value: number): string {
  return BRL_COMPACT.format(value);
}

export function formatInt(value: number): string {
  return INT_FMT.format(value);
}

export function formatPct(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function formatStars(value: number): string {
  return `${value.toFixed(2)}★`;
}

function monthToDate(month: string): Date {
  return new Date(`${month.slice(0, 7)}-01T00:00:00Z`);
}

export function formatMonth(month: string): string {
  return MONTH_FMT.format(monthToDate(month));
}

export function formatMonthLong(month: string): string {
  return MONTH_LONG_FMT.format(monthToDate(month));
}

export function humanizeSlug(slug: string): string {
  const text = slug.split("_").filter(Boolean).join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function ratio(a: number, b: number): string {
  if (b === 0) return "n/a";
  return `${(a / b).toFixed(1)}×`;
}
