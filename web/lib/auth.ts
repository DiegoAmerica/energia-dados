import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { sql, T } from "./db";
import { TERMOS_VERSAO } from "./legal";
import { COOKIE_SESSAO, DURACAO_SESSAO_DIAS, assinar, verificar, type Sessao } from "./sessao";

const scrypt = promisify(scryptCb) as (s: string, salt: Buffer, len: number) => Promise<Buffer>;

/* ------------------------------------------------------------------ senha */

export async function gerarHash(senha: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(senha, salt, 64);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const [alg, salt, hash] = guardado.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const esperado = Buffer.from(hash, "base64");
  const calculado = await scrypt(senha, Buffer.from(salt, "base64"), esperado.length);
  return timingSafeEqual(esperado, calculado);
}

/** Senha temporária legível (sem 0/O/l/1), para o admin repassar. */
export function senhaTemporaria(): string {
  const alfabeto = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const b = randomBytes(12);
  return [...b].map((x) => alfabeto[x % alfabeto.length]).join("").replace(/(.{4})(?!$)/g, "$1-");
}

export function senhaValida(senha: string): string | null {
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (!/[a-zA-Z]/.test(senha) || !/\d/.test(senha)) return "Use letras e números na senha.";
  return null;
}

/* ------------------------------------------------------------------ usuários */

export type Usuario = {
  id: number; email: string; nome: string; empresa: string | null; senha_hash: string;
  papel: "admin" | "usuario"; status: "pendente" | "ativo" | "bloqueado";
  trocar_senha: boolean; sessao_versao: number; criado_em: string; ultimo_acesso: string | null;
  termos_versao: string | null; termos_aceite_em: string | null;
};

export async function usuarioPorEmail(email: string): Promise<Usuario | undefined> {
  const [u] = await sql<Usuario[]>`
    SELECT * FROM ${T("usuarios")} WHERE lower(email) = lower(${email.trim()})`;
  return u;
}

export async function usuarioPorId(id: number): Promise<Usuario | undefined> {
  const [u] = await sql<Usuario[]>`SELECT * FROM ${T("usuarios")} WHERE id = ${id}`;
  return u;
}

/* ------------------------------------------------------------------ sessão */

export async function iniciarSessao(u: Usuario) {
  const token = await assinar({ uid: u.id, email: u.email, nome: u.nome, papel: u.papel, v: u.sessao_versao });
  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/",
    maxAge: DURACAO_SESSAO_DIAS * 24 * 3600,
  });
}

export async function encerrarSessao() {
  (await cookies()).delete(COOKIE_SESSAO);
}

/** Sessão do cookie (sem ir ao banco). Use para mostrar nome/menu. */
export async function sessaoAtual(): Promise<Sessao | null> {
  return verificar((await cookies()).get(COOKIE_SESSAO)?.value);
}

/**
 * Garante usuário ativo e registra a visita. Chame no topo de cada página de /app.
 * Confere o banco a cada página: bloquear alguém derruba o acesso na hora.
 */
export async function exigirUsuario(rota: string, opcoes: { admin?: boolean } = {}): Promise<Usuario> {
  const s = await sessaoAtual();
  if (!s) redirect(`/login?proximo=${encodeURIComponent(rota)}`);
  const u = await usuarioPorId(s.uid);
  if (!u || u.status !== "ativo" || u.sessao_versao !== s.v) redirect("/sair");
  // termos novos (ou nunca aceitos): aceite antes de qualquer outra tela
  if (u.termos_versao !== TERMOS_VERSAO && rota !== "/app/aceite") {
    redirect(`/app/aceite?proximo=${encodeURIComponent(rota)}`);
  }
  if (u.trocar_senha && rota !== "/app/conta" && rota !== "/app/aceite") redirect("/app/conta?trocar=1");
  if (opcoes.admin && u.papel !== "admin") redirect("/app");
  // grava o acesso depois de responder: não atrasa a página
  const { ip, ua } = await origem();
  after(() => registrarVisita(u, rota, ip, ua).catch((e) => console.error("registrarVisita", e)));
  return u;
}

/* ------------------------------------------------------------------ registro de acessos */

export async function origem() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
  return { ip, ua: h.get("user-agent")?.slice(0, 300) ?? null };
}

export async function registrarEvento(
  evento: string,
  dados: { usuario_id?: number | null; email?: string | null; rota?: string; detalhe?: string } = {},
) {
  const { ip, ua } = await origem();
  await sql`
    INSERT INTO ${T("acessos")} (usuario_id, email, evento, rota, detalhe, ip, user_agent)
    VALUES (${dados.usuario_id ?? null}, ${dados.email ?? null}, ${evento}, ${dados.rota ?? null},
            ${dados.detalhe ?? null}, ${ip}, ${ua})`;
}

/** Uma linha por usuário × página a cada 5 min (mudar filtro não enche o log). */
async function registrarVisita(u: Usuario, rota: string, ip: string | null, ua: string | null) {
  await sql`
    WITH ins AS (
      INSERT INTO ${T("acessos")} (usuario_id, email, evento, rota, ip, user_agent)
      SELECT ${u.id}, ${u.email}, 'pagina', ${rota}, ${ip}, ${ua}
      WHERE NOT EXISTS (
        SELECT 1 FROM ${T("acessos")}
        WHERE usuario_id = ${u.id} AND evento = 'pagina' AND rota = ${rota}
          AND criado_em > now() - interval '5 minutes')
      RETURNING 1)
    UPDATE ${T("usuarios")} SET ultimo_acesso = now() WHERE id = ${u.id}`;
}

/** Tentativas de login com erro nos últimos 15 min (trava força bruta). */
export async function falhasRecentes(email: string): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM ${T("acessos")}
    WHERE evento = 'login_falhou' AND lower(email) = lower(${email})
      AND criado_em > now() - interval '15 minutes'`;
  return n;
}
