"""Modelo de dados e utilitários de banco.

Todas as tabelas ficam definidas aqui (SQLAlchemy Core), então o mesmo código
funciona em Postgres (produção) e SQLite (estudo local).

Regra geral: cada tabela tem uma CHAVE NATURAL como primary key. É ela que o
upsert usa para decidir entre inserir e atualizar — por isso rodar a mesma
carga duas vezes não duplica nada.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Iterable

import pandas as pd
from sqlalchemy import (
    func,
    Column, Date, DateTime, Index, Integer, MetaData, Numeric, SmallInteger, String,
    Table, Text, create_engine, inspect, select, text,
)
from sqlalchemy.engine import Engine

from energia import config

metadata = MetaData(schema=None)


def _agora() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


# ------------------------------------------------------------------ TARIFAS
# Mesmo formato da tabela TARIFAS do extrator_aneel (base anual consolidada).
tarifas = Table(
    "tarifas", metadata,
    Column("distribuidora", String(60), primary_key=True),
    Column("classe_tensao", String(10), primary_key=True),   # A4, A3a, A2...
    Column("mod_tarifaria", String(20), primary_key=True),   # Azul / Verde
    Column("tipo_tarifa", String(10), primary_key=True),     # "-" ou "APE"
    Column("data_inicio", Date, primary_key=True),
    Column("data_fim", Date, nullable=False),
    Column("dem_p", Numeric(12, 2)),              # R$/kW
    Column("dem_fp", Numeric(12, 2)),             # R$/kW
    Column("tusd_encargos_p", Numeric(12, 2)),    # R$/MWh
    Column("tusd_encargos_fp", Numeric(12, 2)),   # R$/MWh
    Column("te_p", Numeric(12, 2)),               # R$/MWh
    Column("te_fp", Numeric(12, 2)),              # R$/MWh
    Column("reativa", Numeric(12, 2)),            # R$/MWh (TE B1 residencial)
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

# Base mensal com pro rata (mesmo formato da TARIFAS_MENSAL do extrator_aneel).
# Derivada de `tarifas`: refeita a cada carga semanal.
tarifas_mensal = Table(
    "tarifas_mensal", metadata,
    Column("distribuidora", String(60), primary_key=True),
    Column("classe_tensao", String(10), primary_key=True),
    Column("mod_tarifaria", String(20), primary_key=True),
    Column("tipo_tarifa", String(10), primary_key=True),
    Column("ano_mes", String(7), primary_key=True),          # AAAA-MM
    Column("data_inicio", Date, nullable=False),             # 1º dia coberto no mês
    Column("data_fim", Date, nullable=False),                # último dia coberto no mês
    Column("dias_vigentes", SmallInteger, nullable=False),
    Column("dem_p", Numeric(12, 4)),
    Column("dem_fp", Numeric(12, 4)),
    Column("tusd_encargos_p", Numeric(12, 4)),
    Column("tusd_encargos_fp", Numeric(12, 4)),
    Column("te_p", Numeric(12, 4)),
    Column("te_fp", Numeric(12, 4)),
    Column("reativa", Numeric(12, 4)),
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

# Distribuidora -> UF / submercado. Alimentada pela ETL de tarifas a partir de
# data/distribuidoras_uf.csv (+ ajustes manuais). Usada pelo mapa e pelas análises.
distribuidoras = Table(
    "distribuidoras", metadata,
    Column("sigla", String(60), primary_key=True),   # como vem da ANEEL (SigAgente)
    Column("uf", String(2)),
    Column("submercado", String(5)),                  # SE/CO, S, NE, N
    Column("nome", Text),
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

# ------------------------------------------------------------------ PLD
pld_horario = Table(
    "pld_horario", metadata,
    Column("submercado", String(5), primary_key=True),
    Column("data", Date, primary_key=True),
    Column("hora", SmallInteger, primary_key=True),          # 0..23
    Column("mes_referencia", Date, nullable=False),          # 1º dia do mês
    Column("periodo_comercializacao", Integer),
    Column("pld", Numeric(12, 2), nullable=False),           # R$/MWh
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

pld_mensal = Table(
    "pld_mensal", metadata,
    Column("submercado", String(5), primary_key=True),
    Column("mes_referencia", Date, primary_key=True),        # 1º dia do mês
    Column("pld_medio", Numeric(12, 2), nullable=False),     # R$/MWh
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

# ------------------------------------------------------------------ PREÇOS
# Monitor de preços: cotações recebidas de fornecedores (mercado livre).
precos_fornecedores = Table(
    "precos_fornecedores", metadata,
    Column("data_cotacao", Date, primary_key=True),
    Column("fornecedor", String(80), primary_key=True),
    Column("segmento", String(20), primary_key=True),          # atacado / varejo
    Column("submercado", String(5), primary_key=True),
    Column("tipo_energia", String(20), primary_key=True),    # CONV, I50, I100, I0, CQ5...
    Column("periodo_inicio", Date, primary_key=True),
    Column("periodo_fim", Date, primary_key=True),
    Column("produto", String(30)),                            # rótulo original: "2027", "mar/27"
    Column("preco", Numeric(12, 2), nullable=False),          # R$/MWh
    Column("flexibilidade", String(40)),
    Column("modulacao", String(40)),
    Column("validade", String(40)),
    Column("origem", String(40)),                             # email, whatsapp, pdf...
    Column("observacao", Text),
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

# de-para de nomenclatura: sigla da ANEEL (de) -> nome usado no dia a dia (para).
# Mantida à mão (sql/007_distribuidoras_depara.sql / data/distribuidoras_depara.csv).
distribuidoras_depara = Table(
    "distribuidoras_depara", metadata,
    Column("id", Integer, primary_key=True, autoincrement=False),
    Column("de", String(60), nullable=False, unique=True),
    Column("para", String(80), nullable=False),
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

# ------------------------------------------------------------------ TRIBUTOS
# alíquotas em fração (0.0547 = 5,47%)
pis_cofins = Table(
    "pis_cofins", metadata,
    Column("competencia", Date, primary_key=True),             # 1º dia do mês
    Column("distribuidora", String(80), primary_key=True),     # nome do dia a dia (= distribuidoras_depara.para)
    Column("aliquota", Numeric(9, 6)),                         # PIS + COFINS efetivos (até a extinção)
    Column("cbs", Numeric(9, 6)),                              # CBS (reforma tributária), substitui PIS/COFINS
    Column("cod_origem", Integer),                             # cod_sql do sistema de origem
    Column("fonte", String(20), nullable=False, default="importacao"),   # importacao | manual | api
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

icms = Table(
    "icms", metadata,
    Column("uf", String(2), primary_key=True),
    Column("classe", String(40), primary_key=True),            # COMERCIAL, INDUSTRIAL, RURAL...
    Column("inicio_vigencia", Date, primary_key=True),
    Column("aliquota", Numeric(9, 6)),                         # ICMS
    Column("ibs", Numeric(9, 6)),                              # IBS (reforma tributária), substitui ICMS
    Column("cod_origem", Integer),
    Column("fonte", String(20), nullable=False, default="importacao"),
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

# ------------------------------------------------------------------ BANDEIRAS
bandeiras = Table(
    "bandeiras", metadata,
    Column("competencia", Date, primary_key=True),             # 1º dia do mês
    Column("bandeira", String(40), nullable=False),            # Verde, Amarela, Vermelha P1...
    Column("codigo", String(20), nullable=False),              # verde, amarela, vermelha1...
    Column("adicional", Numeric(10, 2), nullable=False),       # R$/MWh sobre o consumo (cativo)
    Column("nome_aneel", String(80)),                          # nome como veio da ANEEL
    Column("atualizado_em", DateTime, nullable=False, default=_agora),
)

# índices para as consultas do site (vigência das tarifas e PLD por mês)
Index("ix_tarifas_vigencia", tarifas.c.data_inicio, tarifas.c.data_fim)
Index("ix_pld_horario_mes", pld_horario.c.mes_referencia, pld_horario.c.submercado)

# ------------------------------------------------------------------ LOG
etl_execucoes = Table(
    "etl_execucoes", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("pipeline", String(40), nullable=False),
    Column("inicio", DateTime, nullable=False),
    Column("fim", DateTime),
    Column("status", String(10)),          # ok / erro
    Column("linhas", Integer),
    Column("mensagem", Text),
)


# ====================================================================== engine
_engine: Engine | None = None


def get_engine(url: str | None = None) -> Engine:
    """Engine único por processo. Em Postgres aplica o schema configurado."""
    global _engine
    if url is not None:
        return _criar_engine(url)
    if _engine is None:
        _engine = _criar_engine(config.DATABASE_URL)
    return _engine


def _criar_engine(url: str) -> Engine:
    if url.startswith("sqlite"):
        from pathlib import Path
        Path(url.replace("sqlite:///", "")).parent.mkdir(parents=True, exist_ok=True)
        return create_engine(url)
    eng = create_engine(url, pool_pre_ping=True)
    if config.DB_SCHEMA:
        eng = eng.execution_options(schema_translate_map={None: config.DB_SCHEMA})
    return eng


def criar_tabelas(engine: Engine | None = None) -> None:
    engine = engine or get_engine()
    if engine.dialect.name == "postgresql" and config.DB_SCHEMA:
        # só cria se faltar: o usuário da ETL (etl_energia) não tem CREATE no banco
        if config.DB_SCHEMA not in inspect(engine).get_schema_names():
            with engine.begin() as conn:
                conn.execute(text(f'CREATE SCHEMA "{config.DB_SCHEMA}"'))
    metadata.create_all(engine)


# ====================================================================== upsert
def _insert_dialeto(engine: Engine):
    if engine.dialect.name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    elif engine.dialect.name == "sqlite":
        from sqlalchemy.dialects.sqlite import insert
    else:
        raise NotImplementedError(f"Upsert não implementado para {engine.dialect.name}")
    return insert


def _limpar(valor):
    """NaN/NaT do pandas viram NULL; Timestamp vira date/datetime nativo."""
    if valor is None:
        return None
    try:
        if pd.isna(valor):
            return None
    except (TypeError, ValueError):
        pass
    if hasattr(valor, "item"):          # numpy scalar
        return valor.item()
    return valor


def df_para_registros(df: pd.DataFrame, colunas: Iterable[str]) -> list[dict]:
    colunas = list(colunas)
    return [{c: _limpar(v) for c, v in zip(colunas, linha)}
            for linha in df[colunas].itertuples(index=False, name=None)]


def upsert(table: Table, df: pd.DataFrame, engine: Engine | None = None,
           lote: int = 500, manter_se_nulo: tuple[str, ...] = ()) -> int:
    """INSERT ... ON CONFLICT (primary key) DO UPDATE para todas as linhas do df.

    Colunas do df que não existem na tabela são ignoradas. `atualizado_em` é
    preenchido automaticamente. Tudo roda numa única transação: se um lote
    falhar, nada é gravado. Colunas em `manter_se_nulo` só são sobrescritas
    quando o valor novo não é nulo (célula vazia preserva o que já estava gravado).
    """
    engine = engine or get_engine()
    if df.empty:
        return 0
    insert = _insert_dialeto(engine)
    pk = [c.name for c in table.primary_key.columns]
    cols = [c.name for c in table.columns if c.name in df.columns]
    faltando = [c for c in pk if c not in cols]
    if faltando:
        raise ValueError(f"{table.name}: faltam colunas da chave {faltando}")

    df = df.drop_duplicates(subset=pk, keep="last")
    registros = df_para_registros(df, cols)
    agora = _agora()
    if "atualizado_em" in table.c:
        for r in registros:
            r["atualizado_em"] = agora
        cols = cols + ["atualizado_em"]

    with engine.begin() as conn:
        for i in range(0, len(registros), lote):
            stmt = insert(table).values(registros[i:i + lote])
            atualizar = {
                c: (func.coalesce(stmt.excluded[c], table.c[c]) if c in manter_se_nulo else stmt.excluded[c])
                for c in cols if c not in pk}
            stmt = stmt.on_conflict_do_update(index_elements=pk, set_=atualizar)
            conn.execute(stmt)
    return len(registros)


def ler_tabela(nome: str, engine: Engine | None = None, where: str = "",
               params: dict | None = None) -> pd.DataFrame:
    """Atalho para análises: SELECT * FROM <tabela> [WHERE ...] -> DataFrame."""
    engine = engine or get_engine()
    stmt = select(metadata.tables[nome])
    if where:
        stmt = stmt.where(text(where))
    with engine.connect() as conn:
        res = conn.execute(stmt, params or {})
        return pd.DataFrame(res.fetchall(), columns=list(res.keys()))


def tabela_existe(nome: str, engine: Engine | None = None) -> bool:
    engine = engine or get_engine()
    return inspect(engine).has_table(nome, schema=config.DB_SCHEMA
                                     if engine.dialect.name == "postgresql" else None)


# ====================================================================== log
class RegistroExecucao:
    """Context manager que grava cada execução da ETL em etl_execucoes."""

    def __init__(self, pipeline: str, engine: Engine | None = None):
        self.pipeline = pipeline
        self.engine = engine or get_engine()
        self.linhas = 0
        self.mensagem = ""

    def __enter__(self):
        self.inicio = _agora()
        return self

    def __exit__(self, exc_type, exc, tb):
        status = "erro" if exc else "ok"
        msg = f"{exc_type.__name__}: {exc}" if exc else self.mensagem
        try:
            with self.engine.begin() as conn:
                conn.execute(etl_execucoes.insert().values(
                    pipeline=self.pipeline, inicio=self.inicio, fim=_agora(),
                    status=status, linhas=self.linhas, mensagem=msg[:4000]))
        except Exception as e:  # o log nunca derruba a ETL
            print(f"  (aviso) não consegui gravar etl_execucoes: {e}")
        return False
