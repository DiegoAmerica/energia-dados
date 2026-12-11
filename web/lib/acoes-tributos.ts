"use server";
import { revalidatePath, revalidateTag } from "next/cache";
import { registrarEvento, sessaoAtual, usuarioPorId } from "./auth";
import { TAG_DADOS } from "./cache";
import { sql, T } from "./db";
import { CLASSES_PADRAO, TODAS, UFS } from "./tributos-comum";

// `campos` devolve o que foi digitado: o React 19 limpa o formulário depois de cada envio,
// e assim os valores voltam preenchidos (útil no erro e para cadastrar vários seguidos).
export type ResultadoTributo = { erro?: string; ok?: string; campos?: Record<string, string> } | undefined;

const lerCampos = (form: FormData, nomes: string[]) =>
  Object.fromEntries(nomes.map((n) => [n, String(form.get(n) ?? "")]));


async function admin() {
  const s = await sessaoAtual();
  const u = s ? await usuarioPorId(s.uid) : undefined;
  if (!u || u.papel !== "admin" || u.status !== "ativo" || u.sessao_versao !== s!.v) throw new Error("Acesso negado");
  return u;
}

/** "5,47" -> 0.0547 ; vazio -> null ; inválido -> NaN. No formulário a alíquota é sempre em %. */
function percentual(v: FormDataEntryValue | null): number | null {
  const t = String(v ?? "").trim().replace("%", "").replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 10000) / 1000000 : NaN;
}

const pctTexto = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;

async function concluir(adm: { id: number; email: string }, detalhe: string) {
  await registrarEvento("admin", { usuario_id: adm.id, email: adm.email, rota: "/app/tributos", detalhe });
  revalidateTag(TAG_DADOS);                 // aparece na hora, sem esperar o cache de 10 min
  revalidatePath("/app/tributos");
}

/* ------------------------------------------------------------ PIS/COFINS + CBS */
export async function salvarPisCbs(_: ResultadoTributo, form: FormData): Promise<ResultadoTributo> {
  const campos = lerCampos(form, ["distribuidora", "mes", "pis", "cbs"]);
  const r = await _salvarPisCbs(form);
  return { ...r, campos };
}

async function _salvarPisCbs(form: FormData): Promise<ResultadoTributo> {
  const adm = await admin();
  const mes = String(form.get("mes") ?? "");
  const dist = String(form.get("distribuidora") ?? "").trim().toUpperCase();
  const pis = percentual(form.get("pis")), cbs = percentual(form.get("cbs"));
  if (!/^\d{4}-\d{2}$/.test(mes)) return { erro: "Informe o mês de competência." };
  if (!dist) return { erro: "Escolha a distribuidora." };
  if (Number.isNaN(pis) || Number.isNaN(cbs)) return { erro: "Alíquota inválida: use percentual entre 0 e 100 (ex.: 5,47)." };
  if (pis == null && cbs == null) return { erro: "Preencha PIS/COFINS, CBS ou os dois." };

  const competencia = `${mes}-01`;
  let alvos = [dist];
  if (dist === TODAS) {
    // as distribuidoras que já têm tributo cadastrado (as que você acompanha)
    alvos = (await sql<{ d: string }[]>`SELECT DISTINCT distribuidora AS d FROM ${T("pis_cofins")}`).map((r) => r.d);
  }
  for (const d of alvos) {
    // campo vazio = mantém o que já estava gravado naquele mês
    await sql`
      INSERT INTO ${T("pis_cofins")} AS t (competencia, distribuidora, aliquota, cbs, fonte, atualizado_em)
      VALUES (${competencia}, ${d}, ${pis}, ${cbs}, 'manual', now())
      ON CONFLICT (competencia, distribuidora) DO UPDATE SET
        aliquota = COALESCE(EXCLUDED.aliquota, t.aliquota), cbs = COALESCE(EXCLUDED.cbs, t.cbs),
        fonte = 'manual', atualizado_em = now()`;
  }
  const quem = alvos.length > 1 ? `${alvos.length} distribuidoras` : dist;
  const oque = [pis != null && `PIS/COFINS ${pctTexto(pis)}`, cbs != null && `CBS ${pctTexto(cbs)}`].filter(Boolean).join(" e ");
  await concluir(adm, `tributo: ${oque} · ${quem} · ${mes}`);
  return { ok: `Salvo: ${oque} para ${quem} em ${mes.slice(5)}/${mes.slice(0, 4)}.` };
}

export async function excluirPisCbs(form: FormData) {
  const adm = await admin();
  const competencia = String(form.get("competencia") ?? ""), dist = String(form.get("distribuidora") ?? "");
  await sql`DELETE FROM ${T("pis_cofins")} WHERE competencia = ${competencia} AND distribuidora = ${dist}`;
  await concluir(adm, `tributo excluído: PIS/COFINS·CBS ${dist} ${competencia.slice(0, 7)}`);
}

/* ------------------------------------------------------------ ICMS + IBS */
export async function salvarIcmsIbs(_: ResultadoTributo, form: FormData): Promise<ResultadoTributo> {
  const campos = lerCampos(form, ["uf", "classe", "inicio", "icms", "ibs"]);
  const r = await _salvarIcmsIbs(form);
  return { ...r, campos };
}

async function _salvarIcmsIbs(form: FormData): Promise<ResultadoTributo> {
  const adm = await admin();
  const uf = String(form.get("uf") ?? "").toUpperCase();
  const classe = String(form.get("classe") ?? "").trim().toUpperCase();
  const inicio = String(form.get("inicio") ?? "");
  const icms = percentual(form.get("icms")), ibs = percentual(form.get("ibs"));
  const ufs = uf === TODAS ? UFS : [uf];
  if (!ufs.every((u) => UFS.includes(u))) return { erro: "Escolha o estado." };
  if (!classe) return { erro: "Escolha a classe." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio)) return { erro: "Informe o início de vigência." };
  if (Number.isNaN(icms) || Number.isNaN(ibs)) return { erro: "Alíquota inválida: use percentual entre 0 e 100 (ex.: 18)." };
  if (icms == null && ibs == null) return { erro: "Preencha ICMS, IBS ou os dois." };

  let n = 0;
  for (const u of ufs) {
    let classes = [classe];
    if (classe === TODAS) {
      const doEstado = (await sql<{ c: string }[]>`SELECT DISTINCT classe AS c FROM ${T("icms")} WHERE uf = ${u}`).map((r) => r.c);
      classes = doEstado.length ? doEstado : CLASSES_PADRAO.slice(0, 2);
    }
    for (const c of classes) {
      await sql`
        INSERT INTO ${T("icms")} AS t (uf, classe, inicio_vigencia, aliquota, ibs, fonte, atualizado_em)
        VALUES (${u}, ${c}, ${inicio}, ${icms}, ${ibs}, 'manual', now())
        ON CONFLICT (uf, classe, inicio_vigencia) DO UPDATE SET
          aliquota = COALESCE(EXCLUDED.aliquota, t.aliquota), ibs = COALESCE(EXCLUDED.ibs, t.ibs),
          fonte = 'manual', atualizado_em = now()`;
      n++;
    }
  }
  const oque = [icms != null && `ICMS ${pctTexto(icms)}`, ibs != null && `IBS ${pctTexto(ibs)}`].filter(Boolean).join(" e ");
  const onde = ufs.length > 1 ? "todos os estados" : uf;
  await concluir(adm, `tributo: ${oque} · ${onde} · ${classe === TODAS ? "todas as classes" : classe} · desde ${inicio}`);
  return { ok: `Salvo: ${oque} em ${n} combinação(ões) de estado × classe, a partir de ${inicio.split("-").reverse().join("/")}.` };
}

export async function excluirIcmsIbs(form: FormData) {
  const adm = await admin();
  const uf = String(form.get("uf") ?? ""), classe = String(form.get("classe") ?? ""), inicio = String(form.get("inicio") ?? "");
  await sql`DELETE FROM ${T("icms")} WHERE uf = ${uf} AND classe = ${classe} AND inicio_vigencia = ${inicio}`;
  await concluir(adm, `tributo excluído: ICMS·IBS ${uf} ${classe} ${inicio}`);
}
