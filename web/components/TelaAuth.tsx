import Link from "next/link";
import { Logo } from "./Logo";

/** Moldura das telas de login e solicitação: fundo com grade e brilho, cartão de vidro. */
export default function TelaAuth({ titulo, subtitulo, children }: {
  titulo: string; subtitulo: string; children: React.ReactNode;
}) {
  return (
    <div className="lp-brilho relative flex min-h-dvh flex-col overflow-hidden">
      <div className="lp-grade" />
      <header className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-5 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <Link href="/"><Logo tamanho={30} /></Link>
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-5 pb-16">
        <div className="cartao w-full max-w-md p-6 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight">{titulo}</h1>
          <p className="mb-6 mt-1 text-sm text-muted">{subtitulo}</p>
          {children}
        </div>
      </main>
      <footer className="relative z-10 flex justify-center gap-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-xs text-muted">
        <Link href="/termos" className="hover:text-ink">Termos de Uso</Link>
        <Link href="/privacidade" className="hover:text-ink">Política de Privacidade</Link>
      </footer>
    </div>
  );
}
