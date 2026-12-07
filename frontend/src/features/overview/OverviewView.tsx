import { Toggle } from "@ui-sdk/react/toggle";
import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import { z } from "zod";
import { maxBy, sum, thinMonths } from "../../atlas/analysis";
import { Chapter, ChapterGate, type Finding } from "../../atlas/Chapter";
import { Plate } from "../../atlas/Plate";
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
import {
  formatBrl,
  formatBrlCompact,
  formatInt,
  formatMonth,
  formatMonthLong,
  formatPct,
  humanizeSlug,
} from "../../platform/format";
import { chapterById, INK, ROAD, WATER } from "../../platform/theme";

export const OverviewSchema = z.object({
  kpis: z.object({
    total_gmv: z.number(),
    total_orders: z.number(),
    unique_customers: z.number(),
    avg_order_value: z.number(),
    avg_freight: z.number(),
    freight_share_pct: z.number(),
    avg_delivery_days: z.number(),
    on_time_rate_pct: z.number(),
    avg_review_score: z.number(),
  }),
  monthly_trend: z.array(
    z.object({ month: z.string(), gmv: z.number(), orders: z.number(), aov: z.number() }),
  ),
  status_breakdown: z.array(z.object({ status: z.string(), orders: z.number(), gmv: z.number() })),
  top_states: z.array(z.object({ state: z.string(), gmv: z.number(), orders: z.number() })),
});

type OverviewData = z.infer<typeof OverviewSchema>;
type MonthlyRow = OverviewData["monthly_trend"][number];

export function overviewQuery(filters: FilterState) {
  return apiQueryOptions(["overview", filters], `/api/overview${buildFilterQuery(filters)}`, OverviewSchema);
}

const META = chapterById("overview");
const TITLE = "Two years of Olist sales";
const PLATE_TITLES = [
  "Monthly orders and revenue",
  "Summary figures",
  "Order outcomes",
] as const;

function buildTrendOption(rows: readonly MonthlyRow[], thin: ReadonlySet<number>): EChartsOption {
  let peakIdx = -1;
  for (let idx = 0; idx < rows.length; idx += 1) {
    if (thin.has(idx)) continue;
    if (peakIdx === -1 || (rows[idx]?.orders ?? 0) > (rows[peakIdx]?.orders ?? 0)) peakIdx = idx;
  }

  return {
    textStyle,
    animationDuration: 500,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      formatter: (raw: unknown) => {
        const idx = dataIndexFromParams(raw);
        const row = rows[idx];
        if (!row) return "";
        const note = thin.has(idx) ? "<br/><em>Partial month (low volume)</em>" : "";
        return `<strong>${formatMonthLong(row.month)}</strong><br/>${formatInt(row.orders)} orders<br/>${formatBrl(row.gmv)} revenue${note}`;
      },
    },
    grid: { left: 64, right: 72, top: 64, bottom: 40 },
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
        name: "Orders",
        nameTextStyle: { ...axisName, align: "left" },
        axisLabel: { ...axisLabel, formatter: formatInt },
        splitLine,
      },
      {
        type: "value",
        name: "Revenue",
        nameTextStyle: { ...axisName, align: "right" },
        axisLabel: { ...axisLabel, formatter: formatBrlCompact },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: "Orders",
        type: "bar",
        barCategoryGap: "28%",
        data: rows.map((r, idx) => {
          if (thin.has(idx)) {
            return {
              value: r.orders,
              itemStyle: { color: "transparent", borderColor: INK, borderType: "dashed", borderWidth: 1 },
            };
          }
          if (idx === peakIdx) {
            return {
              value: r.orders,
              itemStyle: { color: ROAD },
              label: {
                ...callout,
                position: "top" as const,
                distance: 10,
                formatter: `Peak  ${formatInt(r.orders)} · ${formatMonth(r.month)}`,
              },
            };
          }
          return { value: r.orders, itemStyle: { color: INK } };
        }),
      },
      {
        name: "Revenue",
        type: "line",
        yAxisIndex: 1,
        symbol: "circle",
        symbolSize: 5,
        connectNulls: false,
        lineStyle: { color: WATER, width: 2.5 },
        itemStyle: { color: WATER },
        data: rows.map((r, idx) => (thin.has(idx) ? null : r.gmv)),
      },
    ],
  };
}

function buildOverviewFindings(data: OverviewData, thin: ReadonlySet<number>, totalStatus: number): Finding[] {
  const { kpis } = data;
  const fullMonths = data.monthly_trend.filter((_, idx) => !thin.has(idx));
  const firstFull = fullMonths[0];
  const lastFull = fullMonths[fullMonths.length - 1];
  const peak = maxBy(fullMonths, (r) => r.orders);
  const delivered = data.status_breakdown.find((r) => r.status === "delivered")?.orders ?? 0;
  const lost = sum(
    data.status_breakdown.filter((r) => r.status === "canceled" || r.status === "unavailable"),
    (r) => r.orders,
  );

  return [
    {
      id: "1.1",
      plateId: "plate-1-1",
      text:
        firstFull && lastFull && peak && firstFull !== lastFull ? (
          <>
            Monthly volume grew from <b>{formatInt(firstFull.orders)}</b> orders in {formatMonthLong(firstFull.month)} to{" "}
            <b>{formatInt(lastFull.orders)}</b> in {formatMonthLong(lastFull.month)}
            {peak !== lastFull ? (
              <>
                , peaking at <b>{formatInt(peak.orders)}</b> in {formatMonthLong(peak.month)}
              </>
            ) : null}
            .
          </>
        ) : (
          <>
            <b>{formatInt(kpis.total_orders)}</b> orders match these filters, across too few months to plot a trend.
          </>
        ),
    },
    {
      id: "1.2",
      plateId: "plate-1-2",
      text: (
        <>
          <b>{formatInt(kpis.total_orders)}</b> orders from {formatInt(kpis.unique_customers)} customers generated{" "}
          <b>{formatBrlCompact(kpis.total_gmv)}</b>. Average order value was {formatBrl(kpis.avg_order_value)}, with{" "}
          <b>{formatPct(kpis.freight_share_pct)}</b> going to shipping.
        </>
      ),
    },
    {
      id: "1.3",
      plateId: "plate-1-3",
      text: (
        <>
          <b>{formatPct(totalStatus ? (delivered / totalStatus) * 100 : 0)}</b> of orders were delivered.{" "}
          {lost > 0 ? (
            <>
              {formatInt(lost)} were canceled or unavailable (roughly 1 in{" "}
              {formatInt(Math.round(totalStatus / lost))}).
            </>
          ) : (
            <>None were canceled.</>
          )}
        </>
      ),
    },
  ];
}

interface Props {
  filters: FilterState;
  onClearFilters: () => void;
  onSelectStatus: (status: string) => void;
}

// shows summary metrics, monthly sales, and order-status breakdowns
export function OverviewView({ filters, onClearFilters, onSelectStatus }: Props) {
  const state = useApiQuery(overviewQuery(filters));

  return (
    <ChapterGate
      meta={META}
      title={TITLE}
      state={state}
      loadingLabel="Loading orders..."
      emptyTitles={PLATE_TITLES}
      isEmpty={(data) => data.kpis.total_orders === 0}
      onClearFilters={onClearFilters}
    >
      {(data, refreshing) => (
        <OverviewContent
          data={data}
          refreshing={refreshing}
          selectedStatus={filters.status}
          onSelectStatus={onSelectStatus}
        />
      )}
    </ChapterGate>
  );
}

function OverviewContent({
  data, refreshing, selectedStatus, onSelectStatus,
}: { data: OverviewData; refreshing: boolean; selectedStatus: string; onSelectStatus: (status: string) => void }) {
  const thin = useMemo(() => thinMonths(data.monthly_trend, (r) => r.orders), [data.monthly_trend]);
  const trendOption = useMemo(() => buildTrendOption(data.monthly_trend, thin), [data.monthly_trend, thin]);

  const totalStatus = sum(data.status_breakdown, (r) => r.orders);
  const findings = buildOverviewFindings(data, thin, totalStatus);
  const { kpis } = data;
  const ledger: [string, string][] = [
    ["Orders", formatInt(kpis.total_orders)],
    ["Customers", formatInt(kpis.unique_customers)],
    ["Revenue (incl. freight)", formatBrl(kpis.total_gmv)],
    ["Average order value", formatBrl(kpis.avg_order_value)],
    ["Average freight", `${formatBrl(kpis.avg_freight)} (${formatPct(kpis.freight_share_pct)})`],
    ["Average delivery time (days)", kpis.avg_delivery_days.toFixed(1)],
    ["On-time delivery rate", formatPct(kpis.on_time_rate_pct)],
    ["Average review score", `${kpis.avg_review_score.toFixed(2)} of 5`],
  ];

  const thinCount = thin.size;

  return (
    <Chapter meta={META} title={TITLE} findings={findings} refreshing={refreshing}>
      <Plate
        id="plate-1-1"
        number="1.1"
        title={PLATE_TITLES[0]}
        note="Monthly order volume (bars) and total revenue in BRL (line)."
        foot={
          thinCount > 0
            ? `${thinCount} low-volume ${thinCount === 1 ? "month is" : "months are"} outlined rather than filled, and omitted from the revenue line.`
            : undefined
        }
      >
        <EChart option={trendOption} height={380} ariaLabel="Bar chart of orders per month with a line for monthly revenue" />
      </Plate>

      <Plate id="plate-1-2" number="1.2" gridded={false} title={PLATE_TITLES[1]} note="Totals for the current filters.">
        <table className="ledger ledger-split">
          <tbody>
            {ledger.map(([label, value]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Plate>

      <Plate
        id="plate-1-3"
        number="1.3"
        gridded={false}
        title={PLATE_TITLES[2]}
        note="Final recorded status for each order. Click a status to filter."
      >
        <table className="ledger ledger-bars">
          <thead>
            <tr>
              <th scope="col">Status</th>
              <th scope="col">Orders</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {data.status_breakdown.map((row) => {
              const share = totalStatus ? (row.orders / totalStatus) * 100 : 0;
              const active = selectedStatus === row.status;
              return (
                <tr key={row.status} data-active={active ? "" : undefined}>
                  <th scope="row">
                    <Toggle
                      className="row-link"
                      pressed={active}
                      aria-label={`Show only ${humanizeSlug(row.status).toLowerCase()} orders`}
                      onPressedChange={(pressed) => onSelectStatus(pressed ? row.status : "")}
                    >
                      {humanizeSlug(row.status)}
                    </Toggle>
                  </th>
                  <td>{formatInt(row.orders)}</td>
                  <td>
                    <span className="share">
                      <span
                        className="share-bar"
                        style={{ width: `${Math.max(share, 0.4)}%`, background: row.status === "delivered" ? INK : ROAD }}
                        aria-hidden="true"
                      />
                      {formatPct(share)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Plate>
    </Chapter>
  );
}
