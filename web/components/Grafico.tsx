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
import { useEffect, useRef, useState } from "react";

/** Wrapper mínimo do ECharts: recebe a `option` pronta e cuida de resize/limpeza. */
/** Troca strings "var(--x)" pelo valor atual da variável CSS (tema claro/escuro). */
function resolverCores<T>(valor: T, el: Element): T {
  const estilo = getComputedStyle(el);
  const visitar = (v: unknown): unknown => {
    if (typeof v === "string" && v.startsWith("var(")) {
      return estilo.getPropertyValue(v.slice(4, -1).trim()).trim() || v;
    }
    if (Array.isArray(v)) return v.map(visitar);
    if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, visitar(x)]));
    }
    return v;                                  // funções (formatters) passam intactas
  };
  return visitar(valor) as T;
}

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
  const [tema, setTema] = useState(0);

  // redesenha quando o usuário troca o tema
  useEffect(() => {
    const ao = () => setTema((t) => t + 1);
    window.addEventListener("tema", ao);
    return () => window.removeEventListener("tema", ao);
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      if (mapa && !echarts.getMap(mapa.nome)) {
        const geo = await fetch(mapa.url).then((r) => r.json());
        echarts.registerMap(mapa.nome, geo as Parameters<typeof echarts.registerMap>[1]);
      }
      if (!vivo || !ref.current) return;
      chart.current ??= echarts.init(ref.current, undefined, { renderer: "canvas" });
      chart.current.setOption(resolverCores(option, ref.current), true);
      chart.current.off("click");
      if (aoClicar) chart.current.on("click", (p) => { if (p.name) aoClicar(String(p.name)); });
    })();
    return () => { vivo = false; };
  }, [option, aoClicar, mapa, tema]);

  useEffect(() => {
    const ro = new ResizeObserver(() => chart.current?.resize());
    if (ref.current) ro.observe(ref.current);
    return () => { ro.disconnect(); chart.current?.dispose(); chart.current = null; };
  }, []);

  return <div ref={ref} style={classe ? undefined : { height: altura }} className={`w-full ${classe ?? ""}`} />;
}
