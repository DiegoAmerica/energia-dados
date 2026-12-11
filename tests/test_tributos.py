import pandas as pd

from energia import analise, db, tributos


def test_pis_cofins(tmp_path, engine):
    f = tmp_path / "pis.csv"
    f.write_text("cod_sql;data_ref;distribuidora;aliquota\n1;01/06/2026;CELESC;0.061600\n"
                 "2;01/07/2026;celesc;6,16\n3;01/07/2026;CEMIG;0.047000\n", encoding="cp1252")
    df = tributos.ler_pis_cofins(str(f))
    assert len(df) == 3 and df["aliquota"].round(4).tolist() == [0.0616, 0.0616, 0.047]
    tributos.importar(pis=str(f))
    tributos.importar(pis=str(f))                       # upsert: não duplica
    assert len(db.ler_tabela("pis_cofins")) == 3
    assert len(analise.pis_cofins("celesc", inicio="2026-07")) == 1


def test_icms_vigente(tmp_path, engine):
    f = tmp_path / "icms.csv"
    f.write_text("cod_sql;estado;inicio_vigencia;classe;aliquota\n1;MG;01/12/2025;COMERCIAL;0.18\n"
                 "2;MG;01/12/2025;SERVIÇO PÚBLICO;0.18\n3;MG;01/03/2026;COMERCIAL;0.20\n", encoding="utf-8")
    tributos.importar(icms=str(f))
    v = analise.icms(uf="MG", classe="COMERCIAL", em="2026-02-01")
    assert v["aliquota"].tolist() == [0.18]
    assert analise.icms(uf="MG", classe="COMERCIAL", em="2026-12-01")["aliquota"].tolist() == [0.20]
    assert "SERVIÇO PÚBLICO" in set(analise.icms(uf="MG")["classe"])


def test_cbs_ibs_opcionais(tmp_path, engine):
    f = tmp_path / "pis.csv"
    f.write_text("cod_sql;data_ref;distribuidora;aliquota\n1;01/12/2026;CEMIG;0.05\n", encoding="utf-8")
    tributos.importar(pis=str(f))
    g = tmp_path / "pis2.csv"                     # 2027: só CBS (PIS/COFINS extinto)
    g.write_text("data_ref;distribuidora;aliquota;cbs\n01/12/2026;CEMIG;;0,9%\n01/01/2027;CEMIG;;8,8\n", encoding="utf-8")
    tributos.importar(pis=str(g))
    df = analise.pis_cofins("CEMIG").set_index("competencia")
    assert df["aliquota"].iloc[0] == 0.05             # linha antiga mantém o PIS/COFINS
    assert round(df["cbs"].iloc[0], 4) == 0.009 and round(df["cbs"].iloc[1], 4) == 0.088
    assert pd.isna(df["aliquota"].iloc[1])

    h = tmp_path / "icms.csv"
    h.write_text("estado;inicio_vigencia;classe;aliquota;ibs\nSP;01/01/2027;COMERCIAL;0.18;0.001\n", encoding="utf-8")
    tributos.importar(icms=str(h))
    assert analise.icms(uf="SP")["ibs"].round(4).tolist() == [0.001]
