-- 002_usuarios_acessos.sql
-- Login do site: usuários e registro de acessos. Tabelas do site (não das ETLs).

CREATE TABLE IF NOT EXISTS energia.usuarios (
  id             BIGSERIAL PRIMARY KEY,
  email          TEXT NOT NULL,
  nome           TEXT NOT NULL,
  empresa        TEXT,
  senha_hash     TEXT NOT NULL,
  papel          TEXT NOT NULL DEFAULT 'usuario' CHECK (papel IN ('admin', 'usuario')),
  status         TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'ativo', 'bloqueado')),
  trocar_senha   BOOLEAN NOT NULL DEFAULT false,      -- senha temporária criada pelo admin
  sessao_versao  INTEGER NOT NULL DEFAULT 1,          -- +1 derruba as sessões abertas
  criado_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
  aprovado_em    TIMESTAMPTZ,
  aprovado_por   BIGINT REFERENCES energia.usuarios(id),
  ultimo_acesso  TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_usuarios_email ON energia.usuarios (lower(email));

CREATE TABLE IF NOT EXISTS energia.acessos (
  id          BIGSERIAL PRIMARY KEY,
  usuario_id  BIGINT REFERENCES energia.usuarios(id) ON DELETE SET NULL,
  email       TEXT,
  evento      TEXT NOT NULL,   -- login, login_falhou, logout, pagina, solicitacao, admin
  rota        TEXT,
  detalhe     TEXT,
  ip          TEXT,
  user_agent  TEXT,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_acessos_data ON energia.acessos (criado_em DESC);
CREATE INDEX IF NOT EXISTS ix_acessos_usuario ON energia.acessos (usuario_id, criado_em DESC);

-- O site (leitura_web) só lê os dados de energia, mas precisa gravar login e acessos.
GRANT SELECT, INSERT, UPDATE ON energia.usuarios TO leitura_web;
GRANT SELECT, INSERT ON energia.acessos TO leitura_web;
GRANT USAGE ON SEQUENCE energia.usuarios_id_seq, energia.acessos_id_seq TO leitura_web;

-- As ETLs não precisam enxergar usuários nem acessos
REVOKE ALL ON energia.usuarios, energia.acessos FROM etl_energia;
