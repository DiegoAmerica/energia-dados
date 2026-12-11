"use client";
// Tela de erro do painel: mostra o problema e deixa tentar de novo, em vez de travar.
export default function ErroPainel({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="cartao mx-auto mt-10 max-w-lg p-8 text-center">
      <p className="text-lg font-semibold">Não foi possível carregar esta tela</p>
      <p className="mt-2 text-sm text-muted">
        O banco demorou para responder ou houve uma falha momentânea. Tente de novo em instantes.
      </p>
      {error.digest && <p className="mt-2 text-xs text-muted">código: {error.digest}</p>}
      <div className="mt-6 flex justify-center gap-3">
        <button onClick={reset} className="btn">Tentar de novo</button>
        <a href="/app" className="btn-ghost">Voltar ao início</a>
      </div>
    </div>
  );
}
