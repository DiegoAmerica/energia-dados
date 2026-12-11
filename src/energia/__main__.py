"""Linha de comando.

  python -m energia init-db
  python -m energia tarifas [--limpar-orfaos] [--excel previa.xlsx] [--arquivo bruto.csv]
  python -m energia pld [--desde 2021] [--arquivo-horario x.csv] [--arquivo-mensal y.csv]
  python -m energia bandeiras [--arquivo bruto.csv]
  python -m energia precos data/precos/*.csv
  python -m energia tributos [--pis pis_cofins.csv] [--icms icms.csv]
  python -m energia distribuidoras        # lista as que estão sem UF
"""
from __future__ import annotations

import argparse
import sys


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="energia")
    sub = p.add_subparsers(dest="cmd", required=True)

    sub.add_parser("init-db", help="cria as tabelas")

    t = sub.add_parser("tarifas", help="ETL de tarifas ANEEL (upsert)")
    t.add_argument("--limpar-orfaos", action="store_true",
                   help="remove linhas que a ANEEL deixou de publicar")
    t.add_argument("--excel", help="salva também uma prévia em Excel")
    t.add_argument("--arquivo", help="usa um CSV/parquet bruto em vez da API")

    pl = sub.add_parser("pld", help="ETL de PLD horário e mensal (CCEE)")
    pl.add_argument("--desde", type=int, help="ano inicial (carga histórica)")
    pl.add_argument("--arquivo-horario")
    pl.add_argument("--arquivo-mensal")

    b = sub.add_parser("bandeiras", help="ETL de bandeiras tarifárias ANEEL (upsert)")
    b.add_argument("--arquivo", help="usa um CSV bruto em vez da API")

    tr = sub.add_parser("tributos", help="importa PIS/COFINS e ICMS (CSV com ';')")
    tr.add_argument("--pis")
    tr.add_argument("--icms")

    pr = sub.add_parser("precos", help="importa CSV/XLSX de cotações")
    pr.add_argument("arquivos", nargs="+")

    sub.add_parser("distribuidoras", help="mostra distribuidoras sem UF")

    a = p.parse_args(argv)
    from energia import db

    if a.cmd == "init-db":
        db.criar_tabelas()
        print("Tabelas criadas.")
    elif a.cmd == "tarifas":
        from energia import tarifas
        tarifas.executar(limpar_orfaos=a.limpar_orfaos, excel=a.excel, arquivo_bruto=a.arquivo)
    elif a.cmd == "pld":
        from energia import pld
        pld.executar(desde=a.desde, arquivo_horario=a.arquivo_horario,
                     arquivo_mensal=a.arquivo_mensal)
    elif a.cmd == "bandeiras":
        from energia import bandeiras
        bandeiras.executar(arquivo_bruto=a.arquivo)
    elif a.cmd == "tributos":
        from energia import tributos
        tributos.importar(pis=a.pis, icms=a.icms)
    elif a.cmd == "precos":
        from energia import precos
        precos.importar(*a.arquivos)
    elif a.cmd == "distribuidoras":
        df = db.ler_tabela("distribuidoras")
        sem = df[df["uf"].isna()]
        print(sem[["sigla"]].to_string(index=False) if len(sem) else "Todas têm UF.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
