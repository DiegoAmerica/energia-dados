"use server";
import { redirect } from "next/navigation";
import { sql, T } from "./db";
import {
  conferirSenha, falhasRecentes, gerarHash, iniciarSessao, origem, registrarEvento, senhaValida,
  sessaoAtual, usuarioPorEmail, usuarioPorId,
} from "./auth";
import { TERMOS_VERSAO } from "./legal";

export type Estado = { erro?: string; ok?: string; campos?: Record<string, string> } | undefined;

const HASH_FALSO = "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==";
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const destinoSeguro = (p: string | null) => (p && p.startsWith("/app") ? p : "/app");

export async function entrar(_: Estado, form: FormData): Promise<Estado> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const senha = String(form.get("senha") ?? "");
  if (!emailOk(email) || !senha) return { erro: "Informe e-mail e senha.", campos: { email } };

  if ((await falhasRecentes(email)) >= 5) {
    return { erro: "Muitas tentativas. Aguarde 15 minutos e tente de novo.", campos: { email } };
  }

  const u = await usuarioPorEmail(email);
  // sem usuário, confere contra um hash falso: a resposta leva o mesmo tempo
  const senhaCerta = await conferirSenha(senha, u?.senha_hash ?? HASH_FALSO) && !!u;
  if (!u || !senhaCerta) {
    await registrarEvento("login_falhou", { usuario_id: u?.id, email, rota: "/login" });
    return { erro: "E-mail ou senha incorretos.", campos: { email } };
  }
  if (u.status === "pendente") {
    return { erro: "Seu acesso ainda está aguardando aprovação do administrador.", campos: { email } };
  }
  if (u.status === "bloqueado") {
    await registrarEvento("login_falhou", { usuario_id: u.id, email, rota: "/login", detalhe: "bloqueado" });
    return { erro: "Seu acesso está bloqueado. Fale com o administrador.", campos: { email } };
  }

  await iniciarSessao(u);
  await registrarEvento("login", { usuario_id: u.id, email, rota: "/login" });
  redirect(u.trocar_senha ? "/app/conta?trocar=1" : destinoSeguro(String(form.get("proximo") ?? "")));
}

export async function solicitarAcesso(_: Estado, form: FormData): Promise<Estado> {
  const nome = String(form.get("nome") ?? "").trim();
  const empresa = String(form.get("empresa") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const senha = String(form.get("senha") ?? "");

  if (nome.length < 2) return { erro: "Informe seu nome.", campos: { nome, empresa, email } };
  if (form.get("aceite") !== "1") {
    return { erro: "Para continuar, aceite os Termos de Uso e a Política de Privacidade.", campos: { nome, empresa, email } };
  }
  if (!emailOk(email)) return { erro: "E-mail inválido.", campos: { nome, empresa, email } };
  const problema = senhaValida(senha);
  if (problema) return { erro: problema, campos: { nome, empresa, email } };
  if (await usuarioPorEmail(email)) {
    return { erro: "Já existe uma solicitação ou conta com esse e-mail.", campos: { nome, empresa, email } };
  }

  // Primeiro acesso do dono: o e-mail em ADMIN_EMAIL entra direto como admin,
  // desde que ainda não exista nenhum admin.
  const [{ admins }] = await sql<{ admins: number }[]>`
    SELECT count(*)::int AS admins FROM ${T("usuarios")} WHERE papel = 'admin'`;
  const ehDono = !!process.env.ADMIN_EMAIL &&
    email === process.env.ADMIN_EMAIL.trim().toLowerCase() && admins === 0;

  const hash = await gerarHash(senha);
  const { ip } = await origem();
  const [novo] = await sql<{ id: number }[]>`
    INSERT INTO ${T("usuarios")} (email, nome, empresa, senha_hash, papel, status, aprovado_em,
                                  termos_versao, termos_aceite_em, termos_aceite_ip)
    VALUES (${email}, ${nome}, ${empresa || null}, ${hash},
            ${ehDono ? "admin" : "usuario"}, ${ehDono ? "ativo" : "pendente"},
            ${ehDono ? sql`now()` : null}, ${TERMOS_VERSAO}, now(), ${ip})
    RETURNING id`;
  await registrarEvento("aceite_termos", { usuario_id: novo.id, email, rota: "/solicitar-acesso",
    detalhe: `versão ${TERMOS_VERSAO}` });
  await registrarEvento("solicitacao", { usuario_id: novo.id, email, rota: "/solicitar-acesso",
    detalhe: ehDono ? "admin inicial" : empresa || undefined });

  if (ehDono) {
    return { ok: "Conta de administrador criada. Já pode entrar." };
  }
  return { ok: "Solicitação enviada! Você recebe acesso assim que o administrador aprovar." };
}

export async function trocarSenha(_: Estado, form: FormData): Promise<Estado> {
  const s = await sessaoAtual();
  const u = s ? await usuarioPorId(s.uid) : undefined;
  if (!u || u.status !== "ativo") return { erro: "Sessão expirada. Entre de novo." };

  const atual = String(form.get("atual") ?? "");
  const nova = String(form.get("nova") ?? "");
  const confirmacao = String(form.get("confirmacao") ?? "");
  if (!(await conferirSenha(atual, u.senha_hash))) return { erro: "A senha atual não confere." };
  const problema = senhaValida(nova);
  if (problema) return { erro: problema };
  if (nova !== confirmacao) return { erro: "A confirmação não é igual à nova senha." };
  if (nova === atual) return { erro: "A nova senha precisa ser diferente da atual." };

  // troca a senha e derruba sessões em outros aparelhos; esta sessão é reemitida
  const [atualizado] = await sql<{ sessao_versao: number }[]>`
    UPDATE ${T("usuarios")}
    SET senha_hash = ${await gerarHash(nova)}, trocar_senha = false, sessao_versao = sessao_versao + 1
    WHERE id = ${u.id} RETURNING sessao_versao`;
  await iniciarSessao({ ...u, sessao_versao: atualizado.sessao_versao, trocar_senha: false });
  await registrarEvento("admin", { usuario_id: u.id, email: u.email, rota: "/app/conta", detalhe: "trocou a própria senha" });
  if (u.trocar_senha) redirect("/app");
  return { ok: "Senha alterada." };
}

/** Aceite dos termos/política (nova versão ou conta antiga sem aceite). */
export async function aceitarTermos(_: Estado, form: FormData): Promise<Estado> {
  const s = await sessaoAtual();
  const u = s ? await usuarioPorId(s.uid) : undefined;
  if (!u || u.status !== "ativo") return { erro: "Sessão expirada. Entre de novo." };
  if (form.get("aceite") !== "1") return { erro: "Marque a caixa para aceitar e continuar." };
  const { ip } = await origem();
  await sql`
    UPDATE ${T("usuarios")}
    SET termos_versao = ${TERMOS_VERSAO}, termos_aceite_em = now(), termos_aceite_ip = ${ip}
    WHERE id = ${u.id}`;
  await registrarEvento("aceite_termos", { usuario_id: u.id, email: u.email, rota: "/app/aceite",
    detalhe: `versão ${TERMOS_VERSAO}` });
  redirect(destinoSeguro(String(form.get("proximo") ?? "")));
}
