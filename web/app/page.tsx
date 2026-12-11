import { unstable_cache } from "next/cache";
import Link from "next/link";
import { Logo, LogoMarca } from "@/components/Logo";
import MapaMini from "@/components/MapaMini";
import { BRAND } from "@/lib/brand";
import { NOME_SUB, SUBMERCADOS, dataBR, dataHora, hojeBR, num } from "@/lib/format";
import { resumoPublico } from "@/lib/queries";

export const dynamic = "force-dynamic";

// números públicos da home: cache de 30 min (não refaz as consultas a cada visita)
// (falha no banco não entra no cache: lança erro dentro e devolve null fora)
const resumoCache = unstable_cache(async (hoje: string) => {
  const r = await resumoPublico(hoje);
  if (!r) throw new Error("sem resumo");
  return r;
}, ["resumo-publico"], { revalidate: 1800 });
const resumo = (hoje: string) => resumoCache(hoje).catch(() => null);

const RECURSOS = [
  {
    titulo: "Mapa de tarifas",
    texto: "TUSD, TE e demanda de todas as distribuidoras, por classe de tensão e modalidade. Compare estados num toque.",
    icone: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6zm6-3v15m6-12v15",
  },
  {
    titulo: "PLD hora a hora",
    texto: "Preço de liquidação por submercado, com médias mensais, perfil horário e mapa de calor do mês.",
    icone: "M3 17l5-6 4 3 6-8 3 3M3 21h18",
  },
  {
    titulo: "Monitor de preços",
    texto: "Cotações dos fornecedores organizadas por produto, com o melhor preço em destaque e a evolução no tempo.",
    icone: "M12 3v18M17 7.5c0-1.9-2.2-3-5-3s-5 1.1-5 3 2.2 2.6 5 3.5 5 1.6 5 3.5-2.2 3-5 3-5-1.1-5-3",
  },
  {
    titulo: "Base pronta para análise",
    texto: "Histórico consolidado em banco de dados, pronto para estudos de viabilidade, custo de fio e mercado livre.",
    icone: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6m-16 6c0 1.7 3.6 3 8 3s8-1.3 8-3",
  },
];

const PASSOS = [
  { n: "01", titulo: "Coleta automática", texto: "Robôs buscam tarifas na ANEEL toda semana e o PLD na CCEE todo dia." },
  { n: "02", titulo: "Dados consolidados", texto: "Tudo padronizado, sem duplicidade e com histórico completo de reajustes." },
  { n: "03", titulo: "Decisão rápida", texto: "Painel no celular ou no computador, com filtros que você compartilha por link." },
];

function Icone({ d }: { d: string }) {
  return (
    <span className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-gradient-to-br from-azul/25 to-ciano/10 text-azul-claro">
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.7}
           strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
    </span>
  );
}

export default async function Home() {
  const r = await resumo(hojeBR());
  const temMapa = r && Object.keys(r.tusdPorUf).length > 0;

  return (
    <div className="lp-brilho relative overflow-x-clip">
      <div className="lp-grade" />

      {/* ------------------------------------------------ topo */}
      <header className="relative z-20 mx-auto flex max-w-6xl items-center justify-between px-5 pb-5 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <Logo tamanho={32} />
        <nav className="flex items-center gap-2 text-sm">
          <a href="#recursos" className="hidden rounded-lg px-3 py-2 text-ink-2 hover:text-ink sm:block">Recursos</a>
          <a href="#como-funciona" className="hidden rounded-lg px-3 py-2 text-ink-2 hover:text-ink sm:block">Como funciona</a>
          <Link href="/login" className="btn-ghost !rounded-full !py-2">Entrar</Link>
        </nav>
      </header>

      {/* ------------------------------------------------ hero */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-8 md:grid-cols-[1.1fr_1fr] md:pt-16">
        <div>
          <span className="tag !px-3 !py-1 !text-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-pos shadow-[0_0_8px] shadow-pos" />
            Dados oficiais ANEEL e CCEE · atualização automática
          </span>
          <h1 className="mt-5 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl md:text-6xl">
            <span className="texto-gradiente">Tarifas, PLD e preços de energia</span> em um só painel.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-2">{BRAND.descricao}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/solicitar-acesso" className="btn !rounded-full !px-6 !py-3 !text-base">Solicitar acesso</Link>
            <Link href="/login" className="btn-ghost !rounded-full !px-6 !py-3 !text-base">Já tenho conta</Link>
          </div>
          {r && (
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4">
              <div><dt className="rotulo">Distribuidoras</dt><dd className="text-2xl font-semibold num">{r.distribuidoras}</dd></div>
              <div><dt className="rotulo">Estados</dt><dd className="text-2xl font-semibold num">{r.estados}</dd></div>
              <div><dt className="rotulo">Horas de PLD</dt><dd className="text-2xl font-semibold num">{num(r.horasPld, 0)}</dd></div>
            </dl>
          )}
        </div>

        {/* vitrine: cartões de vidro com dados reais */}
        <div className="relative mx-auto aspect-square w-full max-w-[460px]">
          <div className="cartao absolute inset-[6%] p-4">
            {temMapa ? <MapaMini valores={r!.tusdPorUf} /> : (
              <div className="grid h-full place-items-center"><LogoMarca tamanho={96} /></div>
            )}
          </div>
          {r && r.pld.length > 0 && (
            <div className="cartao flutua absolute -left-2 top-4 w-48 p-3.5 sm:-left-8">
              <p className="rotulo">PLD médio · {dataBR(r.diaPld).slice(0, 5)}</p>
              <ul className="mt-2 space-y-1 text-sm">
                {SUBMERCADOS.map((s) => {
                  const p = r.pld.find((x) => x.submercado === s);
                  return p ? (
                    <li key={s} className="flex justify-between gap-2">
                      <span className="text-ink-2">{NOME_SUB[s]}</span>
                      <span className="font-semibold num">{num(p.media)}</span>
                    </li>
                  ) : null;
                })}
              </ul>
            </div>
          )}
          {temMapa && (
            <div className="cartao flutua-2 absolute -right-2 bottom-6 w-52 p-3.5 sm:-right-6">
              <p className="rotulo">TUSD fora ponta · A4 Verde</p>
              <p className="mt-1 text-sm text-ink-2">
                de <b className="text-ink num">{num(Math.min(...Object.values(r!.tusdPorUf)), 0)}</b> a{" "}
                <b className="text-ink num">{num(Math.max(...Object.values(r!.tusdPorUf)), 0)}</b> R$/MWh
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-gradient-to-r from-[#174a8c] via-azul to-ciano" />
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------ recursos */}
      <section id="recursos" className="relative z-10 mx-auto max-w-6xl scroll-mt-8 px-5 py-16">
        <p className="rotulo text-center !text-azul-claro">Recursos</p>
        <h2 className="mt-2 text-center text-3xl font-bold tracking-tight sm:text-4xl">Tudo o que pesa na conta de energia</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {RECURSOS.map((x) => (
            <article key={x.titulo} className="cartao vidro-hover p-5">
              <Icone d={x.icone} />
              <h3 className="mt-4 font-semibold">{x.titulo}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{x.texto}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ como funciona */}
      <section id="como-funciona" className="relative z-10 mx-auto max-w-6xl scroll-mt-8 px-5 py-16">
        <p className="rotulo text-center !text-azul-claro">Como funciona</p>
        <h2 className="mt-2 text-center text-3xl font-bold tracking-tight sm:text-4xl">Do dado oficial à decisão</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {PASSOS.map((p) => (
            <div key={p.n} className="cartao p-6">
              <span className="texto-gradiente text-3xl font-bold num">{p.n}</span>
              <h3 className="mt-3 font-semibold">{p.titulo}</h3>
              <p className="mt-1.5 text-sm text-ink-2">{p.texto}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ chamada final */}
      <section className="relative z-10 mx-auto max-w-4xl px-5 pb-20 pt-8">
        <div className="cartao borda-viva rounded-3xl p-8 text-center sm:p-12">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Pronto para decidir com dados?</h2>
          <p className="mx-auto mt-3 max-w-xl text-ink-2">
            Solicite seu acesso. Depois da aprovação, o painel funciona no navegador e pode ser instalado no celular como app.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/solicitar-acesso" className="btn !rounded-full !px-6 !py-3 !text-base">Solicitar acesso</Link>
            <Link href="/login" className="btn-ghost !rounded-full !px-6 !py-3 !text-base">Entrar</Link>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted">
          <Logo tamanho={22} />
          <p>Fontes: ANEEL (Dados Abertos) e CCEE (Dados Abertos).{r?.atualizado ? ` Atualizado em ${dataHora(r.atualizado, true)}.` : ""}</p>
          <nav className="flex gap-4">
            <Link href="/termos" className="hover:text-ink">Termos de Uso</Link>
            <Link href="/privacidade" className="hover:text-ink">Privacidade</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
