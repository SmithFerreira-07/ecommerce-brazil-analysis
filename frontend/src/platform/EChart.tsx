import type { EChartsOption } from "echarts";
import { BarChart, LineChart, MapChart, ScatterChart } from "echarts/charts";
import { GeoComponent, GridComponent, MarkAreaComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { LabelLayout } from "echarts/features";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

echarts.use([
  BarChart,
  LineChart,
  MapChart,
  ScatterChart,
  GeoComponent,
  GridComponent,
  MarkAreaComponent,
  TooltipComponent,
  LabelLayout,
  SVGRenderer,
]);

export { echarts };

interface ChartClickPayload {
  name: string;
  seriesName: string;
}

interface EChartProps {
  option: EChartsOption;
  height: number | string;
  ariaLabel: string;
  onItemClick?: (payload: ChartClickPayload) => void;
  onRendered?: (chart: echarts.ECharts) => void;
}

// mounts an svg echarts instance with auto-resize and click forwarding
export function EChart({ option, height, ariaLabel, onItemClick, onRendered }: EChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const clickHandlerRef = useRef(onItemClick);
  clickHandlerRef.current = onItemClick;
  const renderedRef = useRef(onRendered);
  renderedRef.current = onRendered;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: "svg" });
    instanceRef.current = chart;

    const handleClick = (params: { name?: unknown; seriesName?: unknown }) => {
      if (!clickHandlerRef.current) return;
      if (typeof params.name === "string" && params.name.length > 0) {
        clickHandlerRef.current({
          name: params.name,
          seriesName: typeof params.seriesName === "string" ? params.seriesName : "",
        });
      }
    };
    chart.on("click", handleClick);
    const handleFinished = () => renderedRef.current?.(chart);
    chart.on("finished", handleFinished);

    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.off("click", handleClick);
      chart.off("finished", handleFinished);
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.setOption(option, { notMerge: true, lazyUpdate: true });
  }, [option]);

  return (
    <div
      ref={containerRef}
      className="chart"
      role="img"
      aria-label={ariaLabel}
      data-clickable={onItemClick ? "" : undefined}
      style={{ height: typeof height === "number" ? `${height}px` : height }}
    />
  );
}
