import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import { z } from "zod";
import { sum, thinMonths } from "../../atlas/analysis";
import { Chapter, ChapterGate, type Finding } from "../../atlas/Chapter";
import { Legend, Plate } from "../../atlas/Plate";
import { apiQueryOptions, buildFilterQuery, useApiQuery, type FilterState } from "../../platform/api";
import {
  axisLabel,
  axisLine,
  axisName,
  dataIndexFromParams,
  splitLine,
  textStyle,
  tooltip,
} from "../../platform/chart-style";
import { EChart } from "../../platform/EChart";
import {
  formatBrl,
  formatBrlCompact,
  formatBrlWhole,
  formatInt,
  formatMonth,
  formatMonthLong,
  formatPct,
} from "../../platform/format";
import { chapterById, INK, ROAD, WATER } from "../../platform/theme";

const PaymentsSchema = z.object({
  methods: z.array(
    z.object({
      payment_type: z.string(),
      total_value: z.number(),
      transactions: z.number(),
      avg_value: z.number(),
      share_pct: z.number(),
    }),
  ),
  installments: z.array(
    z.object({
      installment_bucket: z.string(),
      sort_order: z.number(),
      transactions: z.number(),
      total_value: z.number(),
      avg_value: z.number(),
    }),
  ),
  customer_retention: z.array(
    z.object({ month: z.string(), new_orders: z.number(), repeat_orders: z.number(), repeat_rate_pct: z.number() }),
  ),
  retention_summary: z.object({
    total_unique_customers: z.number(),
    repeat_customers: z.number(),
    repeat_customer_rate_pct: z.number(),
  }),
});

type PaymentsData = z.infer<typeof PaymentsSchema>;

export function paymentsQuery(filters: FilterState) {
  return apiQueryOptions(["payments", filters], `/api/payments${buildFilterQuery(filters)}`, PaymentsSchema);
}

const METHOD_LABELS: Record<string, { label: string; note: string }> = {
  credit_card: { label: "Credit card", note: "often split into monthly installments" },
  boleto: { label: "Boleto", note: "a bank slip paid in cash or online" },
  voucher: { label: "Voucher", note: "store credit and gift vouchers" },
  debit_card: { label: "Debit card", note: "paid in full at checkout" },
};

const METHOD_COLORS = [ROAD, INK, "#8fa7b6", "#c9d3d8", "#e4e8ea"];

function methodLabel(type: string): string {
  return METHOD_LABELS[type]?.label ?? type.replace(/_/g, " ");
}

const META = chapterById("payments");
const TITLE = "Payments and repeat buyers";
const PLATE_TITLES = [
  "Spend by payment method",
  "Credit card installments",
  "First-time vs. repeat orders",
] as const;

function buildInstallmentsOption(installments: PaymentsData["installments"]): EChartsOption {
  const rows = [...installments].sort((a, b) => a.sort_order - b.sort_order);
  const sparse = thinMonths(rows, (r) => r.transactions, 0.03);

  return {
    textStyle,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      formatter: (raw: unknown) => {
        const idx = dataIndexFromParams(raw);
        const row = rows[idx];
        if (!row) return "";
        const n = row.installment_bucket;
        const note = sparse.has(idx) ? "<br/><em>Low volume bucket</em>" : "";
        return `<strong>${n === "1" ? "Paid at once" : `${n} installments`}</strong><br/>${formatInt(row.transactions)} card payments<br/>${formatBrl(row.avg_value)} average ticket${note}`;
      },
    },
    grid: { left: 64, right: 64, top: 40, bottom: 52 },
    xAxis: {
      type: "category",
      data: rows.map((r) => r.installment_bucket),
      name: "Number of installments",
      nameLocation: "middle",
      nameGap: 32,
      nameTextStyle: axisName,
      axisLine,
      axisTick: { show: false },
      axisLabel: { ...axisLabel, color: INK },
    },
    yAxis: [
      {
        type: "value",
        name: "Card payments",
        nameTextStyle: { ...axisName, align: "left" },
        axisLabel: { ...axisLabel, formatter: formatInt },
        splitLine,
      },
      {
        type: "value",
        name: "Average ticket",
        nameTextStyle: { ...axisName, align: "right" },
        axisLabel: { ...axisLabel, formatter: formatBrlWhole },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        type: "bar",
        name: "Card payments",
        barCategoryGap: "26%",
        data: rows.map((r, i) =>
          sparse.has(i)
            ? { value: r.transactions, itemStyle: { color: "transparent", borderColor: INK, borderType: "dashed", borderWidth: 1 } }
            : { value: r.transactions, itemStyle: { color: r.installment_bucket === "1" ? "#8fa7b6" : INK } },
        ),
      },
      {
        type: "line",
        name: "Average ticket",
        yAxisIndex: 1,
        symbol: "circle",
        symbolSize: 7,
        showAllSymbol: true,
        connectNulls: false,
        lineStyle: { color: ROAD, width: 2.5 },
        itemStyle: { color: ROAD, borderColor: "#fff", borderWidth: 1.5 },
        data: rows.map((r, i) => (sparse.has(i) ? null : r.avg_value)),
      },
    ],
  };
}

function buildRetentionOption(
  rows: PaymentsData["customer_retention"],
  thin: ReadonlySet<number>,
): EChartsOption {
  return {
    textStyle,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      formatter: (raw: unknown) => {
        const row = rows[dataIndexFromParams(raw)];
        if (!row) return "";
        return `<strong>${formatMonthLong(row.month)}</strong><br/>${formatInt(row.new_orders)} first orders<br/>${formatInt(row.repeat_orders)} repeat orders (${formatPct(row.repeat_rate_pct)})`;
      },
    },
    grid: { left: 56, right: 24, top: 24, bottom: 36 },
    xAxis: {
      type: "category",
      data: rows.map((r) => formatMonth(r.month)),
      axisLine,
      axisTick: { show: false },
      axisLabel: { ...axisLabel, interval: 2 },
    },
    yAxis: {
      type: "value",
      axisLabel: { ...axisLabel, formatter: formatInt },
      splitLine,
    },
    series: [
      {
        name: "First orders",
        type: "bar",
        stack: "orders",
        barCategoryGap: "28%",
        data: rows.map((r, i) =>
          thin.has(i)
            ? { value: r.new_orders, itemStyle: { color: "transparent", borderColor: WATER, borderType: "dashed", borderWidth: 1 } }
            : { value: r.new_orders, itemStyle: { color: WATER } },
        ),
        itemStyle: { color: WATER },
      },
      {
        name: "Repeat orders",
        type: "bar",
        stack: "orders",
        itemStyle: { color: ROAD },
        data: rows.map((r) => r.repeat_orders),
      },
    ],
  };
}

function buildPaymentsFindings(data: PaymentsData, methods: PaymentsData["methods"]): Finding[] {
  const lead = methods[0];
  const runnerUp = methods[1];
  const cardPayments = sum(data.installments, (r) => r.transactions);
  const split = sum(
    data.installments.filter((r) => r.installment_bucket !== "1"),
    (r) => r.transactions,
  );
  const once = data.installments.find((r) => r.installment_bucket === "1");
  const ten = data.installments.find((r) => r.installment_bucket === "10");
  const { retention_summary: retention } = data;

  const findings: Finding[] = [];
  if (lead) {
    findings.push({
      id: "5.1",
      plateId: "plate-5-1",
      text: (
        <>
          {methodLabel(lead.payment_type)} accounted for <b>{formatPct(lead.share_pct)}</b> of total spend
          {runnerUp ? (
            <>
              , followed by {methodLabel(runnerUp.payment_type).toLowerCase()} at <b>{formatPct(runnerUp.share_pct)}</b>
            </>
          ) : null}
          .
        </>
      ),
    });
  }
  if (cardPayments > 0) {
    findings.push({
      id: "5.2",
      plateId: "plate-5-2",
      text: (
        <>
          <b>{formatPct((split / cardPayments) * 100, 0)}</b> of card purchases were split into monthly installments (
          <i>parcelamento</i>).
          {once && ten ? (
            <>
              {" "}
              Single-payment orders averaged {formatBrlWhole(once.avg_value)}, compared with{" "}
              <b>{formatBrlWhole(ten.avg_value)}</b> for 10-installment plans.
            </>
          ) : null}
        </>
      ),
    });
  }
  findings.push({
    id: "5.3",
    plateId: "plate-5-3",
    text: (
      <>
        Only <b>{formatPct(retention.repeat_customer_rate_pct)}</b> of {formatInt(retention.total_unique_customers)}{" "}
        customers placed a second order.
      </>
    ),
  });
  return findings;
}

interface Props {
  filters: FilterState;
  onClearFilters: () => void;
}

// shows payment methods, card installments, and repeat-customer rates
export function PaymentsView({ filters, onClearFilters }: Props) {
  const state = useApiQuery(paymentsQuery(filters));

  return (
    <ChapterGate
      meta={META}
      title={TITLE}
      state={state}
      loadingLabel="Loading payments..."
      emptyTitles={PLATE_TITLES}
      isEmpty={(data) => data.methods.length === 0}
      onClearFilters={onClearFilters}
    >
      {(data, refreshing) => <PaymentsContent data={data} refreshing={refreshing} />}
    </ChapterGate>
  );
}

function PaymentsContent({ data, refreshing }: { data: PaymentsData; refreshing: boolean }) {
  const thin = useMemo(
    () => thinMonths(data.customer_retention, (r) => r.new_orders + r.repeat_orders),
    [data.customer_retention],
  );
  const installmentsOption = useMemo(() => buildInstallmentsOption(data.installments), [data.installments]);
  const retentionOption = useMemo(
    () => buildRetentionOption(data.customer_retention, thin),
    [data.customer_retention, thin],
  );

  const methods = [...data.methods].sort((a, b) => b.total_value - a.total_value);
  const findings = buildPaymentsFindings(data, methods);
  const { retention_summary: retention } = data;

  return (
    <Chapter meta={META} title={TITLE} findings={findings} refreshing={refreshing}>
      <Plate
        id="plate-5-1"
        number="5.1"
        gridded={false}
        title={PLATE_TITLES[0]}
        note="Orders can combine multiple payment methods. Each payment is counted separately."
      >
        <div className="strip" role="img" aria-label={methods.map((m) => `${methodLabel(m.payment_type)} ${formatPct(m.share_pct)}`).join(", ")}>
          {methods.map((m, i) => (
            <span
              key={m.payment_type}
              className="strip-part"
              style={{ flexGrow: m.total_value, background: METHOD_COLORS[i] ?? METHOD_COLORS[METHOD_COLORS.length - 1] }}
            >
              {i === 0 ? (
                <span className="strip-callout" aria-hidden="true">
                  {methodLabel(m.payment_type)} {formatPct(m.share_pct)}
                </span>
              ) : null}
            </span>
          ))}
        </div>
        <table className="ledger ledger-key">
          <thead>
            <tr>
              <th scope="col">Method</th>
              <th scope="col">Payments</th>
              <th scope="col">Average</th>
              <th scope="col">Total</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {methods.map((m, i) => (
              <tr key={m.payment_type}>
                <th scope="row">
                  <span className="key-swatch" style={{ background: METHOD_COLORS[i] ?? METHOD_COLORS[METHOD_COLORS.length - 1] }} aria-hidden="true" />
                  {methodLabel(m.payment_type)}
                  {METHOD_LABELS[m.payment_type] ? (
                    <span className="key-note">{METHOD_LABELS[m.payment_type]?.note}</span>
                  ) : null}
                </th>
                <td>{formatInt(m.transactions)}</td>
                <td>{formatBrl(m.avg_value)}</td>
                <td>{formatBrlCompact(m.total_value)}</td>
                <td>{formatPct(m.share_pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Plate>
      <Plate
        id="plate-5-2"
        number="5.2"
        title={PLATE_TITLES[1]}
        note="Card payment volume (bars) and average ticket in BRL (line)."
        foot="Low-volume installment counts are outlined and skipped by the average line."
      >
        <EChart option={installmentsOption} height={380} ariaLabel="Bar chart of card payments by number of installments, with a line for average ticket" />
      </Plate>
      <Plate
        id="plate-5-3"
        number="5.3"
        title={PLATE_TITLES[2]}
        note={`${formatInt(retention.repeat_customers)} customers ordered more than once.`}
        foot={thin.size > 0 ? "Low-volume months are outlined." : undefined}
      >
        <EChart option={retentionOption} height={320} ariaLabel="Stacked bar chart of first orders and repeat orders per month" />
        <Legend
          placement="inline"
          title="Orders each month"
          classes={[
            { label: "First orders", color: WATER },
            { label: "Repeat orders", color: ROAD },
          ]}
          hollow={thin.size > 0 ? "Low-volume month" : undefined}
        />
      </Plate>
    </Chapter>
  );
}
