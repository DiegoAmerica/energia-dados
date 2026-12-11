import "server-only";
import postgres from "postgres";

// Uma conexão por instância do servidor. `prepare: false` é exigido pelo
// pooler de transação do Supabase (porta 6543).
const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

export const sql =
  globalForDb.sql ??
  postgres(process.env.DATABASE_URL ?? "", {
    prepare: false,
    max: 3,
    idle_timeout: 20,
    types: {
      // numeric -> number; date -> "AAAA-MM-DD" (sem conversão de fuso)
      numeric: { to: 1700, from: [1700], serialize: String, parse: Number },
      date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
    },
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;

const SCHEMA = process.env.DB_SCHEMA || "";

/** Nome da tabela já com o schema (ex.: "energia"."tarifas"). */
export const T = (tabela: string) => sql(SCHEMA ? `${SCHEMA}.${tabela}` : tabela);
