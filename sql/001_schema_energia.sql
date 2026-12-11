-- 001_schema_energia.sql
-- Schema "energia" num projeto Supabase já existente, isolado das tabelas do public.
-- Gerado a partir de src/energia/db.py (mesmas colunas e chaves que as ETLs usam).

CREATE SCHEMA IF NOT EXISTS energia;

CREATE TABLE IF NOT EXISTS energia.distribuidoras (
	sigla VARCHAR(60) NOT NULL, 
	uf VARCHAR(2), 
	submercado VARCHAR(5), 
	nome TEXT, 
	atualizado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (sigla)
);

CREATE TABLE IF NOT EXISTS energia.etl_execucoes (
	id SERIAL NOT NULL, 
	pipeline VARCHAR(40) NOT NULL, 
	inicio TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	fim TIMESTAMP WITHOUT TIME ZONE, 
	status VARCHAR(10), 
	linhas INTEGER, 
	mensagem TEXT, 
	PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS energia.pld_horario (
	submercado VARCHAR(5) NOT NULL, 
	data DATE NOT NULL, 
	hora SMALLINT NOT NULL, 
	mes_referencia DATE NOT NULL, 
	periodo_comercializacao INTEGER, 
	pld NUMERIC(12, 2) NOT NULL, 
	atualizado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (submercado, data, hora)
);

CREATE TABLE IF NOT EXISTS energia.pld_mensal (
	submercado VARCHAR(5) NOT NULL, 
	mes_referencia DATE NOT NULL, 
	pld_medio NUMERIC(12, 2) NOT NULL, 
	atualizado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (submercado, mes_referencia)
);

CREATE TABLE IF NOT EXISTS energia.precos_fornecedores (
	data_cotacao DATE NOT NULL, 
	fornecedor VARCHAR(80) NOT NULL, 
	submercado VARCHAR(5) NOT NULL, 
	tipo_energia VARCHAR(20) NOT NULL, 
	periodo_inicio DATE NOT NULL, 
	periodo_fim DATE NOT NULL, 
	produto VARCHAR(30), 
	preco NUMERIC(12, 2) NOT NULL, 
	flexibilidade VARCHAR(40), 
	modulacao VARCHAR(40), 
	validade VARCHAR(40), 
	origem VARCHAR(40), 
	observacao TEXT, 
	atualizado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (data_cotacao, fornecedor, submercado, tipo_energia, periodo_inicio, periodo_fim)
);

CREATE TABLE IF NOT EXISTS energia.tarifas (
	distribuidora VARCHAR(60) NOT NULL, 
	classe_tensao VARCHAR(10) NOT NULL, 
	mod_tarifaria VARCHAR(20) NOT NULL, 
	tipo_tarifa VARCHAR(10) NOT NULL, 
	data_inicio DATE NOT NULL, 
	data_fim DATE NOT NULL, 
	dem_p NUMERIC(12, 2), 
	dem_fp NUMERIC(12, 2), 
	tusd_encargos_p NUMERIC(12, 2), 
	tusd_encargos_fp NUMERIC(12, 2), 
	te_p NUMERIC(12, 2), 
	te_fp NUMERIC(12, 2), 
	reativa NUMERIC(12, 2), 
	atualizado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (distribuidora, classe_tensao, mod_tarifaria, tipo_tarifa, data_inicio)
);

CREATE INDEX IF NOT EXISTS ix_tarifas_vigencia ON energia.tarifas (data_inicio, data_fim);
CREATE INDEX IF NOT EXISTS ix_pld_horario_mes ON energia.pld_horario (mes_referencia, submercado);

-- A API pública do Supabase (anon/authenticated) não enxerga este schema.
REVOKE ALL ON SCHEMA energia FROM anon, authenticated;

-- Usuários dedicados. Nascem SEM senha (não conseguem logar até você definir):
--   ALTER ROLE etl_energia PASSWORD '...';
--   ALTER ROLE leitura_web PASSWORD '...';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'etl_energia') THEN
    CREATE ROLE etl_energia LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'leitura_web') THEN
    CREATE ROLE leitura_web LOGIN;
  END IF;
END $$;

-- ETLs (GitHub Actions / Python): lê e escreve só no schema energia
GRANT USAGE ON SCHEMA energia TO etl_energia;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA energia TO etl_energia;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA energia TO etl_energia;

-- Site (Vercel): só leitura
GRANT USAGE ON SCHEMA energia TO leitura_web;
GRANT SELECT ON ALL TABLES IN SCHEMA energia TO leitura_web;
ALTER DEFAULT PRIVILEGES IN SCHEMA energia GRANT SELECT ON TABLES TO leitura_web;
ALTER DEFAULT PRIVILEGES IN SCHEMA energia GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO etl_energia;

-- consulta do "último dia de PLD" (home e aba PLD)
CREATE INDEX IF NOT EXISTS ix_pld_horario_data ON energia.pld_horario (data);
