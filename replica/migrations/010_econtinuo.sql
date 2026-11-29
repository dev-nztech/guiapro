-- 010: e-Contínuo (agente Windows + templates de documentos ligados às obrigações)
USE prazos_entregas;

CREATE TABLE robo_templates (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NULL COMMENT 'NULL = template padrão do sistema',
  categoria VARCHAR(40) NOT NULL,
  descricao VARCHAR(160) NOT NULL,
  mininome VARCHAR(60) NOT NULL,
  prioridade INT NOT NULL DEFAULT 10,
  regras JSON NOT NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_robo_tpl_escr (escritorio_id, ativo)
);

CREATE TABLE robo_template_config (
  escritorio_id BIGINT UNSIGNED NOT NULL,
  template_id BIGINT UNSIGNED NOT NULL,
  copia_local TINYINT(1) NOT NULL DEFAULT 1,
  envia_email TINYINT(1) NOT NULL DEFAULT 0,
  mininome VARCHAR(60) NULL,
  caminho_local VARCHAR(255) NULL,
  ao_reenviar ENUM('ignora','reprocessa_mantem','reprocessa_substitui') NOT NULL DEFAULT 'ignora',
  sem_demanda ENUM('ignora','cria') NOT NULL DEFAULT 'ignora',
  antecipar_vencimento TINYINT(1) NOT NULL DEFAULT 0,
  mensagem_antecipado VARCHAR(255) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (escritorio_id, template_id),
  CONSTRAINT fk_rtc_tpl FOREIGN KEY (template_id) REFERENCES robo_templates(id) ON DELETE CASCADE
);

CREATE TABLE robo_template_obrigacoes (
  escritorio_id BIGINT UNSIGNED NOT NULL,
  template_id BIGINT UNSIGNED NOT NULL,
  obrigacao_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (escritorio_id, template_id, obrigacao_id),
  KEY ix_rto_obr (obrigacao_id),
  CONSTRAINT fk_rto_tpl FOREIGN KEY (template_id) REFERENCES robo_templates(id) ON DELETE CASCADE,
  CONSTRAINT fk_rto_obr FOREIGN KEY (obrigacao_id) REFERENCES obrigacoes(id) ON DELETE CASCADE
);

CREATE TABLE robo_documentos (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  agente VARCHAR(80) NULL COMMENT 'nome do computador que enviou',
  nome_original VARCHAR(255) NOT NULL,
  hash CHAR(64) NOT NULL,
  template_id BIGINT UNSIGNED NULL,
  empresa_id BIGINT UNSIGNED NULL,
  obrigacao_id BIGINT UNSIGNED NULL,
  demanda_id BIGINT UNSIGNED NULL,
  leitura_id BIGINT UNSIGNED NULL,
  competencia DATE NULL,
  vencimento DATE NULL,
  status ENUM('processado','ignorado','sem_template','sem_empresa','sem_obrigacao','sem_demanda','erro') NOT NULL,
  mensagem VARCHAR(300) NULL,
  caminho_local VARCHAR(400) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_rd_escr (escritorio_id, created_at),
  KEY ix_rd_hash (escritorio_id, hash)
);

INSERT INTO robo_templates (escritorio_id, categoria, descricao, mininome, prioridade, regras) VALUES
  (NULL, 'GUIA', 'DAS - Simples Nacional', 'DAS', 30, '{"todas": ["SIMPLES NACIONAL"], "alguma": ["DOCUMENTO DE ARRECADACAO", "DAS"], "nenhuma": ["MEI", "EXTRATO"]}'),
  (NULL, 'GUIA', 'DAS-MEI - Microempreendedor Individual', 'DAS MEI', 35, '{"todas": ["SIMPLES NACIONAL"], "alguma": ["MEI", "MICROEMPREENDEDOR"], "nenhuma": ["EXTRATO"]}'),
  (NULL, 'GUIA', 'DARF - Receitas Federais', 'DARF', 20, '{"todas": ["RECEITAS FEDERAIS"], "alguma": ["DARF", "DOCUMENTO DE ARRECADACAO"], "nenhuma": ["DCTFWEB"]}'),
  (NULL, 'GUIA', 'DARF DCTFWeb - Previdenciário', 'DARF DCTFWEB', 30, '{"todas": ["DCTFWEB"], "alguma": ["DARF", "DOCUMENTO DE ARRECADACAO"], "nenhuma": ["RECIBO DE ENTREGA"]}'),
  (NULL, 'GUIA', 'DAE - eSocial Doméstico', 'DAE', 30, '{"todas": ["ESOCIAL"], "alguma": ["DOCUMENTO DE ARRECADACAO", "DAE"], "nenhuma": []}'),
  (NULL, 'GUIA', 'FGTS Digital - Guia (GFD)', 'FGTS', 30, '{"todas": ["FGTS"], "alguma": ["GUIA DO FGTS", "GFD", "FGTS DIGITAL"], "nenhuma": ["CERTIFICADO DE REGULARIDADE"]}'),
  (NULL, 'GUIA', 'GRF - Guia de Recolhimento do FGTS', 'GRF', 25, '{"todas": ["GUIA DE RECOLHIMENTO DO FGTS"], "alguma": [], "nenhuma": []}'),
  (NULL, 'GUIA', 'GPS - Previdência Social', 'GPS', 25, '{"todas": ["PREVIDENCIA SOCIAL"], "alguma": ["GPS", "GUIA DA PREVIDENCIA"], "nenhuma": []}'),
  (NULL, 'GUIA', 'GARE - ICMS (SP)', 'GARE ICMS', 25, '{"todas": ["GARE"], "alguma": ["ICMS"], "nenhuma": []}'),
  (NULL, 'GUIA', 'DARE - ICMS', 'DARE ICMS', 25, '{"todas": ["DARE"], "alguma": ["ICMS"], "nenhuma": []}'),
  (NULL, 'GUIA', 'GNRE - Guia Nacional de Recolhimento', 'GNRE', 25, '{"todas": ["GNRE"], "alguma": [], "nenhuma": []}'),
  (NULL, 'GUIA', 'ISS - Guia municipal', 'ISS', 15, '{"todas": ["ISS"], "alguma": ["GUIA", "DOCUMENTO DE ARRECADACAO", "BOLETO", "DAM"], "nenhuma": ["NOTA FISCAL DE SERVICO ELETRONICA"]}'),
  (NULL, 'GUIA', 'Parcelamento - DAS/DARF de parcela', 'PARCELAMENTO', 28, '{"todas": ["PARCELAMENTO"], "alguma": ["DOCUMENTO DE ARRECADACAO", "DARF", "DAS"], "nenhuma": []}'),
  (NULL, 'FOLHA', 'Recibo de pagamento de salário (holerite)', 'HOLERITE', 20, '{"todas": ["RECIBO DE PAGAMENTO"], "alguma": ["SALARIO", "VENCIMENTOS"], "nenhuma": ["FERIAS", "PRO-LABORE", "PRO LABORE", "RESCISAO"]}'),
  (NULL, 'FOLHA', 'Folha de pagamento - resumo', 'FOLHA', 15, '{"todas": ["FOLHA DE PAGAMENTO"], "alguma": [], "nenhuma": ["RECIBO DE PAGAMENTO"]}'),
  (NULL, 'FOLHA', 'Recibo de pró-labore', 'PRO-LABORE', 25, '{"todas": ["RECIBO"], "alguma": ["PRO-LABORE", "PRO LABORE"], "nenhuma": []}'),
  (NULL, 'FOLHA', 'Aviso e recibo de férias', 'FERIAS', 25, '{"todas": ["FERIAS"], "alguma": ["AVISO DE FERIAS", "RECIBO DE FERIAS"], "nenhuma": []}'),
  (NULL, 'FOLHA', 'Termo de rescisão (TRCT)', 'RESCISAO', 30, '{"todas": ["RESCISAO"], "alguma": ["TERMO DE RESCISAO", "TRCT"], "nenhuma": []}'),
  (NULL, 'FOLHA', 'Recibo de 13º salário', '13 SALARIO', 22, '{"todas": ["RECIBO"], "alguma": ["13O SALARIO", "13º SALARIO", "DECIMO TERCEIRO"], "nenhuma": []}'),
  (NULL, 'FOLHA', 'Comprovante de rendimentos (informe)', 'INFORME RENDIMENTOS', 20, '{"todas": ["COMPROVANTE DE RENDIMENTOS"], "alguma": [], "nenhuma": []}'),
  (NULL, 'FOLHA', 'Relatório de provisões (férias e 13º)', 'PROVISOES', 18, '{"todas": ["PROVISAO"], "alguma": ["FERIAS", "13"], "nenhuma": []}'),
  (NULL, 'CONTABIL', 'Balancete', 'BALANCETE', 10, '{"todas": ["BALANCETE"], "alguma": [], "nenhuma": ["VERIFICACAO"]}'),
  (NULL, 'CONTABIL', 'Balancete de verificação', 'BALANCETE', 12, '{"todas": ["BALANCETE", "VERIFICACAO"], "alguma": [], "nenhuma": []}'),
  (NULL, 'CONTABIL', 'Balanço patrimonial', 'BALANCO', 12, '{"todas": ["BALANCO PATRIMONIAL"], "alguma": [], "nenhuma": ["BALANCETE"]}'),
  (NULL, 'CONTABIL', 'DRE - Demonstração do resultado', 'DRE', 12, '{"todas": ["DEMONSTRACAO DO RESULTADO"], "alguma": [], "nenhuma": []}'),
  (NULL, 'CONTABIL', 'Livro diário', 'DIARIO', 10, '{"todas": ["DIARIO"], "alguma": ["LIVRO DIARIO", "TERMO DE ABERTURA"], "nenhuma": []}'),
  (NULL, 'CONTABIL', 'Razão contábil', 'RAZAO', 10, '{"todas": ["RAZAO"], "alguma": ["LIVRO RAZAO", "RAZAO ANALITICO"], "nenhuma": []}'),
  (NULL, 'CONTABIL', 'Demonstração dos fluxos de caixa', 'DFC', 12, '{"todas": ["FLUXO", "CAIXA"], "alguma": ["DEMONSTRACAO DOS FLUXOS", "FLUXO DE CAIXA"], "nenhuma": []}'),
  (NULL, 'FISCAL', 'Extrato do Simples Nacional (PGDAS-D)', 'EXTRATO SIMPLES', 32, '{"todas": ["SIMPLES NACIONAL", "EXTRATO"], "alguma": [], "nenhuma": []}'),
  (NULL, 'FISCAL', 'Recibo de entrega da DCTFWeb', 'RECIBO DCTFWEB', 35, '{"todas": ["DCTFWEB", "RECIBO"], "alguma": [], "nenhuma": []}'),
  (NULL, 'FISCAL', 'Livro de apuração do ICMS', 'APURACAO ICMS', 15, '{"todas": ["APURACAO", "ICMS"], "alguma": ["REGISTRO DE APURACAO", "LIVRO"], "nenhuma": ["GARE", "DARE"]}'),
  (NULL, 'FISCAL', 'Livro de registro de entradas', 'ENTRADAS', 15, '{"todas": ["REGISTRO DE ENTRADAS"], "alguma": [], "nenhuma": []}'),
  (NULL, 'FISCAL', 'Livro de registro de saídas', 'SAIDAS', 15, '{"todas": ["REGISTRO DE SAIDAS"], "alguma": [], "nenhuma": []}'),
  (NULL, 'FISCAL', 'Recibo de declaração (Receita Federal)', 'RECIBO DECLARACAO', 12, '{"todas": ["RECIBO DE ENTREGA"], "alguma": ["RECEITA FEDERAL", "DECLARACAO"], "nenhuma": []}'),
  (NULL, 'CERTIDAO', 'Certidão negativa de débitos federais', 'CND FEDERAL', 25, '{"todas": ["CERTIDAO"], "alguma": ["TRIBUTOS FEDERAIS", "DIVIDA ATIVA DA UNIAO"], "nenhuma": []}'),
  (NULL, 'CERTIDAO', 'CRF - Certificado de regularidade do FGTS', 'CRF FGTS', 30, '{"todas": ["CERTIFICADO DE REGULARIDADE"], "alguma": ["FGTS"], "nenhuma": []}'),
  (NULL, 'CERTIDAO', 'Certidão de débitos estadual', 'CND ESTADUAL', 20, '{"todas": ["CERTIDAO"], "alguma": ["DEBITOS TRIBUTARIOS", "SECRETARIA DA FAZENDA", "ESTADUAL"], "nenhuma": ["TRIBUTOS FEDERAIS"]}'),
  (NULL, 'CERTIDAO', 'Certidão de débitos municipal', 'CND MUNICIPAL', 18, '{"todas": ["CERTIDAO"], "alguma": ["MUNICIPAL", "PREFEITURA"], "nenhuma": ["TRIBUTOS FEDERAIS"]}'),
  (NULL, 'CERTIDAO', 'Certidão negativa de débitos trabalhistas (CNDT)', 'CNDT', 30, '{"todas": ["DEBITOS TRABALHISTAS"], "alguma": [], "nenhuma": []}');

INSERT INTO migracoes (nome) VALUES ('010_econtinuo');
