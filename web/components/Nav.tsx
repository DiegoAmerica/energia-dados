"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  { href: "/", rotulo: "Tarifas", icone: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6zm6-3v15m6-12v15" },
  { href: "/pld", rotulo: "PLD", icone: "M3 17l5-6 4 3 6-8 3 3M3 21h18" },
  { href: "/precos", rotulo: "Preços", icone: "M12 3v18M17 7.5c0-1.9-2.2-3-5-3s-5 1.1-5 3 2.2 2.6 5 3.5 5 1.6 5 3.5-2.2 3-5 3-5-1.1-5-3" },
];

function Icone({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor"
         strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
  );
}

export default function Nav() {
  const rota = usePathname();
  const ativo = (href: string) => (href === "/" ? rota === "/" : rota.startsWith(href));
  return (
    <>
      {/* topo (desktop) */}
      <header className="sticky top-0 z-20 hidden border-b border-black/5 bg-white/80 backdrop-blur md:block">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
          <span className="flex items-center gap-2 font-semibold">
            <span className="text-marca">⚡</span> Energia · Dados
          </span>
          <nav className="flex gap-1">
            {ITENS.map((i) => (
              <Link key={i.href} href={i.href}
                className={`rounded-lg px-3 py-1.5 text-sm ${ativo(i.href)
                  ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
                {i.rotulo}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      {/* barra inferior (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-black/5 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-3">
          {ITENS.map((i) => (
            <Link key={i.href} href={i.href}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${ativo(i.href)
                ? "text-gray-900" : "text-gray-400"}`}>
              <Icone d={i.icone} />
              {i.rotulo}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
