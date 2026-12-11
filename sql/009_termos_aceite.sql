-- 009_termos_aceite.sql — aceite dos Termos de Uso e da Política de Privacidade (LGPD)
-- Guarda qual versão cada usuário aceitou, quando e de onde (prova do consentimento, LGPD art. 8º §2º).
ALTER TABLE energia.usuarios
  ADD COLUMN IF NOT EXISTS termos_versao    TEXT,
  ADD COLUMN IF NOT EXISTS termos_aceite_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS termos_aceite_ip TEXT;
