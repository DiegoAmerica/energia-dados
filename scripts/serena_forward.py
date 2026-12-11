"""Converte a planilha Forward da Serena (abas Atacado/Varejo) no CSV padrão de cotações.

Uso:  python scripts/serena_forward.py Forward_homolog.xlsx [AAAA-MM-DD]
Gera data/precos/AAAA-MM-DD_serena.csv (data padrão = hoje).
"""

import sys
from datetime import date
from pathlib import Path

import openpyxl

SUB = {"SUDESTE": "SE/CO", "NORTE": "N", "NORDESTE": "NE", "SUL": "S"}
TIPO = {"CONV": "CONV", "I5": "I50"}


def converter(xlsx: str, data: str) -> Path:
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    linhas = []
    for ws in wb:
        seg = "varejo" if "varejo" in ws.title.lower() else "atacado"
        rows = list(ws.iter_rows(values_only=True))
        cab = rows[0]
        for r in rows[1:]:
            if not r or r[0] is None:
                continue
            for col, v in zip(cab[1:], r[1:]):
                if v is None:
                    continue
                sub, tipo = col.rsplit("_", 1)
                linhas.append(
                    f"{data};SERENA;{seg};{SUB[sub]};{TIPO[tipo]};{r[0]};{v};;planilha {Path(xlsx).name};"
                )
    out = Path(__file__).resolve().parents[1] / "data" / "precos" / f"{data}_serena.csv"
    cab = "data_cotacao;fornecedor;segmento;submercado;tipo_energia;produto;preco;flexibilidade;origem;observacao"
    out.write_text(cab + "\n" + "\n".join(linhas) + "\n", encoding="utf-8")
    print(f"{len(linhas)} cotações -> {out}")
    return out


if __name__ == "__main__":
    converter(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else date.today().isoformat())
