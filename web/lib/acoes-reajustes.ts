"use server";
import { revalidatePath } from "next/cache";
import { sql, T } from "./db";
import { sessaoAtual, usuarioPorId } from "./auth";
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
  const n = await enviarParaUsuario(u.id, {
    title: "Avisos de reajuste ligados ✓",
    body: "Você vai receber um aviso 7 dias antes, na véspera e no dia do reajuste das distribuidoras que segue.",
    url: "/app/reajustes",
    tag: "teste",
  });
  return n ? `Enviado para ${n} aparelho(s).` : "Nenhum aparelho com notificação ligada.";
}
