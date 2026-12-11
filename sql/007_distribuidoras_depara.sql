-- 007_distribuidoras_depara.sql
-- De-para de nomenclatura das distribuidoras: sigla da ANEEL (de) -> nome usado no dia a dia (para).
-- "de" é exatamente a sigla que vem da ANEEL (energia.tarifas.distribuidora / energia.distribuidoras.sigla).
CREATE TABLE IF NOT EXISTS energia.distribuidoras_depara (
  id            INTEGER PRIMARY KEY,
  de            VARCHAR(60) NOT NULL UNIQUE,
  para          VARCHAR(80) NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON energia.distribuidoras_depara TO leitura_web, etl_energia;

INSERT INTO energia.distribuidoras_depara (id, de, para) VALUES
  (1, 'Âmbar Amazonas', 'AME'),
  (2, 'Âmbar Roraima', 'BOA VISTA'),
  (3, 'CEA', 'CEA'),
  (4, 'CEEE-D', 'CEEE'),
  (5, 'CELESC', 'CELESC'),
  (6, 'CEMIG-D', 'CEMIG'),
  (7, 'CEMIRIM', 'CEMIRIM'),
  (8, 'CERIM', 'CERIM'),
  (9, 'COELBA', 'COELBA'),
  (10, 'COPEL-DIS', 'COPEL'),
  (11, 'COSERN', 'COSERN'),
  (12, 'CPFL Santa Cruz', 'CPFL SANTA CRUZ'),
  (13, 'CPFL-PAULISTA', 'CPFL PAULISTA'),
  (14, 'CPFL-PIRATINING', 'CPFL PIRATININGA'),
  (15, 'DEMEI', 'DEMEI'),
  (16, 'DMED', 'DMED'),
  (17, 'EDP ES', 'EDP ES'),
  (18, 'EDP SP', 'EDP SP'),
  (19, 'ELEKTRO', 'ELEKTRO'),
  (20, 'ELETROCAR', 'ELETROCAR'),
  (21, 'ELETROPAULO', 'ENEL SP'),
  (22, 'EMR', 'ENERGISA MG'),
  (23, 'EMS', 'ENERGISA MS'),
  (24, 'EMT', 'ENERGISA MT'),
  (25, 'ENEL CE', 'ENEL CE'),
  (26, 'ENEL RJ', 'ENEL RJ'),
  (27, 'ENF', 'ENERGISA NF'),
  (28, 'EPB', 'ENERGISA PB'),
  (29, 'EQUATORIAL AL', 'EQUATORIAL AL'),
  (30, 'EQUATORIAL GO', 'EQUATORIAL GO'),
  (31, 'EQUATORIAL MA', 'EQUATORIAL MA'),
  (32, 'EQUATORIAL PA', 'EQUATORIAL PA'),
  (33, 'EQUATORIAL PI', 'EQUATORIAL PI'),
  (34, 'ERO', 'ENERGISA RO'),
  (35, 'ESE', 'ENERGISA SE'),
  (36, 'ESS', 'ENERGISA SUL-SUDESTE'),
  (37, 'ETO', 'ENERGISA TO'),
  (38, 'LIGHT SESA', 'LIGHT'),
  (39, 'Neoenergia Brasília', 'CEB'),
  (40, 'Neoenergia PE', 'NEOENERGIA PE'),
  (41, 'PACTO ENERGIA PR', 'PACTO ENERGIA'),
  (42, 'RGE', 'RGE'),
  (43, 'CPFL SANTA CRUZ', 'CPFL SANTA CRUZ')   -- a ANEEL publica a Santa Cruz com as duas grafias
ON CONFLICT (id) DO UPDATE SET de = EXCLUDED.de, para = EXCLUDED.para, atualizado_em = now();
