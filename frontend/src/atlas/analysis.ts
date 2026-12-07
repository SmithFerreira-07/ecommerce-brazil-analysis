function niceRound(value: number): number {
  if (value === 0 || !Number.isFinite(value)) return value;
  const magnitude = 10 ** (Math.floor(Math.log10(Math.abs(value))) - 2);
  return Math.round(value / magnitude) * magnitude;
}

// calculates rounded map color thresholds that divide states into similarly sized groups
export function classBreaks(values: readonly number[], classes: number): number[] {
  const sorted = [...values].filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const breaks: number[] = [];
  for (let i = 1; i < classes; i += 1) {
    const idx = Math.min(sorted.length - 1, Math.floor((i / classes) * sorted.length));
    const value = niceRound(sorted[idx] ?? 0);
    if (breaks.length === 0 || value > (breaks[breaks.length - 1] ?? -Infinity)) breaks.push(value);
  }
  return breaks;
}

export function classOf(value: number, breaks: readonly number[]): number {
  let k = 0;
  for (const b of breaks) if (value >= b) k += 1;
  return k;
}

export function breakLabels(breaks: readonly number[], format: (v: number) => string): string[] {
  if (breaks.length === 0) return ["All values"];
  const first = breaks[0] ?? 0;
  const last = breaks[breaks.length - 1] ?? 0;
  const labels = [`under ${format(first)}`];
  for (let i = 0; i < breaks.length - 1; i += 1) {
    labels.push(`${format(breaks[i] ?? 0)} to ${format(breaks[i + 1] ?? 0)}`);
  }
  labels.push(`${format(last)} and over`);
  return labels;
}

// marks rows with low volume so charts can show their points as hollow
export function thinMonths<T>(rows: readonly T[], volume: (row: T) => number, share = 0.05): Set<number> {
  const peak = Math.max(0, ...rows.map(volume));
  const thin = new Set<number>();
  rows.forEach((row, idx) => {
    if (volume(row) < peak * share) thin.add(idx);
  });
  return thin;
}

export function weightedMean<T>(rows: readonly T[], value: (r: T) => number, weight: (r: T) => number) {
  let num = 0;
  let den = 0;
  for (const r of rows) {
    num += value(r) * weight(r);
    den += weight(r);
  }
  return den > 0 ? num / den : 0;
}

export function sum<T>(rows: readonly T[], value: (r: T) => number): number {
  return rows.reduce((acc, r) => acc + value(r), 0);
}

export function maxBy<T>(rows: readonly T[], value: (r: T) => number): T | undefined {
  let best: T | undefined;
  for (const r of rows) if (best === undefined || value(r) > value(best)) best = r;
  return best;
}

export function minBy<T>(rows: readonly T[], value: (r: T) => number): T | undefined {
  return maxBy(rows, (r) => -value(r));
}
