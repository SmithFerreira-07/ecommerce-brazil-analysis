import type { EChartsOption } from "echarts";
import { z } from "zod";
import { classOf } from "../../atlas/analysis";
import { stateName } from "../../atlas/states";
import {
  axisLabel,
  axisLine,
  axisName,
  callout,
  calloutLine,
  namedFromParams,
  splitLine,
  textStyle,
  tooltip,
} from "../../platform/chart-style";
import {
  formatBrl,
  formatBrlCompact,
  formatBrlWhole,
  formatInt,
  formatPct,
} from "../../platform/format";
import { COOL_CLASSES, INK, LABEL_FONT, PLATE, ROAD, WARM_CLASSES, WATER } from "../../platform/theme";
import { BRAZIL_STATE_CODES, STATE_CENTROIDS } from "./brazil-map";

export const StateRowSchema = z.object({
  state: z.string(),
  gmv: z.number(),
  orders: z.number(),
  unique_customers: z.number(),
  avg_order_value: z.number(),
  avg_freight: z.number(),
  freight_share_pct: z.number(),
  avg_delivery_days: z.number(),
  late_rate_pct: z.number(),
  avg_review_score: z.number(),
});

export const CityRowSchema = z.object({
  city: z.string(),
  state: z.string(),
  gmv: z.number(),
  orders: z.number(),
  avg_freight: z.number(),
  avg_delivery_days: z.number(),
  avg_review_score: z.number(),
});

export type StateRow = z.infer<typeof StateRowSchema>;
export type CityRow = z.infer<typeof CityRowSchema>;

export const METRIC_KEYS = ["days", "late", "freight", "orders", "gmv"] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

export function isMetricKey(value: string | null): value is MetricKey {
  return value !== null && (METRIC_KEYS as readonly string[]).includes(value);
}

interface MetricSpec {
  label: string;
  legend: string;
  value: (r: StateRow) => number;
  format: (v: number) => string;
  ramp: readonly string[];
}

export const METRICS: Record<MetricKey, MetricSpec> = {
  days: { label: "Days to deliver", legend: "Average days to deliver", value: (r) => r.avg_delivery_days, format: (v) => v.toFixed(1), ramp: WARM_CLASSES },
  late: { label: "Late", legend: "Share delivered late", value: (r) => r.late_rate_pct, format: (v) => `${v.toFixed(1)}%`, ramp: WARM_CLASSES },
  freight: { label: "Freight", legend: "Average freight per order", value: (r) => r.avg_freight, format: formatBrlWhole, ramp: WARM_CLASSES },
  orders: { label: "Orders", legend: "Orders placed", value: (r) => r.orders, format: formatInt, ramp: COOL_CLASSES },
  gmv: { label: "Revenue", legend: "Revenue", value: (r) => r.gmv, format: formatBrlCompact, ramp: COOL_CLASSES },
};

export interface CitedState {
  code: string;
  text: string;
}

const MAP_LAYOUT = { layoutCenter: ["54%", "50%"], layoutSize: "96%" };
const BRAZIL_FALLBACK_CENTRE: [number, number] = [-50, -15];

export function buildMapOption(opts: {
  states: readonly StateRow[];
  spec: MetricSpec;
  breaks: readonly number[];
  selectedState: string;
  cited: readonly CitedState[];
  mapWidth: number;
}): EChartsOption {
  const { states, spec, breaks, selectedState, cited, mapWidth } = opts;
  const byState = new Map(states.map((r) => [r.state, r]));
  const citedCodes = new Set(cited.map((c) => c.code));

  return {
    textStyle,
    tooltip: {
      ...tooltip,
      trigger: "item",
      formatter: (raw: unknown) => {
        const code = namedFromParams(raw);
        const row = byState.get(code);
        if (!row) return `<strong>${stateName(code)}</strong><br/>No matching orders`;
        return [
          `<strong>${stateName(code)} (${code})</strong>`,
          `${formatInt(row.orders)} orders · ${formatBrlCompact(row.gmv)}`,
          `${row.avg_delivery_days.toFixed(1)} days to deliver · ${formatPct(row.late_rate_pct)} late`,
          `Freight ${formatBrl(row.avg_freight)} per order`,
          `Review ${row.avg_review_score.toFixed(2)} of 5`,
        ].join("<br/>");
      },
    },
    geo: {
      map: "brazil",
      roam: false,
      ...MAP_LAYOUT,
      silent: true,
      z: 0,
      label: { show: false },
      itemStyle: { areaColor: "transparent", borderWidth: 0 },
      emphasis: { disabled: true },
    },
    series: [
      {
        type: "map",
        map: "brazil",
        roam: false,
        ...MAP_LAYOUT,
        selectedMode: false,
        label: { show: true, fontFamily: LABEL_FONT, fontWeight: 700, fontSize: 11, color: INK },
        itemStyle: { borderColor: INK, borderWidth: 0.7, areaColor: PLATE },
        emphasis: {
          label: { show: true, color: INK },
          itemStyle: { areaColor: "#ffffff", borderColor: ROAD, borderWidth: 2 },
        },
        data: BRAZIL_STATE_CODES.map((code) => {
          const row = byState.get(code);
          if (!row) {
            return {
              name: code,
              value: NaN,
              itemStyle: { areaColor: PLATE, borderType: "dashed" },
              label: { color: "#7a8286" },
            };
          }
          const k = classOf(spec.value(row), breaks);
          const hideLabel = code === "DF" || citedCodes.has(code);
          return {
            name: code,
            value: spec.value(row),
            itemStyle: {
              areaColor: spec.ramp[k] ?? PLATE,
              ...(selectedState === code ? { borderColor: ROAD, borderWidth: 2.5 } : {}),
            },
            label: hideLabel ? { show: false } : { color: k >= 3 ? "#ffffff" : INK },
          };
        }),
      },
      {
        type: "scatter",
        coordinateSystem: "geo",
        z: 5,
        silent: true,
        symbol: "circle",
        symbolSize: 7,
        itemStyle: { color: ROAD, borderColor: PLATE, borderWidth: 1.5 },
        labelLine: calloutLine,
        labelLayout: (params: { dataIndex?: number; labelRect: { x: number; y: number; width: number } }) => {
          const centre = STATE_CENTROIDS.get(cited[params.dataIndex ?? -1]?.code ?? "") ?? BRAZIL_FALLBACK_CENTRE;
          const opensRight = centre[0] < -66 || centre[0] > -50;
          const north = centre[1] > -8;
          const { x, y, width } = params.labelRect;
          const wanted = x + (opensRight ? 30 : -20);
          const limit = mapWidth > 0 ? mapWidth - width - 4 : wanted;
          const drop = opensRight ? 22 : north ? 34 : 40;
          return { x: Math.max(4, Math.min(wanted, limit)), y: y + drop, align: "left", verticalAlign: "top" };
        },
        data: cited.map((c) => {
          const centre = STATE_CENTROIDS.get(c.code) ?? BRAZIL_FALLBACK_CENTRE;
          return {
            name: c.code,
            value: centre,
            label: {
              ...callout,
              position: centre[0] < -66 || centre[0] > -50 ? ("right" as const) : ("left" as const),
              formatter: c.text,
            },
          };
        }),
      },
    ],
  };
}

export function buildScatterOption(opts: {
  states: readonly StateRow[];
  selectedState: string;
  dearestCode: string | undefined;
  cheapestCode: string | undefined;
  lateOutlierCode: string | undefined;
}): EChartsOption {
  const { states, selectedState, dearestCode, cheapestCode, lateOutlierCode } = opts;
  const byState = new Map(states.map((r) => [r.state, r]));
  const maxOrders = Math.max(1, ...states.map((r) => r.orders));
  const citedStates = new Set([dearestCode, cheapestCode]);
  const named = new Set([
    ...[...states].sort((a, b) => b.avg_delivery_days - a.avg_delivery_days).slice(0, 4).map((r) => r.state),
    ...[...states].sort((a, b) => b.avg_freight - a.avg_freight).slice(0, 3).map((r) => r.state),
    lateOutlierCode,
    selectedState || undefined,
  ]);

  return {
    textStyle,
    tooltip: {
      ...tooltip,
      trigger: "item",
      formatter: (raw: unknown) => {
        const row = byState.get(namedFromParams(raw));
        if (!row) return "";
        return `<strong>${stateName(row.state)} (${row.state})</strong><br/>${row.avg_delivery_days.toFixed(1)} days to deliver<br/>${formatBrl(row.avg_freight)} freight per order<br/>${formatInt(row.orders)} orders`;
      },
    },
    grid: { left: 64, right: 28, top: 28, bottom: 52 },
    xAxis: {
      type: "value",
      name: "Average days to deliver",
      nameLocation: "middle",
      nameGap: 34,
      nameTextStyle: axisName,
      axisLine,
      axisLabel,
      splitLine,
      scale: true,
    },
    yAxis: {
      type: "value",
      name: "Freight per order",
      nameTextStyle: { ...axisName, align: "left" },
      axisLabel: { ...axisLabel, formatter: formatBrlWhole },
      splitLine,
      scale: true,
    },
    series: [
      {
        type: "scatter",
        symbolSize: (val: number[]) => 8 + 34 * Math.sqrt((val[2] ?? 0) / maxOrders),
        labelLayout: { hideOverlap: true, moveOverlap: "shiftY" },
        labelLine: calloutLine,
        label: {
          show: false,
          position: "right",
          fontFamily: LABEL_FONT,
          fontWeight: 700,
          fontSize: 12,
          color: INK,
          formatter: namedFromParams,
        },
        data: states.map((r) => ({
          name: r.state,
          value: [r.avg_delivery_days, r.avg_freight, r.orders],
          ...(citedStates.has(r.state)
            ? {
                label: {
                  ...callout,
                  position: r.state === dearestCode ? ("left" as const) : ("right" as const),
                  distance: 12,
                  formatter: `${r.state}  ${formatBrl(r.avg_freight)}`,
                },
              }
            : named.has(r.state)
              ? { label: { show: true } }
              : {}),
          itemStyle: {
            color: selectedState === r.state ? ROAD : WATER,
            opacity: 0.78,
            borderColor: INK,
            borderWidth: 0.8,
          },
        })),
      },
    ],
  };
}
