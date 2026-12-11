"""ETL das bandeiras tarifárias (ANEEL) — port do extracao_bandeira.py do extrator_aneel.

Uma linha por mês de competência: a bandeira acionada e o adicional em R$/MWh que o
consumidor cativo paga sobre todo o consumo (soma na TE).

    python -m energia bandeiras
"""

from __future__ import annotations

import re
import unicodedata

import pandas as pd

from energia import config, db
from energia.ckan import CkanClient

# ordem = gravidade (usada também nas cores do site)
CODIGOS = {
    "verde": "Verde",
    "amarela": "Amarela",
    "vermelha1": "Vermelha P1",
    "vermelha2": "Vermelha P2",
    "escassez": "Escassez Hídrica",
}


def _sem_acento(s: str) -> str:
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()


def codigo_bandeira(nome: str) -> str:
    """'Vermelha Patamar 1' / 'Vermelha P1' / 'Vermelha 1' -> 'vermelha1', etc."""
    n = _sem_acento(str(nome or "")).strip()
    if "escassez" in n:
        return "escassez"
    if "vermelh" in n:
        m = re.search(r"([12])", n)
        return f"vermelha{m.group(1) if m else '1'}"
    if "amarel" in n:
        return "amarela"
    if "verde" in n:
        return "verde"
    raise ValueError(f"bandeira desconhecida: {nome!r}")


def baixar() -> pd.DataFrame:
    df = CkanClient(config.ANEEL_CKAN).baixar(
        config.ANEEL_BANDEIRAS_RESOURCE_ID, rotulo="bandeiras ANEEL"
    )
    if df.empty:
        raise RuntimeError("API da ANEEL não retornou bandeiras.")
    return df


def _num(serie: pd.Series) -> pd.Series:
    if pd.api.types.is_numeric_dtype(serie):
        return serie.astype(float)
    s = serie.astype(str).str.strip()
    # "1.234,56" -> 1234.56 ; "18.85" fica como está
    br = s.str.contains(",", regex=False)
    s = s.where(
        ~br, s.str.replace(".", "", regex=False).str.replace(",", ".", regex=False)
    )
    return pd.to_numeric(s, errors="coerce")


def transformar(bruto: pd.DataFrame) -> pd.DataFrame:
    df = bruto.copy()
    df.columns = [c.strip().upper() for c in df.columns]
    df = df.rename(
        columns={
            "DATCOMPETENCIA": "competencia",
            "NOMBANDEIRAACIONADA": "nome_aneel",
            "VLRADICIONALBANDEIRA": "adicional",
        }
    )
    # datas podem vir como "2026-12-01" ou "2026-12-01T00:00:00"
    df["competencia"] = (
        pd.to_datetime(df["competencia"].astype(str).str[:10], errors="coerce", format="%Y-%m-%d")
        .dt.to_period("M")
        .dt.to_timestamp()
        .dt.date
    )
    df["adicional"] = _num(df["adicional"])
    # algumas publicações vêm em R$/kWh (0,01885): padroniza para R$/MWh
    pequeno = df["adicional"].between(0, 1, inclusive="neither")
    df.loc[pequeno, "adicional"] = df.loc[pequeno, "adicional"] * 1000
    df = df.dropna(subset=["competencia", "nome_aneel"])
    df["codigo"] = df["nome_aneel"].map(codigo_bandeira)
    df["bandeira"] = df["codigo"].map(CODIGOS)
    df["adicional"] = df["adicional"].fillna(0).round(2)
    # se a ANEEL republicar um mês, vale a última linha
    if "_ID" in df.columns:
        df = df.sort_values("_ID")
    df = df.drop_duplicates("competencia", keep="last").sort_values("competencia")
    return df[
        ["competencia", "bandeira", "codigo", "adicional", "nome_aneel"]
    ].reset_index(drop=True)


def carregar(df: pd.DataFrame) -> int:
    return db.upsert(db.bandeiras, df)


def executar(arquivo_bruto: str | None = None) -> int:
    db.criar_tabelas()
    with db.RegistroExecucao("bandeiras") as log:
        print(">> Bandeiras tarifárias (ANEEL)...")
        bruto = (
            pd.read_csv(arquivo_bruto, sep=None, engine="python")
            if arquivo_bruto
            else baixar()
        )
        base = transformar(bruto)
        log.linhas = carregar(base)
        ult = base.iloc[-1]
        print(
            f"   {log.linhas} meses ({base.competencia.min()} a {ult.competencia}); "
            f"última: {ult.bandeira} (+R$ {ult.adicional}/MWh)"
        )
        return log.linhas
