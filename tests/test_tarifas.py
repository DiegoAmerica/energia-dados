import pandas as pd

from energia import analise, db, distribuidoras, tarifas
from conftest import bruto_aneel


def test_transformacao_formato_e_valores():
    base = tarifas.gerar_base(bruto_aneel())
    assert list(base.columns) == tarifas.COLS_SAIDA
    cemig_azul = base[(base.DISTRIBUIDORA == "CEMIG-D") & (base.MOD_TARIFARIA == "Azul")
                      & (base.TIPO_TARIFA == "-")].sort_values("DATA_INICIO")
    # 3 vigências na origem, as 2 primeiras iguais e contíguas -> 2 linhas
    assert len(cemig_azul) == 2
    primeira = cemig_azul.iloc[0]
    assert primeira.DATA_INICIO == pd.Timestamp("2025-05-28")
    assert primeira.DATA_FIM == pd.Timestamp("2026-05-27")
    assert primeira.DEM_P == 40.0 and primeira.DEM_FP == 15.0
    assert primeira.TUSD_ENCARGOS_P == 90.0 and primeira.TE_P == 450.0
    assert primeira.REATIVA == 300.0
    assert cemig_azul.iloc[1].DEM_P == 42.0          # reajuste de 5%
    # Verde não tem demanda de ponta -> NULL (não 0)
    verde = base[(base.MOD_TARIFARIA == "Verde") & (base.TIPO_TARIFA == "-")]
    assert verde.DEM_P.isna().all() and (verde.DEM_FP > 0).all()
    # base APE existe e linhas "Base Econômica" foram ignoradas
    assert (base.TIPO_TARIFA == "APE").any()
    assert (base.DEM_P.fillna(0) < 999).all()


def test_consolidacao_nao_junta_periodos_separados():
    df = pd.DataFrame({
        "DISTRIBUIDORA": ["X"] * 3, "CLASSE_TENSAO": ["A4"] * 3, "MOD_TARIFARIA": ["Azul"] * 3,
        "TIPO_TARIFA": ["-"] * 3,
        "DATA_INICIO": pd.to_datetime(["2024-01-01", "2025-01-01", "2026-01-01"]),
        "DATA_FIM": pd.to_datetime(["2024-12-31", "2025-12-31", "2026-12-31"]),
        **{c: [10.0, 20.0, 10.0] for c in tarifas.COLS_VALOR},
    })
    # 2024 e 2026 têm o mesmo valor, mas 2025 é diferente: continuam 3 linhas
    assert len(tarifas.consolidar(df)) == 3


def test_upsert_idempotente_e_atualiza(engine):
    base = tarifas.gerar_base(bruto_aneel())
    n1 = tarifas.carregar(base)
    tarifas.carregar(base)                                  # rodar 2x não duplica
    assert len(db.ler_tabela("tarifas")) == n1
    base2 = base.copy()
    base2.loc[base2.DISTRIBUIDORA == "CEMIG-D", "TE_FP"] = 999.0
    tarifas.carregar(base2)
    t = db.ler_tabela("tarifas")
    assert len(t) == n1
    assert (t[t.distribuidora == "CEMIG-D"].te_fp.astype(float) == 999.0).all()


def test_executar_completo_e_mapa_por_uf(engine, tmp_path):
    arq = tmp_path / "bruto.csv"
    bruto_aneel().to_csv(arq, index=False, sep=";")
    tarifas.executar(arquivo_bruto=str(arq))
    d = db.ler_tabela("distribuidoras").set_index("sigla")
    assert d.loc["CEMIG-D", "uf"] == "MG" and d.loc["CEMIG-D", "submercado"] == "SE/CO"
    assert d.loc["COPEL-DIS", "submercado"] == "S"
    assert pd.isna(d.loc["COOP DESCONHECIDA", "uf"])
    por_uf = analise.tarifa_por_uf("2026-12-01", componente="dem_p",
                                   classe_tensao="A4", mod_tarifaria="Azul", tipo_tarifa="-")
    assert set(por_uf.uf) == {"MG", "SP", "PR"}
    assert por_uf.set_index("uf").loc["MG", "valor"] == 42.0
    log = db.ler_tabela("etl_execucoes")
    assert log.iloc[-1].status == "ok"


def test_expansao_mensal():
    base = tarifas.gerar_base(bruto_aneel())
    m = tarifas.expandir_mensal(base[base.DISTRIBUIDORA == "CEMIG-D"].head(1))
    assert m.ANO_MES.iloc[0] == "2025-05" and m.DIAS_VIGENTES.iloc[0] == 4
    assert m.DIAS_VIGENTES.sum() == (pd.Timestamp("2026-05-27") - pd.Timestamp("2025-05-28")).days + 1


def test_regras_uf():
    casos = {"CEMIG-D": "MG", "ENEL SP": "SP", "LIGHT SESA": "RJ", "CPFL-PAULISTA": "SP",
             "CPFL SANTA CRUZ": "SP", "RGE SUL": "RS", "EQUATORIAL PA": "PA", "CELESC-DIS": "SC",
             "COELBA": "BA", "NEOENERGIA PE": "PE", "ENERGISA MT": "MT", "ENERGISA MS": "MS",
             "EDP ES": "ES", "EDP SP": "SP", "CEEE-D": "RS", "AME": "AM", "DME-PC": "MG",
             "COPEL-DIS": "PR", "ELEKTRO": "SP", "ENEL CE": "CE", "EQUATORIAL GO": "GO",
             "CEA": "AP", "RORAIMA ENERGIA": "RR", "SULGIPE": "SE"}
    for sigla, uf in casos.items():
        assert distribuidoras.identificar(sigla)[0] == uf, sigla
