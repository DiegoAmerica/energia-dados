# Cotações de fornecedores

Coloque aqui os CSVs de cotação, um arquivo por lote. Use o formato de
`templates/precos_fornecedores.csv` e nomeie como `AAAA-MM-DD_fornecedor.csv`.

Ao fazer push de um arquivo nesta pasta, o workflow **Importar preços** grava as
cotações no banco por upsert. Reimportar o mesmo arquivo não duplica nada: a chave
é data + fornecedor + submercado + tipo + período.
