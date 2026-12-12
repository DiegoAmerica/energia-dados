import { AGENDA, proximaExecucao, situacao, ultimasExecucoes, ultimasGravacoes, type Pipeline } from "@/lib/atualizacoes";
import { dataBR } from "@/lib/format";

const FMT = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});
const FMT_SEMANA = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});
const quando = (ms: number | null | undefined) => (ms ? FMT.format(new Date(ms)).replace(",", " às") : "—");
const proxima = (ms: number) => FMT_SEMANA.format(new Date(ms)).replace(".", "").replace(",", "").replace(",", " às");

const COR = {
  "em dia": ["bg-pos", "text-pos", "Em dia"],
  atrasado: ["bg-ambar", "text-ambar", "Atualização atrasada"],
  erro: ["bg-neg", "text-neg", "Última atualização falhou"],
  "sem registro": ["bg-muted", "text-muted", "Sem registro de atualização"],
} as const;

/**
 * Linha de "frescor" dos dados, sob o título de cada tela: quando o pipeline rodou,
 * a próxima execução e quando o último registro foi gravado no banco.
 */
export default async function Atualizacao({ fonte }: { fonte: Pipeline | "tributos" }) {
  let execs: Awaited<ReturnType<typeof ultimasExecucoes>> = {}, grav: Awaited<ReturnType<typeof ultimasGravacoes>> | null = null;
  try { [execs, grav] = await Promise.all([ultimasExecucoes(), ultimasGravacoes()]); }
  catch { return null; }                       // nunca derruba a página por causa do rodapé de status

  const item = (rotulo: string, valor: React.ReactNode) => (
    <span className="whitespace-nowrap">{rotulo} <b className="font-medium text-ink-2">{valor}</b></span>
  );
  const caixa = (ponto: string, partes: React.ReactNode[], titulo?: string) => (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted" title={titulo}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${ponto}`} aria-hidden />
      {partes.map((p, i) => <span key={i} className="contents">{i > 0 && <span aria-hidden className="opacity-40">·</span>}{p}</span>)}
    </div>
  );

  if (fonte === "tributos") {
    return caixa("bg-azul-claro", [
      item("Último cadastro ou importação:", quando(grav?.tributos)),
      <span key="m">atualizado pelo admin (manual) ou por importação</span>,
    ]);
  }

  const e = execs[fonte];
  const sit = situacao(fonte, e);
  const [ponto, corTexto, rotulo] = COR[sit];
  const ag = AGENDA[fonte];
  const prox = proximaExecucao(fonte);
  const gravado = grav?.[fonte];

  const partes: React.ReactNode[] = [<b key="s" className={`font-medium ${corTexto}`}>{rotulo}</b>];
  if (sit === "erro" && e) partes.push(item("falhou em", quando(e.fim ?? e.inicio)));
  if (fonte === "precos") {
    partes.push(item("Última cotação:", grav?.ultima_cotacao ? dataBR(grav.ultima_cotacao) : "—"));
    partes.push(item("importada em", quando(e?.ultimo_ok ?? gravado)));
  } else {
    partes.push(item(`${ag.fonte} atualizado em`, quando(e?.ultimo_ok ?? null)));
    if (prox) partes.push(item(`próxima (${ag.descricao}):`, proxima(prox)));
  }
  partes.push(item("último registro gravado:", quando(gravado)));

  return caixa(ponto, partes, sit === "erro" && e?.mensagem ? `Erro: ${e.mensagem.slice(0, 300)}` : undefined);
}
