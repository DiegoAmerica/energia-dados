"""ETL do PLD (Preço de Liquidação das Diferenças) — Dados Abertos CCEE.

Datasets usados:
  * pld_horario       -> um resource por ano (pld_horario_2021, ..., pld_horario_2026)
                         colunas: MES_REFERENCIA (AAAAMM), SUBMERCADO, PERIODO_COMERCIALIZACAO,
                                  DIA, HORA, PLD_HORA
  * pld_media_mensal  -> média mensal oficial por submercado

Rodando todo dia, baixa só o ano corrente (e o anterior em janeiro) e faz
upsert — o histórico entra uma vez com `--desde 2021`.
"""
from __future__ import annotations

import re
from datetime import date

import pandas as pd

from energia import config, db
from energia.ckan import CkanClient

SUBMERCADOS = {
    "SUDESTE": "SE/CO", "SE": "SE/CO", "SECO": "SE/CO", "SUDESTE/CENTRO-OESTE": "SE/CO",
    "SE/CO": "SE/CO", "SUL": "S", "S": "S", "NORDESTE": "NE", "NE": "NE",
    "NORTE": "N", "N": "N",
}


def _sub(valor) -> str | None:
    v = str(valor).strip().upper()
    return SUBMERCADOS.get(v) or SUBMERCADOS.get(v.split()[0] if v else v)


def _num(s: pd.Series) -> pd.Series:
    if not pd.api.types.is_numeric_dtype(s):
        s = s.astype(str).str.strip()
        com_virgula = s.str.contains(",", na=False)
        s = s.where(~com_virgula, s.str.replace(".", "", regex=False).str.replace(",", ".", regex=False))
    return pd.to_numeric(s, errors="coerce")


def _col(df: pd.DataFrame, *candidatos: str, padrao: str | None = None) -> str:
    """Acha a coluna pelo nome (ou regex) — a CCEE às vezes muda caixa/nomes."""
    cols = {c.upper(): c for c in df.columns}
    for c in candidatos:
        if c in cols:
            return cols[c]
    if padrao:
        for up, orig in cols.items():
            if re.search(padrao, up):
                return orig
    raise KeyError(f"coluna {candidatos or padrao} não encontrada em {list(df.columns)}")


def _mes_ref(s: pd.Series) -> pd.Series:
    """AAAAMM, AAAA-MM, AAAA-MM-DD ou MM/AAAA -> 1º dia do mês."""
    t = s.astype(str).str.strip().str.replace(r"\.0$", "", regex=True)
    a = pd.to_datetime(t, format="%Y%m", errors="coerce")
    b = pd.to_datetime(t, format="ISO8601", errors="coerce")
    c = pd.to_datetime(t, format="%m/%Y", errors="coerce")
    return a.fillna(b).fillna(c).dt.to_period("M").dt.to_timestamp()


# ====================================================================== transformação
def transformar_horario(bruto: pd.DataFrame) -> pd.DataFrame:
    mes = _mes_ref(bruto[_col(bruto, "MES_REFERENCIA")])
    dia = pd.to_numeric(bruto[_col(bruto, "DIA")], errors="coerce")
    hora = pd.to_numeric(bruto[_col(bruto, "HORA")], errors="coerce")
    df = pd.DataFrame({
        "submercado": bruto[_col(bruto, "SUBMERCADO")].map(_sub),
        "mes_referencia": mes,
        "data": mes + pd.to_timedelta(dia - 1, unit="D"),
        "hora": hora,
        "pld": _num(bruto[_col(bruto, "PLD_HORA", padrao=r"^PLD")]),
    })
    try:
        df["periodo_comercializacao"] = pd.to_numeric(
            bruto[_col(bruto, "PERIODO_COMERCIALIZACAO")], errors="coerce").astype("Int64")
    except KeyError:
        df["periodo_comercializacao"] = pd.NA
    df = df.dropna(subset=["submercado", "data", "hora", "pld"])
    df["hora"] = df["hora"].astype(int)
    df["data"] = df["data"].dt.date
    df["mes_referencia"] = df["mes_referencia"].dt.date
    return df.reset_index(drop=True)


def transformar_mensal(bruto: pd.DataFrame) -> pd.DataFrame:
    col_mes = _col(bruto, "MES_REFERENCIA", padrao=r"MES|DATA")
    col_val = _col(bruto, "PLD_MEDIA_MES", "PLD_MEDIO", "PLD_MEDIA", "PLD_MEDIA_MENSAL",
                   padrao=r"^(VAL|VALOR|PLD)")
    df = pd.DataFrame({
        "submercado": bruto[_col(bruto, "SUBMERCADO")].map(_sub),
        "mes_referencia": _mes_ref(bruto[col_mes]),
        "pld_medio": _num(bruto[col_val]),
    }).dropna()
    df["mes_referencia"] = df["mes_referencia"].dt.date
    return df.reset_index(drop=True)


def mensal_a_partir_do_horario(horario: pd.DataFrame) -> pd.DataFrame:
    """Média aritmética das horas do mês — confere com a média oficial."""
    return (horario.groupby(["submercado", "mes_referencia"], as_index=False)["pld"].mean()
                   .rename(columns={"pld": "pld_medio"}).round(2))


# ====================================================================== extração
def _resources_por_ano(cli: CkanClient, dataset: str, anos: set[int]) -> list[dict]:
    out = []
    for r in cli.resources(dataset):
        nome = f"{r.get('name', '')} {r.get('description', '')}"
        achados = {int(a) for a in re.findall(r"(20\d{2})", nome)}
        # pula o histórico semanal 2001-2020, que tem outro formato
        if "semanal" in nome.lower() or not r.get("datastore_active", True):
            continue
        if achados & anos:
            out.append(r)
    return out


def executar(desde: int | None = None, arquivo_horario: str | None = None,
             arquivo_mensal: str | None = None) -> int:
    """`arquivo_*` (CSV baixado do portal) permitem carga manual/sem API."""
    db.criar_tabelas()
    hoje = date.today()
    anos = set(range(desde, hoje.year + 1)) if desde else {hoje.year}
    if not desde and hoje.month == 1:
        anos.add(hoje.year - 1)       # fecha dezembro do ano anterior

    with db.RegistroExecucao("pld") as log:
        cli = CkanClient(config.CCEE_CKAN, imitar_navegador=True)

        print(f">> [1/2] PLD horário (anos {sorted(anos)})...")
        if arquivo_horario:
            brutos = [pd.read_csv(arquivo_horario, sep=None, engine="python", dtype=str)]
        else:
            res = _resources_por_ano(cli, config.CCEE_PLD_HORARIO, anos)
            if not res:
                raise RuntimeError(f"Nenhum resource de {config.CCEE_PLD_HORARIO} para {anos}")
            brutos = [cli.baixar(r["id"], rotulo=r.get("name", r["id"])) for r in res]
        horario = transformar_horario(pd.concat(brutos, ignore_index=True))
        n_h = db.upsert(db.pld_horario, horario)
        print(f"   {n_h} horas gravadas ({horario['data'].min()} a {horario['data'].max()})")

        print(">> [2/2] PLD médio mensal...")
        try:
            if arquivo_mensal:
                bruto_m = pd.read_csv(arquivo_mensal, sep=None, engine="python", dtype=str)
            else:
                bruto_m = pd.concat([cli.baixar(r["id"], rotulo=r.get("name", r["id"]))
                                     for r in cli.resources(config.CCEE_PLD_MENSAL)
                                     if r.get("datastore_active", True)], ignore_index=True)
            mensal = transformar_mensal(bruto_m)
            if desde is None:
                corte = date(min(anos), 1, 1)
                mensal = mensal[mensal["mes_referencia"] >= corte]
        except Exception as e:
            # sem a média oficial, calcula a partir das horas (e avisa)
            print(f"   (aviso) pld_media_mensal indisponível ({e}); usando média das horas")
            mensal = mensal_a_partir_do_horario(horario)
        # meses sem média oficial (ex.: a CCEE não publica o arquivo de 2021) usam a média das horas
        calc = mensal_a_partir_do_horario(horario)
        oficiais = set(zip(mensal["submercado"], mensal["mes_referencia"]))
        faltam = calc[[(s, m) not in oficiais for s, m in zip(calc["submercado"], calc["mes_referencia"])]]
        hoje_mes = date(hoje.year, hoje.month, 1)
        faltam = faltam[faltam["mes_referencia"] < hoje_mes]   # mês corrente ainda está aberto
        if len(faltam):
            print(f"   {len(faltam)} meses sem média oficial: calculados a partir das horas")
            mensal = pd.concat([mensal, faltam], ignore_index=True)
        n_m = db.upsert(db.pld_mensal, mensal)
        print(f"   {n_m} meses × submercado gravados")

        log.linhas = n_h + n_m
        return log.linhas
