import pandas as pd
import pytest

from energia import db


@pytest.fixture()
def engine(tmp_path, monkeypatch):
    """Cada teste roda num SQLite novo."""
    eng = db.get_engine(f"sqlite:///{tmp_path / 'teste.db'}")
    monkeypatch.setattr(db, "_engine", eng)
    db.criar_tabelas(eng)
    return eng


def _linha(agente, ini, fim, subgrupo, modal, posto, unidade, tusd, te,
           detalhe="Não se aplica", base="Tarifa de Aplicação", subclasse="Não se aplica"):
    return {"_id": 0, "DscREH": "REH 1", "SigAgente": agente,
            "DatInicioVigencia": ini, "DatFimVigencia": fim, "DscBaseTarifaria": base,
            "DscSubGrupo": subgrupo, "DscModalidadeTarifaria": modal, "DscClasse": "Não se aplica",
            "DscSubClasse": subclasse, "DscDetalhe": detalhe, "NomPostoTarifario": posto,
            "DscUnidadeTerciaria": unidade, "SigAgenteAcessante": "Não se aplica",
            "VlrTUSD": tusd, "VlrTE": te}


def bruto_aneel() -> pd.DataFrame:
    """Amostra no formato do datastore_search da ANEEL (valores com vírgula)."""
    L = []
    for agente, fator in [("CEMIG-D", 1.0), ("ENEL SP", 1.1), ("COPEL-DIS", 0.9),
                          ("COOP DESCONHECIDA", 1.0)]:
        # duas vigências seguidas com o MESMO valor (devem ser consolidadas) + reajuste
        for ini, fim, aj in [("2025-05-28", "2025-12-31", 1.0), ("2026-01-01", "2026-05-27", 1.0),
                             ("2026-05-28", "2027-05-27", 1.05)]:
            f = fator * aj
            for modal in ["Azul", "Verde"]:
                if modal == "Azul":
                    L.append(_linha(agente, ini, fim, "A4", modal, "Ponta", "kW", f"{40*f:.2f}".replace(".", ","), "0"))
                L.append(_linha(agente, ini, fim, "A4", modal, "Fora Ponta" if modal == "Azul" else "Não se aplica",
                                "kW", f"{15*f:.2f}".replace(".", ","), "0"))
                L.append(_linha(agente, ini, fim, "A4", modal, "Ponta", "MWh",
                                f"{(90 if modal=='Azul' else 1500)*f:.2f}".replace(".", ","), f"{450*f:.2f}".replace(".", ",")))
                L.append(_linha(agente, ini, fim, "A4", modal, "Fora Ponta", "MWh",
                                f"{90*f:.2f}".replace(".", ","), f"{280*f:.2f}".replace(".", ",")))
                # APE
                L.append(_linha(agente, ini, fim, "A4", modal, "Fora Ponta", "MWh",
                                f"{30*f:.2f}".replace(".", ","), "0", detalhe="APE"))
            # B1 residencial -> reativa
            L.append(_linha(agente, ini, fim, "B1", "Convencional", "Não se aplica", "MWh",
                            "400,00", f"{300*f:.2f}".replace(".", ","), subclasse="Residencial"))
            # linha que não é Tarifa de Aplicação: deve ser ignorada
            L.append(_linha(agente, ini, fim, "A4", "Azul", "Ponta", "kW", "999", "0", base="Base Econômica"))
    return pd.DataFrame(L)
