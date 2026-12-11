"use client";
import { useActionState } from "react";
import { trocarSenha } from "@/lib/acoes-auth";

export default function FormSenha() {
  const [estado, acao, enviando] = useActionState(trocarSenha, undefined);
  return (
    <form action={acao} className="space-y-3">
      <label className="campo">Senha atual
        <input name="atual" type="password" required autoComplete="current-password" className="entrada" />
      </label>
      <label className="campo">Nova senha
        <input name="nova" type="password" required autoComplete="new-password" className="entrada" />
      </label>
      <label className="campo">Confirme a nova senha
        <input name="confirmacao" type="password" required autoComplete="new-password" className="entrada" />
      </label>
      <p className="text-xs text-muted">Mínimo de 8 caracteres, com letras e números.</p>
      {estado?.erro && <p role="alert" className="text-sm text-neg">{estado.erro}</p>}
      {estado?.ok && <p role="status" className="text-sm text-pos">{estado.ok}</p>}
      <button className="btn" disabled={enviando}>{enviando ? "Salvando..." : "Alterar senha"}</button>
    </form>
  );
}
