import { NOME_SUB, num } from "@/lib/format";
import type { TabelaSub } from "@/lib/tabela-precos";

export const NOME_TIPO: Record<string, string> = {
  CONV: "Convencional", I50: "Incentivada 50%", I100: "Incentivada 100%", I0: "Incentivada 0%", CQ5: "CQ5",
};
const rs = (v: number | null) => (v == null ? "—" : `R$ ${num(v)}`);

/** Tabela ano × tipo de um submercado, com o fornecedor de melhor média em cada coluna. */
export default function TabelaPrecos({ t }: { t: TabelaSub }) {
  return (
    <section className="cartao overflow-hidden">
      <h3 className="bg-gradient-to-r from-azul to-ciano px-4 py-2 text-center text-sm font-bold tracking-wide text-sobre-grad">
        {(NOME_SUB[t.submercado] ?? t.submercado).toUpperCase()} (R$/MWh)
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-[13px]">
          <thead>
            <tr className="bg-[var(--surface-2)] text-xs">
              <th className="sticky left-0 bg-solido-2 px-2.5 py-2 text-left font-semibold">Ano</th>
              {t.colunas.map((c) => (
                <th key={c.tipo} className="px-2.5 py-2 text-right font-semibold leading-tight">
                  {(NOME_TIPO[c.tipo] ?? c.tipo).replace("Incentivada ", "Incent. ")}
                  <span className="block text-[11px] font-medium text-ciano">{c.fornecedor ?? "—"}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {t.anos.map((ano, i) => (
              <tr key={ano} className="hover:bg-[var(--surface-2)]">
                <td className="sticky left-0 bg-solido px-2.5 py-2 font-medium num">{ano}</td>
                {t.colunas.map((c) => (
                  <td key={c.tipo} className="px-2.5 py-2 text-right num">{rs(c.anos[i])}</td>
                ))}
              </tr>
            ))}
            <tr className="bg-[var(--surface-2)] font-semibold">
              <td className="sticky left-0 bg-solido-3 px-2.5 py-2">Média</td>
              {t.colunas.map((c) => (
                <td key={c.tipo} className="px-2.5 py-2 text-right num">
                  {rs(c.media)}
                  {c.cobertura > 0 && c.cobertura < t.anos.length && (
                    <span className="block text-[10px] font-normal text-ambar">{c.cobertura} de {t.anos.length} anos</span>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <details className="border-t border-line px-4 py-2 text-xs text-muted">
        <summary className="cursor-pointer select-none">comparar fornecedores (média no período)</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {t.colunas.map((c) => (
            <div key={c.tipo}>
              <p className="font-medium text-ink-2">{NOME_TIPO[c.tipo] ?? c.tipo}</p>
              <ul className="mt-0.5 space-y-0.5">
                {c.concorrentes.map((f) => (
                  <li key={f.fornecedor} className="flex justify-between gap-3">
                    <span className={f.fornecedor === c.fornecedor ? "text-ciano" : ""}>{f.fornecedor}</span>
                    <span className="num">
                      {num(f.media)}{f.cobertura < t.anos.length ? ` · ${f.cobertura}/${t.anos.length} anos` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
