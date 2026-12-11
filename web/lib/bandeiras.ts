import "server-only";
import { emCache } from "./cache";
import { sql, T } from "./db";

export type Bandeira = { competencia: string; bandeira: string; codigo: string; adicional: number };

/** Todas as bandeiras mês a mês (a tabela é pequena: ~1 linha por mês desde 2015). */
export const listarBandeiras = emCache("listarBandeiras", async (): Promise<Bandeira[]> =>
  sql<Bandeira[]>`
    SELECT competencia, bandeira, codigo, adicional FROM ${T("bandeiras")} ORDER BY competencia`);
