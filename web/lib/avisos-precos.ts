import "server-only";
import { sql, T } from "./db";
import { dataBR, NOME_SUB } from "./format";
import { enviarParaUsuario, type Aviso } from "./push";
import { cotacoesSegmento } from "./queries";
import { melhoresPorAno } from "./tabela-precos";

export type PrefPrecos = { ativo: boolean; segmento: string; submercados: string[] };
export const PREF_PADRAO: PrefPrecos = { ativo: false, segmento: "atacado", submercados: ["SE/CO"] };

const ROTULO_TIPO: Record<string, string> = {
  CONV: "Conv", I50: "I50%", I100: "I100%", I0: "I0%", CQ5: "CQ5",
};
const nomeForn = (f: string) => f.charAt(0) + f.slice(1).toLowerCase();
const preco = (v: number) => Math.round(v).toLocaleString("pt-BR");

export async function prefPrecos(usuarioId: number): Promise<PrefPrecos> {
  const [p] = await sql<PrefPrecos[]>`
    SELECT ativo, segmento, submercados FROM ${T("avisos_precos")} WHERE usuario_id = ${usuarioId}`;
  return p ?? PREF_PADRAO;
}

/**
 * Monta os avisos (um por submercado) com o melhor preço de cada ano por tipo de energia,
 * nos 5 anos a partir do ano vigente. Cotações dos últimos 60 dias, a mais recente de cada fornecedor.
 */
export async function montarAvisosPrecos(pref: PrefPrecos, hoje: string): Promise<Aviso[]> {
  const cots = await cotacoesSegmento(pref.segmento, 60);
  if (!cots.length) return [];
  const ultimaData = cots.reduce((m, c) => (c.data_cotacao > m ? c.data_cotacao : m), "");
  const ano0 = Number(hoje.slice(0, 4));
  const avisos: Aviso[] = [];
  for (const sub of pref.submercados) {
    const tipos = melhoresPorAno(cots, sub, ano0, 5);
    if (!tipos.length) continue;
    // ex.: "Conv  27: 205 Auren · 28: 234 Serena · …"
    const linhas = tipos.map((t) => `${ROTULO_TIPO[t.tipo] ?? t.tipo}  ` + t.anos
      .filter((a): a is NonNullable<typeof a> => a != null)
      .map((a) => `${String(a.ano).slice(2)}: ${preco(a.preco)} ${nomeForn(a.fornecedor)}`)
      .join(" · "));
    avisos.push({
      title: `Melhores preços · ${NOME_SUB[sub] ?? sub} ${pref.segmento} (R$/MWh)`,
      body: `${linhas.join("\n")}\nCotações até ${dataBR(ultimaData)}`,
      url: `/app/precos?seg=${encodeURIComponent(pref.segmento)}&sub=${encodeURIComponent(sub)}`,
      tag: `precos-${sub}`,
    });
  }
  return avisos;
}

/** Rodado pelo cron diário: manda o resumo para quem ligou o aviso (uma vez por dia). */
export async function avisarPrecos(hoje: string) {
  const alvos = await sql<({ usuario_id: number } & PrefPrecos)[]>`
    SELECT a.usuario_id, a.ativo, a.segmento, a.submercados
    FROM ${T("avisos_precos")} a
    JOIN ${T("usuarios")} u ON u.id = a.usuario_id AND u.status = 'ativo'
    WHERE a.ativo AND (a.ultimo_envio IS NULL OR a.ultimo_envio < ${hoje})
      AND EXISTS (SELECT 1 FROM ${T("push_inscricoes")} p WHERE p.usuario_id = a.usuario_id)`;
  let enviados = 0;
  const cache = new Map<string, Aviso[]>();
  for (const a of alvos) {
    const chave = `${a.segmento}|${a.submercados.join(",")}`;
    if (!cache.has(chave)) cache.set(chave, await montarAvisosPrecos(a, hoje));
    let ok = 0;
    for (const aviso of cache.get(chave)!) ok += await enviarParaUsuario(a.usuario_id, aviso);
    if (ok > 0) {
      enviados++;
      await sql`UPDATE ${T("avisos_precos")} SET ultimo_envio = ${hoje} WHERE usuario_id = ${a.usuario_id}`;
    }
  }
  return { usuarios: alvos.length, enviados };
}
