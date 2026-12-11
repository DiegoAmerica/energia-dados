"use client";
import { useState, type FormEvent } from "react";
import { excluirIcmsIbs, excluirPisCbs, salvarIcmsIbs, salvarPisCbs, type ResultadoTributo } from "@/lib/acoes-tributos";
import { TODAS, UFS } from "@/lib/tributos-comum";

/**
 * Envia o formulário chamando a ação direto (sem useActionState: com a página revalidada
 * logo em seguida, o estado da ação ficava preso em "Salvando…").
 */
function useEnvio(acao: (prev: ResultadoTributo, form: FormData) => Promise<ResultadoTributo>) {
  const [r, setR] = useState<ResultadoTributo>(undefined);
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    try { setR(await acao(undefined, new FormData(e.currentTarget))); }
    catch { setR({ erro: "Não foi possível salvar agora. Tente de novo." }); }
    finally { setEnviando(false); }
  }
  return { r, enviar, enviando };
}

function Aviso({ r }: { r: ResultadoTributo }) {
  if (!r) return null;
  return r.erro
    ? <p role="alert" className="rounded-xl border border-neg/30 bg-neg/10 px-3 py-2 text-sm text-neg">{r.erro}</p>
    : <p role="status" className="rounded-xl border border-pos/30 bg-pos/10 px-3 py-2 text-sm text-pos">{r.ok}</p>;
}

function CampoPct({ nome, rotulo, dica, valor }: { nome: string; rotulo: string; dica?: string; valor?: string }) {
  return (
    <label className="campo">
      <span>{rotulo} <span className="text-xs font-normal text-muted">(%)</span></span>
      <input name={nome} inputMode="decimal" placeholder={dica} autoComplete="off" className="entrada"
             defaultValue={valor} />
    </label>
  );
}

export function FormPisCbs({ distribuidoras, mesPadrao }: { distribuidoras: string[]; mesPadrao: string }) {
  const { r, enviar, enviando } = useEnvio(salvarPisCbs);
  const c = r?.campos ?? {};
  return (
    <form onSubmit={enviar} className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <label className="campo col-span-2 md:col-span-1">Distribuidora
          <select name="distribuidora" required className="entrada" defaultValue={c.distribuidora ?? ""}>
            <option value="" disabled>Escolha…</option>
            <option value={TODAS}>Todas as distribuidoras</option>
            {distribuidoras.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label className="campo col-span-2 md:col-span-1">Competência
          <input name="mes" type="month" required defaultValue={c.mes || mesPadrao} className="entrada" />
        </label>
        <CampoPct nome="pis" rotulo="PIS/COFINS" dica="ex.: 5,47" valor={c.pis} />
        <CampoPct nome="cbs" rotulo="CBS" dica="ex.: 0,9" valor={c.cbs} />
      </div>
      <p className="text-xs text-muted">
        Preencha um ou os dois. Campo vazio mantém o valor já cadastrado naquele mês. “Todas as distribuidoras” é
        útil para a CBS, que tende a ser a mesma para todas.
      </p>
      <Aviso r={r} />
      <button className="btn w-full sm:w-auto" disabled={enviando}>{enviando ? "Salvando…" : "Salvar alíquota"}</button>
    </form>
  );
}

export function FormIcmsIbs({ classes, inicioPadrao }: { classes: string[]; inicioPadrao: string }) {
  const { r, enviar, enviando } = useEnvio(salvarIcmsIbs);
  const rot = (c: string) => c.charAt(0) + c.slice(1).toLowerCase();
  const v = r?.campos ?? {};
  return (
    <form onSubmit={enviar} className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <label className="campo">Estado
          <select name="uf" required className="entrada" defaultValue={v.uf ?? ""}>
            <option value="" disabled>UF…</option>
            <option value={TODAS}>Todos</option>
            {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </label>
        <label className="campo">Classe
          <select name="classe" required className="entrada" defaultValue={v.classe ?? ""}>
            <option value="" disabled>Escolha…</option>
            <option value={TODAS}>Todas do estado</option>
            {classes.map((c) => <option key={c} value={c}>{rot(c)}</option>)}
          </select>
        </label>
        <label className="campo col-span-2 md:col-span-1">Início de vigência
          <input name="inicio" type="date" required defaultValue={v.inicio || inicioPadrao} className="entrada" />
        </label>
        <CampoPct nome="icms" rotulo="ICMS" dica="ex.: 18" valor={v.icms} />
        <CampoPct nome="ibs" rotulo="IBS" dica="ex.: 0,1" valor={v.ibs} />
      </div>
      <p className="text-xs text-muted">
        Preencha um ou os dois. Campo vazio mantém o valor já cadastrado na mesma vigência. Uma vigência nova vale a
        partir da data informada; as anteriores continuam no histórico.
      </p>
      <Aviso r={r} />
      <button className="btn w-full sm:w-auto" disabled={enviando}>{enviando ? "Salvando…" : "Salvar alíquota"}</button>
    </form>
  );
}

/** Botão de excluir um cadastro manual (pede confirmação). */
export function Excluir({ tipo, campos, rotulo }: { tipo: "pis" | "icms"; campos: Record<string, string>; rotulo: string }) {
  return (
    <form action={tipo === "pis" ? excluirPisCbs : excluirIcmsIbs}
          onSubmit={(e) => { if (!window.confirm(`Excluir ${rotulo}?`)) e.preventDefault(); }}>
      {Object.entries(campos).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className="rounded-lg px-2 py-1 text-xs text-muted transition hover:bg-neg/10 hover:text-neg">Excluir</button>
    </form>
  );
}
