import "server-only";
import { emCache } from "./cache";
import { sql, T } from "./db";

export type PisCofins = { competencia: string; distribuidora: string; aliquota: number };
export type Icms = { uf: string; classe: string; inicio_vigencia: string; aliquota: number };

// tabelas pequenas (centenas de linhas): lê tudo e filtra na página
export const listarPisCofins = emCache("listarPisCofins", async (): Promise<PisCofins[]> =>
  sql<PisCofins[]>`SELECT competencia, distribuidora, aliquota FROM ${T("pis_cofins")} ORDER BY competencia, distribuidora`);

export const listarIcms = emCache("listarIcms", async (): Promise<Icms[]> =>
  sql<Icms[]>`SELECT uf, classe, inicio_vigencia, aliquota FROM ${T("icms")} ORDER BY uf, classe, inicio_vigencia`);
