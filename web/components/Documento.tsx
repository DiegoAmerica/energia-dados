import Link from "next/link";
import { Logo } from "./Logo";

/** Moldura das páginas jurídicas (termos e privacidade): leitura confortável no celular e no desktop. */
export default function Documento({ titulo, atualizado, children }: {
  titulo: string; atualizado: string; children: React.ReactNode;
}) {
  return (
    <div className="lp-brilho relative min-h-dvh overflow-hidden">
      <div className="lp-grade" />
      <header className="relative z-10 mx-auto flex w-full max-w-3xl items-center justify-between px-5 pb-5 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <Link href="/"><Logo tamanho={28} /></Link>
        <nav className="flex gap-4 text-sm text-muted">
          <Link href="/termos" className="hover:text-ink">Termos</Link>
          <Link href="/privacidade" className="hover:text-ink">Privacidade</Link>
        </nav>
      </header>
      <main className="relative z-10 mx-auto max-w-3xl px-5 pb-20">
        <article className="cartao doc p-6 sm:p-10">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{titulo}</h1>
          <p className="mt-1 text-sm text-muted">Versão de {atualizado}</p>
          <div className="mt-6">{children}</div>
        </article>
      </main>
    </div>
  );
}
