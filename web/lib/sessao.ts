// Token de sessão (JWT assinado). Sem "server-only": também roda no middleware (edge).
import { SignJWT, jwtVerify } from "jose";

export const COOKIE_SESSAO = "energia_sessao";
export const DURACAO_SESSAO_DIAS = 7;

export type Sessao = { uid: number; email: string; nome: string; papel: "admin" | "usuario"; v: number };

function chave() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET ausente ou curto (mínimo 32 caracteres)");
  return new TextEncoder().encode(s);
}

export async function assinar(s: Sessao): Promise<string> {
  return new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DURACAO_SESSAO_DIAS}d`)
    .sign(chave());
}

export async function verificar(token: string | undefined): Promise<Sessao | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, chave(), { algorithms: ["HS256"] });
    return payload as unknown as Sessao;
  } catch {
    return null;
  }
}
