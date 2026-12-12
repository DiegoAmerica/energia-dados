import type { Metadata } from "next";
import Link from "next/link";
import { BotaoRedefinirSenha, FormCriarUsuario, GraficoAcessos } from "@/components/AdminClient";
import PainelPipelines from "@/components/PainelPipelines";
import { Kpi } from "@/components/ui";
import { alternarAdmin, alternarBloqueio, aprovar, recusar } from "@/lib/acoes-admin";
import { exigirUsuario } from "@/lib/auth";
import { comLimite } from "@/lib/db";
import { dataHora, dispositivo, haQuanto } from "@/lib/format";
import { acessosPorDia, listarUsuarios, resumoAcessos, ultimosEventos } from "@/lib/queries-admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Administração" };

const EVENTOS: Record<string, { rotulo: string; cor: string }> = {
  login: { rotulo: "Login", cor: "text-pos" },
  login_falhou: { rotulo: "Login falhou", cor: "text-neg" },
  logout: { rotulo: "Saiu", cor: "text-muted" },
  pagina: { rotulo: "Página", cor: "text-azul-claro" },
  solicitacao: { rotulo: "Solicitação", cor: "text-ambar" },
  admin: { rotulo: "Admin", cor: "text-ciano" },
};
const STATUS: Record<string, string> = {
  ativo: "border-pos/30 bg-pos/10 text-pos",
  pendente: "border-ambar/30 bg-ambar/10 text-ambar",
  bloqueado: "border-neg/30 bg-neg/10 text-neg",
};

function Botao({ acao, id, children, perigo }: {
  acao: (f: FormData) => Promise<void>; id: number; children: React.ReactNode; perigo?: boolean;
}) {
  return (
    <form action={acao}>
      <input type="hidden" name="id" value={id} />
      <button className={`btn-sm ${perigo ? "text-neg" : ""}`}>{children}</button>
    </form>
  );
}

export default async function PaginaAdmin({ searchParams }: {
  searchParams: Promise<{ usuario?: string; evento?: string }>;
}) {
  const eu = await exigirUsuario("/app/admin", { admin: true });
  const sp = await searchParams;
  const filtro = {
    usuario: sp.usuario && /^\d+$/.test(sp.usuario) ? Number(sp.usuario) : undefined,
    evento: sp.evento && sp.evento in EVENTOS ? sp.evento : undefined,
  };
  const [usuarios, resumo, eventos, porDia] = await Promise.all([
    comLimite(listarUsuarios(), 15000, "usuários"),
    comLimite(resumoAcessos(), 15000, "resumo"),
    comLimite(ultimosEventos(filtro), 15000, "histórico de acessos"),
    comLimite(acessosPorDia(), 15000, "acessos por dia"),
  ]);
  const pendentes = usuarios.filter((u) => u.status === "pendente");
  const demais = usuarios.filter((u) => u.status !== "pendente");
  const filtrado = filtro.usuario ? usuarios.find((u) => u.id === filtro.usuario) : undefined;
  const link = (p: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ ...sp, ...p }).filter(([, v]) => v) as [string, string][]);
    return `?${q}#acessos`;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Administração</h1>
        <p className="text-sm text-muted">Libere acessos e acompanhe quem usa o painel.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi rotulo="Usuários ativos" valor={String(resumo.ativos)} />
        <Kpi rotulo="Aguardando aprovação" valor={String(resumo.pendentes)} cor={resumo.pendentes ? "var(--amber)" : undefined} />
        <Kpi rotulo="Logins hoje" valor={String(resumo.logins_hoje)} />
        <Kpi rotulo="Usaram nos últimos 7 dias" valor={String(resumo.usuarios_7d)} />
      </div>

      {/* ------------------------------------------------ pendentes */}
      {pendentes.length > 0 && (
        <section className="cartao border-ambar/30 p-4">
          <h2 className="mb-3 font-semibold">Solicitações de acesso <span className="text-ambar">({pendentes.length})</span></h2>
          <ul className="divide-y divide-[var(--line)]">
            {pendentes.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{u.nome}{u.empresa && <span className="text-muted"> · {u.empresa}</span>}</p>
                  <p className="truncate text-xs text-muted">{u.email} · pediu {haQuanto(u.criado_em)}</p>
                </div>
                <div className="flex gap-2">
                  <form action={aprovar}><input type="hidden" name="id" value={u.id} />
                    <button className="btn !py-1.5">Aprovar</button></form>
                  <Botao acao={recusar} id={u.id} perigo>Recusar</Botao>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* ------------------------------------------------ usuários */}
        <section className="cartao p-4">
          <h2 className="mb-3 font-semibold">Usuários <span className="text-sm font-normal text-muted">({demais.length})</span></h2>
          <ul className="divide-y divide-[var(--line)]">
            {demais.map((u) => (
              <li key={u.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 font-medium">
                      {u.nome}
                      {u.papel === "admin" && <span className="tag !text-ciano">admin</span>}
                      <span className={`tag ${STATUS[u.status]}`}>{u.status}</span>
                      {u.trocar_senha && <span className="tag">senha temporária</span>}
                      {u.id === eu.id && <span className="tag">você</span>}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {u.email}{u.empresa ? ` · ${u.empresa}` : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      último acesso {haQuanto(u.ultimo_acesso)} · {u.acessos_30d} acessos em 30 dias ·{" "}
                      <Link href={link({ usuario: String(u.id), evento: undefined })} className="text-azul-claro hover:underline">ver histórico</Link>
                    </p>
                  </div>
                  {u.id !== eu.id && (
                    <div className="flex flex-wrap gap-1.5">
                      <Botao acao={alternarBloqueio} id={u.id} perigo={u.status !== "bloqueado"}>
                        {u.status === "bloqueado" ? "Reativar" : "Bloquear"}
                      </Botao>
                      <Botao acao={alternarAdmin} id={u.id}>{u.papel === "admin" ? "Tirar admin" : "Tornar admin"}</Botao>
                      <BotaoRedefinirSenha id={u.id} />
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <div className="space-y-4">
          <section className="cartao p-4">
            <h2 className="mb-3 font-semibold">Criar acesso</h2>
            <p className="mb-3 text-xs text-muted">
              Cria o usuário já liberado, com uma senha temporária para você repassar.
            </p>
            <FormCriarUsuario />
          </section>
          <section className="cartao p-4">
            <h2 className="font-semibold">Usuários por dia</h2>
            <p className="text-xs text-muted">últimos 30 dias</p>
            <GraficoAcessos dados={porDia} />
          </section>
        </div>
      </div>

      {/* ------------------------------------------------ pipelines */}
      <PainelPipelines />

      {/* ------------------------------------------------ acessos */}
      <section id="acessos" className="cartao scroll-mt-20 p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">
            Quem acessou{filtrado ? ` · ${filtrado.nome}` : ""}
            {filtrado && <Link href={link({ usuario: undefined })} className="ml-2 text-sm font-normal text-azul-claro">limpar</Link>}
          </h2>
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            <Link href={link({ evento: undefined })} className={`chip !py-1 !text-xs ${!filtro.evento ? "chip-ativo" : ""}`}>Todos</Link>
            {Object.entries(EVENTOS).map(([k, v]) => (
              <Link key={k} href={link({ evento: k })} className={`chip !py-1 !text-xs ${filtro.evento === k ? "chip-ativo" : ""}`}>{v.rotulo}</Link>
            ))}
          </div>
        </div>

        {/* celular: lista */}
        <ul className="divide-y divide-[var(--line)] text-sm md:hidden">
          {eventos.map((e) => (
            <li key={e.id} className="py-2">
              <div className="flex justify-between gap-2">
                <span className="truncate font-medium">{e.nome ?? e.email ?? "—"}</span>
                <span className="shrink-0 text-xs text-muted num">{dataHora(e.criado_em)}</span>
              </div>
              <p className="text-xs text-muted">
                <span className={EVENTOS[e.evento]?.cor}>{EVENTOS[e.evento]?.rotulo ?? e.evento}</span>
                {e.rota ? ` · ${e.rota}` : ""}{e.detalhe ? ` · ${e.detalhe}` : ""} · {dispositivo(e.user_agent)}
              </p>
            </li>
          ))}
        </ul>

        {/* desktop: tabela */}
        <div className="hidden max-h-[520px] overflow-auto md:block">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-solido text-left text-xs text-muted">
              <tr>
                <th className="py-2 pr-3 font-medium">Quando</th>
                <th className="px-2 py-2 font-medium">Quem</th>
                <th className="px-2 py-2 font-medium">Evento</th>
                <th className="px-2 py-2 font-medium">Página / detalhe</th>
                <th className="px-2 py-2 font-medium">Dispositivo</th>
                <th className="px-2 py-2 font-medium">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {eventos.map((e) => (
                <tr key={e.id} className="hover:bg-[var(--surface-2)]">
                  <td className="whitespace-nowrap py-2 pr-3 text-muted num">{dataHora(e.criado_em)}</td>
                  <td className="px-2 py-2"><p>{e.nome ?? "—"}</p><p className="text-xs text-muted">{e.email}</p></td>
                  <td className={`px-2 py-2 ${EVENTOS[e.evento]?.cor ?? ""}`}>{EVENTOS[e.evento]?.rotulo ?? e.evento}</td>
                  <td className="px-2 py-2 text-ink-2">{e.rota}{e.detalhe ? <span className="text-muted"> · {e.detalhe}</span> : ""}</td>
                  <td className="px-2 py-2 text-muted">{dispositivo(e.user_agent)}</td>
                  <td className="px-2 py-2 text-xs text-muted num">{e.ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!eventos.length && <p className="py-6 text-center text-sm text-muted">Nenhum acesso registrado.</p>}
        <p className="mt-2 text-xs text-muted">
          Mostra os 150 eventos mais recentes. Visitas à mesma página pelo mesmo usuário são agrupadas a cada 5 minutos.
        </p>
      </section>
    </div>
  );
}
