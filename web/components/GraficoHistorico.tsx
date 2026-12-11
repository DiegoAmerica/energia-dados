"use client";
import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import Grafico from "./Grafico";
import { dataBR, num } from "@/lib/format";

/** Degraus do componente ao longo das vigências (cada degrau = um reajuste). */
export default function GraficoHistorico({ dados, unidade }: {
  dados: { data_inicio: string; data_fim: string; valor: number | null }[]; unidade: string;
}) {
  const option = useMemo<EChartsOption>(() => {
    const pontos = dados.filter((d) => d.valor != null)
      .flatMap((d) => [[d.data_inicio, d.valor], [d.data_fim, d.valor]]);
    return {
      grid: { left: 46, right: 12, top: 12, bottom: 28 },
      tooltip: {
        trigger: "axis", confine: true, backgroundColor: "var(--g-tooltip)", borderColor: "var(--g-tooltip-borda)",
        textStyle: { color: "var(--g-tooltip-texto)" },
        formatter: (p) => {
          const x = (Array.isArray(p) ? p[0] : p) as unknown as { value: [string, number] };
          return `${dataBR(new Date(x.value[0]).toISOString())}<br/><b>${num(x.value[1])}</b> ${unidade}`;
        },
      },
      xAxis: { type: "time", axisLabel: { color: "var(--g-eixo)", fontSize: 10, hideOverlap: true },
               axisLine: { lineStyle: { color: "var(--g-linha)" } } },
      yAxis: { type: "value", scale: true, axisLabel: { color: "var(--g-eixo)", fontSize: 10 },
               splitLine: { lineStyle: { color: "var(--g-grade)" } } },
      series: [{
        type: "line", data: pontos, symbol: "none", lineStyle: { width: 2.2, color: "#3987e5" },
        areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [{ offset: 0, color: "rgba(57,135,229,.28)" }, { offset: 1, color: "rgba(57,135,229,0)" }] } },
      }],
    };
  }, [dados, unidade]);
  return <Grafico option={option} altura={220} />;
}
