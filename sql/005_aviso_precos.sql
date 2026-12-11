-- 005_aviso_precos.sql
-- Aviso diário (push) com o melhor preço por ano de cada tipo de energia.
CREATE TABLE IF NOT EXISTS energia.avisos_precos (
  usuario_id   BIGINT PRIMARY KEY REFERENCES energia.usuarios(id) ON DELETE CASCADE,
  ativo        BOOLEAN NOT NULL DEFAULT true,
  segmento     TEXT NOT NULL DEFAULT 'atacado',
  submercados  TEXT[] NOT NULL DEFAULT ARRAY['SE/CO'],
  ultimo_envio DATE,                        -- evita mandar duas vezes no mesmo dia
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON energia.avisos_precos TO leitura_web;
REVOKE ALL ON energia.avisos_precos FROM etl_energia;

-- o admin já começa com o aviso ligado (Sudeste/CO, atacado)
INSERT INTO energia.avisos_precos (usuario_id)
SELECT id FROM energia.usuarios WHERE papel = 'admin' ON CONFLICT DO NOTHING;

-- RLS ligado; só o usuário do site acessa (o app filtra por usuario_id)
ALTER TABLE energia.avisos_precos ENABLE ROW LEVEL SECURITY;
CREATE POLICY site_acessa_avisos_precos ON energia.avisos_precos FOR ALL TO leitura_web USING (true) WITH CHECK (true);
