"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { entrar, solicitarAcesso, type Estado } from "@/lib/acoes-auth";

function CampoSenha({ nome = "senha", rotulo = "Senha", autocomplete = "current-password" }: {
  nome?: string; rotulo?: string; autocomplete?: string;
}) {
  const [ver, setVer] = useState(false);
  return (
    <label className="campo">
      {rotulo}
      <span className="relative">
        <input name={nome} type={ver ? "text" : "password"} required autoComplete={autocomplete}
               className="entrada pr-16" />
        <button type="button" onClick={() => setVer(!ver)}
          className="absolute inset-y-0 right-2 my-auto h-7 rounded-md px-2 text-xs text-muted hover:text-ink">
          {ver ? "ocultar" : "mostrar"}
        </button>
      </span>
    </label>
  );
}

function Aviso({ estado }: { estado: Estado }) {
  if (!estado) return null;
  if (estado.erro) {
    return <p role="alert" className="rounded-xl border border-neg/30 bg-neg/10 px-3 py-2 text-sm text-neg">{estado.erro}</p>;
  }
  return <p role="status" className="rounded-xl border border-pos/30 bg-pos/10 px-3 py-2 text-sm text-pos">{estado.ok}</p>;
}

export function FormLogin({ proximo }: { proximo?: string }) {
  const [estado, acao, enviando] = useActionState(entrar, undefined);
  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="proximo" value={proximo ?? ""} />
      <label className="campo">
        E-mail
        <input name="email" type="email" required autoComplete="email" inputMode="email" className="entrada"
               key={`e-${estado?.campos?.email}`} defaultValue={estado?.campos?.email} />
      </label>
      <CampoSenha />
      <Aviso estado={estado} />
      <button className="btn w-full" disabled={enviando}>{enviando ? "Entrando..." : "Entrar"}</button>
      <p className="text-center text-sm text-muted">
        Ainda não tem acesso?{" "}
        <Link href="/solicitar-acesso" className="font-medium text-azul-claro hover:underline">Solicitar acesso</Link>
      </p>
    </form>
  );
}

export function FormSolicitacao() {
  const [estado, acao, enviando] = useActionState(solicitarAcesso, undefined);
  if (estado?.ok) {
    return (
      <div className="space-y-4 text-center">
        <Aviso estado={estado} />
        <Link href="/login" className="btn w-full">Ir para o login</Link>
      </div>
    );
  }
  return (
    <form action={acao} className="space-y-4">
      <label className="campo">Nome<input name="nome" required autoComplete="name" className="entrada"
        key={`n-${estado?.campos?.nome}`} defaultValue={estado?.campos?.nome} /></label>
      <label className="campo">Empresa <span className="text-xs font-normal text-muted">(opcional)</span>
        <input name="empresa" autoComplete="organization" className="entrada"
          key={`m-${estado?.campos?.empresa}`} defaultValue={estado?.campos?.empresa} />
      </label>
      <label className="campo">
        E-mail
        <input name="email" type="email" required autoComplete="email" inputMode="email" className="entrada"
               key={`e-${estado?.campos?.email}`} defaultValue={estado?.campos?.email} />
      </label>
      <CampoSenha rotulo="Crie uma senha" autocomplete="new-password" />
      <p className="-mt-2 text-xs text-muted">Mínimo de 8 caracteres, com letras e números.</p>
      <Aviso estado={estado} />
      <button className="btn w-full" disabled={enviando}>{enviando ? "Enviando..." : "Solicitar acesso"}</button>
      <p className="text-center text-sm text-muted">
        Já tem acesso? <Link href="/login" className="font-medium text-azul-claro hover:underline">Entrar</Link>
      </p>
    </form>
  );
}
