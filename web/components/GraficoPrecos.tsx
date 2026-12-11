"use client";
import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import Grafico from "./Grafico";
import { dataBR, num } from "@/lib/format";

const CORES = ["#2563eb", "#f59e0b", "#059669", "#db2777", "#7c3aed", "#0891b2", "#65a30d", "#dc2626"];

export default function GraficoPrecos({ dados, pldRef }: {
  dados: { data_cotacao: string; fornecedor: string; preco: number }[];
  pldRef?: { valor: number; rotulo: string };
}) {
  const option = useMemo<EChartsOption>(() => {
    const fornecedores = [...new Set(dados.map((d) => d.fornecedor))].sort();
    return {
      grid: { left: 44, right: 12, top: 36, bottom: 28 },
      legend: { top: 0, icon: "circle", itemWidth: 8, type: "scroll", textStyle: { fontSize: 12, color: "var(--g-legenda)" } },
      tooltip: { trigger: "axis", confine: true, backgroundColor: "var(--g-tooltip)", borderColor: "var(--g-tooltip-borda)", textStyle: { color: "var(--g-tooltip-texto)" }, valueFormatter: (v) => `R$ ${num(Number(v))}` },
      xAxis: { type: "time", splitNumber: 4, axisLabel: { hideOverlap: true, fontSize: 11, color: "var(--g-eixo)", formatter: (v: number) => dataBR(new Date(v)).slice(0, 5) } },
      yAxis: { type: "value", scale: true, axisLabel: { fontSize: 11, color: "var(--g-eixo)" }, splitLine: { lineStyle: { color: "var(--g-grade)" } } },
      series: fornecedores.map((f, i) => ({
        name: f, type: "line", symbolSize: 6, color: CORES[i % CORES.length], lineStyle: { width: 2 },
        data: dados.filter((d) => d.fornecedor === f).map((d) => [d.data_cotacao, d.preco]),
        ...(i === 0 && pldRef ? {
          markLine: {
            silent: true, symbol: "none", lineStyle: { color: "var(--g-eixo)", type: "dashed" },
            label: { formatter: pldRef.rotulo, position: "insideEndTop", color: "var(--g-eixo)", fontSize: 10 },
            data: [{ yAxis: pldRef.valor }],
          },
        } : {}),
      })),
    };
  }, [dados, pldRef]);
  return <Grafico option={option} altura={280} />;
}
