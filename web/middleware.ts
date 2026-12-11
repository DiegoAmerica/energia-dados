import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, verificar } from "@/lib/sessao";

// /app/* exige sessão válida. Quem já está logado e abre /login vai direto para o painel.
// A checagem completa (usuário ativo, admin, sessão revogada) acontece em cada página,
// em exigirUsuario(): aqui só barramos quem nem tem token.
export async function middleware(req: NextRequest) {
  const sessao = await verificar(req.cookies.get(COOKIE_SESSAO)?.value);
  const { pathname, search } = req.nextUrl;

  if (pathname.startsWith("/app") && !sessao) {
    const url = new URL("/login", req.url);
    url.searchParams.set("proximo", pathname + search);
    return NextResponse.redirect(url);
  }
  if ((pathname === "/login" || pathname === "/solicitar-acesso") && sessao) {
    return NextResponse.redirect(new URL("/app", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*", "/login", "/solicitar-acesso"] };
