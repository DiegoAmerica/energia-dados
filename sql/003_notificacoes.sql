-- 003_notificacoes.sql
-- Aviso de reajuste (aniversário) das distribuidoras no app instalado (Web Push).

-- distribuidoras que cada usuário acompanha
CREATE TABLE IF NOT EXISTS energia.distribuidoras_seguidas (
  usuario_id  BIGINT NOT NULL REFERENCES energia.usuarios(id) ON DELETE CASCADE,
  sigla       TEXT NOT NULL,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, sigla)
);

-- aparelhos com notificação ligada (um usuário pode ter vários)
CREATE TABLE IF NOT EXISTS energia.push_inscricoes (
  id          BIGSERIAL PRIMARY KEY,
  usuario_id  BIGINT NOT NULL REFERENCES energia.usuarios(id) ON DELETE CASCADE,
  endpoint    TEXT NOT NULL UNIQUE,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  user_agent  TEXT,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultimo_envio TIMESTAMPTZ
);

-- o que já foi avisado (evita repetir o mesmo aviso)
CREATE TABLE IF NOT EXISTS energia.notificacoes_enviadas (
  usuario_id    BIGINT NOT NULL REFERENCES energia.usuarios(id) ON DELETE CASCADE,
  sigla         TEXT NOT NULL,
  data_reajuste DATE NOT NULL,
  antecedencia  SMALLINT NOT NULL,          -- dias antes (7, 1, 0)
  enviado_em    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, sigla, data_reajuste, antecedencia)
);

GRANT SELECT, INSERT, DELETE ON energia.distribuidoras_seguidas TO leitura_web;
GRANT SELECT, INSERT, UPDATE, DELETE ON energia.push_inscricoes TO leitura_web;
GRANT SELECT, INSERT ON energia.notificacoes_enviadas TO leitura_web;
GRANT USAGE ON SEQUENCE energia.push_inscricoes_id_seq TO leitura_web;
REVOKE ALL ON energia.distribuidoras_seguidas, energia.push_inscricoes, energia.notificacoes_enviadas FROM etl_energia;
