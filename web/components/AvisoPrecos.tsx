"use client";
import { useState, useTransition } from "react";
import { enviarResumoPrecosAgora, salvarAvisoPrecos } from "@/lib/acoes-reajustes";

const SUBS: [string, string][] = [["SE/CO", "Sudeste/CO"], ["S", "Sul"], ["NE", "Nordeste"], ["N", "Norte"]];

/** Configura o resumo diário (push) com o melhor preço por ano de cada tipo de energia. */
export default function AvisoPrecos({ ativo, segmento, submercados }: {
  ativo: boolean; segmento: string; submercados: string[];
}) {
  const [on, setOn] = useState(ativo);
  const [seg, setSeg] = useState(segmento);
  const [subs, setSubs] = useState<string[]>(Array.isArray(submercados) && submercados.length ? submercados : ["SE/CO"]);
  const [msg, setMsg] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const form = (ligado: boolean, s = seg, ss = subs) => {
    const f = new FormData();
    f.set("ativo", ligado ? "1" : "0"); f.set("segmento", s);
    (ss.length ? ss : ["SE/CO"]).forEach((x) => f.append("sub", x));
    return f;
  };
  const salvar = (ligado: boolean, s = seg, ss = subs) =>
    iniciar(async () => { await salvarAvisoPrecos(form(ligado, s, ss)); setMsg(ligado ? "Resumo diário ligado ✓" : "Resumo diário desligado."); });

  const chip = (ativoChip: boolean) =>
    `rounded-full border px-3.5 py-1.5 text-sm transition ${ativoChip
      ? "border-transparent bg-gradient-to-r from-azul to-ciano text-sobre-grad"
      : "border-[var(--line)] text-muted hover:text-ink"}`;

  return (
    <section className="cartao space-y-4 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">Resumo diário de preços</p>
          <p className={`text-xs font-medium ${on ? "text-pos" : "text-muted"}`}>{on ? "Ligado · todo dia de manhã" : "Desligado"}</p>
        </div>
        {/* interruptor */}
        <button role="switch" aria-checked={on} aria-label="Resumo diário de preços" disabled={pendente}
                onClick={() => { setOn(!on); salvar(!on); }}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-gradient-to-r from-azul to-ciano" : "bg-[var(--surface-2)] ring-1 ring-[var(--line)]"}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
        </button>
      </div>

      <p className="text-sm leading-relaxed text-muted">
        O melhor preço de cada ano (5 anos), por tipo de energia, e de qual fornecedor. Uma notificação por submercado escolhido.
      </p>

      <div className="space-y-1.5">
        <p className="rotulo">Segmento</p>
        <div className="flex flex-wrap gap-2">
          {["atacado", "varejo"].map((s) => (
            <button key={s} className={chip(seg === s)} disabled={pendente}
                    onClick={() => { setSeg(s); if (on) salvar(true, s); }}>
              {s === "atacado" ? "Atacado" : "Varejo"}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="rotulo">Submercados</p>
        <div className="flex flex-wrap gap-2">
          {SUBS.map(([v, r]) => {
            const sel = subs.includes(v);
            return (
              <button key={v} className={chip(sel)} disabled={pendente}
                      onClick={() => {
                        const novo = sel ? subs.filter((x) => x !== v) : [...subs, v];
                        if (!novo.length) return;
                        setSubs(novo); if (on) salvar(true, seg, novo);
                      }}>
                {r}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <button className="btn-ghost w-full sm:w-auto" disabled={pendente}
                onClick={() => iniciar(async () => setMsg(await enviarResumoPrecosAgora(form(true))))}>
          Enviar agora para testar
        </button>
        {msg && <p className="text-sm text-ciano">{msg}</p>}
      </div>
    </section>
  );
}
