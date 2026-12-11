import "server-only";
import { emCache } from "./cache";
import { sql, T } from "./db";

// aliquota = tributo atual (PIS/COFINS ou ICMS); cbs/ibs = reforma tributária. Frações (0.0547 = 5,47%).
export type PisCofins = {
  competencia: string; distribuidora: string; aliquota: number | null; cbs: number | null;
  fonte: string; atualizado_em: string;
};
export type Icms = {
  uf: string; classe: string; inicio_vigencia: string; aliquota: number | null; ibs: number | null;
  fonte: string; atualizado_em: string;
};

// tabelas pequenas (centenas de linhas): lê tudo e filtra na página
export const listarPisCofins = emCache("listarPisCofins", async (): Promise<PisCofins[]> =>
  sql<PisCofins[]>`
    SELECT competencia, distribuidora, aliquota, cbs, fonte, atualizado_em::text AS atualizado_em
    FROM ${T("pis_cofins")} ORDER BY competencia, distribuidora`);

export const listarIcms = emCache("listarIcms", async (): Promise<Icms[]> =>
  sql<Icms[]>`
    SELECT uf, classe, inicio_vigencia, aliquota, ibs, fonte, atualizado_em::text AS atualizado_em
    FROM ${T("icms")} ORDER BY uf, classe, inicio_vigencia`);
