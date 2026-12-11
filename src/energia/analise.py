"""Funções de leitura prontas para análise em Python / notebook.

Tudo devolve pandas.DataFrame com números em float e datas em datetime64,
para você usar direto em groupby, merge, gráficos etc.

    from energia import analise as an
    t = an.tarifas_vigentes("2026-12-01", classe_tensao="A4", mod_tarifaria="Verde")
    pld = an.pld_mensal(submercado="SE/CO")
"""
from __future__ import annotations

from datetime import date

import pandas as pd

from energia import db
from energia.tarifas import COLS_VALOR, expandir_mensal  # noqa: F401  (reexporta)

VALORES = [c.lower() for c in COLS_VALOR]

ROTULOS = {
    "dem_p": "Demanda Ponta (R$/kW)",
    "dem_fp": "Demanda Fora Ponta (R$/kW)",
    "tusd_encargos_p": "TUSD Encargos Ponta (R$/MWh)",
    "tusd_encargos_fp": "TUSD Encargos Fora Ponta (R$/MWh)",
    "te_p": "TE Ponta (R$/MWh)",
    "te_fp": "TE Fora Ponta (R$/MWh)",
    "reativa": "Reativa (R$/MWh)",
}


def _tipos(df: pd.DataFrame, datas=(), nums=()) -> pd.DataFrame:
    for c in datas:
        if c in df:
            df[c] = pd.to_datetime(df[c])
    for c in nums:
        if c in df:
            df[c] = pd.to_numeric(df[c], errors="coerce").astype(float)
    return df


# ---------------------------------------------------------------- tarifas
def tarifas(**filtros) -> pd.DataFrame:
    """Base completa de tarifas + UF/submercado da distribuidora.

    filtros: distribuidora, classe_tensao, mod_tarifaria, tipo_tarifa, uf, submercado
    (valor único ou lista).
    """
    t = db.ler_tabela("tarifas")
    d = db.ler_tabela("distribuidoras")[["sigla", "uf", "submercado", "nome"]]
    t = t.merge(d, left_on="distribuidora", right_on="sigla", how="left").drop(columns="sigla")
    t = _tipos(t, datas=["data_inicio", "data_fim"], nums=VALORES)
    for col, val in filtros.items():
        if val is None:
            continue
        t = t[t[col].isin(val if isinstance(val, (list, tuple, set)) else [val])]
    return t.reset_index(drop=True)


def tarifas_mensais(**filtros) -> pd.DataFrame:
    """Base mensal com pro rata (uma linha por mês; reajuste no meio do mês = média
    ponderada pelos dias). filtros: distribuidora, classe_tensao, mod_tarifaria, tipo_tarifa,
    ano_mes (valor único ou lista)."""
    t = db.ler_tabela("tarifas_mensal")
    t = _tipos(t, datas=["data_inicio", "data_fim"], nums=VALORES)
    for col, val in filtros.items():
        if val is None:
            continue
        t = t[t[col].isin(val if isinstance(val, (list, tuple, set)) else [val])]
    return t.reset_index(drop=True)


def tarifas_vigentes(em: str | date | None = None, **filtros) -> pd.DataFrame:
    """Tarifas vigentes numa data (padrão: hoje)."""
    dia = pd.Timestamp(em or date.today())
    t = tarifas(**filtros)
    return t[(t["data_inicio"] <= dia) & (t["data_fim"] >= dia)].reset_index(drop=True)


def tarifa_por_uf(em=None, componente: str = "tusd_encargos_fp",
                  estatistica: str = "mean", **filtros) -> pd.DataFrame:
    """Uma linha por UF: estatística do componente entre as distribuidoras do estado."""
    t = tarifas_vigentes(em, **filtros).dropna(subset=["uf", componente])
    t = t[t[componente] != 0]
    return (t.groupby("uf")
             .agg(valor=(componente, estatistica), minimo=(componente, "min"),
                  maximo=(componente, "max"), distribuidoras=("distribuidora", "nunique"))
             .reset_index())


# ---------------------------------------------------------------- PLD
def pld_horario(inicio=None, fim=None, submercado=None) -> pd.DataFrame:
    where, p = [], {}
    if inicio:
        where.append("data >= :ini"); p["ini"] = pd.Timestamp(inicio).date()
    if fim:
        where.append("data <= :fim"); p["fim"] = pd.Timestamp(fim).date()
    if submercado:
        where.append("submercado = :sub"); p["sub"] = submercado
    df = db.ler_tabela("pld_horario", where=" AND ".join(where), params=p)
    df = _tipos(df, datas=["data", "mes_referencia"], nums=["pld"])
    if not df.empty:
        df["datahora"] = df["data"] + pd.to_timedelta(df["hora"], unit="h")
    return df.sort_values(["submercado", "data", "hora"]).reset_index(drop=True)


def pld_mensal(submercado=None) -> pd.DataFrame:
    where = "submercado = :sub" if submercado else ""
    df = db.ler_tabela("pld_mensal", where=where, params={"sub": submercado} if submercado else None)
    df = _tipos(df, datas=["mes_referencia"], nums=["pld_medio"])
    return df.sort_values(["submercado", "mes_referencia"]).reset_index(drop=True)


# ---------------------------------------------------------------- preços
def precos(fornecedor=None, submercado=None, tipo_energia=None, segmento=None) -> pd.DataFrame:
    df = db.ler_tabela("precos_fornecedores")
    df = _tipos(df, datas=["data_cotacao", "periodo_inicio", "periodo_fim"], nums=["preco"])
    for col, val in [("fornecedor", fornecedor), ("submercado", submercado),
                     ("tipo_energia", tipo_energia), ("segmento", segmento)]:
        if val:
            df = df[df[col].isin(val if isinstance(val, (list, tuple)) else [val])]
    return df.sort_values("data_cotacao").reset_index(drop=True)


def ultimas_cotacoes(**filtros) -> pd.DataFrame:
    """Cotação mais recente de cada fornecedor × submercado × tipo × período."""
    df = precos(**filtros)
    chave = ["fornecedor", "segmento", "submercado", "tipo_energia", "periodo_inicio", "periodo_fim"]
    return df.sort_values("data_cotacao").groupby(chave, as_index=False).last()


def bandeiras(inicio=None, fim=None) -> pd.DataFrame:
    """Bandeira tarifária mês a mês (adicional em R$/MWh sobre o consumo do cativo).

    >>> an.bandeiras("2024-01", "2026-12")
    """
    df = _tipos(db.ler_tabela("bandeiras"), datas=("competencia",), nums=("adicional",))
    if inicio:
        df = df[df["competencia"] >= pd.Timestamp(str(inicio)[:7] + "-01")]
    if fim:
        df = df[df["competencia"] <= pd.Timestamp(str(fim)[:7] + "-01")]
    return df.sort_values("competencia").reset_index(drop=True)


def bandeira_vigente(em=None) -> dict | None:
    """Bandeira do mês de `em` (padrão: hoje) como dict, ou None se ainda não publicada."""
    mes = pd.Timestamp(em or date.today()).to_period("M").to_timestamp()
    df = bandeiras()
    linha = df[df["competencia"] == mes]
    return None if linha.empty else linha.iloc[0].to_dict()


def depara_distribuidoras() -> dict[str, str]:
    """{sigla ANEEL: nome do dia a dia}. Ex.: df["nome"] = df["distribuidora"].map(an.depara_distribuidoras())"""
    df = db.ler_tabela("distribuidoras_depara")
    return dict(zip(df["de"], df["para"]))


# ---------------------------------------------------------------- tributos
def pis_cofins(distribuidora=None, inicio=None, fim=None) -> pd.DataFrame:
    """PIS/COFINS (`aliquota`) e CBS (`cbs`) mensais por distribuidora (fração: 0.0547 = 5,47%).

    `distribuidora` é o nome do dia a dia (CEMIG, ENEL SP...). Junte com as tarifas por
    `depara_distribuidoras()`.
    """
    df = _tipos(db.ler_tabela("pis_cofins"), datas=("competencia",), nums=("aliquota", "cbs"))
    if distribuidora:
        df = df[df["distribuidora"] == str(distribuidora).upper()]
    if inicio:
        df = df[df["competencia"] >= pd.Timestamp(str(inicio)[:7] + "-01")]
    if fim:
        df = df[df["competencia"] <= pd.Timestamp(str(fim)[:7] + "-01")]
    return df.sort_values(["distribuidora", "competencia"]).reset_index(drop=True)


def icms(uf=None, classe=None, em=None) -> pd.DataFrame:
    """ICMS (`aliquota`) e IBS (`ibs`) por UF × classe. Com `em`, só a linha vigente naquela data."""
    df = _tipos(db.ler_tabela("icms"), datas=("inicio_vigencia",), nums=("aliquota", "ibs"))
    if uf:
        df = df[df["uf"] == str(uf).upper()]
    if classe:
        df = df[df["classe"] == str(classe).upper()]
    if em is not None:
        df = df[df["inicio_vigencia"] <= pd.Timestamp(em)]
        df = df.sort_values("inicio_vigencia").groupby(["uf", "classe"], as_index=False).last()
    return df.sort_values(["uf", "classe", "inicio_vigencia"]).reset_index(drop=True)
