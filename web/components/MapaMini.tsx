import { readFile } from "node:fs/promises";
import path from "node:path";

type Geo = { features: { properties: { name: string }; geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] };

let cache: { uf: string; d: string }[] | null = null;

/** Converte o geojson dos estados em paths SVG (projeção simples, suficiente para ilustração). */
async function caminhos() {
  if (cache) return cache;
  const geo: Geo = JSON.parse(await readFile(path.join(process.cwd(), "public", "br_estados.json"), "utf8"));
  const k = 10, cos = Math.cos((-14 * Math.PI) / 180);
  const px = (lon: number) => ((lon + 74.5) * k * cos).toFixed(1);
  const py = (lat: number) => ((5.8 - lat) * k).toFixed(1);
  cache = geo.features.map((f) => {
    const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
    const d = polys.map((p) => p.map((anel) =>
      "M" + anel.map(([lon, lat]) => `${px(lon)},${py(lat)}`).join("L") + "Z").join("")).join("");
    return { uf: f.properties.name, d };
  });
  return cache;
}

const ESCALA = ["#0d2a52", "#174a8c", "#2a6fc9", "#3987e5", "#22d3ee", "#a5f3fc"];

export default async function MapaMini({ valores }: { valores: Record<string, number> }) {
  const estados = await caminhos();
  const vs = Object.values(valores);
  const min = Math.min(...vs), max = Math.max(...vs);
  const cor = (uf: string) => {
    const v = valores[uf];
    if (v == null || !vs.length) return "rgba(255,255,255,0.07)";
    const t = max === min ? 0.5 : (v - min) / (max - min);
    return ESCALA[Math.min(ESCALA.length - 1, Math.floor(t * ESCALA.length))];
  };
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden>
      {estados.map((e) => (
        <path key={e.uf} d={e.d} fill={cor(e.uf)} stroke="#05070d" strokeWidth={0.8} />
      ))}
    </svg>
  );
}
