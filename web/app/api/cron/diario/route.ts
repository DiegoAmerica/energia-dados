import { NextResponse } from "next/server";
import { avisarPrecos } from "@/lib/avisos-precos";
import { avisarReajustes } from "@/lib/avisos-reajustes";
import { hojeBR } from "@/lib/format";

// Chamada pela Vercel todo dia de manhã (vercel.json → crons):
//  1) avisos de reajuste das distribuidoras seguidas;
//  2) resumo com o melhor preço por ano de cada tipo de energia.
// Rodar de novo no mesmo dia não duplica nada.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  const hoje = hojeBR();
  const resultado: Record<string, unknown> = { hoje };
  for (const [nome, fn] of [["reajustes", avisarReajustes], ["precos", avisarPrecos]] as const) {
    try { resultado[nome] = await fn(hoje); }
    catch (e) { console.error(`cron ${nome}`, e); resultado[nome] = { erro: (e as Error).message }; }
  }
  return NextResponse.json(resultado);
}
