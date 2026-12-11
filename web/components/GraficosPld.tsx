"use client";
import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import Grafico from "./Grafico";
import { COR_SUB, mesBR, num } from "@/lib/format";

type Mes = { submercado: string; mes_referencia: string; pld_medio: number };

export function PldMensal({ dados, subs }: { dados: Mes[]; subs: string[] }) {
  const option = useMemo<EChartsOption>(() => {
    const meses = [...new Set(dados.map((d) => d.mes_referencia))].sort();
    return {
      grid: { left: 44, right: 12, top: 36, bottom: 56 },
      legend: { top: 0, icon: "circle", itemWidth: 8, textStyle: { fontSize: 12, color: "#b8c0d0" } },
      tooltip: { trigger: "axis", confine: true, backgroundColor: "#0e1420", borderColor: "rgba(255,255,255,.1)", textStyle: { color: "#eef2f8" }, valueFormatter: (v) => `R$ ${num(Number(v))}` },
      xAxis: { type: "category", data: meses.map(mesBR), axisLabel: { fontSize: 11, color: "#8a93a6" }, axisLine: { lineStyle: { color: "rgba(255,255,255,.15)" } } },
      yAxis: { type: "value", axisLabel: { fontSize: 11, color: "#8a93a6" }, splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } } },
      dataZoom: [{ type: "inside", startValue: Math.max(0, meses.length - 24) },
                 { type: "slider", height: 18, bottom: 8, startValue: Math.max(0, meses.length - 24),
                   borderColor: "rgba(255,255,255,.1)", fillerColor: "rgba(57,135,229,.2)", textStyle: { color: "#8a93a6" },
                   dataBackground: { lineStyle: { color: "#3987e5" }, areaStyle: { color: "rgba(57,135,229,.15)" } } }],
      series: subs.map((s) => {
        const porMes = Object.fromEntries(dados.filter((d) => d.submercado === s).map((d) => [d.mes_referencia, d.pld_medio]));
        return {
          name: s, type: "line", smooth: true, symbol: "none",
          lineStyle: { width: 2.2 }, color: COR_SUB[s],
          data: meses.map((m) => porMes[m] ?? null),
        };
      }),
    };
  }, [dados, subs]);
  return <Grafico option={option} altura={300} />;
}

type Hora = { dia: number; hora: number; pld: number };

export function PldHeatmap({ dados }: { dados: Hora[] }) {
  const option = useMemo<EChartsOption>(() => {
    const dias = [...new Set(dados.map((d) => d.dia))].sort((a, b) => a - b);
    const vals = dados.map((d) => d.pld);
    return {
      grid: { left: 34, right: 8, top: 8, bottom: 58 },
      tooltip: {
        confine: true, backgroundColor: "#0e1420", borderColor: "rgba(255,255,255,.1)", textStyle: { color: "#eef2f8" },
        formatter: (p) => {
          const [d, h, v] = (p as { value: number[] }).value;
          return `Dia ${dias[d]} · ${String(h).padStart(2, "0")}h<br/><b>R$ ${num(v)}</b>`;
        },
      },
      xAxis: { type: "category", data: dias, axisLabel: { fontSize: 10, color: "#8a93a6" }, splitArea: { show: false } },
      yAxis: { type: "category", data: [...Array(24).keys()], inverse: true, axisLabel: { fontSize: 10, color: "#8a93a6", interval: 2 } },
      visualMap: {
        min: Math.min(...vals), max: Math.max(...vals), orient: "horizontal", left: "center", bottom: 0,
        itemWidth: 10, itemHeight: 160, calculable: false,
        text: [num(Math.max(...vals), 0), num(Math.min(...vals), 0)], textStyle: { fontSize: 11, color: "#8a93a6" },
        inRange: { color: ["#0b2347", "#1c5cab", "#3987e5", "#22d3ee", "#a5f3fc", "#f5b544"] },
      },
      series: [{
        type: "heatmap",
        data: dados.map((d) => [dias.indexOf(d.dia), d.hora, d.pld]),
        itemStyle: { borderColor: "#05070d", borderWidth: 0.5 },
        progressive: 0,
      }],
    };
  }, [dados]);
  return <Grafico option={option} altura={420} />;
}

export function PerfilHorario({ dados }: { dados: Hora[] }) {
  const option = useMemo<EChartsOption>(() => {
    const media = [...Array(24).keys()].map((h) => {
      const xs = dados.filter((d) => d.hora === h).map((d) => d.pld);
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
    });
    return {
      grid: { left: 44, right: 8, top: 10, bottom: 28 },
      tooltip: { trigger: "axis", confine: true, backgroundColor: "#0e1420", borderColor: "rgba(255,255,255,.1)", textStyle: { color: "#eef2f8" }, valueFormatter: (v) => `R$ ${num(Number(v))}` },
      xAxis: { type: "category", data: [...Array(24).keys()].map((h) => `${h}h`), axisLabel: { fontSize: 10, color: "#8a93a6" } },
      yAxis: { type: "value", axisLabel: { fontSize: 11, color: "#8a93a6" }, splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } } },
      series: [{ type: "bar", data: media, itemStyle: { borderRadius: [3, 3, 0, 0], color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "#22d3ee" }, { offset: 1, color: "#3987e5" }] } }, name: "PLD médio" }],
    };
  }, [dados]);
  return <Grafico option={option} altura={220} />;
}
