"""Monitor de preços — cotações de fornecedores de energia (mercado livre).

Fluxo pensado para o dia a dia:
  1. você recebe as cotações (e-mail, WhatsApp, PDF) e manda para o Claude;
  2. o Claude devolve um CSV no formato de templates/precos_fornecedores.csv;
  3. o CSV vai para data/precos/ no repositório -> o workflow importa (upsert).

Também dá para importar na mão:  python -m energia precos data/precos/arquivo.csv

Colunas do CSV (separador ; ou ,):
  data_cotacao   obrigatória  2026-12-11 ou 11/12/2026
  fornecedor     obrigatória
  submercado     obrigatória  SE/CO, S, NE, N (aceita "Sudeste", "SE"...)
  tipo_energia   obrigatória  CONV, I50, I100, I0, CQ5... (aceita "Convencional", "Incentivada 50%")
  segmento       opcional     atacado (padrão) ou varejo (aceita "atacadista", "varejista")
  produto        ou periodo_inicio/periodo_fim:  "2027", "2027-03", "mar/27", "1T27", "Q1 2027",
                 "1S27", "2027-2030"
  preco          obrigatória  R$/MWh (aceita "R$ 245,90")
  flexibilidade, modulacao, validade, origem, observacao  — opcionais
"""
from __future__ import annotations

import re
from pathlib import Path

import pandas as pd

from energia import db
from energia.pld import _sub

OBRIGATORIAS = ["data_cotacao", "fornecedor", "submercado", "tipo_energia", "preco"]
OPCIONAIS = ["segmento", "produto", "periodo_inicio", "periodo_fim", "flexibilidade", "modulacao",
             "validade", "origem", "observacao"]

MESES = {m: i for i, m in enumerate(
    ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"], 1)}

TIPOS = [
    (r"^(CONV|CONVENCIONAL)", "CONV"),
    (r"(100|I1\b|I100)", "I100"),
    (r"(50|I5\b|I50)", "I50"),
    (r"(0%|I0\b|ZERO)", "I0"),
    (r"(CQ5|COGERA)", "CQ5"),
    (r"INCENTIVADA", "I50"),
]


def _ano(txt: str) -> int:
    a = int(txt)
    return a + 2000 if a < 100 else a


def interpretar_produto(produto: str) -> tuple[pd.Timestamp, pd.Timestamp]:
    """Rótulo do produto -> (início, fim) do período de suprimento."""
    p = str(produto).strip().lower().replace(" ", "")
    ts = pd.Timestamp
    if m := re.fullmatch(r"(\d{4})[-/a](\d{4})", p):                      # 2027-2030
        return ts(int(m[1]), 1, 1), ts(int(m[2]), 12, 31)
    if m := re.fullmatch(r"(?:cal)?(\d{4}|\d{2})", p):                     # 2027 / cal27
        a = _ano(m[1])
        return ts(a, 1, 1), ts(a, 12, 31)
    if m := re.fullmatch(r"(\d{4})-(\d{1,2})", p):                         # 2027-03
        ini = ts(int(m[1]), int(m[2]), 1)
        return ini, ini + pd.offsets.MonthEnd(0)
    if m := re.fullmatch(r"([a-zç]{3})[a-zç]*[/-]?(\d{4}|\d{2})", p):      # mar/27, março2027
        mes = MESES.get(m[1].replace("ç", "c"))
        if mes:
            ini = ts(_ano(m[2]), mes, 1)
            return ini, ini + pd.offsets.MonthEnd(0)
    if m := re.fullmatch(r"(?:([1-4])t|q([1-4]))[-/]?(\d{4}|\d{2})", p):  # 1T27 / Q1-2027
        q = int(m[1] or m[2])
        ini = ts(_ano(m[3]), 3 * q - 2, 1)
        return ini, ini + pd.offsets.QuarterEnd(0)
    if m := re.fullmatch(r"(?:([12])s|s([12]))[-/]?(\d{4}|\d{2})", p):    # 1S27 / S2-2027
        s = int(m[1] or m[2])
        ini = ts(_ano(m[3]), 6 * s - 5, 1)
        return ini, ini + pd.DateOffset(months=6) - pd.Timedelta(days=1)
    raise ValueError(f"produto não reconhecido: {produto!r}")


MESES_NOME = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]


def rotulo_padrao(ini: pd.Timestamp, fim: pd.Timestamp) -> str:
    """Nome único para o período, seja qual for o formato do fornecedor:
    jan/27 · 1T27 · 1S27 · 2027 · 2027-2031 (outros casos: 03/27-08/27)."""
    meses = (fim.year - ini.year) * 12 + fim.month - ini.month + 1
    aa = f"{ini.year % 100:02d}"
    if meses == 1:
        return f"{MESES_NOME[ini.month - 1]}/{aa}"
    if meses == 3 and ini.month in (1, 4, 7, 10):
        return f"{(ini.month - 1) // 3 + 1}T{aa}"
    if meses == 6 and ini.month in (1, 7):
        return f"{1 if ini.month == 1 else 2}S{aa}"
    if ini.month == 1 and fim.month == 12:
        return str(ini.year) if ini.year == fim.year else f"{ini.year}-{fim.year}"
    return f"{ini:%m/%y}-{fim:%m/%y}"


def _tipo(v: str) -> str:
    t = str(v).strip().upper()
    for rx, cod in TIPOS:
        if re.search(rx, t):
            return cod
    return t


def _segmento(v) -> str:
    t = str(v).strip().lower() if v is not None and str(v).strip() and str(v) != "nan" else "atacado"
    if t.startswith("varej"):
        return "varejo"
    if t.startswith("atac"):
        return "atacado"
    raise ValueError(f"segmento inválido: {v!r} (use atacado ou varejo)")


def _preco(v) -> float:
    s = re.sub(r"[^\d,.\-]", "", str(v))
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    return float(s)


def normalizar(df: pd.DataFrame) -> pd.DataFrame:
    """Valida e padroniza um lote de cotações. Erros citam a linha do arquivo."""
    df = df.copy()
    df.columns = [re.sub(r"\W+", "_", str(c).strip().lower()) for c in df.columns]
    df = df.rename(columns={"preco_rs_mwh": "preco", "data": "data_cotacao", "tipo": "tipo_energia"})
    faltando = [c for c in OBRIGATORIAS if c not in df.columns]
    if faltando:
        raise ValueError(f"colunas obrigatórias ausentes: {faltando}")
    for c in OPCIONAIS:
        if c not in df.columns:
            df[c] = None
    df = df.dropna(how="all", subset=OBRIGATORIAS)

    erros, linhas = [], []
    for i, r in df.iterrows():
        try:
            if pd.notna(r["periodo_inicio"]) and str(r["periodo_inicio"]).strip():
                ini = pd.to_datetime(r["periodo_inicio"], dayfirst=True)
                fim = pd.to_datetime(r["periodo_fim"], dayfirst=True)
            else:
                ini, fim = interpretar_produto(r["produto"])
            produto = rotulo_padrao(ini, fim)            # mesmo nome para todos os fornecedores
            sub = _sub(r["submercado"])
            if not sub:
                raise ValueError(f"submercado inválido: {r['submercado']!r}")
            linhas.append({
                "data_cotacao": pd.to_datetime(r["data_cotacao"], dayfirst="/" in str(r["data_cotacao"])).date(),
                "fornecedor": str(r["fornecedor"]).strip(),
                "segmento": _segmento(r["segmento"]),
                "submercado": sub,
                "tipo_energia": _tipo(r["tipo_energia"]),
                "periodo_inicio": ini.date(), "periodo_fim": fim.date(),
                "produto": produto,
                "preco": _preco(r["preco"]),
                **{c: (str(r[c]).strip() if pd.notna(r[c]) and str(r[c]).strip() else None)
                   for c in ["flexibilidade", "modulacao", "validade", "origem", "observacao"]},
            })
        except Exception as e:
            erros.append(f"linha {i + 2}: {e}")
    if erros:
        raise ValueError("cotações com erro:\n  " + "\n  ".join(erros))
    return pd.DataFrame(linhas)


def ler_arquivo(caminho: str | Path) -> pd.DataFrame:
    caminho = Path(caminho)
    if caminho.suffix.lower() in {".xlsx", ".xls"}:
        return pd.read_excel(caminho, dtype=str)
    return pd.read_csv(caminho, sep=None, engine="python", dtype=str, encoding="utf-8-sig")


def importar(*arquivos: str | Path) -> int:
    db.criar_tabelas()
    total = 0
    with db.RegistroExecucao("precos") as log:
        for arq in arquivos:
            df = normalizar(ler_arquivo(arq))
            n = db.upsert(db.precos_fornecedores, df)
            print(f"  {arq}: {n} cotações ({df['fornecedor'].nunique()} fornecedores)")
            total += n
        log.linhas = total
    return total
