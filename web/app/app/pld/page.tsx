import Atualizacao from "@/components/Atualizacao";
import Filtros from "@/components/Filtros";
import { PerfilHorario, PldHeatmap, PldMensal } from "@/components/GraficosPld";
import { Kpi, Vazio } from "@/components/ui";
import { COR_SUB, NOME_SUB, SUBMERCADOS, dataBR, hojeBR, mesBR, num } from "@/lib/format";
import { pldHorarioMes, pldMensal, pldUltimoDia } from "@/lib/queries";

import { exigirUsuario } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PaginaPld({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await exigirUsuario("/app/pld");
  const sp = await searchParams;
  const [mensal, ultimoDia] = await Promise.all([pldMensal(), pldUltimoDia()]);
  if (!mensal.length) {
    return <Vazio titulo="Ainda não há PLD no banco" texto="Rode python -m energia pld --desde 2021." />;
  }

  const meses = [...new Set(mensal.map((m) => m.mes_referencia))].sort().reverse();
  const mes = sp.mes && meses.includes(sp.mes) ? sp.mes : meses[0];
  const sub = sp.sub && (SUBMERCADOS as readonly string[]).includes(sp.sub) ? sp.sub : "SE/CO";
  const horas = await pldHorarioMes(mes, sub);

  const ultimoMes = meses[0];
  const parcial = ultimoMes.slice(0, 7) === hojeBR().slice(0, 7);
  const doMes = (s: string, m: string) => mensal.find((x) => x.submercado === s && x.mes_referencia === m)?.pld_medio;
  const mesAnterior = meses[1];
  const diaRef = ultimoDia[0]?.data;
  const media = horas.length ? horas.reduce((a, h) => a + h.pld, 0) / horas.length : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">PLD</h1>
        <p className="text-sm text-muted">Preço de Liquidação das Diferenças · R$/MWh · fonte CCEE</p>
        <div className="mt-1.5"><Atualizacao fonte="pld" /></div>
      </div>

      <section>
        <p className="rotulo mb-2">Média de {mesBR(ultimoMes)}{parcial ? " (parcial)" : ""}</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {SUBMERCADOS.map((s) => {
            const v = doMes(s, ultimoMes);
            const ant = mesAnterior ? doMes(s, mesAnterior) : undefined;
            const delta = v != null && ant ? ((v - ant) / ant) * 100 : null;
            return (
              <Kpi key={s} rotulo={NOME_SUB[s]} valor={num(v)} cor={COR_SUB[s]}
                   sub={delta == null ? undefined : `${delta >= 0 ? "▲" : "▼"} ${num(Math.abs(delta), 1)}% vs ${mesBR(mesAnterior)}`} />
            );
          })}
        </div>
        {diaRef && (
          <p className="mt-2 text-xs text-muted">
            Último dia publicado: {dataBR(diaRef)} ·{" "}
            {ultimoDia.map((d) => `${d.submercado} ${num(d.media, 0)}`).join(" · ")}
          </p>
        )}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="cartao p-3 lg:sticky lg:top-20">
        <h2 className="px-1 font-semibold">Média mensal</h2>
        <PldMensal dados={mensal} subs={[...SUBMERCADOS]} />
        <p className="px-1 text-xs text-muted">Arraste a barra para ver outros períodos.</p>
      </section>

      <section className="cartao space-y-3 p-4">
        <h2 className="font-semibold">Hora a hora</h2>
        <Filtros campos={[
          { tipo: "select", nome: "mes", rotulo: "Mês", valor: mes,
            opcoes: meses.map((m) => ({ valor: m, rotulo: mesBR(m) })) },
          { tipo: "select", nome: "sub", rotulo: "Submercado", valor: sub,
            opcoes: SUBMERCADOS.map((s) => ({ valor: s, rotulo: NOME_SUB[s] })) },
        ]} />
        {horas.length ? (
          <>
            <div className="grid grid-cols-3 gap-3">
              <Kpi rotulo="Média" valor={num(media)} />
              <Kpi rotulo="Mínimo" valor={num(Math.min(...horas.map((h) => h.pld)))} />
              <Kpi rotulo="Máximo" valor={num(Math.max(...horas.map((h) => h.pld)))} />
            </div>
            <div>
              <p className="rotulo">Perfil médio por hora</p>
              <PerfilHorario dados={horas} />
            </div>
            <div>
              <p className="rotulo">Mapa de calor (dia × hora)</p>
              <PldHeatmap dados={horas} />
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">Sem dados horários para esse mês.</p>
        )}
      </section>
      </div>
    </div>
  );
}
