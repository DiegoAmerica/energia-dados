import "server-only";
import postgres from "postgres";

// Conexões com o Postgres via pooler de transação do Supabase (porta 6543).
//  - prepare: false      exigido pelo pooler de transação
//  - fetch_types: false  sem a consulta de "descoberta de tipos" a cada conexão nova; pelo
//                        pooler ela pode deixar consultas na fila presas (a tela de admin,
//                        que faz 4 consultas em paralelo, travava assim)
//  - max: 5              cabe a página mais "larga" (admin) sem fila
//  - timeouts            nenhuma tela fica pendurada: falha rápido e mostra erro
const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

export const sql =
  globalForDb.sql ??
  postgres(process.env.DATABASE_URL ?? "", {
    prepare: false,
    fetch_types: false,
    max: 5,
    idle_timeout: 20,
    max_lifetime: 60 * 10,
    connect_timeout: 10,
    types: {
      // numeric -> number; date -> "AAAA-MM-DD" (sem conversão de fuso)
      numeric: { to: 1700, from: [1700], serialize: String, parse: Number },
      date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
    },
  });

globalForDb.sql = sql;

const SCHEMA = process.env.DB_SCHEMA || "";

/** Nome da tabela já com o schema (ex.: "energia"."tarifas"). */
export const T = (tabela: string) => sql(SCHEMA ? `${SCHEMA}.${tabela}` : tabela);

/** Garante que uma consulta não passe de `ms` (padrão 15 s): erro em vez de tela travada. */
export function comLimite<R>(p: Promise<R>, ms = 15000, rotulo = "consulta"): Promise<R> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([
    p,
    new Promise<R>((_, rej) => { t = setTimeout(() => rej(new Error(`${rotulo} passou de ${ms / 1000}s`)), ms); }),
  ]).finally(() => clearTimeout(t));
}
