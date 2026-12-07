import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import { z } from "zod";
import { thinMonths, weightedMean } from "../../atlas/analysis";
import { Chapter, ChapterGate, type Finding } from "../../atlas/Chapter";
import { Legend, Plate } from "../../atlas/Plate";
import { apiQueryOptions, buildFilterQuery, useApiQuery, type FilterState } from "../../platform/api";
import {
  axisLabel,
  axisLine,
  axisName,
  callout,
  dataIndexFromParams,
  splitLine,
  textStyle,
  tooltip,
} from "../../platform/chart-style";
import { EChart } from "../../platform/EChart";
import { formatInt, formatMonth, formatMonthLong, formatPct, formatStars } from "../../platform/format";
import { chapterById, INK, LABEL_FONT, ROAD, RULE, WATER } from "../../platform/theme";

const LogisticsSchema = z.object({
  summary: z.object({
    delivered_orders: z.number(),
    avg_delivery_days: z.number(),
    median_delivery_days: z.number(),
    p90_delivery_days: z.number(),
    on_time_rate_pct: z.number(),
    late_orders: z.number(),
  }),
  delay_histogram: z.array(
    z.object({ bucket: z.string(), bucket_order: z.number(), orders: z.number(), avg_review_score: z.number() }),
  ),
  review_vs_delay: z.array(
    z.object({
      score: z.number(),
      orders: z.number(),
      avg_delivery_days: z.number(),
      avg_delay_days: z.number(),
      late_rate_pct: z.number(),
    }),
  ),
  monthly_delivery: z.array(
    z.object({ month: z.string(), delivered_orders: z.number(), avg_delivery_days: z.number(), late_rate_pct: z.number() }),
  ),
});

type LogisticsData = z.infer<typeof LogisticsSchema>;
type DelayRow = LogisticsData["delay_histogram"][number];

export function logisticsQuery(filters: FilterState) {
  return apiQueryOptions(["logistics", filters], `/api/logistics${buildFilterQuery(filters)}`, LogisticsSchema);
}

const META = chapterById("delivery");
const TITLE = "Late deliveries cost stars";
const PLATE_TITLES = [
  "Delivery timing and review scores",
  "Late-delivery share by star rating",
  "Monthly delivery time and late rate",
] as const;

const isLate = (bucket: string) => bucket.includes("late");
const isVeryLate = (bucket: string) => /^(8|15)/.test(bucket) && isLate(bucket);

function summarizeDelays(histogram: readonly DelayRow[]) {
  const rows = [...histogram].sort((a, b) => a.bucket_order - b.bucket_order);
  const onTime = rows.filter((r) => !isLate(r.bucket));
  const veryLate = rows.filter((r) => isVeryLate(r.bucket));
  return {
    rows,
    hasOnTime: onTime.length > 0,
    hasVeryLate: veryLate.length > 0,
    onTimeStars: weightedMean(onTime, (r) => r.avg_review_score, (r) => r.orders),
    veryLateStars: weightedMean(veryLate, (r) => r.avg_review_score, (r) => r.orders),
  };
}

type DelayStats = ReturnType<typeof summarizeDelays>;

function labelRange(
  rows: readonly DelayRow[],
  labels: readonly string[],
  predicate: (row: DelayRow) => boolean,
): [string, string] | null {
  let first = -1;
  let last = -1;
  rows.forEach((row, idx) => {
    if (!predicate(row)) return;
    if (first === -1) first = idx;
    last = idx;
  });
  const from = labels[first];
  const to = labels[last];
  return from && to ? [from, to] : null;
}

function buildHistogramOption(stats: DelayStats): EChartsOption {
  const { rows } = stats;
  const labels = rows.map((r) => r.bucket.replace(" days", "d"));
  const areas: { from: string; to: string; text: string }[] = [];

  const onTimeSpan = labelRange(rows, labels, (r) => !isLate(r.bucket));
  if (onTimeSpan) {
    areas.push({ from: onTimeSpan[0], to: onTimeSpan[1], text: `On time  ${formatStars(stats.onTimeStars)}` });
  }
  const veryLateSpan = labelRange(rows, labels, (r) => isVeryLate(r.bucket));
  if (veryLateSpan) {
    areas.push({ from: veryLateSpan[0], to: veryLateSpan[1], text: `A week late  ${formatStars(stats.veryLateStars)}` });
  }

  return {
    textStyle,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      formatter: (raw: unknown) => {
        const row = rows[dataIndexFromParams(raw)];
        if (!row) return "";
        return `<strong>${row.bucket}</strong><br/>${formatInt(row.orders)} orders<br/>Average review ${formatStars(row.avg_review_score)}`;
      },
    },
    grid: { left: 64, right: 56, top: 40, bottom: 64 },
    xAxis: {
      type: "category",
      data: labels,
      axisLine,
      axisTick: { show: false },
      axisLabel: { ...axisLabel, interval: 0 },
      name: "Arrival against the promised date",
      nameLocation: "middle",
      nameGap: 40,
      nameTextStyle: axisName,
    },
    yAxis: [
      {
        type: "value",
        name: "Orders",
        max: (extent: { max: number }) => Math.ceil((extent.max * 1.55) / 10000) * 10000,
        nameTextStyle: { ...axisName, align: "left" },
        axisLabel: { ...axisLabel, formatter: formatInt },
        splitLine,
      },
      {
        type: "value",
        name: "Review",
        min: 1,
        max: 5,
        interval: 1,
        nameTextStyle: { ...axisName, align: "right" },
        axisLabel: { ...axisLabel, formatter: (v: number) => `${v}★` },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        type: "bar",
        name: "Orders",
        barCategoryGap: "22%",
        data: rows.map((r) => ({ value: r.orders, itemStyle: { color: isLate(r.bucket) ? ROAD : INK } })),
        markArea: {
          silent: true,
          itemStyle: { color: "rgba(28,35,38,0.04)", borderColor: RULE, borderWidth: 1, borderType: "dashed" },
          label: { ...callout, position: "insideTop", distance: 8 },
          data: areas.map((a) => [{ xAxis: a.from, name: a.text }, { xAxis: a.to }]),
        },
      },
      {
        type: "line",
        name: "Average review",
        yAxisIndex: 1,
        symbol: "circle",
        symbolSize: 8,
        lineStyle: { color: WATER, width: 2.5 },
        itemStyle: { color: WATER, borderColor: "#fff", borderWidth: 1.5 },
        data: rows.map((r) => r.avg_review_score),
      },
    ],
  };
}

function buildStarsOption(reviewRows: LogisticsData["review_vs_delay"]): EChartsOption {
  const rows = [...reviewRows].sort((a, b) => a.score - b.score);
  return {
    textStyle,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      formatter: (raw: unknown) => {
        const row = rows[dataIndexFromParams(raw)];
        if (!row) return "";
        return `<strong>${row.score}★ reviews</strong><br/>${formatInt(row.orders)} orders<br/>${formatPct(row.late_rate_pct)} delivered late<br/>${row.avg_delivery_days.toFixed(1)} days to deliver`;
      },
    },
    grid: { left: 56, right: 72, top: 16, bottom: 32 },
    xAxis: {
      type: "value",
      axisLabel: { ...axisLabel, formatter: (v: number) => `${v}%` },
      splitLine,
    },
    yAxis: {
      type: "category",
      data: rows.map((r) => `${r.score}★`),
      axisLine,
      axisTick: { show: false },
      axisLabel: { ...axisLabel, fontSize: 14, color: INK },
    },
    series: [
      {
        type: "bar",
        barWidth: "56%",
        data: rows.map((r) => ({ value: r.late_rate_pct, itemStyle: { color: r.score <= 2 ? ROAD : INK } })),
        label: {
          show: true,
          position: "right",
          fontFamily: LABEL_FONT,
          fontWeight: 700,
          fontSize: 13,
          color: INK,
          formatter: (p: unknown) => {
            const row = rows[dataIndexFromParams(p)];
            return row ? formatPct(row.late_rate_pct) : "";
          },
        },
      },
    ],
  };
}

function buildMonthlyOption(
  rows: LogisticsData["monthly_delivery"],
  thin: ReadonlySet<number>,
): EChartsOption {
  return {
    textStyle,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      formatter: (raw: unknown) => {
        const idx = dataIndexFromParams(raw);
        const row = rows[idx];
        if (!row) return "";
        const note = thin.has(idx) ? "<br/><em>Low volume month</em>" : "";
        return `<strong>${formatMonthLong(row.month)}</strong><br/>${row.avg_delivery_days.toFixed(1)} days to deliver<br/>${formatPct(row.late_rate_pct)} late<br/>${formatInt(row.delivered_orders)} delivered${note}`;
      },
    },
    grid: { left: 56, right: 56, top: 32, bottom: 36 },
    xAxis: {
      type: "category",
      data: rows.map((r) => formatMonth(r.month)),
      axisLine,
      axisTick: { show: false },
      axisLabel: { ...axisLabel, interval: 2 },
    },
    yAxis: [
      {
        type: "value",
        name: "Days",
        nameTextStyle: { ...axisName, align: "left" },
        axisLabel,
        splitLine,
      },
      {
        type: "value",
        name: "Late",
        nameTextStyle: { ...axisName, align: "right" },
        axisLabel: { ...axisLabel, formatter: (v: number) => `${v}%` },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: "Days to deliver",
        type: "line",
        symbol: "none",
        lineStyle: { color: INK, width: 2.5 },
        itemStyle: { color: INK },
        data: rows.map((r, i) => (thin.has(i) ? null : r.avg_delivery_days)),
      },
      {
        name: "Delivered late",
        type: "line",
        yAxisIndex: 1,
        symbol: "none",
        lineStyle: { color: ROAD, width: 2, type: "dashed" },
        itemStyle: { color: ROAD },
        areaStyle: { color: "rgba(196, 55, 31, 0.08)" },
        data: rows.map((r, i) => (thin.has(i) ? null : r.late_rate_pct)),
      },
    ],
  };
}

function buildLogisticsFindings(data: LogisticsData, stats: DelayStats): Finding[] {
  const oneStar = data.review_vs_delay.find((r) => r.score === 1);
  const fiveStar = data.review_vs_delay.find((r) => r.score === 5);
  const { summary } = data;

  return [
    {
      id: "3.1",
      plateId: "plate-3-1",
      text:
        stats.hasVeryLate && stats.hasOnTime ? (
          <>
            On-time orders averaged <b>{formatStars(stats.onTimeStars)}</b>. Orders a week or more late dropped to{" "}
            <b>{formatStars(stats.veryLateStars)}</b>.
          </>
        ) : (
          <>
            {formatPct(summary.on_time_rate_pct)} of orders arrived on or before the estimated date, averaging{" "}
            <b>{formatStars(stats.onTimeStars)}</b>.
          </>
        ),
    },
    {
      id: "3.2",
      plateId: "plate-3-2",
      text:
        oneStar && fiveStar ? (
          <>
            <b>{formatPct(oneStar.late_rate_pct, 0)}</b> of 1★ reviews followed a late delivery, compared with{" "}
            <b>{formatPct(fiveStar.late_rate_pct, 0)}</b> of 5★ reviews.
          </>
        ) : (
          <>Too few reviews under the current filters to compare ratings.</>
        ),
    },
    {
      id: "3.3",
      plateId: "plate-3-3",
      text: (
        <>
          Half of all orders arrived within <b>{summary.median_delivery_days.toFixed(0)} days</b>, while 10% took{" "}
          <b>{summary.p90_delivery_days.toFixed(0)} days</b> or longer. In total, {formatInt(summary.late_orders)} of{" "}
          {formatInt(summary.delivered_orders)} arrived past the estimate.
        </>
      ),
    },
  ];
}

interface Props {
  filters: FilterState;
  onClearFilters: () => void;
}

// shows delivery delays, review scores, and monthly delivery trends
export function LogisticsView({ filters, onClearFilters }: Props) {
  const state = useApiQuery(logisticsQuery(filters));

  return (
    <ChapterGate
      meta={META}
      title={TITLE}
      state={state}
      loadingLabel="Loading deliveries..."
      emptyTitles={PLATE_TITLES}
      isEmpty={(data) => data.summary.delivered_orders === 0}
      onClearFilters={onClearFilters}
    >
      {(data, refreshing) => <LogisticsContent data={data} refreshing={refreshing} />}
    </ChapterGate>
  );
}

function LogisticsContent({ data, refreshing }: { data: LogisticsData; refreshing: boolean }) {
  const delayStats = useMemo(() => summarizeDelays(data.delay_histogram), [data.delay_histogram]);
  const thin = useMemo(() => thinMonths(data.monthly_delivery, (r) => r.delivered_orders), [data.monthly_delivery]);

  const histogramOption = useMemo(() => buildHistogramOption(delayStats), [delayStats]);
  const starsOption = useMemo(() => buildStarsOption(data.review_vs_delay), [data.review_vs_delay]);
  const monthlyOption = useMemo(() => buildMonthlyOption(data.monthly_delivery, thin), [data.monthly_delivery, thin]);

  const findings = buildLogisticsFindings(data, delayStats);

  return (
    <Chapter meta={META} title={TITLE} findings={findings} refreshing={refreshing}>
      <Plate
        id="plate-3-1"
        number="3.1"
        title={PLATE_TITLES[0]}
        note="On-time orders in black, late orders in red, with average review score in blue."
      >
        <EChart option={histogramOption} height={400} ariaLabel="Bar chart of orders by days early or late, with a line for average review score" />
      </Plate>
      <Plate
        id="plate-3-2"
        number="3.2"
        title={PLATE_TITLES[1]}
        note="Share of orders in each rating tier that arrived after the estimated delivery date."
      >
        <EChart option={starsOption} height={280} ariaLabel="Horizontal bar chart of the share of late deliveries for each star rating" />
      </Plate>
      <Plate
        id="plate-3-3"
        number="3.3"
        title={PLATE_TITLES[2]}
        note="Grouped by purchase month."
        foot={thin.size > 0 ? "Low-volume months are omitted from both lines." : undefined}
      >
        <EChart option={monthlyOption} height={320} ariaLabel="Line chart of average delivery days and share delivered late per month" />
        <Legend
          placement="inline"
          title="Month by month"
          classes={[
            { label: "Days to deliver", color: INK, mark: "line" },
            { label: "Share delivered late", color: ROAD, mark: "dashed" },
          ]}
        />
      </Plate>
    </Chapter>
  );
}
