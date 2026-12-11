import { NextResponse } from "next/server";
import { encerrarSessao, registrarEvento, sessaoAtual } from "@/lib/auth";

// GET /sair: encerra a sessão e volta para o login.
// Também é o destino quando a sessão foi revogada (usuário bloqueado).
export async function GET(req: Request) {
  const s = await sessaoAtual();
  if (s) await registrarEvento("logout", { usuario_id: s.uid, email: s.email });
  await encerrarSessao();
  return NextResponse.redirect(new URL("/login", req.url));
}
