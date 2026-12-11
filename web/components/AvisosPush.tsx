"use client";
import { useEffect, useState } from "react";
import { enviarTeste, removerInscricao, salvarInscricao } from "@/lib/acoes-reajustes";

type Estado = "carregando" | "sem-suporte" | "iphone-instalar" | "bloqueado" | "desligado" | "ligado";

const chaveBytes = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Liga/desliga as notificações neste aparelho (Web Push): reajustes e resumo de preços. */
export default function AvisosPush({ chavePublica, seguidas, descricao }: { chavePublica: string; seguidas?: number; descricao?: string }) {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    (async () => {
      const iOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const instalado = window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setEstado(iOS && !instalado ? "iphone-instalar" : "sem-suporte");
        return;
      }
      if (Notification.permission === "denied") { setEstado("bloqueado"); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setEstado(sub ? "ligado" : "desligado");
    })().catch(() => setEstado("sem-suporte"));
  }, []);

  async function ligar() {
    setOcupado(true); setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setEstado(perm === "denied" ? "bloqueado" : "desligado"); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes(chavePublica) });
      const erro = await salvarInscricao(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } },
                                         navigator.userAgent);
      if (erro) { setMsg(erro); await sub.unsubscribe(); return; }
      setEstado("ligado");
      setMsg(await enviarTeste());
    } catch {
      setMsg("Não foi possível ativar neste aparelho. Tente de novo.");
    } finally { setOcupado(false); }
  }

  async function desligar() {
    setOcupado(true); setMsg(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await removerInscricao(sub.endpoint); await sub.unsubscribe(); }
      setEstado("desligado");
    } finally { setOcupado(false); }
  }

  const texto: Record<Estado, string> = {
    carregando: "Verificando este aparelho…",
    "sem-suporte": "Este navegador não recebe notificações. No celular, instale o app pela tela inicial.",
    "iphone-instalar": "No iPhone, os avisos só funcionam com o app instalado: toque em Compartilhar → Adicionar à Tela de Início e abra por lá.",
    bloqueado: "As notificações estão bloqueadas para este site. Libere nas configurações do navegador ou do celular e volte aqui.",
    desligado: descricao ?? "Receba um aviso 7 dias antes, na véspera e no dia do reajuste das distribuidoras que você segue.",
    ligado: seguidas === undefined
      ? "Este aparelho recebe o resumo diário de preços e os avisos de reajuste."
      : seguidas ? `Você segue ${seguidas} distribuidora(s) e recebe o aviso 7 dias antes, na véspera e no dia do reajuste.`
      : "Siga distribuidoras na lista (🔔) para receber os avisos de reajuste.",
  };

  const ligado = estado === "ligado";
  const status: Record<Estado, [string, string]> = {
    carregando: ["…", "text-muted"], "sem-suporte": ["Indisponível", "text-muted"],
    "iphone-instalar": ["Instale o app", "text-ambar"], bloqueado: ["Bloqueado", "text-neg"],
    desligado: ["Desligado", "text-muted"], ligado: ["Ligado", "text-pos"],
  };

  return (
    <section className="cartao space-y-3 p-4">
      <div className="flex items-center gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${ligado ? "bg-gradient-to-br from-azul to-ciano text-sobre-grad" : "bg-[var(--surface-2)] text-muted"}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">Notificações neste aparelho</p>
          <p className={`text-xs font-medium ${status[estado][1]}`}>{status[estado][0]}</p>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-muted">{texto[estado]}</p>
      {msg && <p className="text-sm text-ciano">{msg}</p>}

      {estado === "desligado" && (
        <button className="btn w-full sm:w-auto" disabled={ocupado} onClick={ligar}>{ocupado ? "Ativando…" : "Ativar notificações"}</button>
      )}
      {ligado && (
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button className="btn-ghost" disabled={ocupado} onClick={async () => setMsg(await enviarTeste())}>Testar</button>
          <button className="btn-ghost" disabled={ocupado} onClick={desligar}>Desligar</button>
        </div>
      )}
    </section>
  );
}
