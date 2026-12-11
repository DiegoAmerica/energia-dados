import "server-only";
import { emCache } from "./cache";
import { sql, T } from "./db";

export type Reajuste = {
  sigla: string; nome: string | null; uf: string | null; submercado: string | null;
  ultimo: string;                 // início da vigência atual
  publicado: string | null;       // próxima vigência já publicada pela ANEEL (início)
  previsto: string;               // data do próximo reajuste (publicado ou fim da vigência + 1)
  dias: number;                   // dias até o previsto
  variacao: number | null;        // % do último reajuste (TUSD + TE fora ponta, A4 Verde)
  seguida: boolean;
};

/**
 * Data de aniversário (reajuste) de cada distribuidora, a partir da própria base de tarifas:
 * a vigência atual termina na véspera do próximo reajuste. Se a ANEEL já publicou a próxima
 * vigência, vale a data publicada.
 */
export async function listarReajustes(hoje: string, usuarioId?: number, sigla?: string): Promise<Reajuste[]> {
  return sql<Reajuste[]>`
    WITH vig AS (
      SELECT distribuidora, max(data_inicio) AS ini, max(data_fim) AS fim
      FROM ${T("tarifas")}
      WHERE tipo_tarifa = '-' AND data_inicio <= ${hoje} AND data_fim >= ${hoje}
      GROUP BY 1),
    fut AS (
      SELECT distribuidora, min(data_inicio) AS prox
      FROM ${T("tarifas")} WHERE tipo_tarifa = '-' AND data_inicio > ${hoje} GROUP BY 1)
    SELECT v.distribuidora AS sigla, coalesce(dp.para, d.nome) AS nome, d.uf, d.submercado,
           v.ini AS ultimo, f.prox AS publicado,
           coalesce(f.prox, v.fim + 1) AS previsto,
           (coalesce(f.prox, v.fim + 1) - ${hoje}::date)::int AS dias,
           round((100 * (atual.v / NULLIF(anterior.v, 0) - 1))::numeric, 1)::float AS variacao,
           ${usuarioId ? sql`EXISTS (SELECT 1 FROM ${T("distribuidoras_seguidas")} s
                                     WHERE s.usuario_id = ${usuarioId} AND s.sigla = v.distribuidora)`
                       : sql`false`} AS seguida
    FROM vig v
    JOIN ${T("distribuidoras")} d ON d.sigla = v.distribuidora
    LEFT JOIN ${T("distribuidoras_depara")} dp ON dp.de = v.distribuidora
    LEFT JOIN fut f ON f.distribuidora = v.distribuidora
    LEFT JOIN LATERAL (
      SELECT (t.tusd_encargos_fp + t.te_fp)::float AS v FROM ${T("tarifas")} t
      WHERE t.distribuidora = v.distribuidora AND t.tipo_tarifa = '-' AND t.classe_tensao = 'A4'
        AND t.mod_tarifaria = 'Verde' AND t.data_inicio = v.ini LIMIT 1) atual ON true
    LEFT JOIN LATERAL (
      SELECT (t.tusd_encargos_fp + t.te_fp)::float AS v FROM ${T("tarifas")} t
      WHERE t.distribuidora = v.distribuidora AND t.tipo_tarifa = '-' AND t.classe_tensao = 'A4'
        AND t.mod_tarifaria = 'Verde' AND t.data_fim < v.ini
      ORDER BY t.data_fim DESC LIMIT 1) anterior ON true
    WHERE true ${sigla ? sql`AND v.distribuidora = ${sigla}` : sql``}
    ORDER BY dias, coalesce(dp.para, d.nome)`;
}

export type OpcaoDistribuidora = { sigla: string; nome: string | null; uf: string | null };

async function _distribuidorasComTarifa(): Promise<OpcaoDistribuidora[]> {
  return sql<OpcaoDistribuidora[]>`
    SELECT d.sigla, coalesce(dp.para, d.nome) AS nome, d.uf FROM ${T("distribuidoras")} d
    LEFT JOIN ${T("distribuidoras_depara")} dp ON dp.de = d.sigla
    WHERE EXISTS (SELECT 1 FROM ${T("tarifas")} t WHERE t.distribuidora = d.sigla AND t.tipo_tarifa = '-')
    ORDER BY upper(coalesce(dp.para, d.nome, d.sigla))`;
}

export type LinhaVigente = {
  classe_tensao: string; mod_tarifaria: string; data_inicio: string; data_fim: string;
  dem_p: number | null; dem_fp: number | null; tusd_encargos_p: number | null;
  tusd_encargos_fp: number | null; te_p: number | null; te_fp: number | null; reativa: number | null;
};

/** Todas as classes × modalidades vigentes de uma distribuidora. */
async function _tarifasDaDistribuidora(sigla: string, dia: string, tipo: string): Promise<LinhaVigente[]> {
  return sql<LinhaVigente[]>`
    SELECT classe_tensao, mod_tarifaria, data_inicio, data_fim,
           dem_p, dem_fp, tusd_encargos_p, tusd_encargos_fp, te_p, te_fp, reativa
    FROM ${T("tarifas")}
    WHERE distribuidora = ${sigla} AND tipo_tarifa = ${tipo}
      AND data_inicio <= ${dia} AND data_fim >= ${dia}
    ORDER BY classe_tensao, mod_tarifaria`;
}

/** Histórico de um componente (todas as vigências) para uma classe/modalidade. */
async function _historicoDistribuidora(
  sigla: string, classe: string, mod: string, tipo: string, comp: string,
): Promise<{ data_inicio: string; data_fim: string; valor: number | null }[]> {
  return sql`
    SELECT data_inicio, data_fim, ${sql(comp)}::float AS valor
    FROM ${T("tarifas")}
    WHERE distribuidora = ${sigla} AND tipo_tarifa = ${tipo}
      AND classe_tensao = ${classe} AND mod_tarifaria = ${mod}
    ORDER BY data_inicio`;
}
export const distribuidorasComTarifa = emCache("distribuidorasComTarifa", _distribuidorasComTarifa);
export const tarifasDaDistribuidora = emCache("tarifasDaDistribuidora", _tarifasDaDistribuidora);
export const historicoDistribuidora = emCache("historicoDistribuidora", _historicoDistribuidora);
