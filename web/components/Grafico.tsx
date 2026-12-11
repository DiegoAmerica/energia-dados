"use client";
import type { EChartsOption } from "echarts";
import * as echarts from "echarts/core";
import { BarChart, HeatmapChart, LineChart, MapChart } from "echarts/charts";
import {
  DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent,
  TooltipComponent, VisualMapComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

// só os módulos usados: o bundle cai bem em relação ao "echarts" completo
echarts.use([
  BarChart, HeatmapChart, LineChart, MapChart, DataZoomComponent, GridComponent,
  LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent, CanvasRenderer,
]);
import { useEffect, useRef } from "react";

/** Wrapper mínimo do ECharts: recebe a `option` pronta e cuida de resize/limpeza. */
export default function Grafico({
  option, altura = 300, classe, aoClicar, mapa,
}: {
  option: EChartsOption;
  altura?: number;
  /** classes Tailwind de altura (ex.: "h-[420px] md:h-[600px]"); substitui `altura` */
  classe?: string;
  aoClicar?: (nome: string) => void;
  mapa?: { nome: string; url: string };
}) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.EChartsType | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      if (mapa && !echarts.getMap(mapa.nome)) {
        const geo = await fetch(mapa.url).then((r) => r.json());
        echarts.registerMap(mapa.nome, geo as Parameters<typeof echarts.registerMap>[1]);
      }
      if (!vivo || !ref.current) return;
      chart.current ??= echarts.init(ref.current, undefined, { renderer: "canvas" });
      chart.current.setOption(option, true);
      chart.current.off("click");
      if (aoClicar) chart.current.on("click", (p) => { if (p.name) aoClicar(String(p.name)); });
    })();
    return () => { vivo = false; };
  }, [option, aoClicar, mapa]);

  useEffect(() => {
    const ro = new ResizeObserver(() => chart.current?.resize());
    if (ref.current) ro.observe(ref.current);
    return () => { ro.disconnect(); chart.current?.dispose(); chart.current = null; };
  }, []);

  return <div ref={ref} style={classe ? undefined : { height: altura }} className={`w-full ${classe ?? ""}`} />;
}
