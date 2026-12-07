import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { useCallback, useMemo, useState } from "react";
import { z } from "zod";
import { breakLabels, classBreaks, maxBy, minBy, sum, weightedMean } from "../../atlas/analysis";
import { Chapter, ChapterGate, type Finding } from "../../atlas/Chapter";
import { cityName } from "../../atlas/names";
import { GRID_COLUMNS, GRID_ROWS, Legend, Plate } from "../../atlas/Plate";
import { stateName } from "../../atlas/states";
import { apiQueryOptions, buildFilterQuery, useApiQuery, type FilterState } from "../../platform/api";
import { EChart, type echarts } from "../../platform/EChart";
import {
  formatBrl,
  formatBrlCompact,
  formatBrlWhole,
  formatInt,
  formatPct,
  ratio,
} from "../../platform/format";
import { SortableTable, type TableColumn } from "../../platform/SortableTable";
import { chapterById, INK } from "../../platform/theme";
import { ensureBrazilMap, STATE_CENTROIDS } from "./brazil-map";
import {
  buildMapOption,
  buildScatterOption,
  CityRowSchema,
  isMetricKey,
  METRIC_KEYS,
  METRICS,
  StateRowSchema,
  type CitedState,
  type CityRow,
  type MetricKey,
  type StateRow,
} from "./geography-charts";

const GeographySchema = z.object({
  states: z.array(StateRowSchema),
  top_cities: z.array(CityRowSchema),
});

type GeographyData = z.infer<typeof GeographySchema>;

export function geographyQuery(filters: FilterState) {
  return apiQueryOptions(["geography", filters], `/api/geography${buildFilterQuery(filters)}`, GeographySchema);
}

const CITY_COLUMNS: readonly TableColumn<CityRow>[] = [
  { id: "city", label: "City", type: "text", value: (r) => r.city, render: (r) => `${cityName(r.city)}, ${r.state}` },
  { id: "orders", label: "Orders", type: "number", align: "right", value: (r) => r.orders, render: (r) => formatInt(r.orders) },
  { id: "gmv", label: "Revenue", type: "number", align: "right", value: (r) => r.gmv, render: (r) => formatBrlWhole(r.gmv) },
  { id: "freight", label: "Freight", type: "number", align: "right", value: (r) => r.avg_freight, render: (r) => formatBrl(r.avg_freight) },
  { id: "days", label: "Days", type: "number", align: "right", value: (r) => r.avg_delivery_days, render: (r) => r.avg_delivery_days.toFixed(1) },
  { id: "review", label: "Review", type: "number", align: "right", value: (r) => r.avg_review_score, render: (r) => r.avg_review_score.toFixed(2) },
];

const META = chapterById("geography");
const TITLE = "Shipping across Brazil";
const PLATE_TITLES = [
  "Delivery time by state",
  "Freight cost vs. delivery time",
  "Top 20 cities",
] as const;

function summarizeStates(rows: readonly StateRow[], selectedState: string) {
  const totalOrders = sum(rows, (r) => r.orders);
  const totalGmv = sum(rows, (r) => r.gmv);
  const single = rows.length === 1 ? rows[0] : undefined;
  const chosen = selectedState ? rows.find((r) => r.state === selectedState) : undefined;
  const top = maxBy(rows, (r) => r.orders);
  const slowest = maxBy(rows, (r) => r.avg_delivery_days);
  const dearest = maxBy(rows, (r) => r.avg_freight);
  const cheapest = minBy(rows, (r) => r.avg_freight);
  const nationalDays = weightedMean(rows, (r) => r.avg_delivery_days, (r) => r.orders);
  const nationalLate = weightedMean(rows, (r) => r.late_rate_pct, (r) => r.orders);
  const lateOutlier = maxBy(rows.filter((r) => r.orders >= totalOrders * 0.01), (r) => r.late_rate_pct);

  const cited: CitedState[] = [];
  if (rows.length >= 2) {
    const share = (r: StateRow) =>
      `${r.state}  ${r.avg_delivery_days.toFixed(1)} d · ${formatPct((r.orders / totalOrders) * 100, 0)} of orders`;
    if (chosen) {
      cited.push({ code: chosen.state, text: share(chosen) });
    } else {
      if (top) cited.push({ code: top.state, text: share(top) });
      if (slowest && slowest !== top) {
        cited.push({ code: slowest.state, text: `${slowest.state}  ${slowest.avg_delivery_days.toFixed(1)} d · slowest` });
      }
    }
  }

  return { totalOrders, totalGmv, single, chosen, top, slowest, dearest, cheapest, nationalDays, nationalLate, lateOutlier, cited };
}

type GeographySummary = ReturnType<typeof summarizeStates>;

function buildGeographyFindings(
  summary: GeographySummary,
  topCity: CityRow | undefined,
  gridRefs: Readonly<Record<string, string>>,
): Finding[] {
  const { single, chosen, top, slowest, dearest, cheapest, totalOrders, totalGmv, nationalDays, nationalLate, lateOutlier } =
    summary;
  const findings: Finding[] = [];

  if (single) {
    findings.push(
      {
        id: "2.1",
        plateId: "plate-2-1",
        text: (
          <>
            {stateName(single.state)} had <b>{formatInt(single.orders)}</b> orders, taking{" "}
            <b>{single.avg_delivery_days.toFixed(1)} days</b> on average. {formatPct(single.late_rate_pct)} arrived late.
          </>
        ),
      },
      {
        id: "2.2",
        plateId: "plate-2-2",
        text: (
          <>
            Shipping averaged <b>{formatBrl(single.avg_freight)}</b> per order, or {formatPct(single.freight_share_pct)}{" "}
            of total order value.
          </>
        ),
      },
    );
  } else {
    if (chosen) {
      findings.push({
        id: "2.1",
        plateId: "plate-2-1",
        text: (
          <>
            {stateName(chosen.state)} <GridRef code={chosen.state} refs={gridRefs} /> accounted for{" "}
            <b>{formatPct((chosen.orders / totalOrders) * 100)}</b> of orders and averaged{" "}
            <b>{chosen.avg_delivery_days.toFixed(1)} days</b> to deliver (national average: {nationalDays.toFixed(1)}{" "}
            days), with <b>{formatPct(chosen.late_rate_pct)}</b> arriving late.
          </>
        ),
      });
    } else if (top && slowest) {
      findings.push({
        id: "2.1",
        plateId: "plate-2-1",
        text: (
          <>
            {stateName(top.state)} <GridRef code={top.state} refs={gridRefs} /> accounted for{" "}
            <b>{formatPct((top.orders / totalOrders) * 100, 0)}</b> of all orders and received them in{" "}
            <b>{top.avg_delivery_days.toFixed(1)} days</b>. {stateName(slowest.state)}{" "}
            <GridRef code={slowest.state} refs={gridRefs} /> had the longest wait at{" "}
            <b>{slowest.avg_delivery_days.toFixed(1)} days</b>.
          </>
        ),
      });
    }
    if (dearest && cheapest) {
      findings.push({
        id: "2.2",
        plateId: "plate-2-2",
        text: (
          <>
            Longer routes cost more to ship. Orders to {stateName(dearest.state)} averaged{" "}
            <b>{formatBrl(dearest.avg_freight)}</b> in freight, {ratio(dearest.avg_freight, cheapest.avg_freight)} the
            cost in {stateName(cheapest.state)}.
            {lateOutlier && lateOutlier.late_rate_pct > nationalLate * 1.3 ? (
              <>
                {" "}
                {stateName(lateOutlier.state)} had the highest late rate at <b>{formatPct(lateOutlier.late_rate_pct)}</b>
                , compared with {formatPct(nationalLate)} nationwide.
              </>
            ) : null}
          </>
        ),
      });
    }
  }

  if (topCity && totalGmv > 0) {
    findings.push({
      id: "2.3",
      plateId: "plate-2-3",
      text: (
        <>
          {cityName(topCity.city)} alone generated <b>{formatInt(topCity.orders)}</b> orders and{" "}
          {formatBrlCompact(topCity.gmv)}, or <b>{formatPct((topCity.gmv / totalGmv) * 100)}</b> of{" "}
          {single ? `${stateName(single.state)}'s` : "total"} revenue.
        </>
      ),
    });
  }

  return findings;
}

interface Props {
  filters: FilterState;
  onSelectState: (code: string) => void;
  onClearFilters: () => void;
}

// shows orders by state on a map and lists the top cities
export function GeographyView({ filters, onSelectState, onClearFilters }: Props) {
  ensureBrazilMap();
  const state = useApiQuery(geographyQuery(filters));

  return (
    <ChapterGate
      meta={META}
      title={TITLE}
      state={state}
      loadingLabel="Loading states..."
      emptyTitles={PLATE_TITLES}
      isEmpty={(data) => data.states.length === 0}
      onClearFilters={onClearFilters}
    >
      {(data, refreshing) => (
        <GeographyContent
          data={data}
          refreshing={refreshing}
          selectedState={filters.state}
          onSelectState={onSelectState}
        />
      )}
    </ChapterGate>
  );
}

function GeographyContent({
  data, refreshing, selectedState, onSelectState,
}: { data: GeographyData; refreshing: boolean; selectedState: string; onSelectState: (code: string) => void }) {
  const [metric, setMetric] = useState<MetricKey>("days");
  const [gridRefs, setGridRefs] = useState<Readonly<Record<string, string>>>({});
  const [mapWidth, setMapWidth] = useState(0);

  const spec = METRICS[metric];
  const summary = useMemo(() => summarizeStates(data.states, selectedState), [data.states, selectedState]);
  const breaks = useMemo(() => classBreaks(data.states.map(spec.value), 5), [data.states, spec]);

  const measureGrid = useCallback(
    (chart: echarts.ECharts) => {
      setMapWidth(chart.getWidth());
      const frame = chart.getDom().closest(".plate-frame");
      if (!frame || summary.cited.length === 0) return;
      const frameBox = frame.getBoundingClientRect();
      const chartBox = chart.getDom().getBoundingClientRect();
      if (frameBox.width === 0 || frameBox.height === 0) return;

      const next: Record<string, string> = {};
      for (const { code } of summary.cited) {
        const centre = STATE_CENTROIDS.get(code);
        if (!centre) continue;
        const pixel = chart.convertToPixel({ seriesIndex: 1 }, centre);
        if (!Array.isArray(pixel) || pixel.length < 2) continue;
        const x = chartBox.left + (pixel[0] ?? 0) - frameBox.left;
        const y = chartBox.top + (pixel[1] ?? 0) - frameBox.top;
        const col = Math.min(GRID_COLUMNS.length - 1, Math.max(0, Math.floor((x / frameBox.width) * GRID_COLUMNS.length)));
        const row = Math.min(GRID_ROWS.length - 1, Math.max(0, Math.floor((y / frameBox.height) * GRID_ROWS.length)));
        next[code] = `${GRID_COLUMNS[col]}${GRID_ROWS[row]}`;
      }
      setGridRefs((prev) => {
        const same =
          Object.keys(next).length === Object.keys(prev).length &&
          Object.entries(next).every(([k, v]) => prev[k] === v);
        return same ? prev : next;
      });
    },
    [summary.cited],
  );

  const mapOption = useMemo(
    () =>
      buildMapOption({
        states: data.states,
        spec,
        breaks,
        selectedState,
        cited: summary.cited,
        mapWidth,
      }),
    [data.states, spec, breaks, selectedState, summary.cited, mapWidth],
  );

  const scatterOption = useMemo(
    () =>
      buildScatterOption({
        states: data.states,
        selectedState,
        dearestCode: summary.dearest?.state,
        cheapestCode: summary.cheapest?.state,
        lateOutlierCode: summary.lateOutlier?.state,
      }),
    [data.states, selectedState, summary.dearest, summary.cheapest, summary.lateOutlier],
  );

  const findings = buildGeographyFindings(summary, data.top_cities[0], gridRefs);
  const legendClasses = breakLabels(breaks, spec.format).map((label, i) => ({
    label,
    color: spec.ramp[i] ?? spec.ramp[spec.ramp.length - 1] ?? INK,
  }));
  const toggleState = ({ name }: { name: string }) => onSelectState(selectedState === name ? "" : name);

  return (
    <Chapter meta={META} title={TITLE} findings={findings} refreshing={refreshing}>
      <Plate
        id="plate-2-1"
        number="2.1"
        title={`${spec.legend} by state`}
        note="States are grouped into five equal-sized buckets. Click a state to filter."
        gridded
        tools={
          <SegmentedControl
            className="segments"
            aria-label="Map shows"
            value={metric}
            onValueChange={(next) => {
              if (isMetricKey(next)) setMetric(next);
            }}
          >
            <SegmentedControlIndicator className="segments-indicator" />
            {METRIC_KEYS.map((key) => (
              <SegmentedControlItem key={key} value={key} className="segments-item">
                {METRICS[key].label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        }
      >
        <div className="map-stage">
          <EChart
            option={mapOption}
            height="clamp(340px, 92vw, 560px)"
            ariaLabel={`Map of Brazil's 27 states shaded by ${spec.legend.toLowerCase()}`}
            onItemClick={toggleState}
            onRendered={measureGrid}
          />
          <Legend
            title={spec.legend}
            classes={legendClasses}
            hollow={data.states.length < 27 ? "No matching orders" : undefined}
            hint="Hover a state for details."
          />
        </div>
      </Plate>

      <Plate
        id="plate-2-2"
        number="2.2"
        title={PLATE_TITLES[1]}
        note="One circle per state, sized by order count. Outliers are labeled."
      >
        <EChart
          option={scatterOption}
          height={420}
          ariaLabel="Scatter plot of average freight per order against average days to deliver, one circle per state"
          onItemClick={toggleState}
        />
      </Plate>

      <Plate
        id="plate-2-3"
        number="2.3"
        title={summary.single ? `Top cities in ${stateName(summary.single.state)}` : PLATE_TITLES[2]}
        note="Ranked by revenue. Click any column header to sort."
        gridded={false}
      >
        <SortableTable
          caption="Cities by revenue"
          rows={data.top_cities}
          columns={CITY_COLUMNS}
          rowKey={(r) => `${r.city}-${r.state}`}
          initialSort={{ columnId: "gmv", direction: "descending" }}
        />
      </Plate>
    </Chapter>
  );
}

function GridRef({ code, refs }: { code: string; refs: Readonly<Record<string, string>> }) {
  const square = refs[code];
  if (!square) return null;
  return (
    <span className="gridref" title={`Grid square ${square} on plate 2.1`}>
      {square}
    </span>
  );
}
