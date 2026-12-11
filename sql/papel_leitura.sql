-- Usuário só-leitura para o site (Next.js na Vercel).
-- As ETLs em Python continuam usando o usuário com escrita.
-- Rode uma vez no SQL Editor do Supabase (troque a senha).

CREATE ROLE leitura_web LOGIN PASSWORD 'TROQUE-ESTA-SENHA';

GRANT USAGE ON SCHEMA energia TO leitura_web;
GRANT SELECT ON ALL TABLES IN SCHEMA energia TO leitura_web;
-- tabelas criadas no futuro pelas ETLs também ficam legíveis
ALTER DEFAULT PRIVILEGES IN SCHEMA energia GRANT SELECT ON TABLES TO leitura_web;

-- No Supabase, a connection string do pooler usa o usuário no formato
--   leitura_web.<project-ref>
-- ex.: postgresql://leitura_web.abcdefgh:SENHA@aws-0-sa-east-1.pooler.supabase.com:6543/postgres
