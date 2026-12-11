-- 010_cbs_ibs_cadastro.sql — Reforma tributária (EC 132/2023, LC 214/2025)
-- CBS substitui PIS/COFINS  -> coluna nova em energia.pis_cofins (distribuidora × mês)
-- IBS substitui ICMS (e ISS) -> coluna nova em energia.icms (UF × classe × vigência)
-- Na transição as duas convivem na mesma linha; depois da extinção, só a nova fica preenchida.
-- Alíquotas em fração (0.009 = 0,9%).
ALTER TABLE energia.pis_cofins
  ADD COLUMN IF NOT EXISTS cbs   NUMERIC(9,6),
  ADD COLUMN IF NOT EXISTS fonte VARCHAR(20) NOT NULL DEFAULT 'importacao',   -- importacao | manual | api
  ALTER COLUMN aliquota DROP NOT NULL;
ALTER TABLE energia.icms
  ADD COLUMN IF NOT EXISTS ibs   NUMERIC(9,6),
  ADD COLUMN IF NOT EXISTS fonte VARCHAR(20) NOT NULL DEFAULT 'importacao',
  ALTER COLUMN aliquota DROP NOT NULL;

DO $$ BEGIN
  ALTER TABLE energia.pis_cofins ADD CONSTRAINT pis_cofins_algum_valor CHECK (aliquota IS NOT NULL OR cbs IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE energia.icms ADD CONSTRAINT icms_algum_valor CHECK (aliquota IS NOT NULL OR ibs IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON COLUMN energia.pis_cofins.aliquota IS 'PIS + COFINS efetivos (fração)';
COMMENT ON COLUMN energia.pis_cofins.cbs      IS 'CBS - Contribuição sobre Bens e Serviços (fração)';
COMMENT ON COLUMN energia.icms.aliquota       IS 'ICMS (fração)';
COMMENT ON COLUMN energia.icms.ibs            IS 'IBS - Imposto sobre Bens e Serviços (fração)';

-- cadastro pelo painel (só admin): o site passa a gravar nessas tabelas
GRANT INSERT, UPDATE, DELETE ON energia.pis_cofins, energia.icms TO leitura_web;
