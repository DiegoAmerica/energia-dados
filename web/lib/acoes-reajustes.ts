"use server";
import { revalidatePath } from "next/cache";
import { sql, T } from "./db";
import { sessaoAtual, usuarioPorId } from "./auth";
import { montarAvisosPrecos } from "./avisos-precos";
import { hojeBR } from "./format";
import { enderecoPushPermitido, enviarParaUsuario } from "./push";

async function usuario() {
  const s = await sessaoAtual();
  const u = s ? await usuarioPorId(s.uid) : undefined;
  if (!u || u.status !== "ativo" || u.sessao_versao !== s!.v) throw new Error("Sessão expirada");
  return u;
}

/** Seguir / deixar de seguir uma distribuidora (recebe aviso de reajuste). */
export async function alternarSeguir(form: FormData) {
  const u = await usuario();
  const sigla = String(form.get("sigla") ?? "").slice(0, 80);
  if (!sigla) return;
  const [ja] = await sql`SELECT 1 FROM ${T("distribuidoras_seguidas")} WHERE usuario_id = ${u.id} AND sigla = ${sigla}`;
  if (ja) await sql`DELETE FROM ${T("distribuidoras_seguidas")} WHERE usuario_id = ${u.id} AND sigla = ${sigla}`;
  else await sql`INSERT INTO ${T("distribuidoras_seguidas")} (usuario_id, sigla) VALUES (${u.id}, ${sigla}) ON CONFLICT DO NOTHING`;
  revalidatePath("/app/reajustes");
}

/** Segue de uma vez várias distribuidoras (ex.: todas de um estado). */
export async function seguirVarias(siglas: string[]) {
  const u = await usuario();
  for (const s of siglas.slice(0, 200)) {
    await sql`INSERT INTO ${T("distribuidoras_seguidas")} (usuario_id, sigla) VALUES (${u.id}, ${s}) ON CONFLICT DO NOTHING`;
  }
  revalidatePath("/app/reajustes");
}

type Inscricao = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function salvarInscricao(sub: Inscricao, userAgent: string): Promise<string | null> {
  const u = await usuario();
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return "Inscrição inválida.";
  if (!enderecoPushPermitido(sub.endpoint)) return "Serviço de notificação não reconhecido.";
  await sql`
    INSERT INTO ${T("push_inscricoes")} (usuario_id, endpoint, p256dh, auth, user_agent)
    VALUES (${u.id}, ${sub.endpoint}, ${sub.keys.p256dh}, ${sub.keys.auth}, ${userAgent.slice(0, 300)})
    ON CONFLICT (endpoint) DO UPDATE
      SET usuario_id = EXCLUDED.usuario_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`;
  return null;
}

export async function removerInscricao(endpoint: string) {
  const u = await usuario();
  await sql`DELETE FROM ${T("push_inscricoes")} WHERE usuario_id = ${u.id} AND endpoint = ${endpoint}`;
}

/** Manda um aviso de teste para os aparelhos do próprio usuário. */
export async function enviarTeste(): Promise<string> {
  const u = await usuario();
  try {
    const n = await enviarParaUsuario(u.id, {
      title: "Notificações ligadas ✓",
      body: "Você vai receber os avisos de reajuste das distribuidoras que segue e, se ligar, o resumo diário de preços.",
      url: "/app/reajustes",
      tag: "teste",
    });
    return n ? `Enviado para ${n} aparelho(s).` : "Nenhum aparelho com notificação ligada.";
  } catch (e) {
    console.error("enviarTeste", e);
    return "Não foi possível enviar agora. Tente de novo em instantes.";
  }
}

const SUBS = ["SE/CO", "S", "NE", "N"];

/** Liga/desliga e configura o resumo diário de preços. */
export async function salvarAvisoPrecos(form: FormData): Promise<void> {
  const u = await usuario();
  const ativo = form.get("ativo") === "1";
  const segmento = form.get("segmento") === "varejo" ? "varejo" : "atacado";
  const subs = form.getAll("sub").map(String).filter((s) => SUBS.includes(s));
  const submercados = subs.length ? subs : ["SE/CO"];
  await sql`
    INSERT INTO ${T("avisos_precos")} (usuario_id, ativo, segmento, submercados, atualizado_em)
    VALUES (${u.id}, ${ativo}, ${segmento}, string_to_array(${submercados.join(",")}, ','), now())
    ON CONFLICT (usuario_id) DO UPDATE
      SET ativo = EXCLUDED.ativo, segmento = EXCLUDED.segmento,
          submercados = EXCLUDED.submercados, atualizado_em = now()`;
  revalidatePath("/app/precos");
}

/** Manda agora o resumo de preços (para conferir como fica no celular). */
export async function enviarResumoPrecosAgora(form: FormData): Promise<string> {
  const u = await usuario();
  const segmento = form.get("segmento") === "varejo" ? "varejo" : "atacado";
  const subs = form.getAll("sub").map(String).filter((s) => SUBS.includes(s));
  try {
    const avisos = await montarAvisosPrecos(
      { ativo: true, segmento, submercados: subs.length ? subs : ["SE/CO"] }, hojeBR());
    if (!avisos.length) return "Sem cotações recentes para esse filtro.";
    let n = 0;
    for (const a of avisos) n += await enviarParaUsuario(u.id, a);
    return n ? "Resumo enviado ✓" : "Nenhum aparelho com notificação ligada. Ative as notificações acima.";
  } catch (e) {
    console.error("enviarResumoPrecosAgora", e);
    return "Não foi possível enviar agora. Tente de novo em instantes.";
  }
}
