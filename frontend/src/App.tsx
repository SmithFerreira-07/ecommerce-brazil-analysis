import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useEffect, useRef, type CSSProperties } from "react";
import { FilterOptionsSchema, SliceControls } from "./atlas/SliceControls";
import { CategoriesView } from "./features/categories/CategoriesView";
import { GeographyView } from "./features/geography/GeographyView";
import { LogisticsView } from "./features/logistics/LogisticsView";
import { OverviewSchema, overviewPath, OverviewView } from "./features/overview/OverviewView";
import { PaymentsView } from "./features/payments/PaymentsView";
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

// main dashboard shell with sticky header, chapter tabs, and global filter bar
function Atlas() {
  const { chapter, setChapter, filters, setFilters } = useAtlasLocation();
  const mastheadRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = mastheadRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty("--masthead-h", `${el.offsetHeight}px`);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const optionsState = useApiQuery("/api/filters/options", FilterOptionsSchema);
  const totalsState = useApiQuery(overviewPath(filters), OverviewSchema);

  const patch = (next: Partial<FilterState>) => setFilters((prev) => ({ ...prev, ...next }));
  const clear = () => setFilters(EMPTY_FILTERS);
  const onSelectState = (state: string) => patch({ state });
  const onSelectCategory = (category: string) => patch({ category });
  const onSelectStatus = (status: string) => patch({ status });

  const goTo = (next: ChapterId) => {
    setChapter(next);
    const sheet = document.getElementById("sheet");
    if (sheet && sheet.getBoundingClientRect().top < 0) {
      window.scrollTo({ top: 0 });
    }
  };

  const options = optionsState.kind === "ok" ? optionsState.data : null;
  const totals = totalsState.kind === "ok" ? totalsState.data.kpis : null;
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
      <header ref={mastheadRef} className="masthead">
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
