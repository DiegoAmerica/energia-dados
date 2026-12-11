"""Configuração central: caminhos, banco e endpoints das fontes."""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "data"
load_dotenv(RAIZ / ".env")

# ----------------------------------------------------------------- banco
DATABASE_URL = os.getenv("DATABASE_URL") or f"sqlite:///{DADOS / 'energia.db'}"
# Schema do Postgres. No SQLite não existe schema, então é ignorado.
DB_SCHEMA = os.getenv("DB_SCHEMA") or None

# ----------------------------------------------------------------- ANEEL
ANEEL_CKAN = "https://dadosabertos.aneel.gov.br/api/3/action"
# Dataset "Tarifas de Aplicação das Distribuidoras de Energia Elétrica"
ANEEL_TARIFAS_RESOURCE_ID = "fcf2906c-7c32-4b9b-a637-054e7a5234f4"
# Dataset "Bandeiras Tarifárias" (acionamento mensal), o mesmo do extrator_aneel
ANEEL_BANDEIRAS_RESOURCE_ID = "0591b8f6-fe54-437b-b72b-1aa2efd46e42"

# ----------------------------------------------------------------- CCEE
CCEE_CKAN = "https://dadosabertos.ccee.org.br/api/3/action"
CCEE_PLD_HORARIO = "pld_horario"            # um resource por ano (pld_horario_2025...)
CCEE_PLD_MENSAL = "pld_media_mensal"

# ----------------------------------------------------------------- HTTP
PAGE_SIZE = 1000
TIMEOUT = 120
PAGE_WORKERS = 4        # páginas baixadas em paralelo por resource
