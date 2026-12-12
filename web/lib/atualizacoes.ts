import "server-only";
import { emCache } from "./cache";
import { sql, T } from "./db";

// Horários de pipeline e de gravação. No banco ficam em UTC sem fuso (timestamp); aqui viram
// milissegundos (epoch) para formatar em Brasília na tela.

export type Pipeline = "tarifas" | "pld" | "bandeiras" | "precos";
export type Execucao = {
  pipeline: string; status: string | null; inicio: number; fim: number | null;
  linhas: number | null; mensagem: string | null;
};

/** Quando cada pipeline roda (GitHub Actions). Horário de Brasília (UTC-3, sem horário de verão). */
export const AGENDA: Record<Pipeline, { descricao: string; fonte: string; hora: [number, number]; diaSemana?: number; tolerancia: number }> = {
  tarifas:   { descricao: "semanal, toda segunda", fonte: "ANEEL", hora: [6, 23], diaSemana: 1, tolerancia: 8.5 * 24 },
  pld:       { descricao: "diário", fonte: "CCEE", hora: [7, 41], tolerancia: 30 },
  bandeiras: { descricao: "diário", fonte: "ANEEL", hora: [7, 41], tolerancia: 30 },
  precos:    { descricao: "a cada cotação recebida", fonte: "fornecedores", hora: [0, 0], tolerancia: Infinity },
};

const UTC = (col: string) => sql.unsafe(`(extract(epoch from (${col} AT TIME ZONE 'UTC')) * 1000)::float8`);

/** Última execução de cada pipeline (com ou sem erro) e a última que deu certo. */
export const ultimasExecucoes = emCache("ultimasExecucoes", async () => {
  const linhas = await sql<(Execucao & { ultimo_ok: number | null })[]>`
    WITH ult AS (
      SELECT DISTINCT ON (pipeline) pipeline, status, inicio, fim, linhas, mensagem
      FROM ${T("etl_execucoes")} ORDER BY pipeline, inicio DESC)
    SELECT u.pipeline, u.status, ${UTC("u.inicio")} AS inicio, ${UTC("u.fim")} AS fim, u.linhas, u.mensagem,
           (SELECT ${UTC("max(e.fim)")} FROM ${T("etl_execucoes")} e WHERE e.pipeline = u.pipeline AND e.status = 'ok') AS ultimo_ok
    FROM ult u`;
  return Object.fromEntries(linhas.map((l) => [l.pipeline, l])) as Record<string, Execucao & { ultimo_ok: number | null }>;
}, 300);

/** Último registro gravado em cada tabela de dados (inserts e upserts, inclusive cadastro manual). */
export const ultimasGravacoes = emCache("ultimasGravacoes", async () => {
  const [g] = await sql<Record<string, number | null>[]>`
    SELECT
      (SELECT ${UTC("max(atualizado_em)")} FROM ${T("tarifas")})             AS tarifas,
      (SELECT ${UTC("max(atualizado_em)")} FROM ${T("pld_horario")})         AS pld,
      (SELECT ${UTC("max(atualizado_em)")} FROM ${T("bandeiras")})           AS bandeiras,
      (SELECT ${UTC("max(atualizado_em)")} FROM ${T("precos_fornecedores")}) AS precos,
      (SELECT ${UTC("max(atualizado_em)")} FROM ${T("pis_cofins")})          AS pis,
      (SELECT ${UTC("max(atualizado_em)")} FROM ${T("icms")})                AS icms,
      (SELECT max(data_cotacao)::text FROM ${T("precos_fornecedores")})      AS ultima_cotacao`;
  const r = g as unknown as { tarifas: number | null; pld: number | null; bandeiras: number | null;
    precos: number | null; pis: number | null; icms: number | null; ultima_cotacao: string | null };
  const trib = [r.pis, r.icms].filter((v): v is number => v != null);
  return { ...r, tributos: trib.length ? Math.max(...trib) : null };
}, 300);

/** Histórico recente (painel do admin). Sem cache: é para conferir na hora. */
export async function historicoExecucoes(limite = 25): Promise<Execucao[]> {
  return sql<Execucao[]>`
    SELECT pipeline, status, ${UTC("inicio")} AS inicio, ${UTC("fim")} AS fim, linhas, mensagem
    FROM ${T("etl_execucoes")} ORDER BY inicio DESC LIMIT ${limite}`;
}

/** Próxima execução agendada a partir de agora (ms), ou null quando não é agendado. */
export function proximaExecucao(p: Pipeline, agora = Date.now()): number | null {
  const a = AGENDA[p];
  if (p === "precos") return null;
  const BR = -3 * 3600_000;
  const local = new Date(agora + BR);                         // "relógio" de Brasília em campos UTC
  const alvo = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), a.hora[0], a.hora[1]));
  if (a.diaSemana != null) {
    const faltam = (a.diaSemana - alvo.getUTCDay() + 7) % 7;
    alvo.setUTCDate(alvo.getUTCDate() + faltam);
  }
  if (alvo.getTime() <= local.getTime()) alvo.setUTCDate(alvo.getUTCDate() + (a.diaSemana != null ? 7 : 1));
  return alvo.getTime() - BR;
}

/** "em dia" | "atrasado" | "erro" | "sem registro" */
export function situacao(p: Pipeline, e: (Execucao & { ultimo_ok: number | null }) | undefined, agora = Date.now()) {
  if (!e) return "sem registro" as const;
  if (e.status === "erro") return "erro" as const;
  const ref = e.ultimo_ok ?? e.fim;
  if (ref && (agora - ref) / 3600_000 > AGENDA[p].tolerancia) return "atrasado" as const;
  return "em dia" as const;
}
