import "server-only";
import { sql, T } from "./db";

export type LinhaUsuario = {
  id: number; email: string; nome: string; empresa: string | null; papel: "admin" | "usuario";
  status: "pendente" | "ativo" | "bloqueado"; criado_em: string; ultimo_acesso: string | null;
  acessos_30d: number; trocar_senha: boolean;
};

export async function listarUsuarios(): Promise<LinhaUsuario[]> {
  return sql<LinhaUsuario[]>`
    SELECT u.id, u.email, u.nome, u.empresa, u.papel, u.status, u.criado_em, u.ultimo_acesso,
           u.trocar_senha,
           (SELECT count(*)::int FROM ${T("acessos")} a
             WHERE a.usuario_id = u.id AND a.evento IN ('login', 'pagina')
               AND a.criado_em > now() - interval '30 days') AS acessos_30d
    FROM ${T("usuarios")} u
    ORDER BY (u.status = 'pendente') DESC, u.ultimo_acesso DESC NULLS LAST, u.criado_em DESC`;
}

export type Resumo = { ativos: number; pendentes: number; logins_hoje: number; usuarios_7d: number };

export async function resumoAcessos(): Promise<Resumo> {
  const [r] = await sql<Resumo[]>`
    SELECT
      (SELECT count(*)::int FROM ${T("usuarios")} WHERE status = 'ativo') AS ativos,
      (SELECT count(*)::int FROM ${T("usuarios")} WHERE status = 'pendente') AS pendentes,
      (SELECT count(*)::int FROM ${T("acessos")}
        WHERE evento = 'login' AND criado_em >= date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo') AS logins_hoje,
      (SELECT count(DISTINCT usuario_id)::int FROM ${T("acessos")}
        WHERE evento IN ('login', 'pagina') AND criado_em > now() - interval '7 days') AS usuarios_7d`;
  return r;
}

export type Evento = {
  id: number; criado_em: string; evento: string; rota: string | null; detalhe: string | null;
  ip: string | null; user_agent: string | null; email: string | null; nome: string | null;
};

export async function ultimosEventos(filtro: { usuario?: number; evento?: string }, limite = 150): Promise<Evento[]> {
  return sql<Evento[]>`
    SELECT a.id, a.criado_em, a.evento, a.rota, a.detalhe, a.ip, a.user_agent,
           coalesce(u.email, a.email) AS email, u.nome
    FROM ${T("acessos")} a
    LEFT JOIN ${T("usuarios")} u ON u.id = a.usuario_id
    WHERE true
      ${filtro.usuario ? sql`AND a.usuario_id = ${filtro.usuario}` : sql``}
      ${filtro.evento ? sql`AND a.evento = ${filtro.evento}` : sql``}
    ORDER BY a.criado_em DESC
    LIMIT ${limite}`;
}

export async function acessosPorDia(): Promise<{ dia: string; usuarios: number; eventos: number }[]> {
  return sql`
    SELECT to_char(d, 'YYYY-MM-DD') AS dia,
           count(DISTINCT a.usuario_id)::int AS usuarios,
           count(a.id)::int AS eventos
    FROM generate_series((now() AT TIME ZONE 'America/Sao_Paulo')::date - 29,
                         (now() AT TIME ZONE 'America/Sao_Paulo')::date, interval '1 day') d
    LEFT JOIN ${T("acessos")} a
      ON (a.criado_em AT TIME ZONE 'America/Sao_Paulo')::date = d::date
     AND a.evento IN ('login', 'pagina')
    GROUP BY d ORDER BY d`;
}
