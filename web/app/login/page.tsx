import type { Metadata } from "next";
import { FormLogin } from "@/components/FormAuth";
import TelaAuth from "@/components/TelaAuth";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaLogin({ searchParams }: { searchParams: Promise<{ proximo?: string }> }) {
  const { proximo } = await searchParams;
  return (
    <TelaAuth titulo="Entrar" subtitulo="Acesse o painel de tarifas, PLD e preços.">
      <FormLogin proximo={proximo} />
    </TelaAuth>
  );
}
