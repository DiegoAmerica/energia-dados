import type { Metadata } from "next";
import Atualizacao from "@/components/Atualizacao";
import AbasTarifas from "@/components/AbasTarifas";
import AvisosPush from "@/components/AvisosPush";
import Filtros from "@/components/Filtros";
import { Kpi, Vazio } from "@/components/ui";
import { alternarSeguir } from "@/lib/acoes-reajustes";
import { exigirUsuario } from "@/lib/auth";
import { dataBR, hojeBR, num } from "@/lib/format";
import { listarReajustes } from "@/lib/queries-reajustes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reajustes" };

const JANELAS: Record<string, { rotulo: string; dias: number }> = {
  "30": { rotulo: "30 dias", dias: 30 }, "90": { rotulo: "90 dias", dias: 90 },
  "180": { rotulo: "6 meses", dias: 180 }, todos: { rotulo: "Todos", dias: 99999 },
};

function Sino({ ativo }: { ativo: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill={ativo ? "currentColor" : "none"} stroke="currentColor"
         strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />
    </svg>
  );
}

export default async function PaginaReajustes({ searchParams }: {
  searchParams: Promise<{ janela?: string; uf?: string; seguidas?: string }>;
}) {
  const u = await exigirUsuario("/app/reajustes");
  const sp = await searchParams;
  const hoje = hojeBR();
  const todos = await listarReajustes(hoje, u.id);
  if (!todos.length) return <Vazio titulo="Sem tarifas vigentes" texto="Rode a ETL de tarifas." />;

  const janela = sp.janela && sp.janela in JANELAS ? sp.janela : "todos";
  const ufs = [...new Set(todos.map((r) => r.uf).filter(Boolean) as string[])].sort();
  const uf = sp.uf && ufs.includes(sp.uf) ? sp.uf : "";
  const soSeguidas = sp.seguidas === "1";
  const lista = todos.filter((r) =>
    r.dias <= JANELAS[janela].dias && (!uf || r.uf === uf) && (!soSeguidas || r.seguida));
  const seguidas = todos.filter((r) => r.seguida).length;
  const prox30 = todos.filter((r) => r.dias <= 30).length;
  const proxima = todos[0];

  return (
    <div className="space-y-4">
      <AbasTarifas ativa="reajustes" />
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reajustes das distribuidoras</h1>
        <p className="text-sm text-muted">
          Data de aniversário de cada contrato: fim da vigência atual (ou a nova vigência, se a ANEEL já publicou).
        </p>
        <div className="mt-1.5"><Atualizacao fonte="tarifas" /></div>
      </div>

      <AvisosPush chavePublica={process.env.VAPID_PUBLIC_KEY ?? ""} seguidas={seguidas} />

      <div className="grid grid-cols-3 gap-3">
        <Kpi rotulo="Próximo" valor={dataBR(proxima.previsto).slice(0, 5)} sub={proxima.sigla} />
        <Kpi rotulo="Em 30 dias" valor={String(prox30)} sub="distribuidoras" />
        <Kpi rotulo="Seguindo" valor={String(seguidas)} sub="com aviso" />
      </div>

      <section className="cartao p-4">
        <Filtros campos={[
          { tipo: "chips", nome: "janela", rotulo: "Reajustes em", valor: janela,
            opcoes: Object.entries(JANELAS).map(([k, v]) => ({ valor: k, rotulo: v.rotulo })) },
          { tipo: "select", nome: "uf", rotulo: "Estado", valor: uf,
            opcoes: [{ valor: "", rotulo: "Todos" }, ...ufs.map((x) => ({ valor: x, rotulo: x }))] },
          { tipo: "select", nome: "seguidas", rotulo: "Mostrar", valor: soSeguidas ? "1" : "",
            opcoes: [{ valor: "", rotulo: "Todas" }, { valor: "1", rotulo: "Só as que sigo" }] },
        ]} />
      </section>

      <section className="cartao p-2 md:p-4">
        {!lista.length ? (
          <p className="py-8 text-center text-sm text-muted">Nenhuma distribuidora nesse filtro.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {lista.map((r) => {
              const urgente = r.dias <= 30;
              return (
                <li key={r.sigla} className="flex items-center gap-3 px-2 py-3">
                  <div className={`w-16 shrink-0 rounded-xl border px-1 py-1.5 text-center ${urgente
                    ? "border-ambar/40 bg-ambar/10" : "border-line bg-[var(--surface-2)]"}`}>
                    <p className={`text-lg font-bold leading-none num ${urgente ? "text-ambar" : ""}`}>{dataBR(r.previsto).slice(0, 5)}</p>
                    <p className="mt-0.5 text-[10px] text-muted num">{r.previsto.slice(0, 4)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {r.nome && !r.nome.startsWith("Cooperativa") ? r.nome : r.sigla}
                      <span className="text-sm font-normal text-muted"> · {r.uf ?? "—"}</span>
                    </p>
                    <p className="text-xs text-muted">
                      {r.dias === 0 ? "hoje" : r.dias === 1 ? "amanhã" : `em ${r.dias} dias`}
                      {r.publicado && <span className="ml-1.5 tag !border-pos/30 !text-pos">já publicado</span>}
                      {" · "}último em {dataBR(r.ultimo)}
                      {r.variacao != null && (
                        <> · <span className={r.variacao >= 0 ? "text-neg" : "text-pos"}>
                          {r.variacao >= 0 ? "+" : ""}{num(r.variacao, 1)}%
                        </span> no último (A4 Verde)</>
                      )}
                    </p>
                  </div>
                  <form action={alternarSeguir}>
                    <input type="hidden" name="sigla" value={r.sigla} />
                    <button title={r.seguida ? "Deixar de seguir" : "Seguir e receber aviso"}
                      aria-label={r.seguida ? `Deixar de seguir ${r.sigla}` : `Seguir ${r.sigla}`}
                      className={`grid h-10 w-10 place-items-center rounded-full border transition ${r.seguida
                        ? "border-transparent bg-gradient-to-br from-azul to-ciano text-sobre-grad"
                        : "border-line text-muted hover:text-ink"}`}>
                      <Sino ativo={r.seguida} />
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
        <p className="px-2 pt-2 text-xs text-muted">
          A variação compara TUSD + TE fora ponta (A4 Verde) da vigência atual com a anterior. Datas vêm da base
          de tarifas da ANEEL; reajustes podem ser adiados por decisão da agência.
        </p>
      </section>
    </div>
  );
}
