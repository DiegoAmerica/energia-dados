-- 008_tributos.sql — PIS/COFINS por distribuidora (mensal) e ICMS por UF × classe
-- Alíquotas em fração (0.0547 = 5,47%). Atualize com: python -m energia tributos --pis ... --icms ...
CREATE TABLE IF NOT EXISTS energia.pis_cofins (
  competencia   DATE NOT NULL,                 -- 1º dia do mês
  distribuidora VARCHAR(80) NOT NULL,          -- nome do dia a dia (= distribuidoras_depara.para)
  aliquota      NUMERIC(9,6) NOT NULL,
  cod_origem    INTEGER,
  atualizado_em TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (competencia, distribuidora)
);
CREATE TABLE IF NOT EXISTS energia.icms (
  uf              VARCHAR(2) NOT NULL,
  classe          VARCHAR(40) NOT NULL,        -- COMERCIAL, INDUSTRIAL, RURAL, SERVIÇO PÚBLICO
  inicio_vigencia DATE NOT NULL,
  aliquota        NUMERIC(9,6) NOT NULL,
  cod_origem      INTEGER,
  atualizado_em   TIMESTAMP NOT NULL DEFAULT now(),
  PRIMARY KEY (uf, classe, inicio_vigencia)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON energia.pis_cofins, energia.icms TO etl_energia;
GRANT SELECT ON energia.pis_cofins, energia.icms TO leitura_web;
