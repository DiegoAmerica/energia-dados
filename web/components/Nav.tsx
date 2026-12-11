"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BRAND } from "@/lib/brand";
import { LogoMarca } from "./Logo";

const ICONES = {
  tarifas: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6zm6-3v15m6-12v15",
  pld: "M3 17l5-6 4 3 6-8 3 3M3 21h18",
  precos: "M12 3v18M17 7.5c0-1.9-2.2-3-5-3s-5 1.1-5 3 2.2 2.6 5 3.5 5 1.6 5 3.5-2.2 3-5 3-5-1.1-5-3",
  admin: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3zm-3 9l2 2 4-4",
};

function Icone({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor"
         strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
  );
}

function BotaoTema({ inicial }: { inicial: "claro" | "escuro" }) {
  const [tema, setTema] = useState(inicial);
  function trocar() {
    const novo = tema === "claro" ? "escuro" : "claro";
    document.getElementById("tema-raiz")?.setAttribute("data-tema", novo);
    document.cookie = `tema=${novo}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setTema(novo);
    window.dispatchEvent(new Event("tema"));          // gráficos se redesenham
  }
  const claro = tema === "claro";
  return (
    <button type="button" onClick={trocar} title={claro ? "Usar tema escuro" : "Usar tema claro"}
      aria-label={claro ? "Usar tema escuro" : "Usar tema claro"}
      className="grid h-9 w-9 place-items-center rounded-full border border-line text-muted transition hover:bg-[var(--surface-2)] hover:text-ink">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {claro
          ? <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
          : <path d="M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7l1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2l-1.4-1.4M12 17a5 5 0 100-10 5 5 0 000 10z" />}
      </svg>
    </button>
  );
}

export default function Nav({ nome, admin, temaInicial }: { nome: string; admin: boolean; temaInicial: "claro" | "escuro" }) {
  const rota = usePathname();
  const itens = [
    { href: "/app", rotulo: "Tarifas", icone: ICONES.tarifas },
    { href: "/app/pld", rotulo: "PLD", icone: ICONES.pld },
    { href: "/app/precos", rotulo: "Preços", icone: ICONES.precos },
    ...(admin ? [{ href: "/app/admin", rotulo: "Admin", icone: ICONES.admin }] : []),
  ];
  const ativo = (href: string) =>
    href === "/app" ? rota === "/app" || rota.startsWith("/app/reajustes") || rota.startsWith("/app/bandeiras") || rota.startsWith("/app/tributos") : rota.startsWith(href);
  const primeiroNome = nome.split(" ")[0];

  return (
    <>
      {/* pt = altura da barra de status do celular (app instalado): nada fica escondido atrás dela */}
      <header className="sticky top-0 z-30 border-b border-line bg-[var(--barra)] pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
          {/* um só logo (dois SVGs com o mesmo gradiente se atrapalham quando um está oculto) */}
          <Link href="/app" className="inline-flex items-center gap-2.5">
            <LogoMarca tamanho={30} />
            <span className="hidden text-[17px] font-bold tracking-tight md:inline">{BRAND.nome}</span>
          </Link>
          <nav className="hidden gap-1 md:flex">
            {itens.map((i) => (
              <Link key={i.href} href={i.href}
                className={`rounded-lg px-3 py-1.5 text-sm transition ${ativo(i.href)
                  ? "bg-[var(--surface-2)] text-ink" : "text-muted hover:bg-[var(--surface-2)] hover:text-ink"}`}>
                {i.rotulo}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <BotaoTema inicial={temaInicial} />
            <Link href="/app/conta" title="Minha conta"
              className={`flex items-center gap-2 rounded-full border border-line px-1.5 py-1 text-sm transition hover:bg-[var(--surface-2)] ${rota === "/app/conta" ? "bg-[var(--surface-2)]" : ""}`}>
              <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-azul to-ciano text-xs font-bold text-sobre-grad">
                {primeiroNome.slice(0, 1).toUpperCase() || "?"}
              </span>
              <span className="hidden pr-1.5 sm:inline">{primeiroNome}</span>
            </Link>
            <a href="/sair" className="rounded-lg px-2 py-1.5 text-sm text-muted transition hover:text-ink">Sair</a>
          </div>
        </div>
      </header>

      {/* barra inferior (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-[var(--barra-baixo)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className={`grid ${admin ? "grid-cols-4" : "grid-cols-3"}`}>
          {itens.map((i) => (
            <Link key={i.href} href={i.href}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition ${ativo(i.href)
                ? "text-ciano" : "text-muted"}`}>
              <Icone d={i.icone} />
              {i.rotulo}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
