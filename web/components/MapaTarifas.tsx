"use client";
import type { EChartsOption } from "echarts";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import Grafico from "./Grafico";
import { num } from "@/lib/format";

type Dado = { uf: string; valor: number; minimo: number; maximo: number; n: number };
const MAPA = { nome: "BR", url: "/br_estados.json" };
// estados pequenos demais para rótulo no celular: o valor aparece no toque e no ranking
const PEQUENOS = new Set(["SE", "AL", "PE", "PB", "RN", "DF", "ES", "RJ"]);

export default function MapaTarifas({ dados, unidade, ufSelecionada }: {
  dados: Dado[]; unidade: string; ufSelecionada?: string;
}) {
  const router = useRouter();
  const rota = usePathname();
  const params = useSearchParams();

  const aoClicar = useCallback((uf: string) => {
    const p = new URLSearchParams(params.toString());
    if (p.get("uf") === uf) p.delete("uf"); else p.set("uf", uf);
    router.replace(`${rota}?${p.toString()}#distribuidoras`, { scroll: false });
  }, [params, rota, router]);

  const option = useMemo<EChartsOption>(() => {
    const valores = dados.map((d) => d.valor);
    const porUf = Object.fromEntries(dados.map((d) => [d.uf, d]));
    return {
      tooltip: {
        trigger: "item",
        confine: true,
        formatter: (p) => {
          const d = porUf[(p as { name: string }).name];
          if (!d) return `${(p as { name: string }).name}: sem dado`;
          return `<b>${d.uf}</b> · ${num(d.valor)} ${unidade}<br/>` +
            `<span style="color:#6b7280">mín ${num(d.minimo)} · máx ${num(d.maximo)} · ${d.n} distrib.</span>`;
        },
      },
      visualMap: {
        min: Math.min(...valores),
        max: Math.max(...valores),
        calculable: false,
        orient: "horizontal",
        left: "center",
        bottom: 0,
        itemWidth: 10,
        itemHeight: 160,
        text: [num(Math.max(...valores), 0), num(Math.min(...valores), 0)],
        textStyle: { color: "#6b7280", fontSize: 11 },
        inRange: { color: ["#fff7bc", "#fec44f", "#fe9929", "#ec7014", "#cc4c02", "#8c2d04"] },
      },
      series: [{
        type: "map",
        map: MAPA.nome,
        roam: false,
        layoutCenter: ["50%", "46%"],
        layoutSize: "95%",
        selectedMode: false,
        label: {
          show: true,
          fontSize: 9,
          color: "#1f2937",
          formatter: (p) => {
            const d = porUf[(p as { name: string }).name];
            if (!d) return "";
            return PEQUENOS.has(d.uf) ? "" : `${d.uf}\n${num(d.valor, 0)}`;
          },
        },
        itemStyle: { borderColor: "#fff", borderWidth: 0.8, areaColor: "#e5e7eb" },
        emphasis: { label: { show: true }, itemStyle: { areaColor: "#111827" } },
        data: dados.map((d) => ({
          name: d.uf,
          value: d.valor,
          itemStyle: d.uf === ufSelecionada ? { borderColor: "#111827", borderWidth: 2.5 } : undefined,
        })),
      }],
    };
  }, [dados, unidade, ufSelecionada]);

  return <Grafico option={option} classe="h-[420px] md:h-[600px]" mapa={MAPA} aoClicar={aoClicar} />;
}
