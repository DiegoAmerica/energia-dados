"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export type Opcao = { valor: string; rotulo: string };
export type CampoFiltro =
  | { tipo: "select"; nome: string; rotulo: string; valor: string; opcoes: Opcao[]; limpa?: string[] }
  | { tipo: "data"; nome: string; rotulo: string; valor: string; limpa?: string[] }
  | { tipo: "chips"; nome: string; rotulo: string; valor: string; opcoes: Opcao[]; limpa?: string[] };

/** Filtros que vivem na URL: cada mudança recarrega a página no servidor. */
export default function Filtros({ campos }: { campos: CampoFiltro[] }) {
  const router = useRouter();
  const rota = usePathname();
  const params = useSearchParams();
  const [carregando, iniciar] = useTransition();

  function mudar(campo: CampoFiltro, valor: string) {
    const p = new URLSearchParams(params.toString());
    p.set(campo.nome, valor);
    for (const n of campo.limpa ?? []) p.delete(n);   // filtros dependentes voltam ao padrão
    iniciar(() => router.replace(`${rota}?${p.toString()}`, { scroll: false }));
  }

  const base = "w-full rounded-xl border-0 bg-gray-100 px-3 py-2.5 text-[15px] text-gray-900 outline-none focus:ring-2 focus:ring-marca";

  return (
    <div className={`grid grid-cols-2 gap-3 transition-opacity md:grid-cols-4 ${carregando ? "opacity-60" : ""}`}>
      {campos.map((c) => (
        <Rotulo key={c.nome} chips={c.tipo === "chips"} texto={c.rotulo}>
          {c.tipo === "select" && (
            <select className={base} value={c.valor} onChange={(e) => mudar(c, e.target.value)}>
              {c.opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
            </select>
          )}
          {c.tipo === "data" && (
            <input type="date" className={base} value={c.valor}
                   onChange={(e) => e.target.value && mudar(c, e.target.value)} />
          )}
          {c.tipo === "chips" && (
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {c.opcoes.map((o) => (
                <button key={o.valor} type="button" onClick={() => mudar(c, o.valor)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium ${c.valor === o.valor
                    ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>
                  {o.rotulo}
                </button>
              ))}
            </div>
          )}
        </Rotulo>
      ))}
    </div>
  );
}

/** select/data ficam dentro de <label>; chips viram um grupo com nome próprio. */
function Rotulo({ chips, texto, children }: { chips: boolean; texto: string; children: React.ReactNode }) {
  if (!chips) {
    return <label><span className="rotulo mb-1 block">{texto}</span>{children}</label>;
  }
  return (
    <div role="group" aria-label={texto} className="col-span-2 md:col-span-4">
      <span className="rotulo mb-1 block">{texto}</span>{children}
    </div>
  );
}
