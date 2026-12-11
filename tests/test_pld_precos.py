import pandas as pd
import pytest

from energia import analise, db, pld, precos


def _bruto_horario(mes="202611", dias=3):
    linhas = []
    for d in range(1, dias + 1):
        for h in range(24):
            for i, s in enumerate(["SUDESTE", "SUL", "NORDESTE", "NORTE"]):
                linhas.append({"MES_REFERENCIA": mes, "SUBMERCADO": s, "PERIODO_COMERCIALIZACAO": (d - 1) * 24 + h + 1,
                               "DIA": str(d), "HORA": str(h), "PLD_HORA": f"{100 + h + i:.2f}".replace(".", ",")})
    return pd.DataFrame(linhas)


def test_pld_horario_transformacao():
    h = pld.transformar_horario(_bruto_horario())
    assert len(h) == 3 * 24 * 4
    assert set(h.submercado) == {"SE/CO", "S", "NE", "N"}
    linha = h[(h.submercado == "S") & (h.hora == 5)].iloc[0]
    assert linha.pld == 106.0 and str(linha.data) == "2026-11-01"


def test_pld_execucao_por_arquivo_e_fallback_mensal(engine, tmp_path):
    arq = tmp_path / "pld.csv"
    _bruto_horario().to_csv(arq, sep=";", index=False)
    mensal = tmp_path / "mensal.csv"
    pd.DataFrame({"MES_REFERENCIA": ["202611"] * 4, "SUBMERCADO": ["SUDESTE", "SUL", "NORDESTE", "NORTE"],
                  "PLD_MEDIA_MES": ["111,50", "112,50", "113,50", "114,50"]}).to_csv(mensal, sep=";", index=False)
    pld.executar(arquivo_horario=str(arq), arquivo_mensal=str(mensal))
    pld.executar(arquivo_horario=str(arq), arquivo_mensal=str(mensal))   # idempotente
    assert len(db.ler_tabela("pld_horario")) == 288
    m = analise.pld_mensal(submercado="SE/CO")
    assert len(m) == 1 and m.pld_medio.iloc[0] == 111.5
    h = analise.pld_horario(inicio="2026-11-02", submercado="NE")
    assert len(h) == 48 and "datahora" in h


@pytest.mark.parametrize("produto,ini,fim", [
    ("2027", "2027-01-01", "2027-12-31"),
    ("2027-2030", "2027-01-01", "2030-12-31"),
    ("mar/27", "2027-03-01", "2027-03-31"),
    ("2027-02", "2027-02-01", "2027-02-28"),
    ("1T27", "2027-01-01", "2027-03-31"),
    ("Q4 2027", "2027-10-01", "2027-12-31"),
    ("2S27", "2027-07-01", "2027-12-31"),
])
def test_interpretar_produto(produto, ini, fim):
    a, b = precos.interpretar_produto(produto)
    assert (str(a.date()), str(b.date())) == (ini, fim)


def test_importar_precos(engine, tmp_path):
    arq = tmp_path / "cot.csv"
    arq.write_text(
        "data_cotacao;fornecedor;submercado;tipo_energia;produto;preco;origem\n"
        "11/12/2026;Alfa;Sudeste;Convencional;2027;R$ 245,90;email\n"
        "11/12/2026;Alfa;SE;Incentivada 50%;2027;289,5;email\n"
        "12/12/2026;Beta;Sul;I100;jan/27;301.00;whatsapp\n", encoding="utf-8")
    precos.importar(arq)
    precos.importar(arq)
    df = analise.precos()
    assert len(df) == 3
    assert set(df.tipo_energia) == {"CONV", "I50", "I100"}
    assert df[df.fornecedor == "Alfa"].preco.tolist() == [245.9, 289.5]
    assert len(analise.ultimas_cotacoes(submercado="SE/CO")) == 2
    assert set(df.segmento) == {"atacado"}


def test_atacado_e_varejo_nao_se_sobrescrevem(engine, tmp_path):
    arq = tmp_path / "cot.csv"
    arq.write_text(
        "data_cotacao;fornecedor;segmento;submercado;tipo_energia;produto;preco\n"
        "11/12/2026;Alfa;Atacadista;SE;CONV;2027;230\n"
        "11/12/2026;Alfa;Varejista;SE;CONV;2027;258\n", encoding="utf-8")
    precos.importar(arq)
    df = analise.precos()
    assert sorted(zip(df.segmento, df.preco)) == [("atacado", 230.0), ("varejo", 258.0)]


def test_precos_erro_aponta_linha(tmp_path):
    arq = tmp_path / "ruim.csv"
    arq.write_text("data_cotacao;fornecedor;submercado;tipo_energia;produto;preco\n"
                   "2026-12-11;Alfa;Marte;CONV;2027;100\n", encoding="utf-8")
    with pytest.raises(ValueError, match="linha 2"):
        precos.normalizar(precos.ler_arquivo(arq))


@pytest.mark.parametrize("entrada,saida", [
    ("2027-01", "jan/27"), ("jan/27", "jan/27"), ("1T27", "1T27"), ("Q2 2027", "2T27"),
    ("2S27", "2S27"), ("2027", "2027"), ("2027-2031", "2027-2031"), ("dez/26", "dez/26"),
])
def test_rotulo_padrao(entrada, saida):
    assert precos.rotulo_padrao(*precos.interpretar_produto(entrada)) == saida
