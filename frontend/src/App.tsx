import { useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { type CSSProperties } from "react";
import { filterOptionsQuery, SliceControls } from "./atlas/SliceControls";
import { categoriesQuery, CategoriesView } from "./features/categories/CategoriesView";
import { geographyQuery, GeographyView } from "./features/geography/GeographyView";
import { logisticsQuery, LogisticsView } from "./features/logistics/LogisticsView";
import { overviewQuery, OverviewView } from "./features/overview/OverviewView";
import { paymentsQuery, PaymentsView } from "./features/payments/PaymentsView";
import { ApiCacheProvider, EMPTY_FILTERS, useApiQuery, type FilterState } from "./platform/api";
import { formatBrlCompact, formatInt, formatMonth } from "./platform/format";
import { chapterById, CHAPTERS, isChapterId, type ChapterId } from "./platform/theme";
import { useAtlasLocation } from "./platform/url-state";

export function App() {
  return (
    <ApiCacheProvider>
      <Atlas />
    </ApiCacheProvider>
  );
}

function observeMastheadHeight(el: HTMLElement | null) {
  if (!el) return;
  const observer = new ResizeObserver(() => {
    document.documentElement.style.setProperty("--masthead-h", `${el.offsetHeight}px`);
  });
  observer.observe(el);
  return () => observer.disconnect();
}

// sets up the dashboard header, section tabs, and shared filters
function Atlas() {
  const queryClient = useQueryClient();
  const { chapter, setChapter, filters, setFilters } = useAtlasLocation();
  const optionsState = useApiQuery(filterOptionsQuery());
  const totalsState = useApiQuery(overviewQuery(filters), (data) => data.kpis);

  const patch = (next: Partial<FilterState>) => setFilters((prev) => ({ ...prev, ...next }));
  const clear = () => setFilters(EMPTY_FILTERS);
  const onSelectState = (state: string) => patch({ state });
  const onSelectCategory = (category: string) => patch({ category });
  const onSelectStatus = (status: string) => patch({ status });

  const prefetchChapter = (id: ChapterId) => {
    const swallow = () => {};
    switch (id) {
      case "overview":
        void queryClient.query(overviewQuery(filters)).catch(swallow);
        break;
      case "geography":
        void queryClient.query(geographyQuery(filters)).catch(swallow);
        break;
      case "delivery":
        void queryClient.query(logisticsQuery(filters)).catch(swallow);
        break;
      case "categories":
        void queryClient.query(categoriesQuery(filters)).catch(swallow);
        if (filters.category) {
          void queryClient.query(categoriesQuery({ ...filters, category: "" })).catch(swallow);
        }
        break;
      case "payments":
        void queryClient.query(paymentsQuery(filters)).catch(swallow);
        break;
    }
  };

  const goTo = (next: ChapterId) => {
    setChapter(next);
    const sheet = document.getElementById("sheet");
    if (sheet && sheet.getBoundingClientRect().top < 0) {
      window.scrollTo({ top: 0 });
    }
  };

  const options = optionsState.kind === "ok" ? optionsState.data : null;
  const totals = totalsState.kind === "ok" ? totalsState.data : null;
  const activeMeta = chapterById(chapter);

  return (
    <Tabs
      className="atlas"
      value={chapter}
      onValueChange={(next) => {
        if (isChapterId(next)) goTo(next);
      }}
      style={{ "--tint": activeMeta.tint } as CSSProperties}
    >
      <header ref={observeMastheadHeight} className="masthead">
        <div className="running-head">
          <p className="running-title">
            <b>Brazil e-commerce</b>
            <span className="running-sep" aria-hidden="true">
              ·
            </span>
            Olist public dataset
            {options?.min_date && options.max_date ? (
              <>
                <span className="running-sep" aria-hidden="true">
                  ·
                </span>
                {formatMonth(options.min_date)} to {formatMonth(options.max_date)}
              </>
            ) : null}
          </p>
          <p className="running-totals" aria-live="polite">
            {totals ? (
              <>
                {formatInt(totals.total_orders)} orders
                <span className="running-sep" aria-hidden="true">
                  ·
                </span>
                {formatBrlCompact(totals.total_gmv)}
                {filters.state ? null : (
                  <>
                    <span className="running-sep" aria-hidden="true">
                      ·
                    </span>
                    27 states
                  </>
                )}
              </>
            ) : (
              "Loading..."
            )}
          </p>
        </div>
        <div className="tabstrip">
          <TabsList className="tabs" aria-label="Chapters">
            {CHAPTERS.map((c) => (
              <TabsTab
                key={c.id}
                value={c.id}
                className="tab"
                style={{ "--tab-tint": c.tint } as CSSProperties}
                onMouseEnter={() => prefetchChapter(c.id)}
                onFocus={() => prefetchChapter(c.id)}
              >
                <span className="tab-no" aria-hidden="true">
                  {c.number}
                </span>
                {c.label}
              </TabsTab>
            ))}
          </TabsList>
        </div>
        <div className="slicebar">
          {options ? <SliceControls options={options} filters={filters} onChange={setFilters} /> : null}
        </div>
      </header>

      <main id="sheet" className="sheet">
        <TabsPanel value="overview" className="panel">
          <OverviewView filters={filters} onClearFilters={clear} onSelectStatus={onSelectStatus} />
        </TabsPanel>
        <TabsPanel value="geography" className="panel">
          <GeographyView filters={filters} onSelectState={onSelectState} onClearFilters={clear} />
        </TabsPanel>
        <TabsPanel value="delivery" className="panel">
          <LogisticsView filters={filters} onClearFilters={clear} />
        </TabsPanel>
        <TabsPanel value="categories" className="panel">
          <CategoriesView filters={filters} onSelectCategory={onSelectCategory} onClearFilters={clear} />
        </TabsPanel>
        <TabsPanel value="payments" className="panel">
          <PaymentsView filters={filters} onClearFilters={clear} />
        </TabsPanel>
      </main>

      <nav className="thumb-index" aria-hidden="true">
        {CHAPTERS.map((c) => (
          <button
            key={c.id}
            type="button"
            tabIndex={-1}
            className="thumb"
            data-active={c.id === chapter ? "" : undefined}
            style={{ "--tab-tint": c.tint } as CSSProperties}
            onMouseEnter={() => prefetchChapter(c.id)}
            onClick={() => goTo(c.id)}
          >
            {c.number}
          </button>
        ))}
      </nav>

      <footer className="colophon">
        <p>
          Source: Olist,{" "}
          <a href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce" target="_blank" rel="noreferrer">
            Brazilian E-Commerce Public Dataset
          </a>{" "}
          on Kaggle (CC BY-NC-SA 4.0).
        </p>
      </footer>
    </Tabs>
  );
}
