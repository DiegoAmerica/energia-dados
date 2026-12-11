"use client";
import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import Grafico from "./Grafico";
import { mesBR, num } from "@/lib/format";

const pct = (v: number | null | undefined, d = 2) => (v == null ? "—" : `${num(v * 100, d)}%`);
const TOOLTIP = {
  confine: true, backgroundColor: "var(--g-tooltip)", borderColor: "var(--g-tooltip-borda)",
  textStyle: { color: "var(--g-tooltip-texto)" },
} as const;
const EIXO = { color: "var(--g-eixo)", fontSize: 10 } as const;
// estados pequenos demais para rótulo: o valor aparece no toque e no ranking
const PEQUENOS = new Set(["SE", "AL", "PE", "PB", "RN", "DF", "ES", "RJ"]);
const AZUIS = ["#0d2a52", "#174a8c", "#2a6fc9", "#3987e5", "#22d3ee", "#a5f3fc"];

/** Mapa de calor distribuidora × mês (todas as distribuidoras). */
export function CalorPisCofins({ meses, distribuidoras, valores }: {
  meses: string[]; distribuidoras: string[]; valores: [number, number, number][];
}) {
  const option = useMemo<EChartsOption>(() => {
    const vs = valores.map((v) => v[2]);
    return {
      grid: { left: 118, right: 8, top: 8, bottom: 64 },
      tooltip: { ...TOOLTIP, formatter: (p) => {
        const [x, y, v] = (p as unknown as { value: [number, number, number] }).value;
        return `<b>${distribuidoras[y]}</b><br/>${mesBR(meses[x])}: <b>${pct(v)}</b>`;
      } },
      xAxis: { type: "category", data: meses.map((m) => mesBR(m)), axisLabel: { ...EIXO, rotate: 45 },
               axisLine: { lineStyle: { color: "var(--g-linha)" } }, splitArea: { show: false } },
      yAxis: { type: "category", data: distribuidoras, inverse: true, axisLabel: { ...EIXO, fontSize: 10, width: 110, overflow: "truncate" },
               axisLine: { show: false }, axisTick: { show: false } },
      visualMap: { min: Math.min(...vs), max: Math.max(...vs), orient: "horizontal", left: "center", bottom: 0,
                   itemHeight: 140, itemWidth: 10, calculable: false, inRange: { color: AZUIS },
                   text: [pct(Math.max(...vs), 1), pct(Math.min(...vs), 1)], textStyle: EIXO },
      series: [{ type: "heatmap", data: valores, itemStyle: { borderColor: "var(--g-mapa-borda)", borderWidth: 1 },
                 emphasis: { itemStyle: { borderColor: "#fff", borderWidth: 2 } } }],
    };
  }, [meses, distribuidoras, valores]);
  return <Grafico option={option} altura={Math.max(260, distribuidoras.length * 22 + 80)} />;
}

/** Linha mensal de uma distribuidora, com a média das demais para comparar. */
export function LinhaPisCofins({ meses, serie, media, nome }: {
  meses: string[]; serie: (number | null)[]; media: (number | null)[]; nome: string;
}) {
  const option = useMemo<EChartsOption>(() => ({
    grid: { left: 44, right: 12, top: 34, bottom: 28 },
    legend: { top: 0, textStyle: { color: "var(--g-legenda)", fontSize: 11 }, itemHeight: 8 },
    tooltip: { ...TOOLTIP, trigger: "axis", valueFormatter: (v) => pct(v as number) },
    xAxis: { type: "category", data: meses.map((m) => mesBR(m)), axisLabel: { ...EIXO, hideOverlap: true },
             axisLine: { lineStyle: { color: "var(--g-linha)" } } },
    yAxis: { type: "value", axisLabel: { ...EIXO, formatter: (v: number) => `${num(v * 100, 1)}%` },
             splitLine: { lineStyle: { color: "var(--g-grade)" } } },
    series: [
      { name: nome, type: "line", data: serie, smooth: 0.25, symbolSize: 6, connectNulls: false,
        lineStyle: { width: 2.4, color: "#3987e5" }, itemStyle: { color: "#3987e5" },
        areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [{ offset: 0, color: "rgba(57,135,229,.25)" }, { offset: 1, color: "rgba(57,135,229,0)" }] } } },
      { name: "Média das distribuidoras", type: "line", data: media, smooth: 0.25, symbol: "none",
        lineStyle: { width: 1.6, type: "dashed", color: "#94a3b8" }, itemStyle: { color: "#94a3b8" } },
    ],
  }), [meses, serie, media, nome]);
  return <Grafico option={option} altura={260} />;
}

/** Barras horizontais ordenadas (ranking). */
export function Ranking({ itens, destaque }: { itens: { nome: string; valor: number }[]; destaque?: string }) {
  const option = useMemo<EChartsOption>(() => {
    const ord = [...itens].sort((a, b) => a.valor - b.valor);
    return {
      grid: { left: 110, right: 52, top: 4, bottom: 4 },
      tooltip: { ...TOOLTIP, trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v) => pct(v as number) },
      xAxis: { type: "value", show: false },
      yAxis: { type: "category", data: ord.map((i) => i.nome),
               axisLabel: { ...EIXO, fontSize: 11, width: 100, overflow: "truncate" },
               axisLine: { show: false }, axisTick: { show: false } },
      series: [{ type: "bar", barMaxWidth: 16, data: ord.map((i) => ({ value: i.valor,
        itemStyle: { borderRadius: [0, 6, 6, 0], color: i.nome === destaque ? "#22d3ee" : "#3987e5" } })),
        label: { show: true, position: "right", color: "var(--g-legenda)", fontSize: 10,
                 formatter: (p) => pct(p.value as number) } }],
    };
  }, [itens, destaque]);
  return <Grafico option={option} altura={Math.max(160, itens.length * 24 + 12)} />;
}

/** Mapa do Brasil com a alíquota de ICMS por UF. */
export function MapaIcms({ dados }: { dados: { uf: string; valor: number }[] }) {
  const option = useMemo<EChartsOption>(() => {
    const vs = dados.map((d) => d.valor);
    return {
      tooltip: { ...TOOLTIP, trigger: "item", formatter: (p) => {
        const d = dados.find((x) => x.uf === (p as { name: string }).name);
        return d ? `<b>${d.uf}</b> · ${pct(d.valor)}` : `${(p as { name: string }).name}: sem dado`;
      } },
      visualMap: { min: Math.min(...vs), max: Math.max(...vs), orient: "horizontal", left: "center", bottom: 0,
                   itemHeight: 160, itemWidth: 10, calculable: false, inRange: { color: AZUIS },
                   text: [pct(Math.max(...vs), 1), pct(Math.min(...vs), 1)], textStyle: { color: "var(--g-eixo)", fontSize: 11 } },
      series: [{
        type: "map", map: "BR", roam: false, layoutCenter: ["50%", "46%"], layoutSize: "95%",
        label: { show: true, fontSize: 9, color: "var(--g-mapa-rotulo)",
                 formatter: (p) => { const d = dados.find((x) => x.uf === p.name);
                   if (PEQUENOS.has(p.name)) return "";
                   return d ? `${p.name}\n${num(d.valor * 100, 1)}` : p.name; } },
        itemStyle: { borderColor: "var(--g-mapa-borda)", borderWidth: 0.8, areaColor: "var(--g-mapa-vazio)" },
        emphasis: { label: { color: "#fff" }, itemStyle: { areaColor: "#22d3ee" } },
        select: { disabled: true },
        data: dados.map((d) => ({ name: d.uf, value: d.valor })),
      }],
    };
  }, [dados]);
  return <Grafico option={option} classe="h-[380px] md:h-[480px]" mapa={{ nome: "BR", url: "/br_estados.json" }} />;
}
