import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import { z } from "zod";
import { maxBy, minBy } from "../../atlas/analysis";
import { Chapter, ChapterGate, type Finding } from "../../atlas/Chapter";
import { categoryInSentence, categoryName, cityName } from "../../atlas/names";
import { Plate } from "../../atlas/Plate";
import { stateName } from "../../atlas/states";
import { apiQueryOptions, buildFilterQuery, useApiQuery, type AsyncState, type FilterState } from "../../platform/api";
import {
  axisLabel,
  axisLine,
  axisName,
  callout,
  calloutLine,
  dataIndexFromParams,
  namedFromParams,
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
  formatPct,
  ratio,
} from "../../platform/format";
import { SortableTable, type TableColumn } from "../../platform/SortableTable";
import { chapterById, INK, LABEL_FONT, ROAD, WATER } from "../../platform/theme";

const CategoryRowSchema = z.object({
  category: z.string(),
  gmv: z.number(),
  revenue: z.number(),
  freight: z.number(),
  items_sold: z.number(),
  orders: z.number(),
  avg_price: z.number(),
  avg_review_score: z.number(),
  late_rate_pct: z.number(),
});

const SellerRowSchema = z.object({
  seller_id: z.string(),
  seller_city: z.string(),
  seller_state: z.string(),
  gmv: z.number(),
  items_sold: z.number(),
  orders: z.number(),
  avg_review_score: z.number(),
  late_rate_pct: z.number(),
});

const CategoriesSchema = z.object({
  categories: z.array(CategoryRowSchema),
  top_sellers: z.array(SellerRowSchema),
});

type CategoriesData = z.infer<typeof CategoriesSchema>;
type CategoryRow = z.infer<typeof CategoryRowSchema>;
type SellerRow = z.infer<typeof SellerRowSchema>;

export function categoriesQuery(filters: FilterState) {
  return apiQueryOptions(["categories", filters], `/api/categories${buildFilterQuery(filters)}`, CategoriesSchema);
}

const META = chapterById("categories");
const TITLE = "Top categories and sellers";
const PLATE_TITLES = [
  "Top 15 categories by revenue",
  "Sales volume vs. unit price",
  "Top sellers",
] as const;

const SELLER_COLUMNS: readonly TableColumn<SellerRow>[] = [
  { id: "seller", label: "Seller", type: "text", value: (r) => r.seller_id, render: (r) => `${r.seller_id.slice(0, 8)}…` },
  { id: "city", label: "Based in", type: "text", value: (r) => r.seller_city, render: (r) => `${cityName(r.seller_city)}, ${r.seller_state}` },
  { id: "gmv", label: "Revenue", type: "number", align: "right", value: (r) => r.gmv, render: (r) => formatBrlWhole(r.gmv) },
  { id: "items", label: "Items", type: "number", align: "right", value: (r) => r.items_sold, render: (r) => formatInt(r.items_sold) },
  { id: "late", label: "Late", type: "number", align: "right", value: (r) => r.late_rate_pct, render: (r) => formatPct(r.late_rate_pct) },
  { id: "review", label: "Review", type: "number", align: "right", value: (r) => r.avg_review_score, render: (r) => r.avg_review_score.toFixed(2) },
];

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

function combineStates<A, B>(a: AsyncState<A>, b: AsyncState<B>): AsyncState<{ slice: A; context: B }> {
  if (a.kind === "loading" || b.kind === "loading") return { kind: "loading" };
  if (a.kind === "failed" && b.kind === "failed") {
    return {
      kind: "failed",
      message: a.message,
      retry: () => {
        a.retry();
        b.retry();
      },
    };
  }
  if (a.kind === "failed") return { kind: "failed", message: a.message, retry: a.retry };
  if (b.kind === "failed") return { kind: "failed", message: b.message, retry: b.retry };
  return { kind: "ok", data: { slice: a.data, context: b.data }, refreshing: a.refreshing || b.refreshing };
}

function summarizeCategories(categories: readonly CategoryRow[]) {
  const ranked = [...categories].sort((a, b) => b.gmv - a.gmv);
  const sizable = categories.filter((r) => r.items_sold >= 1000);
  const pricePool = sizable.length >= 2 ? sizable : categories;
  return {
    ranked,
    priciest: maxBy(pricePool, (r) => r.avg_price),
    cheapest: minBy(pricePool, (r) => r.avg_price),
  };
}

type CategorySummary = ReturnType<typeof summarizeCategories>;

function buildBarsOption(ranked: readonly CategoryRow[], selectedCategory: string): EChartsOption {
  const top = ranked.slice(0, 15);
  const chosen = ranked.find((r) => r.category === selectedCategory);
  if (chosen && !top.includes(chosen)) top[top.length - 1] = chosen;
  const rows = [...top].reverse();
  const cited = selectedCategory || ranked[0]?.category;

  return {
    textStyle,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      axisPointer: { type: "shadow", shadowStyle: { color: "rgba(28,35,38,0.06)" } },
      formatter: (raw: unknown) => {
        const row = rows[dataIndexFromParams(raw)];
        if (!row) return "";
        return `<strong>${categoryName(row.category)}</strong><br/>${formatBrl(row.gmv)} revenue<br/>${formatInt(row.orders)} orders · ${formatBrl(row.avg_price)} per item<br/>Review ${row.avg_review_score.toFixed(2)} · ${formatPct(row.late_rate_pct)} late`;
      },
    },
    grid: { left: 196, right: 132, top: 8, bottom: 28 },
    xAxis: {
      type: "value",
      axisLabel: { ...axisLabel, formatter: formatBrlCompact },
      splitLine,
    },
    yAxis: {
      type: "category",
      data: rows.map((r) => r.category),
      axisLine,
      axisTick: { show: false },
      axisLabel: { ...axisLabel, color: INK, fontSize: 13, formatter: categoryName },
      triggerEvent: true,
    },
    series: [
      {
        type: "bar",
        barWidth: "62%",
        data: rows.map((r) => ({
          name: r.category,
          value: r.gmv,
          itemStyle: { color: cited === r.category ? ROAD : INK },
          ...(cited === r.category
            ? {
                label: {
                  ...callout,
                  position: "right" as const,
                  distance: 8,
                  formatter: `4.1  ${formatBrlCompact(r.gmv)}`,
                },
              }
            : {}),
        })),
        label: {
          show: true,
          position: "right",
          fontFamily: LABEL_FONT,
          fontWeight: 700,
          fontSize: 12,
          color: INK,
          formatter: (p: unknown) => {
            const row = rows[dataIndexFromParams(p)];
            return row ? formatBrlCompact(row.gmv) : "";
          },
        },
      },
    ],
  };
}

function buildScatterOption(
  rows: readonly CategoryRow[],
  summary: CategorySummary,
  selectedCategory: string,
): EChartsOption {
  const byCategory = new Map(rows.map((r) => [r.category, r]));
  const maxGmv = Math.max(1, ...rows.map((r) => r.gmv));
  const cited = new Set([summary.priciest?.category, summary.cheapest?.category]);
  const labelled = new Set(selectedCategory ? [selectedCategory] : []);

  return {
    textStyle,
    tooltip: {
      ...tooltip,
      trigger: "item",
      formatter: (raw: unknown) => {
        const row = byCategory.get(namedFromParams(raw));
        if (!row) return "";
        return `<strong>${categoryName(row.category)}</strong><br/>${formatInt(row.items_sold)} items sold<br/>${formatBrl(row.avg_price)} per item<br/>${formatBrlCompact(row.gmv)} revenue`;
      },
    },
    grid: { left: 64, right: 36, top: 28, bottom: 52 },
    xAxis: {
      type: "log",
      name: "Items sold (log scale)",
      nameLocation: "middle",
      nameGap: 34,
      nameTextStyle: axisName,
      axisLine,
      axisLabel: { ...axisLabel, formatter: formatInt },
      splitLine,
    },
    yAxis: {
      type: "log",
      name: "Average price per item (log scale)",
      nameTextStyle: { ...axisName, align: "left" },
      axisLabel: { ...axisLabel, formatter: formatBrlWhole },
      splitLine,
    },
    series: [
      {
        type: "scatter",
        symbolSize: (val: number[]) => 8 + 30 * Math.sqrt((val[2] ?? 0) / maxGmv),
        labelLayout: { hideOverlap: true, moveOverlap: "shiftY" },
        labelLine: calloutLine,
        label: {
          show: false,
          position: "right",
          fontFamily: LABEL_FONT,
          fontWeight: 600,
          fontSize: 12,
          color: INK,
          formatter: (p: unknown) => categoryName(namedFromParams(p)),
        },
        data: rows.map((r) => ({
          name: r.category,
          value: [r.items_sold, r.avg_price, r.gmv],
          ...(cited.has(r.category)
            ? { label: { ...callout, position: "right" as const, distance: 10 } }
            : labelled.has(r.category)
              ? { label: { show: true } }
              : {}),
          itemStyle: {
            color: selectedCategory === r.category ? ROAD : WATER,
            opacity: 0.78,
            borderColor: INK,
            borderWidth: 0.8,
          },
        })),
      },
    ],
  };
}

function buildCategoriesFindings(
  summary: CategorySummary,
  topSellers: readonly SellerRow[],
  selectedCategory: string,
): Finding[] {
  const { ranked, priciest, cheapest } = summary;
  const first = ranked[0];
  const second = ranked[1];
  const chosenIdx = ranked.findIndex((r) => r.category === selectedCategory);
  const chosen = ranked[chosenIdx];
  const topSeller = topSellers[0];

  const sellerStates = new Map<string, number>();
  for (const s of topSellers) sellerStates.set(s.seller_state, (sellerStates.get(s.seller_state) ?? 0) + 1);
  const leadingSellerState = maxBy([...sellerStates.entries()], ([, n]) => n);

  const findings: Finding[] = [];
  if (chosen) {
    findings.push({
      id: "4.1",
      plateId: "plate-4-1",
      text: (
        <>
          <b>{categoryName(chosen.category)}</b> ranks <b>{ordinal(chosenIdx + 1)}</b> by revenue at{" "}
          {formatBrlCompact(chosen.gmv)} (items plus freight), with an average rating of{" "}
          {chosen.avg_review_score.toFixed(2)} stars.
        </>
      ),
    });
  } else if (first) {
    findings.push({
      id: "4.1",
      plateId: "plate-4-1",
      text: second ? (
        <>
          <b>{categoryName(first.category)}</b> leads at {formatBrlCompact(first.gmv)} in revenue, ahead of{" "}
          {categoryInSentence(second.category)} at {formatBrlCompact(second.gmv)}.
        </>
      ) : (
        <>
          <b>{categoryName(first.category)}</b> brought in {formatBrlCompact(first.gmv)} from {formatInt(first.orders)}{" "}
          orders.
        </>
      ),
    });
  }
  if (priciest && cheapest && priciest !== cheapest) {
    findings.push({
      id: "4.2",
      plateId: "plate-4-2",
      text: (
        <>
          Among categories with at least 1,000 items sold, {categoryInSentence(priciest.category)} had the highest
          average price at <b>{formatBrl(priciest.avg_price)}</b> per item,{" "}
          {ratio(priciest.avg_price, cheapest.avg_price)} that of {categoryInSentence(cheapest.category)}.
        </>
      ),
    });
  }
  if (topSeller) {
    findings.push({
      id: "4.3",
      plateId: "plate-4-3",
      text: (
        <>
          The top seller, based in {cityName(topSeller.seller_city)}, brought in{" "}
          <b>{formatBrlCompact(topSeller.gmv)}</b>.
          {leadingSellerState && topSellers.length > 1 ? (
            <>
              {" "}
              <b>{leadingSellerState[1]}</b> of the top {topSellers.length} sellers operate out of{" "}
              {stateName(leadingSellerState[0])}.
            </>
          ) : null}
        </>
      ),
    });
  }
  return findings;
}

interface Props {
  filters: FilterState;
  onSelectCategory: (category: string) => void;
  onClearFilters: () => void;
}

// shows leading product categories, a comparison chart, and top sellers
export function CategoriesView({ filters, onSelectCategory, onClearFilters }: Props) {
  const sliceState = useApiQuery(categoriesQuery(filters));
  const contextState = useApiQuery(categoriesQuery({ ...filters, category: "" }));
  const combined = combineStates(sliceState, contextState);

  return (
    <ChapterGate
      meta={META}
      title={TITLE}
      state={combined}
      loadingLabel="Loading categories..."
      emptyTitles={PLATE_TITLES}
      isEmpty={({ slice }) => slice.categories.length === 0}
      onClearFilters={onClearFilters}
    >
      {({ slice, context }, refreshing) => (
        <CategoriesContent
          slice={slice}
          context={context}
          refreshing={refreshing}
          selectedCategory={filters.category}
          onSelectCategory={onSelectCategory}
        />
      )}
    </ChapterGate>
  );
}

function CategoriesContent({
  slice, context, refreshing, selectedCategory, onSelectCategory,
}: {
  slice: CategoriesData;
  context: CategoriesData;
  refreshing: boolean;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}) {
  const summary = useMemo(() => summarizeCategories(context.categories), [context.categories]);
  const barsOption = useMemo(
    () => buildBarsOption(summary.ranked, selectedCategory),
    [summary.ranked, selectedCategory],
  );
  const scatterOption = useMemo(
    () => buildScatterOption(context.categories, summary, selectedCategory),
    [context.categories, summary, selectedCategory],
  );

  const findings = buildCategoriesFindings(summary, slice.top_sellers, selectedCategory);
  const toggleCategory = ({ name }: { name: string }) => onSelectCategory(selectedCategory === name ? "" : name);

  return (
    <Chapter meta={META} title={TITLE} findings={findings} refreshing={refreshing}>
      <Plate
        id="plate-4-1"
        number="4.1"
        title={selectedCategory ? "Selected category ranking" : PLATE_TITLES[0]}
        note="Includes freight. Click a category to filter."
      >
        <EChart
          option={barsOption}
          height={480}
          ariaLabel="Horizontal bar chart of the fifteen largest product categories by revenue"
          onItemClick={toggleCategory}
        />
      </Plate>
      <Plate
        id="plate-4-2"
        number="4.2"
        title={PLATE_TITLES[1]}
        note="One circle per category, sized by revenue (log scales). Hover for details."
      >
        <EChart
          option={scatterOption}
          height={440}
          ariaLabel="Scatter plot of items sold against average price per item, one circle per category"
          onItemClick={toggleCategory}
        />
      </Plate>
      <Plate
        id="plate-4-3"
        number="4.3"
        title={`Top ${slice.top_sellers.length} sellers`}
        note="Seller IDs are anonymized in the dataset and truncated to 8 characters."
      >
        <SortableTable
          caption="Sellers by revenue"
          rows={slice.top_sellers}
          columns={SELLER_COLUMNS}
          rowKey={(r) => r.seller_id}
          initialSort={{ columnId: "gmv", direction: "descending" }}
        />
      </Plate>
    </Chapter>
  );
}
