import Filtros from "@/components/Filtros";
import GraficoPrecos from "@/components/GraficoPrecos";
import { Vazio } from "@/components/ui";
import { NOME_SUB, dataBR, num } from "@/lib/format";
import { cotacoes, opcoesPrecos, pldMensal, type Cotacao } from "@/lib/queries";

import { exigirUsuario } from "@/lib/auth";

export const dynamic = "force-dynamic";

const TIPOS: Record<string, string> = {
  CONV: "Convencional", I50: "Incentivada 50%", I100: "Incentivada 100%", I0: "Incentivada 0%", CQ5: "CQ5",
};
const JANELAS = ["30", "60", "90", "180", "365"];
const SEGMENTOS: Record<string, string> = { atacado: "Atacado", varejo: "Varejo" };

export default async function PaginaPrecos({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await exigirUsuario("/app/precos");
  const sp = await searchParams;
  const opcoes = await opcoesPrecos();
  if (!opcoes.length) {
    return <Vazio titulo="Nenhuma cotação ainda"
                  texto="Envie as cotações para o Claude, salve o CSV em data/precos/ e faça push." />;
  }

  const segmentos = [...new Set(opcoes.map((o) => o.segmento))].sort();
  const segmento = sp.seg && segmentos.includes(sp.seg) ? sp.seg : segmentos.includes("atacado") ? "atacado" : segmentos[0];
  const doSeg = opcoes.filter((o) => o.segmento === segmento);
  const subs = [...new Set(doSeg.map((o) => o.submercado))];
  const sub = sp.sub && subs.includes(sp.sub) ? sp.sub : subs.includes("SE/CO") ? "SE/CO" : subs[0];
  const tipos = doSeg.filter((o) => o.submercado === sub).map((o) => o.tipo_energia);
  const tipo = sp.tipo && tipos.includes(sp.tipo) ? sp.tipo : tipos.includes("CONV") ? "CONV" : tipos[0];
  const janela = sp.dias && JANELAS.includes(sp.dias) ? sp.dias : "60";

  const [lista, mensal] = await Promise.all([cotacoes(segmento, sub, tipo, Number(janela)), pldMensal()]);

  // última cotação de cada fornecedor × produto
  const chave = (c: Cotacao) => `${c.fornecedor}|${c.produto}`;
  const ultimas = new Map<string, Cotacao>();
  for (const c of lista) ultimas.set(chave(c), c);           // lista vem ordenada por data
  const produtos = [...new Map([...ultimas.values()]
    .sort((a, b) => a.periodo_inicio.localeCompare(b.periodo_inicio) || a.periodo_fim.localeCompare(b.periodo_fim))
    .map((c) => [c.produto, c])).keys()];
  const fornecedores = [...new Set([...ultimas.values()].map((c) => c.fornecedor))].sort();
  const melhor = (p: string) => [...ultimas.values()].filter((c) => c.produto === p)
    .sort((a, b) => a.preco - b.preco);

  const produto = sp.produto && produtos.includes(sp.produto) ? sp.produto : produtos[0];
  const historico = lista.filter((c) => c.produto === produto);
  const pld12 = mensal.filter((m) => m.submercado === sub).slice(-12);
  const pldRef = pld12.length
    ? { valor: pld12.reduce((a, m) => a + m.pld_medio, 0) / pld12.length, rotulo: `PLD 12m ${num(pld12.reduce((a, m) => a + m.pld_medio, 0) / pld12.length, 0)}` }
    : undefined;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Preços de fornecedores</h1>
        <p className="text-sm text-muted">
          {SEGMENTOS[segmento] ?? segmento} · {NOME_SUB[sub] ?? sub} · {TIPOS[tipo] ?? tipo} · R$/MWh
        </p>
      </div>

      <section className="cartao p-4">
        <Filtros campos={[
          ...(segmentos.length > 1 ? [{ tipo: "chips" as const, nome: "seg", rotulo: "Segmento", valor: segmento,
            limpa: ["sub", "tipo", "produto"],
            opcoes: segmentos.map((g) => ({ valor: g, rotulo: SEGMENTOS[g] ?? g })) }] : []),
          { tipo: "chips", nome: "sub", rotulo: "Submercado", valor: sub, limpa: ["tipo", "produto"],
            opcoes: subs.map((s) => ({ valor: s, rotulo: NOME_SUB[s] ?? s })) },
          { tipo: "chips", nome: "tipo", rotulo: "Tipo de energia", valor: tipo, limpa: ["produto"],
            opcoes: tipos.map((t) => ({ valor: t, rotulo: TIPOS[t] ?? t })) },
          { tipo: "chips", nome: "dias", rotulo: "Cotações dos últimos", valor: janela,
            opcoes: JANELAS.map((j) => ({ valor: j, rotulo: `${j} dias` })) },
        ]} />
      </section>

      {!lista.length ? (
        <Vazio titulo="Sem cotações nesse recorte" texto="Aumente a janela de dias ou troque o filtro." />
      ) : (
        <>
          <section>
            <p className="rotulo mb-2">Melhor preço por produto</p>
            <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-4 md:px-0 lg:grid-cols-6">
              {produtos.map((p) => {
                const ord = melhor(p);
                const top = ord[0];
                return (
                  <a key={p} href={`?${new URLSearchParams({ seg: segmento, sub, tipo, dias: janela, produto: p })}#evolucao`}
                     className={`cartao min-w-[44%] snap-start p-3 md:min-w-0 ${p === produto ? "ring-2 ring-ciano" : ""}`}>
                    <p className="rotulo">{p}</p>
                    <p className="text-2xl font-semibold num">{num(top.preco)}</p>
                    <p className="truncate text-xs text-muted">{top.fornecedor} · {dataBR(top.data_cotacao).slice(0, 5)}</p>
                    {ord.length > 1 && (
                      <p className="text-xs text-muted">spread {num(ord.at(-1)!.preco - top.preco)} · {ord.length} forn.</p>
                    )}
                  </a>
                );
              })}
            </div>
          </section>

          <section className="cartao p-4">
            <h2 className="mb-3 font-semibold">Última cotação de cada fornecedor</h2>
            <div className="-mx-4 overflow-x-auto px-4">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="sticky left-0 bg-[#0b111c] py-1.5 pr-3 font-medium">Fornecedor</th>
                    {produtos.map((p) => <th key={p} className="px-2 py-1.5 text-right font-medium">{p}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {fornecedores.map((f) => (
                    <tr key={f}>
                      <td className="sticky left-0 bg-[#0b111c] py-2 pr-3 font-medium">{f}</td>
                      {produtos.map((p) => {
                        const c = ultimas.get(`${f}|${p}`);
                        const min = melhor(p)[0]?.preco;
                        return (
                          <td key={p} className={`px-2 py-2 text-right num ${c && c.preco === min ? "font-semibold text-pos" : ""}`}>
                            {c ? num(c.preco) : "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted">Em verde, o menor preço do produto.</p>
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section id="evolucao" className="cartao scroll-mt-20 p-3">
            <h2 className="px-1 font-semibold">Evolução · {produto}</h2>
            <GraficoPrecos dados={historico} pldRef={pldRef} />
          </section>

          <section className="cartao p-4 lg:flex lg:max-h-[420px] lg:flex-col">
            <h2 className="mb-2 font-semibold">Cotações recentes</h2>
            <ul className="divide-y divide-white/5 text-sm lg:overflow-y-auto lg:pr-1">
              {[...lista].reverse().slice(0, 30).map((c, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate"><span className="font-medium">{c.fornecedor}</span> · {c.produto}</p>
                    <p className="truncate text-xs text-muted">
                      {dataBR(c.data_cotacao)}{c.flexibilidade ? ` · flex ${c.flexibilidade}` : ""}
                      {c.modulacao ? ` · ${c.modulacao}` : ""}{c.origem ? ` · ${c.origem}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold num">{num(c.preco)}</span>
                </li>
              ))}
            </ul>
          </section>
          </div>
        </>
      )}
    </div>
  );
}
