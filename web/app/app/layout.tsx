import { cookies } from "next/headers";
import Nav from "@/components/Nav";
import { sessaoAtual } from "@/lib/auth";

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const [s, c] = await Promise.all([sessaoAtual(), cookies()]);
  const tema = c.get("tema")?.value === "claro" ? "claro" : "escuro";
  return (
    // o tema vale só para o painel; a home e o login continuam sempre escuros
    <div id="tema-raiz" data-tema={tema} className="tema-fundo min-h-dvh">
      {/* faixa sob a barra de status do celular (hora/bateria do iPhone são sempre brancas) */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[env(safe-area-inset-top)] bg-[#05070d]" />
      <Nav nome={s?.nome ?? ""} admin={s?.papel === "admin"} temaInicial={tema} />
      <main className="mx-auto max-w-7xl px-4 pb-28 pt-4 md:pb-10 md:pt-6">{children}</main>
    </div>
  );
}
