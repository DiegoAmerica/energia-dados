export const COMPONENTES = {
  tusd_encargos_fp: { rotulo: "TUSD Fora Ponta", unidade: "R$/MWh" },
  tusd_encargos_p: { rotulo: "TUSD Ponta", unidade: "R$/MWh" },
  dem_fp: { rotulo: "Demanda Fora Ponta", unidade: "R$/kW" },
  dem_p: { rotulo: "Demanda Ponta", unidade: "R$/kW" },
  te_fp: { rotulo: "TE Fora Ponta", unidade: "R$/MWh" },
  te_p: { rotulo: "TE Ponta", unidade: "R$/MWh" },
  reativa: { rotulo: "Reativa", unidade: "R$/MWh" },
} as const;
export type Componente = keyof typeof COMPONENTES;

export const ESTATISTICAS = { avg: "Média", min: "Mínimo", max: "Máximo" } as const;
export type Estatistica = keyof typeof ESTATISTICAS;

export const SUBMERCADOS = ["SE/CO", "S", "NE", "N"] as const;
export const NOME_SUB: Record<string, string> = {
  "SE/CO": "Sudeste/CO", S: "Sul", NE: "Nordeste", N: "Norte",
};
export const COR_SUB: Record<string, string> = {
  "SE/CO": "#2563eb", S: "#059669", NE: "#d97706", N: "#db2777",
};

const nf = (d: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });

export const num = (v: number | null | undefined, d = 2) =>
  v == null || Number.isNaN(v) ? "—" : nf(d).format(v);
export const brl = (v: number | null | undefined, d = 2) =>
  v == null || Number.isNaN(v) ? "—" : `R$ ${nf(d).format(v)}`;

export const dataBR = (d: string | Date | null | undefined) => {
  if (!d) return "—";
  const s = typeof d === "string" ? d : d.toISOString();
  const [a, m, dia] = s.slice(0, 10).split("-");
  return `${dia}/${m}/${a}`;
};
export const mesBR = (d: string | Date) => {
  const s = typeof d === "string" ? d : d.toISOString();
  const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${meses[Number(s.slice(5, 7)) - 1]}/${s.slice(2, 4)}`;
};

/** Data de hoje no fuso de Brasília, AAAA-MM-DD. */
export const hojeBR = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

export const iso = (d: Date | string) =>
  typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
