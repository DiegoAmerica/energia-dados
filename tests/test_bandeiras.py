import pandas as pd

from energia import analise, bandeiras, db


def bruto():
    # mistura de formatos que já apareceram na ANEEL: vírgula, R$/kWh, nomes variados, mês republicado
    return pd.DataFrame(
        [
            {
                "_id": 1,
                "DatCompetencia": "2021-09-01",
                "NomBandeiraAcionada": "Escassez Hídrica",
                "VlrAdicionalBandeira": "142,00",
            },
            {
                "_id": 2,
                "DatCompetencia": "2025-08-01",
                "NomBandeiraAcionada": "Vermelha Patamar 2",
                "VlrAdicionalBandeira": "78,77",
            },
            {
                "_id": 3,
                "DatCompetencia": "2025-09-01",
                "NomBandeiraAcionada": "Vermelha P1",
                "VlrAdicionalBandeira": "0,04463",
            },
            {
                "_id": 4,
                "DatCompetencia": "2026-11-01T00:00:00",
                "NomBandeiraAcionada": "Amarela",
                "VlrAdicionalBandeira": "18.85",
            },
            {
                "_id": 5,
                "DatCompetencia": "2026-12-01",
                "NomBandeiraAcionada": "Amarela",
                "VlrAdicionalBandeira": "18,85",
            },
            {
                "_id": 6,
                "DatCompetencia": "2026-12-01",
                "NomBandeiraAcionada": "Verde",
                "VlrAdicionalBandeira": "0",
            },
        ]
    )


def test_transformar_normaliza_nomes_unidades_e_duplicados():
    df = bandeiras.transformar(bruto())
    assert len(df) == 5  # dez/26 republicado -> 1 linha
    por_mes = df.set_index(df["competencia"].astype(str))
    assert por_mes.loc["2021-09-01", "codigo"] == "escassez"
    assert por_mes.loc["2025-08-01", "bandeira"] == "Vermelha P2"
    assert por_mes.loc["2025-09-01", "adicional"] == 44.63  # R$/kWh -> R$/MWh
    assert por_mes.loc["2026-11-01", "adicional"] == 18.85
    assert por_mes.loc["2026-12-01", "codigo"] == "verde"  # vale a última publicação


def test_carrega_e_le_para_analise(engine):
    n = bandeiras.carregar(bandeiras.transformar(bruto()))
    assert n == 5
    bandeiras.carregar(bandeiras.transformar(bruto()))  # upsert: não duplica
    assert len(db.ler_tabela("bandeiras")) == 5
    df = analise.bandeiras("2025-01", "2026-11")
    assert list(df["codigo"]) == ["vermelha2", "vermelha1", "amarela"]
    assert analise.bandeira_vigente("2026-12-15")["bandeira"] == "Verde"
    assert analise.bandeira_vigente("2030-01-01") is None
