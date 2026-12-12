import type { Metadata } from "next";
import Atualizacao from "@/components/Atualizacao";
import AbasTarifas from "@/components/AbasTarifas";
import Filtros from "@/components/Filtros";
import { Kpi, Vazio } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { listarBandeiras, type Bandeira } from "@/lib/bandeiras";
import { BANDEIRAS, corBandeira, mesExtenso } from "@/lib/cores-bandeira";
import { hojeBR, mesBR, num } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bandeiras tarifárias" };

const INICIAIS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

function Selo({ b, grande = false }: { b: Bandeira; grande?: boolean }) {
  const c = corBandeira(b.codigo);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-medium ${grande ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs"}`}
          style={{ background: c.cor, color: c.texto }}>
      {c.nome}
    </span>
  );
}

export default async function PaginaBandeiras({ searchParams }: {
  searchParams: Promise<{ de?: string; ate?: string }>;
}) {
  await exigirUsuario("/app/bandeiras");
  const sp = await searchParams;
  const todas = await listarBandeiras();
  if (!todas.length) {
    return (
      <div className="space-y-4">
        <AbasTarifas ativa="bandeiras" />
        <Vazio titulo="Bandeiras ainda não carregadas"
               texto="Rode a ETL de tarifas (ou python -m energia bandeiras) para trazer as bandeiras da ANEEL." />
      </div>
    );
  }

  const hoje = hojeBR();
  const mesAtual = `${hoje.slice(0, 7)}-01`;
  const meses = todas.map((b) => b.competencia.slice(0, 7));
  const vigente = todas.find((b) => b.competencia === mesAtual);
  const proxima = todas.find((b) => b.competencia > mesAtual);
  const referencia = vigente ?? [...todas].reverse().find((b) => b.competencia <= mesAtual) ?? todas[todas.length - 1];

  // período: padrão = últimos 24 meses publicados
  const ultimo = meses[meses.length - 1];
  const padraoDe = meses[Math.max(0, meses.length - 24)];
  let de = sp.de && meses.includes(sp.de) ? sp.de : padraoDe;
  let ate = sp.ate && meses.includes(sp.ate) ? sp.ate : ultimo;
  if (de > ate) [de, ate] = [ate, de];
  const periodo = todas.filter((b) => b.competencia.slice(0, 7) >= de && b.competencia.slice(0, 7) <= ate);

  const contagem = Object.keys(BANDEIRAS).map((codigo) => ({
    codigo, n: periodo.filter((b) => b.codigo === codigo).length,
  })).filter((c) => c.n > 0);
  const mediaAdic = periodo.reduce((s, b) => s + b.adicional, 0) / (periodo.length || 1);
  const naoVerdes = periodo.filter((b) => b.codigo !== "verde").length;

  // calendário: um ano por linha
  const anos = [...new Set(periodo.map((b) => b.competencia.slice(0, 4)))].sort().reverse();
  const porMes = new Map(periodo.map((b) => [b.competencia.slice(0, 7), b]));
  // valores atuais de cada bandeira (último publicado de cada uma)
  const valorAtual = new Map<string, number>();
  for (const b of todas) valorAtual.set(b.codigo, b.adicional);

  const opcoesMes = [...meses].reverse().map((m) => ({ valor: m, rotulo: mesBR(`${m}-01`) }));
  const cRef = corBandeira(referencia.codigo);

  return (
    <div className="space-y-4">
      <AbasTarifas ativa="bandeiras" />
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Bandeiras tarifárias</h1>
        <p className="text-sm text-muted">
          Adicional que o consumidor cativo paga na TE, em R$/MWh sobre todo o consumo. Fonte: ANEEL.
        </p>
        <div className="mt-1.5"><Atualizacao fonte="bandeiras" /></div>
      </div>

      {/* bandeira do mês vigente */}
      <section className="cartao relative overflow-hidden p-5">
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full opacity-25 blur-2xl"
             style={{ background: cRef.cor }} />
        <div className="relative flex flex-wrap items-center gap-4">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl shadow-lg"
                style={{ background: cRef.cor, color: cRef.texto }}>
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor"><path d="M5 21V4h1v1h12l-2.5 4.5L18 14H6v7H5z" /></svg>
          </span>
          <div className="min-w-[12rem] flex-1">
            <p className="rotulo">{vigente ? "Bandeira vigente" : "Última bandeira publicada"} · {mesExtenso(referencia.competencia)}</p>
            <p className="text-3xl font-bold tracking-tight" style={{ color: cRef.cor }}>{cRef.nome}</p>
            <p className="text-sm text-muted">
              {referencia.adicional > 0
                ? <>+ <b className="text-ink num">R$ {num(referencia.adicional)}</b>/MWh <span className="whitespace-nowrap">· R$ {num(referencia.adicional / 10, 3)} a cada 100 kWh</span></>
                : "Sem cobrança adicional"}
            </p>
          </div>
          {proxima && (
            <div className="w-full rounded-xl border border-line bg-[var(--surface-2)] px-3 py-2 sm:w-auto">
              <p className="rotulo">Próximo mês · {mesBR(proxima.competencia)}</p>
              <div className="mt-1 flex items-center gap-2">
                <Selo b={proxima} />
                <span className="text-sm num">{proxima.adicional > 0 ? `R$ ${num(proxima.adicional)}` : "R$ 0"}</span>
              </div>
            </div>
          )}
        </div>
        {!vigente && (
          <p className="relative mt-3 text-xs text-muted">
            A bandeira de {mesExtenso(mesAtual)} ainda não entrou nos dados abertos da ANEEL. A atualização é diária
            e ela aparece aqui assim que for publicada.
          </p>
        )}
      </section>

      <section className="cartao p-4">
        <Filtros campos={[
          { tipo: "select", nome: "de", rotulo: "De", valor: de, opcoes: opcoesMes },
          { tipo: "select", nome: "ate", rotulo: "Até", valor: ate, opcoes: opcoesMes },
        ]} />
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi rotulo="Meses no período" valor={String(periodo.length)} sub={`${mesBR(`${de}-01`)} a ${mesBR(`${ate}-01`)}`} />
        <Kpi rotulo="Com adicional" valor={String(naoVerdes)} sub={`${num((naoVerdes / (periodo.length || 1)) * 100, 0)}% dos meses`} />
        <Kpi rotulo="Adicional médio" valor={`R$ ${num(mediaAdic)}`} sub="R$/MWh no período" />
        <Kpi rotulo="Pior mês" valor={(() => { const p = [...periodo].sort((a, b) => b.adicional - a.adicional)[0]; return p ? mesBR(p.competencia) : "—"; })()}
             sub={(() => { const p = [...periodo].sort((a, b) => b.adicional - a.adicional)[0]; return p ? `${corBandeira(p.codigo).nome} · R$ ${num(p.adicional)}` : ""; })()} />
      </div>

      {/* calendário mês a mês */}
      <section className="cartao space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Mês a mês</h2>
          <div className="flex flex-wrap gap-1.5">
            {contagem.map((c) => (
              <span key={c.codigo} className="inline-flex items-center gap-1.5 text-xs text-muted">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: corBandeira(c.codigo).cor }} />
                {corBandeira(c.codigo).nome} <b className="text-ink num">{c.n}</b>
              </span>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="grid grid-cols-[2.75rem_repeat(12,minmax(0,1fr))] gap-1 text-center text-[10px] text-muted">
            <span />
            {INICIAIS.map((l, i) => <span key={i}>{l}</span>)}
          </div>
          {anos.map((ano) => (
            <div key={ano} className="grid grid-cols-[2.75rem_repeat(12,minmax(0,1fr))] items-center gap-1">
              <span className="text-xs font-medium text-muted num">{ano}</span>
              {Array.from({ length: 12 }, (_, i) => {
                const chave = `${ano}-${String(i + 1).padStart(2, "0")}`;
                const b = porMes.get(chave);
                const c = b ? corBandeira(b.codigo) : null;
                return (
                  <span key={chave}
                        title={b ? `${mesBR(b.competencia)} · ${c!.nome} · R$ ${num(b.adicional)}/MWh` : undefined}
                        className={`h-7 rounded-md ${b ? "" : "border border-dashed border-line"} ${chave === mesAtual.slice(0, 7) ? "ring-2 ring-[var(--ink)] ring-offset-1 ring-offset-transparent" : ""}`}
                        style={c ? { background: c.cor } : undefined} />
                );
              })}
            </div>
          ))}
        </div>
      </section>

      {/* lista detalhada */}
      <section className="cartao p-2 md:p-4">
        <h2 className="px-2 pb-2 pt-1 font-semibold md:px-0">Histórico</h2>
        <ul className="divide-y divide-[var(--line)]">
          {[...periodo].reverse().map((b) => (
            <li key={b.competencia} className="flex items-center gap-3 px-2 py-2.5">
              <span className="w-16 shrink-0 text-sm font-medium num">{mesBR(b.competencia)}</span>
              <Selo b={b} />
              <span className="ml-auto text-sm num">
                {b.adicional > 0 ? <>R$ {num(b.adicional)}<span className="text-muted">/MWh</span></> : <span className="text-muted">sem adicional</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="cartao p-4">
        <h2 className="mb-2 font-semibold">Valores atuais de cada bandeira</h2>
        <div className="flex flex-wrap gap-2">
          {Object.entries(BANDEIRAS).filter(([k]) => valorAtual.has(k) && k !== "escassez").map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-2 rounded-xl border border-line px-3 py-1.5 text-sm">
              <span className="h-3 w-3 rounded-full" style={{ background: v.cor }} />
              {v.nome} <b className="num">R$ {num(valorAtual.get(k)!)}</b>
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Valor do último mês em que cada bandeira foi acionada (R$/MWh).</p>
      </section>
    </div>
  );
}
