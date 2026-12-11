"""Cadastro distribuidora -> UF -> submercado.

A base da ANEEL traz só a sigla da distribuidora (SigAgente). Para o mapa por
estado e para cruzar tarifa com PLD (que é por submercado) precisamos da UF.
As regras ficam em CSV para você ajustar sem mexer em código.
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

import pandas as pd

from energia import config, db

# Submercado de cada UF (aproximação usual: AC/RO/MT/MS no SE/CO, MA/TO no N).
UF_SUBMERCADO = {
    **dict.fromkeys(["SP", "MG", "RJ", "ES", "GO", "DF", "MT", "MS", "AC", "RO"], "SE/CO"),
    **dict.fromkeys(["PR", "SC", "RS"], "S"),
    **dict.fromkeys(["BA", "SE", "AL", "PE", "PB", "RN", "CE", "PI"], "NE"),
    **dict.fromkeys(["PA", "TO", "MA", "AP", "AM", "RR"], "N"),
}


def normalizar(sigla: str) -> str:
    s = unicodedata.normalize("NFKD", str(sigla)).encode("ascii", "ignore").decode()
    s = re.sub(r"[^A-Z0-9]+", " ", s.upper())
    return re.sub(r"\s+", " ", s).strip()


def _ler_csv(caminho) -> pd.DataFrame:
    return pd.read_csv(caminho, sep=";", comment="#", dtype=str).fillna("")


@lru_cache(maxsize=1)
def _regras():
    regras = _ler_csv(config.DADOS / "distribuidoras_uf.csv")
    manual = _ler_csv(config.DADOS / "distribuidoras_uf_manual.csv")
    compiladas = [(re.compile(r["padrao"]), r["uf"].strip(), r["nome"].strip())
                  for _, r in regras.iterrows() if r["padrao"].strip()]
    exatas = {normalizar(r["sigla"]): (r["uf"].strip(), r["nome"].strip() or r["sigla"])
              for _, r in manual.iterrows() if r["sigla"].strip()}
    return compiladas, exatas


def identificar(sigla: str) -> tuple[str | None, str | None]:
    """sigla ANEEL -> (UF, nome). (None, None) quando nenhuma regra casa."""
    regras, exatas = _regras()
    n = normalizar(sigla)
    if n in exatas:
        return exatas[n]
    for rx, uf, nome in regras:
        if rx.search(n):
            return uf, nome
    return None, None


def montar(siglas) -> pd.DataFrame:
    linhas = []
    for s in sorted(set(siglas)):
        uf, nome = identificar(s)
        linhas.append({"sigla": s, "uf": uf, "nome": nome or s,
                       "submercado": UF_SUBMERCADO.get(uf) if uf else None})
    return pd.DataFrame(linhas)


def atualizar(siglas) -> list[str]:
    """Grava/atualiza o cadastro e devolve as siglas que ficaram sem UF."""
    _regras.cache_clear()
    df = montar(siglas)
    db.upsert(db.distribuidoras, df)
    return df.loc[df["uf"].isna(), "sigla"].tolist()
