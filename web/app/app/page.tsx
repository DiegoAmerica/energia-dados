import Atualizacao from "@/components/Atualizacao";
import AbasTarifas from "@/components/AbasTarifas";
import Filtros, { type CampoFiltro } from "@/components/Filtros";
import GraficoHistorico from "@/components/GraficoHistorico";
import MapaTarifas from "@/components/MapaTarifas";
import { Kpi, Vazio } from "@/components/ui";
import {
  COMPONENTES, ESTATISTICAS, dataBR, hojeBR, num, type Componente, type Estatistica,
} from "@/lib/format";
import { combosVigentes, distribuidorasVigentes, tarifaPorUF } from "@/lib/queries";
import {
  distribuidorasComTarifa, historicoDistribuidora, listarReajustes, tarifasDaDistribuidora,
} from "@/lib/queries-reajustes";

import { exigirUsuario } from "@/lib/auth";
import Link from "next/link";
import { listarBandeiras } from "@/lib/bandeiras";
import { corBandeira, mesExtenso } from "@/lib/cores-bandeira";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | undefined>>;

const escolher = (lista: string[], pedido?: string, preferido?: string) =>
  pedido && lista.includes(pedido) ? pedido
    : preferido && lista.includes(preferido) ? preferido : lista[0];

export default async function PaginaTarifas({ searchParams }: { searchParams: SP }) {
  await exigirUsuario("/app");
  const sp = await searchParams;
  const dia = sp.dia && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia) ? sp.dia : hojeBR();

  const combos = await combosVigentes(dia);
  if (!combos.length) {
    return <Vazio titulo="Sem tarifas vigentes nessa data"
                  texto="Rode a ETL de tarifas (python -m energia tarifas) ou escolha outra data." />;
  }

  const uniq = (xs: string[]) => [...new Set(xs)];
  const tipo = escolher(uniq(combos.map((c) => c.tipo_tarifa)), sp.tipo, "-");
  const classes = uniq(combos.filter((c) => c.tipo_tarifa === tipo).map((c) => c.classe_tensao));
  const classe = escolher(classes, sp.classe, "A4");
  const mods = uniq(combos.filter((c) => c.tipo_tarifa === tipo && c.classe_tensao === classe)
    .map((c) => c.mod_tarifaria));
  const mod = escolher(mods, sp.mod, "Verde");
  const comp = (sp.comp && sp.comp in COMPONENTES ? sp.comp : "tusd_encargos_fp") as Componente;
  const est = (sp.est && sp.est in ESTATISTICAS ? sp.est : "avg") as Estatistica;
  const uf = sp.uf && /^[A-Z]{2}$/.test(sp.uf) ? sp.uf : undefined;
  const { rotulo, unidade } = COMPONENTES[comp];

  const filtro = { dia, tipo, classe, mod, comp };
  const opcoesDist = await distribuidorasComTarifa();
  const dist = sp.dist && opcoesDist.some((o) => o.sigla === sp.dist) ? sp.dist : "";
  const [porUf, lista, daDist, historico, reaj, bandeiras] = await Promise.all([
    tarifaPorUF(filtro, est),
    distribuidorasVigentes(filtro, uf),
    dist ? tarifasDaDistribuidora(dist, dia, tipo) : Promise.resolve([]),
    dist ? historicoDistribuidora(dist, classe, mod, tipo, comp) : Promise.resolve([]),
    dist ? listarReajustes(hojeBR(), undefined, dist) : Promise.resolve([]),
    listarBandeiras().catch(() => []),
  ]);
  // bandeira do mês; se a ANEEL ainda não publicou, a última disponível
  const bandeiraMes = [...bandeiras].reverse().find((b) => b.competencia <= `${hojeBR().slice(0, 7)}-01`);
  const infoDist = opcoesDist.find((o) => o.sigla === dist);
  const rotuloDist = (o: { sigla: string; nome: string | null; uf: string | null }) =>
    `${o.nome && !o.nome.startsWith("Cooperativa") && o.nome !== o.sigla ? o.nome : o.sigla}${o.uf ? ` · ${o.uf}` : ""}`;

  const campos: CampoFiltro[] = [
    { tipo: "select", nome: "dist", rotulo: "Distribuidora", valor: dist,
      opcoes: [{ valor: "", rotulo: "Todas" }, ...opcoesDist.map((o) => ({ valor: o.sigla, rotulo: rotuloDist(o) }))] },
    { tipo: "data", nome: "dia", rotulo: "Vigente em", valor: dia },
    { tipo: "select", nome: "tipo", rotulo: "Tipo de tarifa", valor: tipo, limpa: ["classe", "mod"],
      opcoes: uniq(combos.map((c) => c.tipo_tarifa)).map((t) => ({ valor: t, rotulo: t === "-" ? "Convencional" : t })) },
    { tipo: "select", nome: "classe", rotulo: "Classe de tensão", valor: classe, limpa: ["mod"],
      opcoes: classes.map((c) => ({ valor: c, rotulo: c })) },
    { tipo: "select", nome: "mod", rotulo: "Modalidade", valor: mod,
      opcoes: mods.map((m) => ({ valor: m, rotulo: m })) },
    { tipo: "chips", nome: "comp", rotulo: "Componente", valor: comp,
      opcoes: Object.entries(COMPONENTES).map(([k, v]) => ({ valor: k, rotulo: v.rotulo })) },
    { tipo: "chips", nome: "est", rotulo: "Valor do estado", valor: est,
      opcoes: Object.entries(ESTATISTICAS).map(([k, v]) => ({ valor: k, rotulo: v })) },
  ];

  const media = porUf.length ? porUf.reduce((s, d) => s + d.valor, 0) / porUf.length : null;
  const semUf = lista.filter((l) => !l.uf).length;
  const maxValor = Math.max(...porUf.map((d) => d.valor), 1);

  const linkUf = (u?: string) =>
    `?${new URLSearchParams(u ? { ...cleanSp(sp), uf: u } : cleanSp(sp, ["uf"]))}#distribuidoras`;
  const linkComp = (c: string) => `?${new URLSearchParams({ ...cleanSp(sp), comp: c })}#distribuidoras`;

  return (
    <div className="space-y-4">
      <AbasTarifas ativa="mapa" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tarifas por estado</h1>
          <p className="text-sm text-muted">
            {rotulo} · {classe} {mod} · {tipo === "-" ? "convencional" : tipo} · {dataBR(dia)}
          </p>
          <div className="mt-1.5"><Atualizacao fonte="tarifas" /></div>
        </div>
        {bandeiraMes && (
          <Link href="/app/bandeiras" title="Ver bandeiras mês a mês"
                className="inline-flex items-center gap-2 rounded-full border border-line bg-[var(--surface-2)] py-1 pl-1 pr-3 text-sm transition hover:border-[var(--ink)]/30">
            <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  style={{ background: corBandeira(bandeiraMes.codigo).cor, color: corBandeira(bandeiraMes.codigo).texto }}>
              {corBandeira(bandeiraMes.codigo).nome}
            </span>
            <span className="text-muted">
              Bandeira de {mesExtenso(bandeiraMes.competencia).split(" de ")[0]}
              {bandeiraMes.adicional > 0 && <> · <b className="text-ink num">R$ {num(bandeiraMes.adicional)}</b>/MWh</>}
            </span>
          </Link>
        )}
      </div>

      {/* celular: filtros recolhidos */}
      <details className="cartao group p-4 md:hidden [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between">
          <span className="font-semibold">Filtros</span>
          <span className="truncate pl-3 text-sm text-muted">
            {classe} · {mod} · {rotulo} <span className="inline-block transition group-open:rotate-180">▾</span>
          </span>
        </summary>
        <div className="mt-4"><Filtros campos={campos} /></div>
      </details>
      {/* desktop: filtros sempre abertos */}
      <section className="cartao hidden p-4 md:block"><Filtros campos={campos} /></section>

      {dist && infoDist && (
        <section className="cartao overflow-hidden">
          <div className="flex flex-wrap items-baseline justify-between gap-2 bg-gradient-to-r from-azul to-ciano px-4 py-3 text-sobre-grad">
            <h2 className="text-lg font-bold">{rotuloDist(infoDist)}</h2>
            <p className="text-sm font-medium">
              {reaj[0] ? <>Próximo reajuste: <b>{dataBR(reaj[0].previsto)}</b> ({reaj[0].dias} dias)</> : "Sem vigência atual"}
            </p>
          </div>
          {!daDist.length ? (
            <p className="p-4 text-sm text-muted">Sem tarifas {tipo === "-" ? "convencionais" : tipo} vigentes em {dataBR(dia)}.</p>
          ) : (
            <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <div className="overflow-x-auto">
                <p className="rotulo mb-1">Vigência {dataBR(daDist[0].data_inicio)} a {dataBR(daDist[0].data_fim)}</p>
                <table className="w-full min-w-max text-[13px]">
                  <thead className="text-xs text-muted">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-2 text-left font-medium">Classe</th>
                      <th className="px-2 py-2 text-left font-medium">Modalidade</th>
                      {Object.entries(COMPONENTES).map(([k, v]) => (
                        <th key={k} className={`px-2 py-2 text-right font-medium ${k === comp ? "text-ink" : ""}`}>
                          {v.rotulo}<span className="block text-[10px] font-normal">{v.unidade}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {daDist.map((l) => {
                      const atual = l.classe_tensao === classe && l.mod_tarifaria === mod;
                      return (
                        <tr key={l.classe_tensao + l.mod_tarifaria} className={atual ? "bg-azul/10" : ""}>
                          <td className="py-1.5 pr-2 font-medium">{l.classe_tensao}</td>
                          <td className="px-2 py-1.5">{l.mod_tarifaria}</td>
                          {Object.keys(COMPONENTES).map((k) => (
                            <td key={k} className={`px-2 py-1.5 text-right num ${k === comp ? "font-semibold" : "text-ink-2"}`}>
                              {num(l[k as Componente])}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div>
                <p className="rotulo">Histórico · {rotulo} · {classe} {mod}</p>
                {historico.some((h) => h.valor != null)
                  ? <GraficoHistorico dados={historico} unidade={unidade} />
                  : <p className="py-6 text-sm text-muted">Sem histórico para essa combinação.</p>}
                {reaj[0]?.variacao != null && (
                  <p className="text-xs text-muted">
                    Último reajuste ({dataBR(reaj[0].ultimo)}):{" "}
                    <span className={reaj[0].variacao >= 0 ? "text-neg" : "text-pos"}>
                      {reaj[0].variacao >= 0 ? "+" : ""}{num(reaj[0].variacao, 1)}%
                    </span> em TUSD + TE fora ponta (A4 Verde)
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {!porUf.length ? (
        <Vazio titulo={`${rotulo} não se aplica a ${classe} ${mod}`}
               texto="Escolha outro componente (ex.: a Verde não tem demanda de ponta)." />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Kpi rotulo={`${ESTATISTICAS[est]} Brasil`} valor={num(media)} sub={unidade} />
            <Kpi rotulo="Maior" valor={num(porUf[0].valor)} sub={porUf[0].uf} />
            <Kpi rotulo="Menor" valor={num(porUf.at(-1)!.valor)} sub={porUf.at(-1)!.uf} />
          </div>

          {/* mapa + ranking: empilhados no celular, lado a lado no desktop */}
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <section className="cartao p-2">
              <MapaTarifas dados={porUf} unidade={unidade} ufSelecionada={uf ?? infoDist?.uf ?? undefined} />
              <p className="px-2 pb-2 text-center text-xs text-muted">
                <span className="md:hidden">Toque</span><span className="hidden md:inline">Clique</span> num estado
                para ver as distribuidoras · {unidade} · fonte ANEEL
              </p>
            </section>

            <section className="cartao flex flex-col p-4 md:max-h-[680px]">
              <h2 className="mb-3 font-semibold">Ranking dos estados</h2>
              <ol className="space-y-1.5 md:overflow-y-auto md:pr-1">
                {porUf.map((d, i) => (
                  <li key={d.uf}>
                    <a href={linkUf(d.uf)}
                       className={`flex items-center gap-3 rounded-lg px-1 py-0.5 hover:bg-[var(--surface-2)] ${d.uf === uf ? "bg-azul/15" : ""}`}>
                      <span className="w-5 text-right text-xs text-muted num">{i + 1}</span>
                      <span className="w-7 text-sm font-semibold">{d.uf}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
                        <span className="block h-full rounded-full bg-gradient-to-r from-azul to-ciano" style={{ width: `${(d.valor / maxValor) * 100}%` }} />
                      </span>
                      <span className="w-20 text-right text-sm num">{num(d.valor)}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <section id="distribuidoras" className="cartao scroll-mt-20 p-4">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-semibold">
                Distribuidoras{uf ? ` · ${uf}` : ""} <span className="text-sm font-normal text-muted">({lista.length})</span>
              </h2>
              {uf && <a href={linkUf()} className="text-sm text-azul-claro">ver todas</a>}
            </div>

            {/* celular: cartões */}
            <ul className="divide-y divide-[var(--line)] md:hidden">
              {lista.map((l) => (
                <li key={l.distribuidora} className="py-2.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{l.nome ?? l.distribuidora}</p>
                      <p className="text-xs text-muted">
                        {l.distribuidora} · {l.uf ?? "sem UF"} · {dataBR(l.data_inicio)} a {dataBR(l.data_fim)}
                      </p>
                    </div>
                    <p className="shrink-0 text-lg font-semibold num">{num(l[comp])}</p>
                  </div>
                  <details className="mt-1 text-xs text-muted">
                    <summary className="cursor-pointer select-none">todos os componentes</summary>
                    <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5">
                      {Object.entries(COMPONENTES).map(([k, v]) => (
                        <div key={k} className="flex justify-between">
                          <dt>{v.rotulo}</dt><dd className="num">{num(l[k as Componente])}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                </li>
              ))}
            </ul>

            {/* desktop: tabela com todos os componentes; clicar no cabeçalho ordena e troca o mapa */}
            <div className="hidden max-h-[560px] overflow-auto md:block">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-solido text-xs text-muted">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 text-left font-medium">Distribuidora</th>
                    <th className="px-2 py-2 text-left font-medium">UF</th>
                    <th className="px-2 py-2 text-left font-medium">Vigência</th>
                    {Object.entries(COMPONENTES).map(([k, v]) => (
                      <th key={k} className="px-2 py-2 text-right font-medium">
                        <a href={linkComp(k)} title={`Ordenar e colorir o mapa por ${v.rotulo}`}
                           className={`whitespace-nowrap hover:text-ink ${k === comp ? "text-ink underline decoration-ciano decoration-2 underline-offset-4" : ""}`}>
                          {v.rotulo}{k === comp ? " ↓" : ""}
                        </a>
                        <span className="block text-[10px] font-normal text-muted">{v.unidade}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {lista.map((l) => (
                    <tr key={l.distribuidora} className="hover:bg-[var(--surface-2)]">
                      <td className="py-2 pr-3">
                        <p className="font-medium">{l.nome ?? l.distribuidora}</p>
                        <p className="text-xs text-muted">{l.distribuidora}</p>
                      </td>
                      <td className="px-2 py-2">{l.uf ?? <span className="text-ambar">—</span>}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-xs text-muted">
                        {dataBR(l.data_inicio)} a {dataBR(l.data_fim)}
                      </td>
                      {Object.keys(COMPONENTES).map((k) => (
                        <td key={k} className={`px-2 py-2 text-right num ${k === comp ? "font-semibold" : "text-ink-2"}`}>
                          {num(l[k as Componente])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {semUf > 0 && (
              <p className="mt-2 text-xs text-ambar">
                {semUf} distribuidora(s) sem UF ficam fora do mapa — preencha data/distribuidoras_uf_manual.csv.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function cleanSp(sp: Record<string, string | undefined>, tirar: string[] = []) {
  return Object.fromEntries(
    Object.entries(sp).filter(([k, v]) => v != null && !tirar.includes(k)),
  ) as Record<string, string>;
}
