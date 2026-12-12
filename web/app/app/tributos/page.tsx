import type { Metadata } from "next";
import Atualizacao from "@/components/Atualizacao";
import Link from "next/link";
import AbasTarifas from "@/components/AbasTarifas";
import Filtros from "@/components/Filtros";
import { CalorPisCofins, LinhaPisCofins, MapaIcms, Ranking } from "@/components/GraficosTributos";
import { Kpi, Vazio } from "@/components/ui";
import { Excluir, FormIcmsIbs, FormPisCbs } from "@/components/CadastroTributos";
import { exigirUsuario } from "@/lib/auth";
import { CLASSES_PADRAO } from "@/lib/tributos-comum";
import { dataBR, hojeBR, mesBR, num } from "@/lib/format";
import { listarIcms, listarPisCofins, type Icms, type PisCofins } from "@/lib/tributos";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tributos" };

const pct = (v: number | null | undefined, d = 2) => (v == null ? "—" : `${num(v * 100, d)}%`);
const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const rotuloClasse = (c: string) => c.charAt(0) + c.slice(1).toLowerCase();

type SP = Promise<Record<string, string | undefined>>;

/** Qual tributo mostrar: o atual, o da reforma ou a soma dos dois (período de transição). */
function escolherTributo<T extends { aliquota: number | null }>(
  linhas: T[], novo: (l: T) => number | null, imp: string,
) {
  const valor = (l: T) => imp === "novo" ? novo(l)
    : imp === "total" ? (l.aliquota == null && novo(l) == null ? null : (l.aliquota ?? 0) + (novo(l) ?? 0))
    : l.aliquota;
  return linhas.map((l) => ({ ...l, aliquota: valor(l) }))
    .filter((l): l is T & { aliquota: number } => l.aliquota != null);
}

function CadastroAdmin({ titulo, children, recentes }: {
  titulo: string; children: React.ReactNode; recentes: React.ReactNode;
}) {
  return (
    <details className="cartao group p-4 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-azul to-ciano text-sobre-grad">+</span>
          {titulo}
        </span>
        <span className="text-xs text-muted">admin <span className="inline-block transition group-open:rotate-180">▾</span></span>
      </summary>
      <div className="mt-4 space-y-5">
        {children}
        {recentes}
      </div>
    </details>
  );
}

export default async function PaginaTributos({ searchParams }: { searchParams: SP }) {
  const u = await exigirUsuario("/app/tributos");
  const ehAdmin = u.papel === "admin";
  const sp = await searchParams;
  const aba = sp.aba === "icms" ? "icms" : "pis";

  const abaLink = (id: string, rotulo: string) => (
    <Link href={`?aba=${id}`} replace
          className={`chip ${aba === id ? "chip-ativo" : ""}`}>{rotulo}</Link>
  );

  return (
    <div className="space-y-4">
      <AbasTarifas ativa="tributos" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tributos</h1>
          <p className="text-sm text-muted">
            {aba === "pis"
              ? "PIS/COFINS efetivo de cada distribuidora, mês a mês, e a CBS que o substitui na reforma tributária."
              : "ICMS sobre a energia por estado e classe de consumo, e o IBS que o substitui na reforma tributária."}
          </p>
          <div className="mt-1.5"><Atualizacao fonte="tributos" /></div>
        </div>
        <div className="flex gap-2">{abaLink("pis", "PIS/COFINS · CBS")}{abaLink("icms", "ICMS · IBS")}</div>
      </div>
      {aba === "pis" ? await SecaoPis(sp, ehAdmin) : await SecaoIcms(sp, ehAdmin)}
    </div>
  );
}

/* ================================================================ PIS/COFINS */
async function SecaoPis(sp: Record<string, string | undefined>, ehAdmin: boolean) {
  const brutos = await listarPisCofins();
  const imp = sp.imp === "novo" || sp.imp === "total" ? sp.imp : "atual";
  const nomeImp = imp === "novo" ? "CBS" : imp === "total" ? "PIS/COFINS + CBS" : "PIS/COFINS";
  const dados = escolherTributo(brutos, (l: PisCofins) => l.cbs, imp);

  const hoje = hojeBR();
  const proxMes = new Date(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 1);
  const cadastro = ehAdmin ? (
    <CadastroAdmin titulo="Cadastrar PIS/COFINS ou CBS" recentes={<Recentes tipo="pis" linhas={brutos} />}>
      <FormPisCbs distribuidoras={[...new Set(brutos.map((d) => d.distribuidora))].sort()}
                  mesPadrao={`${proxMes.getFullYear()}-${String(proxMes.getMonth() + 1).padStart(2, "0")}`} />
    </CadastroAdmin>
  ) : null;
  const seletor = (
    <section className="cartao p-4">
      <Filtros campos={[{ tipo: "chips", nome: "imp", rotulo: "Tributo", valor: imp, opcoes: [
        { valor: "atual", rotulo: "PIS/COFINS" }, { valor: "novo", rotulo: "CBS" }, { valor: "total", rotulo: "Soma" }] }]} />
    </section>
  );
  if (!dados.length) {
    return (<>{cadastro}{seletor}
      <Vazio titulo={`Nenhuma alíquota de ${nomeImp} cadastrada`}
             texto={ehAdmin ? "Use “Cadastrar” acima ou importe com python -m energia tributos." : "Assim que forem cadastradas, aparecem aqui."} /></>);
  }

  const todosMeses = [...new Set(dados.map((d) => d.competencia.slice(0, 7)))].sort();
  const distribuidoras = [...new Set(dados.map((d) => d.distribuidora))].sort();
  const dist = sp.dist && distribuidoras.includes(sp.dist) ? sp.dist : "";
  let de = sp.de && todosMeses.includes(sp.de) ? sp.de : todosMeses[Math.max(0, todosMeses.length - 12)];
  let ate = sp.ate && todosMeses.includes(sp.ate) ? sp.ate : todosMeses[todosMeses.length - 1];
  if (de > ate) [de, ate] = [ate, de];
  const meses = todosMeses.filter((m) => m >= de && m <= ate);
  const noPeriodo = dados.filter((d) => d.competencia.slice(0, 7) >= de && d.competencia.slice(0, 7) <= ate);
  const valor = new Map(noPeriodo.map((d) => [`${d.distribuidora}|${d.competencia.slice(0, 7)}`, d.aliquota]));
  const mediaMes = meses.map((m) => media(noPeriodo.filter((d) => d.competencia.startsWith(m)).map((d) => d.aliquota)));

  const opcoesMes = [...todosMeses].reverse().map((m) => ({ valor: m, rotulo: mesBR(`${m}-01`) }));
  const filtros = (
    <section className="cartao p-4">
      <Filtros campos={[
        { tipo: "chips", nome: "imp", rotulo: "Tributo", valor: imp, opcoes: [
          { valor: "atual", rotulo: "PIS/COFINS" }, { valor: "novo", rotulo: "CBS" }, { valor: "total", rotulo: "Soma" }] },
        { tipo: "select", nome: "dist", rotulo: "Distribuidora", valor: dist,
          opcoes: [{ valor: "", rotulo: "Todas" }, ...distribuidoras.map((d) => ({ valor: d, rotulo: d }))] },
        { tipo: "select", nome: "de", rotulo: "De", valor: de, opcoes: opcoesMes },
        { tipo: "select", nome: "ate", rotulo: "Até", valor: ate, opcoes: opcoesMes },
      ]} />
    </section>
  );

  if (dist) {
    // ------------------------------------------------ uma distribuidora
    const serie = meses.map((m) => valor.get(`${dist}|${m}`) ?? null);
    const vals = serie.filter((v): v is number => v != null);
    const ultimoIdx = serie.map((v, i) => (v != null ? i : -1)).filter((i) => i >= 0).pop();
    const ultimo = ultimoIdx != null ? serie[ultimoIdx] : null;
    const linhas = meses.map((m, i) => ({ m, v: serie[i], ant: i > 0 ? serie[i - 1] : null, med: mediaMes[i] })).reverse();
    return (
      <>
        {cadastro}
        {filtros}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi rotulo="Último mês" valor={pct(ultimo)} sub={ultimoIdx != null ? mesBR(`${meses[ultimoIdx]}-01`) : "—"} />
          <Kpi rotulo="Média no período" valor={pct(media(vals))} sub={`${vals.length} meses`} />
          <Kpi rotulo="Mínimo" valor={pct(vals.length ? Math.min(...vals) : null)} />
          <Kpi rotulo="Máximo" valor={pct(vals.length ? Math.max(...vals) : null)} />
        </div>
        <section className="cartao p-4">
          <h2 className="mb-2 font-semibold">{dist} · {nomeImp} mês a mês</h2>
          <LinhaPisCofins meses={meses.map((m) => `${m}-01`)} serie={serie} media={mediaMes} nome={dist} />
        </section>
        <section className="cartao p-2 md:p-4">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted">
              <th className="px-2 py-1.5 font-medium">Mês</th>
              <th className="px-2 py-1.5 text-right font-medium">Alíquota</th>
              <th className="px-2 py-1.5 text-right font-medium">Variação</th>
              <th className="px-2 py-1.5 text-right font-medium">Média geral</th>
            </tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {linhas.map(({ m, v, ant, med }) => (
                <tr key={m}>
                  <td className="px-2 py-2 num">{mesBR(`${m}-01`)}</td>
                  <td className="px-2 py-2 text-right font-medium num">{pct(v)}</td>
                  <td className={`px-2 py-2 text-right num ${v != null && ant != null ? (v > ant ? "text-neg" : v < ant ? "text-pos" : "text-muted") : "text-muted"}`}>
                    {v != null && ant != null ? `${v >= ant ? "+" : ""}${num((v - ant) * 100, 2)} p.p.` : "—"}
                  </td>
                  <td className="px-2 py-2 text-right text-muted num">{pct(med)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </>
    );
  }

  // -------------------------------------------------- todas
  // nem toda distribuidora tem o mês mais recente: vale o último mês informado de cada uma
  const ultimaDe = new Map<string, (typeof noPeriodo)[number]>();
  for (const d of noPeriodo) {
    const u = ultimaDe.get(d.distribuidora);
    if (!u || d.competencia > u.competencia) ultimaDe.set(d.distribuidora, d);
  }
  const ultimos = [...ultimaDe.values()];
  const ultimoMes = ultimos.map((d) => d.competencia.slice(0, 7)).sort().pop()!;
  const atrasadas = ultimos.filter((d) => !d.competencia.startsWith(ultimoMes)).length;
  const ranking = ultimos.map((d) => ({
    nome: d.competencia.startsWith(ultimoMes) ? d.distribuidora : `${d.distribuidora} (${mesBR(d.competencia)})`,
    valor: d.aliquota }));
  const ord = [...ranking].sort((a, b) => b.valor - a.valor);
  const naoZero = ord.filter((r) => r.valor > 0);
  const distsPeriodo = distribuidoras.filter((d) => noPeriodo.some((x) => x.distribuidora === d));
  const calor: [number, number, number][] = [];
  distsPeriodo.forEach((d, y) => meses.forEach((m, x) => {
    const v = valor.get(`${d}|${m}`); if (v != null) calor.push([x, y, v]);
  }));
  const mediaDist = (d: string) => media(meses.map((m) => valor.get(`${d}|${m}`)).filter((v): v is number => v != null));

  return (
    <>
      {cadastro}
      {filtros}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi rotulo="Média atual" valor={pct(media(ranking.map((r) => r.valor)))} sub={`último mês de ${ranking.length} distribuidoras`} />
        <Kpi rotulo="Maior" valor={pct(ord[0]?.valor)} sub={ord[0]?.nome} />
        <Kpi rotulo="Menor (acima de 0)" valor={pct(naoZero[naoZero.length - 1]?.valor)} sub={naoZero[naoZero.length - 1]?.nome} />
        <Kpi rotulo="Média do período" valor={pct(media(noPeriodo.map((d) => d.aliquota)))} sub={`${mesBR(`${de}-01`)} a ${mesBR(`${ate}-01`)}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="cartao p-4 lg:col-span-3">
          <h2 className="mb-2 font-semibold">{nomeImp} · distribuidora × mês</h2>
          <CalorPisCofins meses={meses.map((m) => `${m}-01`)} distribuidoras={distsPeriodo} valores={calor} />
        </section>
        <section className="cartao p-4 lg:col-span-2">
          <h2 className="font-semibold">Ranking · último mês de cada uma</h2>
          <p className="mb-2 text-xs text-muted">
            {atrasadas ? `${mesBR(`${ultimoMes}-01`)}; entre parênteses, quem ainda não tem esse mês.` : mesBR(`${ultimoMes}-01`)}
          </p>
          <Ranking itens={ranking} />
        </section>
      </div>

      <section className="cartao p-4">
        <h2 className="mb-3 font-semibold">Tabela</h2>
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-max text-sm">
            <thead><tr className="text-left text-xs text-muted">
              <th className="sticky left-0 z-10 bg-solido py-1.5 pr-3 font-medium">Distribuidora</th>
              {meses.map((m) => <th key={m} className="px-2 py-1.5 text-right font-medium">{mesBR(`${m}-01`)}</th>)}
              <th className="px-2 py-1.5 text-right font-medium">Média</th>
            </tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {distsPeriodo.map((d) => (
                <tr key={d}>
                  <td className="sticky left-0 z-10 bg-solido py-2 pr-3 font-medium">
                    <Link href={`?aba=pis&imp=${imp}&dist=${encodeURIComponent(d)}&de=${de}&ate=${ate}`} className="hover:text-ciano">{d}</Link>
                  </td>
                  {meses.map((m) => <td key={m} className="px-2 py-2 text-right num">{pct(valor.get(`${d}|${m}`))}</td>)}
                  <td className="px-2 py-2 text-right font-semibold num">{pct(mediaDist(d))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">Toque no nome para ver o histórico da distribuidora.</p>
      </section>
    </>
  );
}

/* ================================================================ ICMS */
async function SecaoIcms(sp: Record<string, string | undefined>, ehAdmin: boolean) {
  const brutos = await listarIcms();
  const imp = sp.imp === "novo" || sp.imp === "total" ? sp.imp : "atual";
  const nomeImp = imp === "novo" ? "IBS" : imp === "total" ? "ICMS + IBS" : "ICMS";
  const todasClasses = [...new Set([...brutos.map((d) => d.classe), ...CLASSES_PADRAO])];
  const cadastro = ehAdmin ? (
    <CadastroAdmin titulo="Cadastrar ICMS ou IBS" recentes={<Recentes tipo="icms" linhas={brutos} />}>
      <FormIcmsIbs classes={todasClasses} inicioPadrao={`${Number(hojeBR().slice(0, 4)) + 1}-01-01`} />
    </CadastroAdmin>
  ) : null;

  const dia = sp.dia && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia) ? sp.dia : hojeBR();
  // Cada tributo tem a sua vigência: o ICMS vigente é a última linha com ICMS preenchido até a data,
  // e o IBS, a última com IBS. Uma vigência nova só de IBS não "apaga" o ICMS que continua valendo.
  const vigentes = (valor: (l: Icms) => number | null) => {
    const m = new Map<string, { uf: string; classe: string; inicio_vigencia: string; aliquota: number }>();
    for (const d of brutos) {
      const v = valor(d);
      if (v == null || d.inicio_vigencia > dia) continue;
      const k = `${d.uf}|${d.classe}`, atual = m.get(k);
      if (!atual || d.inicio_vigencia > atual.inicio_vigencia) m.set(k, { uf: d.uf, classe: d.classe, inicio_vigencia: d.inicio_vigencia, aliquota: v });
    }
    return m;
  };
  const vIcms = vigentes((l) => l.aliquota), vIbs = vigentes((l) => l.ibs);
  let lista = [...(imp === "novo" ? vIbs : vIcms).values()];
  if (imp === "total") {
    const chaves = new Set([...vIcms.keys(), ...vIbs.keys()]);
    lista = [...chaves].map((k) => {
      const a = vIcms.get(k), b = vIbs.get(k);
      const base = (a ?? b)!;
      return { ...base, inicio_vigencia: [a?.inicio_vigencia, b?.inicio_vigencia].filter(Boolean).sort().pop()!,
               aliquota: (a?.aliquota ?? 0) + (b?.aliquota ?? 0) };
    });
  }
  const dados = brutos.filter((d) => (imp === "novo" ? d.ibs : imp === "total" ? d.aliquota ?? d.ibs : d.aliquota) != null);
  const ORDEM = ["COMERCIAL", "INDUSTRIAL", "RURAL", "SERVIÇO PÚBLICO"];
  const classes = [...new Set(dados.map((d) => d.classe))].sort((a, b) => (ORDEM.indexOf(a) + 99) % 99 - (ORDEM.indexOf(b) + 99) % 99 || a.localeCompare(b));
  const classe = sp.classe && classes.includes(sp.classe) ? sp.classe : classes.includes("INDUSTRIAL") ? "INDUSTRIAL" : classes[0];
  const daClasse = lista.filter((d) => d.classe === classe);
  const ufs = [...new Set(lista.map((d) => d.uf))].sort();
  const ord = [...daClasse].sort((a, b) => b.aliquota - a.aliquota);
  const vig = new Map(lista.map((d) => [`${d.uf}|${d.classe}`, d.aliquota]));
  const datas = [...new Set(dados.map((d) => d.inicio_vigencia))].sort();

  return (
    <>
      {cadastro}
      <section className="cartao p-4">
        <Filtros campos={[
          { tipo: "chips", nome: "imp", rotulo: "Tributo", valor: imp, opcoes: [
            { valor: "atual", rotulo: "ICMS" }, { valor: "novo", rotulo: "IBS" }, { valor: "total", rotulo: "Soma" }] },
          { tipo: "chips", nome: "classe", rotulo: "Classe", valor: classe,
            opcoes: classes.map((c) => ({ valor: c, rotulo: rotuloClasse(c) })) },
          { tipo: "data", nome: "dia", rotulo: "Vigente em", valor: dia },
        ]} />
      </section>

      {!daClasse.length ? (
        <Vazio titulo={`Sem ${nomeImp} vigente nessa data`}
               texto={datas.length ? `As vigências cadastradas começam em ${dataBR(datas[0])}. Escolha uma data posterior.` : "Ainda não há alíquotas cadastradas."} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi rotulo={`Média · ${rotuloClasse(classe)}`} valor={pct(media(daClasse.map((d) => d.aliquota)))} sub={`${daClasse.length} estados`} />
            <Kpi rotulo="Maior" valor={pct(ord[0].aliquota)} sub={ord.filter((d) => d.aliquota === ord[0].aliquota).map((d) => d.uf).join(", ")} />
            <Kpi rotulo="Menor" valor={pct(ord[ord.length - 1].aliquota)} sub={ord.filter((d) => d.aliquota === ord[ord.length - 1].aliquota).map((d) => d.uf).join(", ")} />
            <Kpi rotulo="Vigência" valor={dataBR(daClasse.map((d) => d.inicio_vigencia).sort().pop()!)} sub="início mais recente" />
          </div>
          <div className="grid gap-4 lg:grid-cols-5">
            <section className="cartao p-4 lg:col-span-3">
              <h2 className="mb-2 font-semibold">{nomeImp} por estado · {rotuloClasse(classe)}</h2>
              <MapaIcms dados={daClasse.map((d) => ({ uf: d.uf, valor: d.aliquota }))} />
            </section>
            <section className="cartao p-4 lg:col-span-2">
              <h2 className="mb-2 font-semibold">Ranking</h2>
              <Ranking itens={daClasse.map((d) => ({ nome: d.uf, valor: d.aliquota }))} />
            </section>
          </div>
        </>
      )}

      <section className="cartao p-4">
        <h2 className="mb-3 font-semibold">{nomeImp} · todas as classes</h2>
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-max text-sm">
            <thead><tr className="text-left text-xs text-muted">
              <th className="sticky left-0 z-10 bg-solido py-1.5 pr-3 font-medium">UF</th>
              {classes.map((c) => (
                <th key={c} className={`px-3 py-1.5 text-right font-medium ${c === classe ? "text-ciano" : ""}`}>{rotuloClasse(c)}</th>
              ))}
            </tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {ufs.map((uf) => (
                <tr key={uf}>
                  <td className="sticky left-0 z-10 bg-solido py-2 pr-3 font-medium">{uf}</td>
                  {classes.map((c) => (
                    <td key={c} className={`px-3 py-2 text-right num ${c === classe ? "font-semibold" : ""}`}>{pct(vig.get(`${uf}|${c}`), 2)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">"—" = sem alíquota cadastrada para a classe naquele estado.</p>
      </section>
    </>
  );
}


/* ================================================================ cadastros recentes (admin) */
function Recentes({ tipo, linhas }: { tipo: "pis" | "icms"; linhas: (PisCofins | Icms)[] }) {
  const manuais = linhas.filter((l) => l.fonte === "manual")
    .sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em)).slice(0, 12);
  if (!manuais.length) return <p className="text-xs text-muted">Nenhum cadastro manual ainda.</p>;
  return (
    <div>
      <p className="rotulo mb-1">Últimos cadastros manuais</p>
      <ul className="divide-y divide-[var(--line)] text-sm">
        {manuais.map((l) => {
          if (tipo === "pis") {
            const p = l as PisCofins;
            const rot = `${p.distribuidora} · ${mesBR(p.competencia)}`;
            return (
              <li key={rot} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 truncate">{rot}</span>
                <span className="text-xs text-muted num">PIS/COFINS {pct(p.aliquota)} · CBS {pct(p.cbs)}</span>
                <Excluir tipo="pis" rotulo={rot} campos={{ competencia: p.competencia, distribuidora: p.distribuidora }} />
              </li>
            );
          }
          const i = l as Icms;
          const rot = `${i.uf} · ${rotuloClasse(i.classe)} · desde ${dataBR(i.inicio_vigencia)}`;
          return (
            <li key={rot} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate">{rot}</span>
              <span className="text-xs text-muted num">ICMS {pct(i.aliquota)} · IBS {pct(i.ibs)}</span>
              <Excluir tipo="icms" rotulo={rot} campos={{ uf: i.uf, classe: i.classe, inicio: i.inicio_vigencia }} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
