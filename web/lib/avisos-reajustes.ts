import "server-only";
import { sql, T } from "./db";
import { dataBR } from "./format";
import { enviarParaUsuario } from "./push";
import { listarReajustes } from "./queries-reajustes";

// Avisa quem segue cada distribuidora 7 dias antes, na véspera e no dia do reajuste.
// Cada aviso sai uma única vez (energia.notificacoes_enviadas).
const ANTECEDENCIAS = [7, 1, 0];

export async function avisarReajustes(hoje: string) {
  const reajustes = (await listarReajustes(hoje)).filter((r) => ANTECEDENCIAS.includes(r.dias));
  if (!reajustes.length) return { reajustes: 0, usuarios: 0, enviados: 0 };

  // quem segue cada distribuidora, tem aparelho inscrito e ainda não recebeu este aviso
  const pendentes = await sql<{ usuario_id: number; sigla: string }[]>`
    SELECT s.usuario_id, s.sigla
    FROM ${T("distribuidoras_seguidas")} s
    JOIN ${T("usuarios")} u ON u.id = s.usuario_id AND u.status = 'ativo'
    WHERE s.sigla IN ${sql(reajustes.map((r) => r.sigla))}
      AND EXISTS (SELECT 1 FROM ${T("push_inscricoes")} p WHERE p.usuario_id = s.usuario_id)`;

  const porSigla = new Map(reajustes.map((r) => [r.sigla, r]));
  const porUsuario = new Map<number, typeof reajustes>();
  for (const p of pendentes) {
    const r = porSigla.get(p.sigla)!;
    const [ja] = await sql`
      SELECT 1 FROM ${T("notificacoes_enviadas")}
      WHERE usuario_id = ${p.usuario_id} AND sigla = ${p.sigla}
        AND data_reajuste = ${r.previsto} AND antecedencia = ${r.dias}`;
    if (!ja) porUsuario.set(p.usuario_id, [...(porUsuario.get(p.usuario_id) ?? []), r]);
  }

  let enviados = 0;
  for (const [usuarioId, lista] of porUsuario) {
    const nome = (r: (typeof lista)[number]) =>
      `${r.nome && !r.nome.startsWith("Cooperativa") ? r.nome : r.sigla}${r.uf ? ` (${r.uf})` : ""}`;
    const quando = (d: number) => (d === 0 ? "hoje" : d === 1 ? "amanhã" : `em ${d} dias`);
    const title = lista.length === 1
      ? `Reajuste ${quando(lista[0].dias)}: ${nome(lista[0])}`
      : `${lista.length} reajustes de distribuidoras chegando`;
    const body = lista.map((r) => `${nome(r)} · ${dataBR(r.previsto)} (${quando(r.dias)})`).join("\n");
    const n = await enviarParaUsuario(usuarioId, { title, body, url: "/app/reajustes", tag: `reajuste-${hoje}` });
    if (n > 0) {
      enviados++;
      for (const r of lista) {
        await sql`
          INSERT INTO ${T("notificacoes_enviadas")} (usuario_id, sigla, data_reajuste, antecedencia)
          VALUES (${usuarioId}, ${r.sigla}, ${r.previsto}, ${r.dias}) ON CONFLICT DO NOTHING`;
      }
    }
  }
  return { reajustes: reajustes.length, usuarios: porUsuario.size, enviados };
}
