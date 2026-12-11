"use server";
import { revalidatePath } from "next/cache";
import { sql, T } from "./db";
import {
  gerarHash, registrarEvento, senhaTemporaria, sessaoAtual, usuarioPorEmail, usuarioPorId,
} from "./auth";

export type Resultado = { erro?: string; ok?: string; senha?: string } | undefined;

/** Confere no banco (não só no cookie) que quem chama é admin ativo. */
async function admin() {
  const s = await sessaoAtual();
  const u = s ? await usuarioPorId(s.uid) : undefined;
  if (!u || u.papel !== "admin" || u.status !== "ativo" || u.sessao_versao !== s!.v) {
    throw new Error("Acesso negado");
  }
  return u;
}

async function alvo(form: FormData) {
  const id = Number(form.get("id"));
  const u = Number.isInteger(id) ? await usuarioPorId(id) : undefined;
  if (!u) throw new Error("Usuário não encontrado");
  return u;
}

async function registrar(adm: { id: number; email: string }, detalhe: string) {
  await registrarEvento("admin", { usuario_id: adm.id, email: adm.email, rota: "/app/admin", detalhe });
  revalidatePath("/app/admin");
}

export async function aprovar(form: FormData) {
  const adm = await admin();
  const u = await alvo(form);
  await sql`UPDATE ${T("usuarios")} SET status = 'ativo', aprovado_em = now(), aprovado_por = ${adm.id}
            WHERE id = ${u.id}`;
  await registrar(adm, `aprovou ${u.email}`);
}

export async function recusar(form: FormData) {
  const adm = await admin();
  const u = await alvo(form);
  if (u.status !== "pendente") return;
  // recusar = bloquear (o histórico da solicitação fica guardado)
  await sql`UPDATE ${T("usuarios")} SET status = 'bloqueado' WHERE id = ${u.id}`;
  await registrar(adm, `recusou ${u.email}`);
}

export async function alternarBloqueio(form: FormData) {
  const adm = await admin();
  const u = await alvo(form);
  if (u.id === adm.id) return;                          // ninguém se bloqueia
  const novo = u.status === "bloqueado" ? "ativo" : "bloqueado";
  // bloquear também derruba as sessões abertas (sessao_versao + 1)
  await sql`UPDATE ${T("usuarios")}
            SET status = ${novo}, sessao_versao = sessao_versao + ${novo === "bloqueado" ? 1 : 0}
            WHERE id = ${u.id}`;
  await registrar(adm, `${novo === "bloqueado" ? "bloqueou" : "reativou"} ${u.email}`);
}

export async function alternarAdmin(form: FormData) {
  const adm = await admin();
  const u = await alvo(form);
  if (u.id === adm.id) return;                          // não remove o próprio admin
  const novo = u.papel === "admin" ? "usuario" : "admin";
  await sql`UPDATE ${T("usuarios")} SET papel = ${novo}, sessao_versao = sessao_versao + 1 WHERE id = ${u.id}`;
  await registrar(adm, `${novo === "admin" ? "tornou admin" : "removeu admin de"} ${u.email}`);
}

export async function redefinirSenha(_: Resultado, form: FormData): Promise<Resultado> {
  const adm = await admin();
  const u = await alvo(form);
  const senha = senhaTemporaria();
  await sql`UPDATE ${T("usuarios")}
            SET senha_hash = ${await gerarHash(senha)}, trocar_senha = true, sessao_versao = sessao_versao + 1
            WHERE id = ${u.id}`;
  await registrar(adm, `redefiniu a senha de ${u.email}`);
  return { ok: `Senha temporária de ${u.nome}`, senha };
}

export async function criarUsuario(_: Resultado, form: FormData): Promise<Resultado> {
  const adm = await admin();
  const nome = String(form.get("nome") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const empresa = String(form.get("empresa") ?? "").trim();
  const papel = form.get("papel") === "admin" ? "admin" : "usuario";
  if (nome.length < 2) return { erro: "Informe o nome." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erro: "E-mail inválido." };
  if (await usuarioPorEmail(email)) return { erro: "Já existe um usuário com esse e-mail." };

  const senha = senhaTemporaria();
  await sql`
    INSERT INTO ${T("usuarios")}
      (email, nome, empresa, senha_hash, papel, status, trocar_senha, aprovado_em, aprovado_por)
    VALUES (${email}, ${nome}, ${empresa || null}, ${await gerarHash(senha)}, ${papel}, 'ativo', true,
            now(), ${adm.id})`;
  await registrar(adm, `criou ${email}${papel === "admin" ? " (admin)" : ""}`);
  return { ok: `Acesso criado para ${nome}. Envie o e-mail e a senha temporária:`, senha };
}
