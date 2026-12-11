"""ETL de tarifas ANEEL — porta do repositório extrator_aneel.

Fluxo:  baixar (CKAN ANEEL)  ->  padronizar  ->  transformar ("-" e "APE")
        ->  consolidar trechos contíguos  ->  upsert em `tarifas`
        ->  atualizar `distribuidoras` (UF / submercado)

A lógica de transformação (pivots de demanda/energia, reativa B1, filtros
Azul/Verde e Tarifa de Aplicação) é a mesma do extrator_aneel, então a
tabela final tem exatamente o formato da sua TARIFAS.

Diferenças em relação ao original:
  * upsert pela chave natural, em vez de DELETE + INSERT por distribuidora;
  * a consolidação só junta trechos CONTÍGUOS com os mesmos valores
    (o original juntava também períodos separados por outro reajuste);
  * valores que não existem (ex.: DEM_P na Verde) ficam NULL, não 0,
    para não distorcer médias nas análises.
"""

from __future__ import annotations

import pandas as pd
from sqlalchemy import delete, func, select

from energia import config, db, distribuidoras
from energia.ckan import CkanClient

COLS_ID = ["DISTRIBUIDORA", "CLASSE_TENSAO", "MOD_TARIFARIA", "TIPO_TARIFA"]
COLS_VALOR = [
    "DEM_P",
    "DEM_FP",
    "TUSD_ENCARGOS_P",
    "TUSD_ENCARGOS_FP",
    "TE_P",
    "TE_FP",
    "REATIVA",
]
COLS_SAIDA = [
    "DISTRIBUIDORA",
    "DATA_INICIO",
    "DATA_FIM",
    "CLASSE_TENSAO",
    "MOD_TARIFARIA",
    "TIPO_TARIFA",
] + COLS_VALOR

# (DscDetalhe na ANEEL, valor gravado em TIPO_TARIFA)
BASES = [("Não se aplica", "-"), ("APE", "APE")]


# ====================================================================== 1. extração
def baixar() -> pd.DataFrame:
    cli = CkanClient(config.ANEEL_CKAN)
    df = cli.baixar(config.ANEEL_TARIFAS_RESOURCE_ID, rotulo="tarifas ANEEL")
    if df.empty:
        raise RuntimeError("API da ANEEL não retornou registros.")
    return df


# ====================================================================== 2. padronização
def _num(serie: pd.Series) -> pd.Series:
    """Número a partir de texto BR ("1.234,56") ou já numérico."""
    if not pd.api.types.is_numeric_dtype(serie):
        s = serie.astype(str).str.strip()
        tem_virgula = s.str.contains(",", na=False)
        s = s.where(
            ~tem_virgula,
            s.str.replace(".", "", regex=False).str.replace(",", ".", regex=False),
        )
        return pd.to_numeric(s, errors="coerce")
    return pd.to_numeric(serie, errors="coerce")


def padronizar(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df.columns = [c.strip().upper() for c in df.columns]
    df = df.rename(
        columns={
            "_ID": "ID",
            "DSCREH": "REH",
            "VLRTUSD": "TUSD",
            "VLRTE": "TE",
            "DATINICIOVIGENCIA": "DATA_INICIO",
            "DATFIMVIGENCIA": "DATA_FIM",
            "SIGAGENTE": "SIGLA_AGENTE",
            "DSCSUBGRUPO": "CLASSE_TENSAO",
            "NOMPOSTOTARIFARIO": "POSTO_TARIFARIO",
            "DSCMODALIDADETARIFARIA": "THS",
            "DSCUNIDADETERCIARIA": "UNIDADE_MEDIDA",
            "DSCSUBCLASSE": "SUB_CLASSE",
        }
    )
    for c, f in [
        ("THS", str.title),
        ("POSTO_TARIFARIO", str.title),
        ("UNIDADE_MEDIDA", str.upper),
    ]:
        df[c] = df[c].astype(str).str.strip().map(f)
    for c in [
        "DSCBASETARIFARIA",
        "DSCDETALHE",
        "SIGLA_AGENTE",
        "CLASSE_TENSAO",
        "SUB_CLASSE",
    ]:
        df[c] = df[c].astype(str).str.strip()
    df["DATA_INICIO"] = pd.to_datetime(
        df["DATA_INICIO"], errors="coerce"
    ).dt.normalize()
    df["DATA_FIM"] = pd.to_datetime(df["DATA_FIM"], errors="coerce").dt.normalize()
    df["TUSD"] = _num(df["TUSD"])
    df["TE"] = _num(df["TE"])
    return df


# ====================================================================== 3. transformação
def _reativa(df: pd.DataFrame) -> pd.DataFrame:
    """Reativa = TE do B1 residencial convencional (R$/MWh), por distribuidora/vigência."""
    m = (
        df["CLASSE_TENSAO"].str.contains("B1", na=False)
        & df["THS"].str.contains("Convencional", case=False, na=False)
        & df["SUB_CLASSE"].str.contains("RESIDENCIAL", case=False, na=False)
        & (df["DSCBASETARIFARIA"] == "Tarifa de Aplicação")
        & df["UNIDADE_MEDIDA"].str.contains("MWH", case=False, na=False)
    )
    r = df.loc[m, ["SIGLA_AGENTE", "DATA_INICIO", "DATA_FIM", "TE"]].rename(
        columns={"TE": "REATIVA"}
    )
    return r.groupby(["SIGLA_AGENTE", "DATA_INICIO", "DATA_FIM"], as_index=False).agg(
        {"REATIVA": "first"}
    )


def transformar(df: pd.DataFrame, detalhe: str, tipo_tarifa: str) -> pd.DataFrame:
    """Uma linha por distribuidora × vigência × subgrupo × modalidade (Azul/Verde)."""
    reat = _reativa(df)
    df = df[
        (df["DSCBASETARIFARIA"] == "Tarifa de Aplicação")
        & (df["DSCDETALHE"] == detalhe)
        & df["THS"].str.contains("Azul|Verde", case=False, na=False)
    ].copy()
    df["POSTO_TARIFARIO"] = df["POSTO_TARIFARIO"].replace(
        {"Não Se Aplica": "Fora Ponta", "Nao Se Aplica": "Fora Ponta"}
    )

    chave = ["SIGLA_AGENTE", "DATA_INICIO", "DATA_FIM", "CLASSE_TENSAO", "THS"]
    dem = df[
        df["UNIDADE_MEDIDA"].str.contains("KW", na=False)
        & ~df["UNIDADE_MEDIDA"].str.contains("KWH", na=False)
    ]
    ene = df[df["UNIDADE_MEDIDA"].str.contains("MWH", na=False)]

    dem = (
        dem.pivot_table(
            index=chave, columns="POSTO_TARIFARIO", values="TUSD", aggfunc="first"
        )
        .reindex(columns=["Ponta", "Fora Ponta"])
        .rename(columns={"Ponta": "DEM_P", "Fora Ponta": "DEM_FP"})
        .reset_index()
    )
    dem.columns.name = None

    ene = ene.pivot_table(
        index=chave + ["POSTO_TARIFARIO"], values=["TUSD", "TE"], aggfunc="first"
    ).reset_index()
    ene = ene.reindex(columns=chave + ["POSTO_TARIFARIO", "TUSD", "TE"])
    ene_p = ene[ene["POSTO_TARIFARIO"] == "Ponta"].rename(
        columns={"TUSD": "TUSD_ENCARGOS_P", "TE": "TE_P"}
    )
    ene_fp = ene[ene["POSTO_TARIFARIO"] == "Fora Ponta"].rename(
        columns={"TUSD": "TUSD_ENCARGOS_FP", "TE": "TE_FP"}
    )

    t = (
        dem.merge(ene_p[chave + ["TUSD_ENCARGOS_P", "TE_P"]], on=chave, how="outer")
        .merge(ene_fp[chave + ["TUSD_ENCARGOS_FP", "TE_FP"]], on=chave, how="outer")
        .merge(reat, on=["SIGLA_AGENTE", "DATA_INICIO", "DATA_FIM"], how="left")
    )
    t = t.rename(columns={"SIGLA_AGENTE": "DISTRIBUIDORA", "THS": "MOD_TARIFARIA"})
    t["TIPO_TARIFA"] = tipo_tarifa
    t[COLS_VALOR] = t[COLS_VALOR].astype(float).round(2)
    return t[COLS_SAIDA]


# ====================================================================== 4. consolidação
def consolidar(df: pd.DataFrame) -> pd.DataFrame:
    """Junta trechos CONTÍGUOS (fim + 1 dia = próximo início) com valores iguais.

    A ANEEL publica a mesma tarifa recortada em vários trechos (ex.: quando só a
    bandeira ou outro subgrupo muda). Aqui viram uma linha só, com o menor
    DATA_INICIO e o maior DATA_FIM do bloco.
    """
    if df.empty:
        return df
    df = df.dropna(subset=["DATA_INICIO", "DATA_FIM"]).sort_values(
        COLS_ID + ["DATA_INICIO"]
    )
    df = df.reset_index(drop=True)
    valores = df[COLS_VALOR].fillna(-1e9)  # NaN == NaN para a comparação
    mesmo_id = (df[COLS_ID] == df[COLS_ID].shift()).all(axis=1)
    mesmos_valores = (valores == valores.shift()).all(axis=1)
    contiguo = df["DATA_INICIO"] <= df["DATA_FIM"].shift() + pd.Timedelta(days=1)
    novo_bloco = ~(mesmo_id & mesmos_valores & contiguo)
    df["_bloco"] = novo_bloco.cumsum()
    out = df.groupby("_bloco", sort=False).agg(
        {
            **{c: "first" for c in COLS_ID + COLS_VALOR},
            "DATA_INICIO": "min",
            "DATA_FIM": "max",
        }
    )
    return out[COLS_SAIDA].reset_index(drop=True)


def gerar_base(df_bruto: pd.DataFrame) -> pd.DataFrame:
    """bruto ANEEL -> base anual consolidada ("-" + "APE")."""
    p = padronizar(df_bruto)
    p = p[
        ~p["SIGLA_AGENTE"]
        .str.upper()
        .isin(["NÃO INFORMADO", "NAO INFORMADO", "", "NAN"])
    ]
    partes = [transformar(p, det, tipo) for det, tipo in BASES]
    return consolidar(pd.concat(partes, ignore_index=True))


def expandir_mensal(t: pd.DataFrame) -> pd.DataFrame:
    """Base MENSAL com pro rata — mesma regra do expandir_mensal do extrator_aneel.

    Uma linha por distribuidora × classe × modalidade × tipo × ANO_MES. Quando há reajuste
    no meio do mês, cada componente vira a média PONDERADA PELOS DIAS de cada tarifa:

        valor_mes = Σ(valor_vigência × dias no mês) / Σ(dias)

    DATA_INICIO/DATA_FIM = primeiro/último dia coberto no mês; DIAS_VIGENTES = soma dos dias.
    Valores com 4 casas, como na TARIFAS_MENSAL.

    Diferença do original: componente vazio (ex.: demanda de ponta na Verde) é ignorado na
    média em vez de contar como 0; se o mês inteiro não tem o componente, fica NULL.
    Aceita colunas em maiúsculas (saída da ETL) ou minúsculas (lidas do banco).
    """
    maiusc = "DATA_INICIO" in t.columns
    if not maiusc:
        t = t.rename(columns=str.upper)
    cols_valor = [c for c in COLS_VALOR if c in t.columns]
    t = t.dropna(subset=["DATA_INICIO", "DATA_FIM"]).copy()
    t["DATA_INICIO"] = pd.to_datetime(t["DATA_INICIO"])
    t["DATA_FIM"] = pd.to_datetime(t["DATA_FIM"])
    t = t[t["DATA_FIM"] >= t["DATA_INICIO"]]
    if t.empty:
        return pd.DataFrame(
            columns=COLS_ID
            + ["ANO_MES", "DATA_INICIO", "DATA_FIM", "DIAS_VIGENTES"]
            + cols_valor
        )

    # 1) fatias: cada vigência recortada em cada mês que ela toca
    t["_mes"] = [
        pd.date_range(a.to_period("M").to_timestamp(), b, freq="MS")
        for a, b in zip(t["DATA_INICIO"], t["DATA_FIM"])
    ]
    f = t.explode("_mes").dropna(subset=["_mes"])
    fim_mes = f["_mes"] + pd.offsets.MonthEnd(0)
    f["_INI"] = f["DATA_INICIO"].where(f["DATA_INICIO"] > f["_mes"], f["_mes"])
    f["_FIM"] = f["DATA_FIM"].where(f["DATA_FIM"] < fim_mes, fim_mes)
    f["_DIAS"] = (f["_FIM"] - f["_INI"]).dt.days + 1
    f = f[f["_DIAS"] > 0]
    f["ANO_MES"] = f["_mes"].dt.strftime("%Y-%m")

    # 2) média ponderada pelos dias (só sobre os dias em que o componente existe)
    for c in cols_valor:
        v = pd.to_numeric(f[c], errors="coerce").astype(float)
        f[c + "_w"] = v * f["_DIAS"]
        f[c + "_d"] = f["_DIAS"].where(v.notna(), 0)
    chave = COLS_ID + ["ANO_MES"]
    ag = (
        f.groupby(chave, sort=False, dropna=False)
        .agg(
            DATA_INICIO=("_INI", "min"),
            DATA_FIM=("_FIM", "max"),
            DIAS_VIGENTES=("_DIAS", "sum"),
            **{c + "_w": (c + "_w", "sum") for c in cols_valor},
            **{c + "_d": (c + "_d", "sum") for c in cols_valor},
        )
        .reset_index()
    )
    for c in cols_valor:
        ag[c] = (ag[c + "_w"] / ag[c + "_d"].where(ag[c + "_d"] > 0)).round(4)
        ag = ag.drop(columns=[c + "_w", c + "_d"])

    out = ag[
        COLS_ID + ["ANO_MES", "DATA_INICIO", "DATA_FIM", "DIAS_VIGENTES"] + cols_valor
    ]
    out = out.sort_values(
        ["DISTRIBUIDORA", "CLASSE_TENSAO", "MOD_TARIFARIA", "TIPO_TARIFA", "ANO_MES"]
    )
    out = out.reset_index(drop=True)
    return out if maiusc else out.rename(columns=str.lower)


def gerar_mensal_do_banco(engine=None) -> pd.DataFrame:
    """Lê a tabela tarifas inteira e gera a base mensal (pro rata)."""
    return expandir_mensal(db.ler_tabela("tarifas", engine))


def carregar_mensal(mensal: pd.DataFrame, engine=None) -> int:
    """Upsert em tarifas_mensal e remove meses que deixaram de existir (base derivada)."""
    engine = engine or db.get_engine()
    df = mensal.rename(columns=str.lower).copy()
    df["data_inicio"] = pd.to_datetime(df["data_inicio"]).dt.date
    df["data_fim"] = pd.to_datetime(df["data_fim"]).dt.date
    df["dias_vigentes"] = df["dias_vigentes"].astype(int)
    marco = db._agora()  # tudo que o upsert tocar fica com data maior
    n = db.upsert(db.tarifas_mensal, df, engine, lote=1000)
    if len(df):
        with engine.begin() as conn:
            conn.execute(
                delete(db.tarifas_mensal).where(
                    db.tarifas_mensal.c.atualizado_em < marco
                )
            )
    return n


# ====================================================================== 5. carga
def carregar(base: pd.DataFrame, limpar_orfaos: bool = False) -> int:
    """Upsert na tabela inteira. Com limpar_orfaos, remove linhas que a ANEEL
    deixou de publicar (não tocadas nesta carga)."""
    df = base.rename(columns=str.lower).copy()
    df["data_inicio"] = pd.to_datetime(df["data_inicio"]).dt.date
    df["data_fim"] = pd.to_datetime(df["data_fim"]).dt.date
    engine = db.get_engine()
    with engine.connect() as conn:
        marco = conn.execute(select(func.max(db.tarifas.c.atualizado_em))).scalar()
        atuais = (
            conn.execute(select(func.count()).select_from(db.tarifas)).scalar() or 0
        )
    if limpar_orfaos and len(df) < 0.8 * atuais:
        # trava de segurança: download incompleto não pode apagar a base
        print(
            f"  (aviso) carga com {len(df)} linhas vs {atuais} no banco; "
            "limpeza de órfãs cancelada"
        )
        limpar_orfaos = False
    n = db.upsert(db.tarifas, df, engine)
    if limpar_orfaos and marco is not None:
        with engine.begin() as conn:
            r = conn.execute(
                delete(db.tarifas).where(db.tarifas.c.atualizado_em <= marco)
            )
            print(f"  órfãs removidas: {r.rowcount}")
    return n


def executar(
    limpar_orfaos: bool = False,
    excel: str | None = None,
    arquivo_bruto: str | None = None,
) -> int:
    """Pipeline completo. `arquivo_bruto` (csv/parquet) permite rodar sem internet."""
    db.criar_tabelas()
    with db.RegistroExecucao("tarifas") as log:
        print(">> [1/6] Baixando tarifas da ANEEL...")
        if arquivo_bruto:
            bruto = (
                pd.read_parquet(arquivo_bruto)
                if arquivo_bruto.endswith(".parquet")
                else pd.read_csv(arquivo_bruto, sep=None, engine="python")
            )
        else:
            bruto = baixar()

        print(">> [2/6] Transformando e consolidando...")
        base = gerar_base(bruto)
        print(f"   {len(base)} linhas ({(base['TIPO_TARIFA'] == 'APE').sum()} APE)")
        if excel:
            base.to_excel(excel, index=False)
            print(f"   prévia salva em {excel}")

        print(">> [3/6] Upsert em tarifas...")
        log.linhas = carregar(base, limpar_orfaos=limpar_orfaos)

        print(">> [4/6] Base mensal com pro rata (tarifas_mensal)...")
        n_m = carregar_mensal(gerar_mensal_do_banco())
        print(f"   {n_m} linhas mês a mês")

        print(">> [5/6] Atualizando distribuidoras (UF / submercado)...")
        sem_uf = distribuidoras.atualizar(base["DISTRIBUIDORA"].unique())
        if sem_uf:
            log.mensagem = f"sem UF: {', '.join(sem_uf)}"
            print(
                f"   ATENÇÃO: {len(sem_uf)} distribuidoras sem UF -> "
                f"preencha data/distribuidoras_uf_manual.csv: {', '.join(sem_uf)}"
            )

        print(">> [6/6] Bandeiras tarifárias...")
        if arquivo_bruto:
            print("   (pulado: rodando a partir de arquivo local)")
        else:
            try:
                from energia import bandeiras

                n_b = bandeiras.carregar(bandeiras.transformar(bandeiras.baixar()))
                print(f"   {n_b} meses de bandeira")
            except Exception as e:  # não derruba a carga de tarifas
                print(f"   ATENÇÃO: bandeiras não atualizadas ({e})")
        print(f">> Concluído: {log.linhas} linhas gravadas.")
        return log.linhas
