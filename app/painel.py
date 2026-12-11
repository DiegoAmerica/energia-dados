"""Painel do setor elétrico — rode com:

    streamlit run app/painel.py

Páginas: Mapa de tarifas · PLD · Preços de fornecedores
"""
from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

import pandas as pd
import plotly.express as px
import streamlit as st

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "src"))

from energia import analise as an  # noqa: E402
from energia import db  # noqa: E402

st.set_page_config(page_title="Energia · Dados", page_icon="⚡", layout="wide")

COMPONENTES = {
    "TUSD Encargos Fora Ponta (R$/MWh)": "tusd_encargos_fp",
    "TUSD Encargos Ponta (R$/MWh)": "tusd_encargos_p",
    "Demanda Fora Ponta (R$/kW)": "dem_fp",
    "Demanda Ponta (R$/kW)": "dem_p",
    "TE Fora Ponta (R$/MWh)": "te_fp",
    "TE Ponta (R$/MWh)": "te_p",
    "Reativa (R$/MWh)": "reativa",
}
ESTATISTICAS = {"Média das distribuidoras": "mean", "Mínimo": "min", "Máximo": "max"}
# topojson local: o mapa funciona mesmo sem acesso ao cdn.plot.ly
PLOTLY_CFG = {"topojsonURL": "/app/static/topojson/", "displaylogo": False}
CORES_SUB = {"SE/CO": "#2a6fdb", "S": "#1b9e77", "NE": "#e6a100", "N": "#c4456b"}


def brl(v, casas=2):
    if pd.isna(v):
        return "—"
    return f"R$ {v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


# ------------------------------------------------------------------ dados (cache)
@st.cache_data(ttl=600, show_spinner=False)
def _tarifas() -> pd.DataFrame:
    if not db.tabela_existe("tarifas"):
        return pd.DataFrame()
    return an.tarifas()


@st.cache_data(ttl=600, show_spinner=False)
def _pld_mensal() -> pd.DataFrame:
    return an.pld_mensal() if db.tabela_existe("pld_mensal") else pd.DataFrame()


@st.cache_data(ttl=600, show_spinner=False)
def _pld_horario(inicio, fim) -> pd.DataFrame:
    return an.pld_horario(inicio, fim) if db.tabela_existe("pld_horario") else pd.DataFrame()


@st.cache_data(ttl=600, show_spinner=False)
def _precos() -> pd.DataFrame:
    return an.precos() if db.tabela_existe("precos_fornecedores") else pd.DataFrame()


@st.cache_data(show_spinner=False)
def _geojson():
    return json.loads((RAIZ / "data" / "br_estados.geojson").read_text(encoding="utf-8"))


def _vazio(msg: str, comando: str):
    st.info(f"{msg}\n\nRode `{comando}` para carregar.")


# ================================================================== MAPA DE TARIFAS
def pagina_mapa():
    st.title("Mapa de tarifas por estado")
    base = _tarifas()
    if base.empty:
        return _vazio("Ainda não há tarifas no banco.", "python -m energia tarifas")

    with st.sidebar:
        st.header("Filtros")
        dia = st.date_input("Vigente em", value=date.today(), format="DD/MM/YYYY")
        vig = base[(base.data_inicio <= pd.Timestamp(dia)) & (base.data_fim >= pd.Timestamp(dia))]
        tipos = sorted(vig.tipo_tarifa.dropna().unique())
        tipo = st.selectbox("Tipo de tarifa", tipos, index=tipos.index("-") if "-" in tipos else 0,
                            format_func=lambda x: "Convencional (-)" if x == "-" else x)
        classes = sorted(vig[vig.tipo_tarifa == tipo].classe_tensao.dropna().unique())
        classe = st.selectbox("Classe de tensão", classes,
                              index=classes.index("A4") if "A4" in classes else 0)
        mods = sorted(vig[(vig.tipo_tarifa == tipo) & (vig.classe_tensao == classe)]
                      .mod_tarifaria.dropna().unique())
        mod = st.selectbox("Modalidade tarifária", mods,
                           index=mods.index("Verde") if "Verde" in mods else 0)
        rotulo = st.selectbox("Componente", list(COMPONENTES))
        est = st.radio("Valor do estado", list(ESTATISTICAS), horizontal=False)

    comp = COMPONENTES[rotulo]
    sel = vig[(vig.tipo_tarifa == tipo) & (vig.classe_tensao == classe) & (vig.mod_tarifaria == mod)]
    sel = sel[sel[comp].notna() & (sel[comp] != 0)]
    if sel.empty:
        st.warning(f"{rotulo} não se aplica a {classe} {mod} — escolha outro componente.")
        return

    com_uf = sel.dropna(subset=["uf"])
    por_uf = (com_uf.groupby("uf")
                     .agg(valor=(comp, ESTATISTICAS[est]), minimo=(comp, "min"),
                          maximo=(comp, "max"), distribuidoras=("distribuidora", "nunique"))
                     .reset_index())

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Estados com dado", f"{len(por_uf)}")
    c2.metric("Distribuidoras", f"{sel.distribuidora.nunique()}")
    mais = por_uf.loc[por_uf.valor.idxmax()]
    menos = por_uf.loc[por_uf.valor.idxmin()]
    c3.metric("Maior", f"{mais.uf} · {brl(mais.valor)}")
    c4.metric("Menor", f"{menos.uf} · {brl(menos.valor)}")

    fig = px.choropleth(
        por_uf, geojson=_geojson(), locations="uf", featureidkey="properties.uf",
        color="valor", color_continuous_scale="YlOrRd",
        hover_name="uf",
        hover_data={"uf": False, "valor": ":.2f", "minimo": ":.2f", "maximo": ":.2f",
                    "distribuidoras": True},
        labels={"valor": rotulo.split(" (")[0], "minimo": "mín", "maximo": "máx",
                "distribuidoras": "distribuidoras"},
    )
    fig.update_geos(fitbounds="locations", visible=False)
    fig.update_traces(marker_line_color="white", marker_line_width=0.6)
    fig.update_layout(height=720, margin=dict(l=0, r=0, t=10, b=0),
                      coloraxis_colorbar=dict(title=rotulo.split("(")[-1].rstrip(")")))
    fig.add_scattergeo(
        geojson=_geojson(), locations=por_uf.uf, featureidkey="properties.uf",
        text=[f"{v:,.0f}".replace(",", ".") for v in por_uf.valor], mode="text",
        textfont=dict(size=9, color="#222"), hoverinfo="skip", showlegend=False)
    st.plotly_chart(fig, width="stretch", config=PLOTLY_CFG)
    st.caption(f"{rotulo} · {classe} · {mod} · tipo {tipo} · vigente em {dia:%d/%m/%Y} · "
               f"valor do estado = {est.lower()}. Fonte: ANEEL.")

    st.subheader("Distribuidoras")
    ufs = ["Todos"] + sorted(com_uf.uf.unique())
    uf = st.selectbox("Estado", ufs)
    tab = sel if uf == "Todos" else sel[sel.uf == uf]
    cols = ["uf", "distribuidora", "data_inicio", "data_fim"] + [c for c in COMPONENTES.values()]
    st.dataframe(
        tab[cols].sort_values(comp, ascending=False),
        hide_index=True, width="stretch",
        column_config={
            "data_inicio": st.column_config.DateColumn("início", format="DD/MM/YYYY"),
            "data_fim": st.column_config.DateColumn("fim", format="DD/MM/YYYY"),
            **{v: st.column_config.NumberColumn(k.split(" (")[0], format="%.2f")
               for k, v in COMPONENTES.items()},
        })
    sem_uf = sorted(sel[sel.uf.isna()].distribuidora.unique())
    if sem_uf:
        st.caption(f"⚠️ Fora do mapa por falta de UF ({len(sem_uf)}): {', '.join(sem_uf)} — "
                   "inclua em data/distribuidoras_uf_manual.csv.")


# ================================================================== PLD
def pagina_pld():
    st.title("PLD — Preço de Liquidação das Diferenças")
    mensal = _pld_mensal()
    if mensal.empty:
        return _vazio("Ainda não há PLD no banco.", "python -m energia pld --desde 2021")

    subs = st.multiselect("Submercados", list(CORES_SUB), default=list(CORES_SUB))
    m = mensal[mensal.submercado.isin(subs)]
    ult = mensal[mensal.mes_referencia == mensal.mes_referencia.max()].set_index("submercado")
    cols = st.columns(4)
    ultimo = mensal.mes_referencia.max()
    parcial = " (parcial)" if ultimo.to_period("M") == pd.Timestamp.today().to_period("M") else ""
    for c, s in zip(cols, CORES_SUB):
        if s in ult.index:
            c.metric(f"{s} · {ultimo:%m/%Y}{parcial}",
                     brl(ult.loc[s, "pld_medio"]))

    fig = px.line(m, x="mes_referencia", y="pld_medio", color="submercado",
                  color_discrete_map=CORES_SUB, markers=True,
                  labels={"mes_referencia": "", "pld_medio": "R$/MWh", "submercado": ""})
    fig.update_layout(height=380, margin=dict(l=0, r=0, t=10, b=0), hovermode="x unified")
    st.plotly_chart(fig, width="stretch")

    st.subheader("Perfil horário")
    meses = sorted(mensal.mes_referencia.unique(), reverse=True)
    c1, c2 = st.columns(2)
    mes = c1.selectbox("Mês", meses, format_func=lambda d: pd.Timestamp(d).strftime("%m/%Y"))
    sub = c2.selectbox("Submercado", list(CORES_SUB))
    ini = pd.Timestamp(mes)
    h = _pld_horario(ini.date(), (ini + pd.offsets.MonthEnd(0)).date())
    h = h[h.submercado == sub]
    if h.empty:
        st.caption("Sem dados horários para esse mês.")
        return
    grade = h.pivot_table(index="hora", columns=h.data.dt.day, values="pld")
    fig = px.imshow(grade, aspect="auto", color_continuous_scale="Viridis",
                    labels=dict(x="dia", y="hora", color="R$/MWh"))
    fig.update_layout(height=460, margin=dict(l=0, r=0, t=10, b=0))
    st.plotly_chart(fig, width="stretch")
    a, b, c = st.columns(3)
    a.metric("Média do mês", brl(h.pld.mean()))
    b.metric("Mínimo horário", brl(h.pld.min()))
    c.metric("Máximo horário", brl(h.pld.max()))


# ================================================================== PREÇOS
def pagina_precos():
    st.title("Monitor de preços de fornecedores")
    df = _precos()
    if df.empty:
        return _vazio("Nenhuma cotação importada ainda.",
                      "python -m energia precos data/precos/<arquivo>.csv")

    c1, c2, c3 = st.columns(3)
    sub = c1.selectbox("Submercado", sorted(df.submercado.unique()))
    tipos = sorted(df[df.submercado == sub].tipo_energia.unique())
    tipo = c2.selectbox("Tipo de energia", tipos)
    janela = c3.slider("Cotações dos últimos (dias)", 7, 365, 60)
    f = df[(df.submercado == sub) & (df.tipo_energia == tipo)
           & (df.data_cotacao >= df.data_cotacao.max() - pd.Timedelta(days=janela))]
    if f.empty:
        st.info("Sem cotações nesse recorte.")
        return

    st.subheader("Última cotação por fornecedor e produto")
    ult = (f.sort_values("data_cotacao").groupby(["fornecedor", "produto"], as_index=False).last())
    ordem = (ult.drop_duplicates("produto").sort_values(["periodo_inicio", "periodo_fim"]).produto)
    tabela = ult.pivot(index="fornecedor", columns="produto", values="preco")[list(ordem)]
    st.dataframe(tabela.style.format("{:.2f}").highlight_min(axis=0, color="#d4f4dd"),
                 width="stretch")
    st.caption("Verde = menor preço do produto. Valores em R$/MWh.")

    st.subheader("Evolução das cotações")
    prod = st.selectbox("Produto", list(ordem))
    g = f[f.produto == prod]
    fig = px.line(g, x="data_cotacao", y="preco", color="fornecedor", markers=True,
                  labels={"data_cotacao": "", "preco": "R$/MWh", "fornecedor": ""})
    pm = _pld_mensal()
    if not pm.empty:
        ref = pm[(pm.submercado == sub)].tail(12).pld_medio.mean()
        fig.add_hline(y=ref, line_dash="dot", line_color="#888",
                      annotation_text=f"PLD médio 12m {sub}: {ref:.0f}")
    fig.update_layout(height=380, margin=dict(l=0, r=0, t=10, b=0), hovermode="x unified")
    st.plotly_chart(fig, width="stretch")

    with st.expander("Todas as cotações do recorte"):
        st.dataframe(f.drop(columns=["atualizado_em"], errors="ignore")
                      .sort_values("data_cotacao", ascending=False),
                     hide_index=True, width="stretch")


pg = st.navigation([
    st.Page(pagina_mapa, title="Mapa de tarifas", icon="🗺️", default=True),
    st.Page(pagina_pld, title="PLD", icon="📈", url_path="pld"),
    st.Page(pagina_precos, title="Preços de fornecedores", icon="💲", url_path="precos"),
])
pg.run()
