import "server-only";
// web-push 4.x é ESM só com exports nomeados (não tem "default").
import { sendNotification } from "web-push";
import { sql, T } from "./db";

// Só aceitamos inscrições dos serviços oficiais de push dos navegadores
// (evita que alguém cadastre uma URL qualquer e faça o servidor chamá-la).
const SERVICOS = [
  "fcm.googleapis.com",          // Chrome, Android, Edge, Brave
  "push.apple.com",              // Safari no iPhone/Mac
  "push.services.mozilla.com",   // Firefox
  "notify.windows.com",
];

export function enderecoPushPermitido(endpoint: string): boolean {
  let u: URL;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== "https:" || u.port || u.username || u.password) return false;
  const h = u.hostname.toLowerCase();
  return SERVICOS.some((s) => h === s || h.endsWith(`.${s}`));
}

function vapid() {
  const publicKey = process.env.VAPID_PUBLIC_KEY, privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { subject: process.env.VAPID_SUBJECT || "mailto:contato@example.com", publicKey, privateKey };
}

export type Aviso = { title: string; body: string; url?: string; tag?: string };

/** Envia para todos os aparelhos do usuário. Remove inscrições expiradas. Retorna quantos receberam. */
export async function enviarParaUsuario(usuarioId: number, aviso: Aviso): Promise<number> {
  const vapidDetails = vapid();
  if (!vapidDetails) throw new Error("Chaves VAPID não configuradas");
  const inscricoes = await sql<{ id: number; endpoint: string; p256dh: string; auth: string }[]>`
    SELECT id, endpoint, p256dh, auth FROM ${T("push_inscricoes")} WHERE usuario_id = ${usuarioId}`;
  let ok = 0;
  for (const i of inscricoes) {
    try {
      await sendNotification(
        { endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } },
        JSON.stringify(aviso),
        { TTL: 60 * 60 * 24, urgency: "normal", vapidDetails },
      );
      ok++;
      await sql`UPDATE ${T("push_inscricoes")} SET ultimo_envio = now() WHERE id = ${i.id}`;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {           // aparelho desinstalou / revogou
        await sql`DELETE FROM ${T("push_inscricoes")} WHERE id = ${i.id}`;
      } else {
        console.error("push falhou", status, (e as Error).message);
      }
    }
  }
  return ok;
}
