# energia-dados

Base de dados do setor elétrico para análise em Python:

| Fonte | O que entra | Frequência | Tabela |
|---|---|---|---|
| ANEEL – Tarifas de Aplicação | TUSD/TE por distribuidora, subgrupo e modalidade (convencional e APE) | semanal (seg 06:23) | `tarifas` |
| CCEE – `pld_horario` | PLD hora a hora por submercado | diária (07:41) | `pld_horario` |
| CCEE – `pld_media_mensal` | PLD médio mensal oficial | diária (07:41) | `pld_mensal` |
| Fornecedores | Cotações de energia (mercado livre) | a cada push em `data/precos/` | `precos_fornecedores` |

Duas camadas em cima do mesmo banco:

- **`web/`**: site em Next.js na Vercel, feito para o celular, com o mapa do Brasil, PLD e o
  monitor de preços. Veja `web/README.md`.
- **Python**: ETLs, `energia.analise`, o notebook e um painel Streamlit (`app/`) para
  explorar dados durante as análises.

```
src/energia/
  config.py           URLs, ids dos datasets, DATABASE_URL
  db.py               tabelas (SQLAlchemy) + upsert genérico + log das execuções
  ckan.py             cliente CKAN (ANEEL e CCEE), paginado e com retry
  tarifas.py          ETL de tarifas (portada do extrator_aneel)
  distribuidoras.py   distribuidora -> UF -> submercado
  pld.py              ETL de PLD horário + mensal
  precos.py           importador de cotações de fornecedores
  analise.py          funções de leitura para notebooks
web/                  site Next.js (Vercel), mobile-first
app/painel.py         painel Streamlit para exploração em Python
sql/                  usuário só-leitura para o site
notebooks/            exemplos de análise
data/                 regras de UF, geojson dos estados, cotações (data/precos)
templates/            modelo de CSV de cotação
.github/workflows/    ETLs agendadas + importação de preços + testes
```

## Rodando localmente

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env              # sem DATABASE_URL usa SQLite em data/energia.db

export PYTHONPATH=src             # Windows: set PYTHONPATH=src
python -m energia tarifas --excel previa.xlsx
python -m energia pld --desde 2021        # carga histórica, uma vez
python -m energia precos templates/precos_fornecedores.csv

streamlit run app/painel.py
python -m pytest
```

## Banco

O banco de produção é o **schema `energia` dentro do projeto Supabase `forja-avalanche`**,
isolado das tabelas do `public`. A estrutura está em `sql/001_schema_energia.sql` e já foi
aplicada, junto com `sql/002_usuarios_acessos.sql` (login do site). São dois usuários dedicados:

| Usuário | Usado por | Pode |
|---|---|---|
| `etl_energia` | ETLs em Python / GitHub Actions / suas análises | ler e escrever só no schema `energia` |
| `leitura_web` | site na Vercel | ler o schema `energia`; gravar só login e acessos (`usuarios`, `acessos`) |

Os dois foram criados **sem senha**. Defina as senhas no SQL Editor do Supabase:

```sql
ALTER ROLE etl_energia PASSWORD 'uma-senha-forte';
ALTER ROLE leitura_web PASSWORD 'outra-senha-forte';
```

Connection string (Supabase → *Connect* → *Transaction pooler*, trocando o usuário):

```
DATABASE_URL=postgresql+psycopg://etl_energia.hucczkzhpdkhlorachrd:SENHA@aws-0-sa-east-1.pooler.supabase.com:5432/postgres
DB_SCHEMA=energia
```

As ETLs usam o pooler em **modo sessão (porta 5432)**, melhor para cargas longas. O site usa o
**modo transação (porta 6543)**, com `leitura_web` e sem o `+psycopg`. O código também roda em
SQLite (sem `DATABASE_URL`) para estudar offline.

Toda carga é **upsert pela chave natural** (veja `primary_key` em `db.py`), então rodar
de novo nunca duplica, só atualiza. Cada execução fica registrada em `etl_execucoes`.

## Agendamento (GitHub Actions)

1. Em *Settings → Secrets and variables → Actions*, crie o secret `DATABASE_URL`.
2. Opcional: a variável `DB_SCHEMA` (padrão `energia`).
3. Rode **ETL PLD CCEE** à mão uma vez com `desde = 2021` para carregar o histórico.

Se a ANEEL ou a CCEE recusarem conexões dos servidores do GitHub (fora do Brasil),
use um runner self-hosted sem editar os workflows:
`gh variable set ETL_RUNS_ON --body '["self-hosted"]'`.

## Tarifas: o que mudou em relação ao extrator_aneel

A transformação é a mesma: filtros, pivots de demanda e energia, reativa do B1
residencial e as bases "-" e APE. O formato das colunas também é o mesmo da sua `TARIFAS`.
Mudou isto:

- **upsert** na base inteira em vez de DELETE + INSERT por distribuidora;
- a consolidação junta só trechos **contíguos** com valores iguais (antes juntava
  também períodos separados por outro reajuste);
- valor que não existe (ex.: demanda de ponta na Verde) fica **NULL** em vez de 0,
  para não puxar médias para baixo;
- a base **mensal com pro rata** (`tarifas_mensal`) é refeita a cada carga, com a mesma regra
  do `expandir_mensal`: uma linha por mês; se o reajuste cai no meio do mês, cada componente é a
  média ponderada pelos dias de cada tarifa (`DIAS_VIGENTES` = dias cobertos). Em Python:
  `analise.tarifas_mensais(distribuidora="CEMIG-D", ano_mes="2026-05")`;
- `--limpar-orfaos` remove linhas que a ANEEL deixou de publicar. Se a carga vier com
  menos de 80% das linhas, a limpeza é cancelada.

### UF das distribuidoras

A ANEEL só informa a sigla. A UF sai das regras de `data/distribuidoras_uf.csv`. Para
corrigir um caso pontual, use `data/distribuidoras_uf_manual.csv`, que tem prioridade.
No fim de cada carga, a ETL lista as siglas que ficaram sem UF
(`python -m energia distribuidoras` mostra de novo). Elas ficam fora do mapa até você
preencher.

## Monitor de preços: o fluxo

1. Mande para o Claude as cotações recebidas (e-mail, print de WhatsApp, PDF).
2. Ele devolve um CSV no formato de `templates/precos_fornecedores.csv`.
3. Salve em `data/precos/AAAA-MM-DD_fornecedor.csv` e faça push. O workflow
   **Importar preços** grava no banco.

`produto` aceita `2027`, `2027-2030`, `mar/27`, `2027-03`, `1T27`, `Q1 2027` e `1S27`.
`tipo_energia` aceita `CONV`, `I50`, `I100`, `I0` e `CQ5`, e também os nomes por extenso.

## Próximos passos (para você construir)

O notebook `notebooks/01_primeiros_passos.ipynb` termina com um roteiro de exercícios para a
ferramenta de viabilidade: custo de fio Azul × Verde, desconto da incentivada, cativo × livre,
impostos e exposição ao PLD. Os dados e as funções de leitura já estão prontos. O cálculo fica
com você.
