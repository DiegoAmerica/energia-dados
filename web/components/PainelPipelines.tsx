import {
  AGENDA, historicoExecucoes, proximaExecucao, situacao, ultimasExecucoes, ultimasGravacoes, type Pipeline,
} from "@/lib/atualizacoes";
import { comLimite } from "@/lib/db";

const FMT = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const q = (ms: number | null | undefined) => (ms ? FMT.format(new Date(ms)).replace(",", "") : "—");
const dur = (a: number, b: number | null) => {
  if (!b) return "—";
  const s = Math.round((b - a) / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}min ${s % 60}s`;
};
const NOMES: Record<string, string> = { tarifas: "Tarifas ANEEL", pld: "PLD CCEE", bandeiras: "Bandeiras ANEEL", precos: "Cotações" };
const COR: Record<string, string> = {
  "em dia": "border-pos/30 bg-pos/10 text-pos", atrasado: "border-ambar/30 bg-ambar/10 text-ambar",
  erro: "border-neg/30 bg-neg/10 text-neg", "sem registro": "border-line text-muted",
};
const GRAV: Record<Pipeline, "tarifas" | "pld" | "bandeiras" | "precos"> = { tarifas: "tarifas", pld: "pld", bandeiras: "bandeiras", precos: "precos" };

/** Painel do admin: situação de cada pipeline, última gravação no banco e histórico de execuções. */
export default async function PainelPipelines() {
  const [ult, grav, hist] = await Promise.all([
    comLimite(ultimasExecucoes(), 15000, "pipelines"),
    comLimite(ultimasGravacoes(), 15000, "gravações"),
    comLimite(historicoExecucoes(25), 15000, "histórico de execuções"),
  ]);
  const pipelines = Object.keys(AGENDA) as Pipeline[];
  return (
    <section id="pipelines" className="cartao scroll-mt-20 space-y-4 p-4">
      <div>
        <h2 className="font-semibold">Pipelines e atualizações do banco</h2>
        <p className="text-xs text-muted">Horário de Brasília. Rotinas no GitHub Actions; “último registro” é o insert/upsert mais recente da tabela.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {pipelines.map((p) => {
          const e = ult[p], sit = situacao(p, e), prox = proximaExecucao(p);
          return (
            <div key={p} className="rounded-xl border border-line bg-[var(--surface-2)] p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <b>{NOMES[p]}</b>
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${COR[sit]}`}>{sit}</span>
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                <dt className="text-muted">Agenda</dt><dd>{AGENDA[p].descricao}</dd>
                <dt className="text-muted">Último OK</dt><dd className="num">{q(e?.ultimo_ok)}</dd>
                <dt className="text-muted">Última exec.</dt><dd className="num">{q(e?.fim ?? e?.inicio)} {e && `· ${e.linhas ?? 0} linhas`}</dd>
                <dt className="text-muted">Próxima</dt><dd className="num">{prox ? q(prox) : "ao receber cotação"}</dd>
                <dt className="text-muted">Últ. registro</dt><dd className="num">{q(grav[GRAV[p]])}</dd>
              </dl>
              {sit === "erro" && e?.mensagem && <p className="mt-2 line-clamp-3 text-xs text-neg">{e.mensagem}</p>}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted">Tributos (cadastro manual/importação): último registro {q(grav.tributos)}.</p>

      <div className="-mx-4 overflow-x-auto px-4">
        <table className="w-full min-w-max text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-1.5 pr-3 font-medium">Início</th><th className="px-2 font-medium">Pipeline</th>
              <th className="px-2 font-medium">Status</th><th className="px-2 text-right font-medium">Duração</th>
              <th className="px-2 text-right font-medium">Linhas</th><th className="px-2 font-medium">Mensagem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {hist.map((h, i) => (
              <tr key={i}>
                <td className="whitespace-nowrap py-1.5 pr-3 text-muted num">{q(h.inicio)}</td>
                <td className="px-2">{NOMES[h.pipeline] ?? h.pipeline}</td>
                <td className={`px-2 font-medium ${h.status === "ok" ? "text-pos" : "text-neg"}`}>{h.status ?? "—"}</td>
                <td className="px-2 text-right num">{dur(h.inicio, h.fim)}</td>
                <td className="px-2 text-right num">{(h.linhas ?? 0).toLocaleString("pt-BR")}</td>
                <td className="max-w-[360px] truncate px-2 text-xs text-muted" title={h.mensagem ?? ""}>{h.mensagem || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
