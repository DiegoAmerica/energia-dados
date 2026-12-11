import "server-only";
import { emCache } from "./cache";
import { sql, T } from "./db";
import { COMPONENTES, type Componente, type Estatistica } from "./format";

/* ------------------------------------------------------------------ tarifas */

export type Combo = { tipo_tarifa: string; classe_tensao: string; mod_tarifaria: string };

/** Combinações tipo × classe × modalidade vigentes na data (para os filtros). */
async function _combosVigentes(dia: string): Promise<Combo[]> {
  return sql<Combo[]>`
    SELECT DISTINCT tipo_tarifa, classe_tensao, mod_tarifaria
    FROM ${T("tarifas")}
    WHERE data_inicio <= ${dia} AND data_fim >= ${dia}
    ORDER BY 1, 2, 3`;
}

export type FiltroTarifa = {
  dia: string; tipo: string; classe: string; mod: string; comp: Componente;
};

export type ValorUF = { uf: string; valor: number; minimo: number; maximo: number; n: number };

async function _tarifaPorUF(f: FiltroTarifa, est: Estatistica): Promise<ValorUF[]> {
  const col = sql(f.comp);                     // nome de coluna validado (whitelist)
  const agg = sql.unsafe(est);                 // avg | min | max (whitelist)
  return sql<ValorUF[]>`
    SELECT d.uf,
           round(${agg}(t.${col})::numeric, 2)::float AS valor,
           min(t.${col})::float AS minimo,
           max(t.${col})::float AS maximo,
           count(DISTINCT t.distribuidora)::int AS n
    FROM ${T("tarifas")} t
    JOIN ${T("distribuidoras")} d ON d.sigla = t.distribuidora
    WHERE t.data_inicio <= ${f.dia} AND t.data_fim >= ${f.dia}
      AND t.tipo_tarifa = ${f.tipo} AND t.classe_tensao = ${f.classe}
      AND t.mod_tarifaria = ${f.mod}
      AND t.${col} IS NOT NULL AND t.${col} <> 0
      AND d.uf IS NOT NULL
    GROUP BY d.uf
    ORDER BY valor DESC`;
}

export type LinhaDistribuidora = {
  distribuidora: string; nome: string | null; uf: string | null;
  data_inicio: string; data_fim: string;
} & Record<Componente, number | null>;

async function _distribuidorasVigentes(f: FiltroTarifa, uf?: string) {
  const col = sql(f.comp);
  return sql<LinhaDistribuidora[]>`
    SELECT t.distribuidora, coalesce(dp.para, d.nome) AS nome, d.uf, t.data_inicio, t.data_fim,
           ${sql(Object.keys(COMPONENTES).map((c) => `t.${c}`))}
    FROM ${T("tarifas")} t
    LEFT JOIN ${T("distribuidoras")} d ON d.sigla = t.distribuidora
    LEFT JOIN ${T("distribuidoras_depara")} dp ON dp.de = t.distribuidora
    WHERE t.data_inicio <= ${f.dia} AND t.data_fim >= ${f.dia}
      AND t.tipo_tarifa = ${f.tipo} AND t.classe_tensao = ${f.classe}
      AND t.mod_tarifaria = ${f.mod}
      AND t.${col} IS NOT NULL AND t.${col} <> 0
      ${uf ? sql`AND d.uf = ${uf}` : sql``}
    ORDER BY t.${col} DESC`;
}

/* ------------------------------------------------------------------ PLD */

export type PldMes = { submercado: string; mes_referencia: string; pld_medio: number };

async function _pldMensal(): Promise<PldMes[]> {
  return sql<PldMes[]>`
    SELECT submercado, mes_referencia, pld_medio
    FROM ${T("pld_mensal")} ORDER BY mes_referencia, submercado`;
}

export type PldHora = { dia: number; hora: number; pld: number };

async function _pldHorarioMes(mes: string, sub: string): Promise<PldHora[]> {
  return sql<PldHora[]>`
    SELECT extract(day FROM data)::int AS dia, hora, pld
    FROM ${T("pld_horario")}
    WHERE mes_referencia = ${mes} AND submercado = ${sub}
    ORDER BY data, hora`;
}

async function _pldUltimoDia(): Promise<{ data: string; submercado: string; media: number; max: number; min: number }[]> {
  return sql`
    SELECT data, submercado, avg(pld)::float AS media, max(pld)::float AS max, min(pld)::float AS min
    FROM ${T("pld_horario")}
    WHERE data = (SELECT max(data) FROM ${T("pld_horario")})
    GROUP BY data, submercado`;
}

/* ------------------------------------------------------------------ preços */

export type Cotacao = {
  data_cotacao: string; fornecedor: string; segmento: string; submercado: string; tipo_energia: string;
  periodo_inicio: string; periodo_fim: string; produto: string; preco: number;
  flexibilidade: string | null; modulacao: string | null; validade: string | null;
  origem: string | null; observacao: string | null;
};

async function _opcoesPrecos(): Promise<{ segmento: string; submercado: string; tipo_energia: string; n: number }[]> {
  return sql`
    SELECT segmento, submercado, tipo_energia, count(*)::int AS n
    FROM ${T("precos_fornecedores")} GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`;
}

async function _cotacoes(segmento: string, sub: string, tipo: string, dias: number): Promise<Cotacao[]> {
  return sql<Cotacao[]>`
    SELECT data_cotacao, fornecedor, segmento, submercado, tipo_energia, periodo_inicio, periodo_fim,
           produto, preco, flexibilidade, modulacao, validade, origem, observacao
    FROM ${T("precos_fornecedores")}
    WHERE segmento = ${segmento} AND submercado = ${sub} AND tipo_energia = ${tipo}
      AND data_cotacao >= (SELECT max(data_cotacao) FROM ${T("precos_fornecedores")})
                          - ${dias}::int
    ORDER BY data_cotacao`;
}

/* ------------------------------------------------------------------ home pública */

export type ResumoPublico = {
  distribuidoras: number; estados: number; horasPld: number; atualizado: Date | string | null;
  pld: { submercado: string; media: number }[]; diaPld: string | null;
  tusdPorUf: Record<string, number>;
};

/** Só dados públicos (ANEEL/CCEE). Nunca cotações de fornecedores. */
export async function resumoPublico(hoje: string): Promise<ResumoPublico | null> {
  try {
    const [[n], pld, porUf, [atual]] = await Promise.all([
      sql<{ distribuidoras: number; estados: number; horas: number }[]>`
        SELECT (SELECT count(*)::int FROM ${T("distribuidoras")}) AS distribuidoras,
               (SELECT count(DISTINCT uf)::int FROM ${T("distribuidoras")} WHERE uf IS NOT NULL) AS estados,
               (SELECT count(*)::int FROM ${T("pld_horario")}) AS horas`,
      pldUltimoDia(),
      sql<{ uf: string; v: number }[]>`
        SELECT d.uf, avg(t.tusd_encargos_fp)::float AS v
        FROM ${T("tarifas")} t JOIN ${T("distribuidoras")} d ON d.sigla = t.distribuidora
        WHERE t.data_inicio <= ${hoje} AND t.data_fim >= ${hoje} AND t.tipo_tarifa = '-'
          AND t.classe_tensao = 'A4' AND t.mod_tarifaria = 'Verde' AND d.uf IS NOT NULL
        GROUP BY d.uf`,
      sql<{ fim: Date | null }[]>`
        SELECT max(fim) AS fim FROM ${T("etl_execucoes")} WHERE status = 'ok'`,
    ]);
    return {
      distribuidoras: n.distribuidoras, estados: n.estados, horasPld: n.horas,
      atualizado: atual?.fim ?? null,
      pld: pld.map((p) => ({ submercado: p.submercado, media: p.media })),
      diaPld: pld[0]?.data ?? null,
      tusdPorUf: Object.fromEntries(porUf.map((r) => [r.uf, r.v])),
    };
  } catch (e) {
    console.error("resumoPublico", e);
    return null;
  }
}

/** Todas as cotações de um segmento na janela (para as tabelas ano × tipo). */
async function _cotacoesSegmento(segmento: string, dias: number): Promise<Cotacao[]> {
  return sql<Cotacao[]>`
    SELECT data_cotacao, fornecedor, segmento, submercado, tipo_energia, periodo_inicio, periodo_fim,
           produto, preco, flexibilidade, modulacao, validade, origem, observacao
    FROM ${T("precos_fornecedores")}
    WHERE segmento = ${segmento}
      AND data_cotacao >= (SELECT max(data_cotacao) FROM ${T("precos_fornecedores")}) - ${dias}::int
    ORDER BY data_cotacao`;
}
export const combosVigentes = emCache("combosVigentes", _combosVigentes);
export const tarifaPorUF = emCache("tarifaPorUF", _tarifaPorUF);
export const distribuidorasVigentes = emCache("distribuidorasVigentes", _distribuidorasVigentes);
export const pldMensal = emCache("pldMensal", _pldMensal);
export const pldHorarioMes = emCache("pldHorarioMes", _pldHorarioMes);
export const pldUltimoDia = emCache("pldUltimoDia", _pldUltimoDia);
export const opcoesPrecos = emCache("opcoesPrecos", _opcoesPrecos);
export const cotacoes = emCache("cotacoes", _cotacoes);
export const cotacoesSegmento = emCache("cotacoesSegmento", _cotacoesSegmento);
