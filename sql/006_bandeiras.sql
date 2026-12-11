-- 006_bandeiras.sql — bandeira tarifária mês a mês (ANEEL)
CREATE TABLE IF NOT EXISTS energia.bandeiras (
  competencia   DATE PRIMARY KEY,            -- 1º dia do mês
  bandeira      VARCHAR(40) NOT NULL,        -- Verde, Amarela, Vermelha P1, Vermelha P2, Escassez Hídrica
  codigo        VARCHAR(20) NOT NULL,        -- verde, amarela, vermelha1, vermelha2, escassez
  adicional     NUMERIC(10,2) NOT NULL,      -- R$/MWh sobre o consumo (cativo)
  nome_aneel    VARCHAR(80),
  atualizado_em TIMESTAMP NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON energia.bandeiras TO etl_energia;
GRANT SELECT ON energia.bandeiras TO leitura_web;
