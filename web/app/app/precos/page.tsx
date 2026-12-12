import Atualizacao from "@/components/Atualizacao";
import Filtros from "@/components/Filtros";
import GraficoPrecos from "@/components/GraficoPrecos";
import { Vazio } from "@/components/ui";
import { NOME_SUB, dataBR, hojeBR, num } from "@/lib/format";
import { cotacoes, cotacoesSegmento, opcoesPrecos, pldMensal, type Cotacao } from "@/lib/queries";
import { montarTabelas } from "@/lib/tabela-precos";
import TabelaPrecos from "@/components/TabelaPrecos";
import AvisoPrecos from "@/components/AvisoPrecos";
import AvisosPush from "@/components/AvisosPush";
import { prefPrecos } from "@/lib/avisos-precos";

import { exigirUsuario } from "@/lib/auth";

export const dynamic = "force-dynamic";

const TIPOS: Record<string, string> = {
  CONV: "Convencional", I50: "Incentivada 50%", I100: "Incentivada 100%", I0: "Incentivada 0%", CQ5: "CQ5",
};
const JANELAS = ["30", "60", "90", "180", "365"];
const SEGMENTOS: Record<string, string> = { atacado: "Atacado", varejo: "Varejo" };

export default async function PaginaPrecos({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await exigirUsuario("/app/precos");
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

  const [lista, mensal, doSegmento, pref] = await Promise.all([
    cotacoes(segmento, sub, tipo, Number(janela)), pldMensal(), cotacoesSegmento(segmento, Number(janela)),
    prefPrecos(u.id),
  ]);
  const anoVigente = Number(hojeBR().slice(0, 4));
  const tabelas = montarTabelas(doSegmento, anoVigente, 5);

  // última cotação de cada fornecedor × produto
  const chave = (c: Cotacao) => `${c.fornecedor}|${c.produto}`;
  const ultimas = new Map<string, Cotacao>();
  for (const c of lista) ultimas.set(chave(c), c);           // lista vem ordenada por data
  // ordem: meses → trimestres → semestres → anos → faixas de anos; dentro de cada grupo, por data
  const duracao = (c: Cotacao) => {
    const [a1, m1] = c.periodo_inicio.split("-").map(Number);
    const [a2, m2] = c.periodo_fim.split("-").map(Number);
    return (a2 - a1) * 12 + (m2 - m1) + 1;
  };
  const grupo = (c: Cotacao) => { const d = duracao(c); return d <= 1 ? 0 : d <= 3 ? 1 : d <= 6 ? 2 : d <= 12 ? 3 : 4; };
  const produtos = [...new Map([...ultimas.values()]
    .sort((a, b) => grupo(a) - grupo(b) || a.periodo_inicio.localeCompare(b.periodo_inicio) || duracao(a) - duracao(b))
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
          {SEGMENTOS[segmento] ?? segmento} · {anoVigente} a {anoVigente + 4} · R$/MWh
        </p>
        <div className="mt-1.5"><Atualizacao fonte="precos" /></div>
      </div>

      <section className="cartao p-4">
        <Filtros campos={[
          ...(segmentos.length > 1 ? [{ tipo: "chips" as const, nome: "seg", rotulo: "Segmento", valor: segmento,
            limpa: ["sub", "tipo", "produto"],
            opcoes: segmentos.map((g) => ({ valor: g, rotulo: SEGMENTOS[g] ?? g })) }] : []),
          { tipo: "chips", nome: "dias", rotulo: "Cotações dos últimos", valor: janela,
            opcoes: JANELAS.map((j) => ({ valor: j, rotulo: `${j} dias` })) },
        ]} />
      </section>

      {!lista.length ? (
        <Vazio titulo="Sem cotações nesse recorte" texto="Aumente a janela de dias ou troque o filtro." />
      ) : (
        <>
          <section className="space-y-3">
            <p className="text-xs text-muted">
              Cada coluna mostra o fornecedor com a <b className="text-ink-2">menor média de {anoVigente} a {anoVigente + 4}</b>,
              entre os que cotaram todos os anos. Preço anual = produto anual ou, sem ele, a média dos produtos
              menores dentro do ano (meses, trimestres, semestres). Considera a cotação mais recente de cada fornecedor.
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              {tabelas.map((t) => <TabelaPrecos key={t.submercado} t={t} />)}
            </div>
          </section>

          <section className="cartao space-y-3 p-4">
            <h2 className="font-semibold">Detalhe por produto</h2>
            <Filtros campos={[
              { tipo: "chips", nome: "sub", rotulo: "Submercado", valor: sub, limpa: ["tipo", "produto"],
                opcoes: subs.map((s) => ({ valor: s, rotulo: NOME_SUB[s] ?? s })) },
              { tipo: "chips", nome: "tipo", rotulo: "Tipo de energia", valor: tipo, limpa: ["produto"],
                opcoes: tipos.map((t) => ({ valor: t, rotulo: TIPOS[t] ?? t })) },
              { tipo: "select", nome: "produto", rotulo: "Produto no gráfico", valor: produto ?? "",
                opcoes: produtos.map((p) => ({ valor: p, rotulo: p })) },
            ]} />
          </section>

          <section className="cartao p-4">
            <h2 className="mb-3 font-semibold">Última cotação de cada fornecedor</h2>
            <div className="-mx-4 overflow-x-auto px-4">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="sticky left-0 bg-solido py-1.5 pr-3 font-medium">Fornecedor</th>
                    {produtos.map((p) => <th key={p} className="px-2 py-1.5 text-right font-medium">{p}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {fornecedores.map((f) => (
                    <tr key={f}>
                      <td className="sticky left-0 bg-solido py-2 pr-3 font-medium">{f}</td>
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
            <ul className="divide-y divide-[var(--line)] text-sm lg:overflow-y-auto lg:pr-1">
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
      <AvisosPush chavePublica={process.env.VAPID_PUBLIC_KEY ?? ""}
                  descricao="Ative neste aparelho para receber o resumo diário de preços e os avisos de reajuste." />
      <AvisoPrecos ativo={pref.ativo} segmento={pref.segmento} submercados={pref.submercados} />
    </div>
  );
}
