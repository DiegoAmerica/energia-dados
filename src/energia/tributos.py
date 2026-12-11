"""Tributos sobre a energia: PIS/COFINS por distribuidora (mensal) e ICMS por UF × classe.

Os arquivos vêm do sistema interno (CSV com ';'):
  pis_cofins: cod_sql;data_ref;distribuidora;aliquota      (data_ref = 01/MM/AAAA)
  icms:       cod_sql;estado;inicio_vigencia;classe;aliquota

    python -m energia tributos --pis data/tributos/pis_cofins.csv --icms data/tributos/icms.csv

Alíquotas em fração (0.0547 = 5,47%). Se vierem em % (5,47), são convertidas.
"""
from __future__ import annotations

import pandas as pd

from energia import db


def _num(s: pd.Series) -> pd.Series:
    v = pd.to_numeric(s.astype(str).str.strip().str.replace(",", ".", regex=False), errors="coerce")
    return v.where(v <= 1, v / 100)            # 5.47 -> 0.0547


def _data(s: pd.Series) -> pd.Series:
    return pd.to_datetime(s.astype(str).str.strip(), format="%d/%m/%Y", errors="coerce").dt.date


def _ler(caminho: str) -> pd.DataFrame:
    for enc in ("utf-8", "cp1252"):
        try:
            df = pd.read_csv(caminho, sep=";", dtype=str, encoding=enc)
            break
        except UnicodeDecodeError:
            continue
    df.columns = [c.strip().lower() for c in df.columns]
    return df


def ler_pis_cofins(caminho: str) -> pd.DataFrame:
    df = _ler(caminho)
    out = pd.DataFrame({
        "competencia": _data(df["data_ref"]),
        "distribuidora": df["distribuidora"].str.strip().str.upper(),
        "aliquota": _num(df["aliquota"]),
        "cod_origem": pd.to_numeric(df.get("cod_sql"), errors="coerce").astype("Int64"),
    }).dropna(subset=["competencia", "distribuidora", "aliquota"])
    return out.drop_duplicates(["competencia", "distribuidora"], keep="last").sort_values(
        ["distribuidora", "competencia"]).reset_index(drop=True)


def ler_icms(caminho: str) -> pd.DataFrame:
    df = _ler(caminho)
    out = pd.DataFrame({
        "uf": df["estado"].str.strip().str.upper(),
        "classe": df["classe"].str.strip().str.upper(),
        "inicio_vigencia": _data(df["inicio_vigencia"]),
        "aliquota": _num(df["aliquota"]),
        "cod_origem": pd.to_numeric(df.get("cod_sql"), errors="coerce").astype("Int64"),
    }).dropna(subset=["uf", "classe", "inicio_vigencia", "aliquota"])
    return out.drop_duplicates(["uf", "classe", "inicio_vigencia"], keep="last").sort_values(
        ["uf", "classe", "inicio_vigencia"]).reset_index(drop=True)


def importar(pis: str | None = None, icms: str | None = None) -> dict[str, int]:
    db.criar_tabelas()
    res = {}
    if pis:
        res["pis_cofins"] = db.upsert(db.pis_cofins, ler_pis_cofins(pis))
    if icms:
        res["icms"] = db.upsert(db.icms, ler_icms(icms))
    for k, v in res.items():
        print(f"   {k}: {v} linhas")
    return res
