import { NextResponse, type NextRequest } from "next/server";

// Login simples (Basic Auth) para o site inteiro. As cotações de fornecedores
// são confidenciais, então em produção SITE_PASSWORD deve estar definido.
export function middleware(req: NextRequest) {
  const senha = process.env.SITE_PASSWORD;
  if (!senha) return NextResponse.next();

  const usuario = process.env.SITE_USER || "admin";
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Basic ")) {
    const [u, p] = atob(auth.slice(6)).split(":");
    if (u === usuario && p === senha) return NextResponse.next();
  }
  return new NextResponse("Acesso restrito", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="energia", charset="UTF-8"' },
  });
}

export const config = {
  // manifest e ícones ficam livres para o "Adicionar à tela inicial" funcionar
  matcher: ["/((?!_next/static|_next/image|manifest.webmanifest|icon.*|apple-icon.*).*)"],
};
