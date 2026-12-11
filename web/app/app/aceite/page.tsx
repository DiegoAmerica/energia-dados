import type { Metadata } from "next";
import Link from "next/link";
import { FormAceite } from "@/components/FormAuth";
import { exigirUsuario } from "@/lib/auth";
import { TERMOS_DATA } from "@/lib/legal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Termos de Uso e Privacidade" };

export default async function PaginaAceite({ searchParams }: { searchParams: Promise<{ proximo?: string }> }) {
  const u = await exigirUsuario("/app/aceite");
  const { proximo } = await searchParams;
  const novaVersao = !!u.termos_versao;
  return (
    <div className="mx-auto max-w-xl space-y-4 pt-2">
      <section className="cartao space-y-4 p-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {novaVersao ? "Atualizamos nossos termos" : "Termos de Uso e Privacidade"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {novaVersao
              ? `Publicamos uma nova versão (${TERMOS_DATA}). Para continuar usando o painel, leia e aceite.`
              : "Para continuar usando o painel, leia e aceite os documentos abaixo."}
          </p>
        </div>
        <ul className="space-y-2 text-sm">
          <li><Link href="/termos" target="_blank" className="flex items-center justify-between rounded-xl border border-line px-4 py-3 hover:bg-[var(--surface-2)]">
            <span><b>Termos de Uso</b><span className="block text-xs text-muted">Regras de acesso, confidencialidade das cotações, responsabilidades</span></span>
            <span aria-hidden className="text-muted">↗</span></Link></li>
          <li><Link href="/privacidade" target="_blank" className="flex items-center justify-between rounded-xl border border-line px-4 py-3 hover:bg-[var(--surface-2)]">
            <span><b>Política de Privacidade</b><span className="block text-xs text-muted">Quais dados tratamos, por quê, por quanto tempo e seus direitos (LGPD)</span></span>
            <span aria-hidden className="text-muted">↗</span></Link></li>
        </ul>
        <FormAceite proximo={proximo && proximo.startsWith("/app") && proximo !== "/app/aceite" ? proximo : "/app"} />
      </section>
    </div>
  );
}
