"use client";
import type { EChartsOption } from "echarts";
import { useActionState, useMemo, useState } from "react";
import { criarUsuario, redefinirSenha, type Resultado } from "@/lib/acoes-admin";
import Grafico from "./Grafico";

function SenhaGerada({ r }: { r: Resultado }) {
  const [copiado, setCopiado] = useState(false);
  if (!r) return null;
  if (r.erro) return <p className="text-sm text-neg">{r.erro}</p>;
  return (
    <div className="rounded-xl border border-ciano/30 bg-ciano/10 p-3 text-sm">
      <p className="text-ink-2">{r.ok}</p>
      {r.senha && (
        <div className="mt-2 flex items-center gap-2">
          <code className="rounded-lg bg-black/40 px-2.5 py-1.5 font-mono text-base tracking-wider text-ink">{r.senha}</code>
          <button type="button" className="btn-sm"
            onClick={() => { navigator.clipboard.writeText(r.senha!); setCopiado(true); }}>
            {copiado ? "copiado ✓" : "copiar"}
          </button>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">Ela aparece só agora. No primeiro login, a pessoa é obrigada a trocá-la.</p>
    </div>
  );
}

export function FormCriarUsuario() {
  const [r, acao, enviando] = useActionState(criarUsuario, undefined);
  return (
    <form action={acao} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="campo">Nome<input name="nome" required className="entrada" /></label>
        <label className="campo">E-mail<input name="email" type="email" required className="entrada" /></label>
        <label className="campo">Empresa<input name="empresa" className="entrada" /></label>
        <label className="campo">Perfil
          <select name="papel" className="entrada" defaultValue="usuario">
            <option value="usuario">Usuário</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
      </div>
      <button className="btn" disabled={enviando}>{enviando ? "Criando..." : "Criar acesso"}</button>
      <SenhaGerada r={r} />
    </form>
  );
}

export function BotaoRedefinirSenha({ id }: { id: number }) {
  const [r, acao, enviando] = useActionState(redefinirSenha, undefined);
  return (
    <div>
      <form action={acao} onSubmit={(e) => { if (!confirm("Gerar uma nova senha temporária? A senha atual deixa de valer.")) e.preventDefault(); }}>
        <input type="hidden" name="id" value={id} />
        <button className="btn-sm" disabled={enviando}>{enviando ? "..." : "Nova senha"}</button>
      </form>
      {r && <div className="mt-2"><SenhaGerada r={r} /></div>}
    </div>
  );
}

export function GraficoAcessos({ dados }: { dados: { dia: string; usuarios: number; eventos: number }[] }) {
  const option = useMemo<EChartsOption>(() => ({
    grid: { left: 30, right: 8, top: 10, bottom: 24 },
    tooltip: { trigger: "axis", confine: true },
    xAxis: { type: "category", data: dados.map((d) => `${d.dia.slice(8, 10)}/${d.dia.slice(5, 7)}`),
             axisLabel: { fontSize: 10, color: "#8a93a6" }, axisLine: { lineStyle: { color: "rgba(255,255,255,.15)" } } },
    yAxis: { type: "value", minInterval: 1, axisLabel: { fontSize: 10, color: "#8a93a6" },
             splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } } },
    series: [{
      name: "Usuários", type: "bar", data: dados.map((d) => d.usuarios), barMaxWidth: 14,
      itemStyle: { borderRadius: [4, 4, 0, 0], color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [{ offset: 0, color: "#22d3ee" }, { offset: 1, color: "#3987e5" }] } },
    }],
  }), [dados]);
  return <Grafico option={option} altura={170} />;
}
