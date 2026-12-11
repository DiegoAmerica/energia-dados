-- 004_tarifas_mensal.sql
-- Base mensal com pro rata (média ponderada pelos dias), derivada de energia.tarifas.

CREATE TABLE IF NOT EXISTS energia.tarifas_mensal (
	distribuidora VARCHAR(60) NOT NULL, 
	classe_tensao VARCHAR(10) NOT NULL, 
	mod_tarifaria VARCHAR(20) NOT NULL, 
	tipo_tarifa VARCHAR(10) NOT NULL, 
	ano_mes VARCHAR(7) NOT NULL, 
	data_inicio DATE NOT NULL, 
	data_fim DATE NOT NULL, 
	dias_vigentes SMALLINT NOT NULL, 
	dem_p NUMERIC(12, 4), 
	dem_fp NUMERIC(12, 4), 
	tusd_encargos_p NUMERIC(12, 4), 
	tusd_encargos_fp NUMERIC(12, 4), 
	te_p NUMERIC(12, 4), 
	te_fp NUMERIC(12, 4), 
	reativa NUMERIC(12, 4), 
	atualizado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (distribuidora, classe_tensao, mod_tarifaria, tipo_tarifa, ano_mes)
);
CREATE INDEX IF NOT EXISTS ix_tarifas_mensal_mes ON energia.tarifas_mensal (ano_mes);
GRANT SELECT, INSERT, UPDATE, DELETE ON energia.tarifas_mensal TO etl_energia;
GRANT SELECT ON energia.tarifas_mensal TO leitura_web;
