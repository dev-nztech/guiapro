-- 008: comunicados e calendário do portal, caminhos alternativos em processos,
--      certificados digitais, WhatsApp, API com token e leitor de guias em PDF
USE prazos_entregas;

-- ---------- Comunicados e calendário do portal ----------
CREATE TABLE comunicados (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  titulo        VARCHAR(200) NOT NULL,
  texto         TEXT NOT NULL,
  destino       ENUM('todas','selecionadas') NOT NULL DEFAULT 'todas',
  fixado        TINYINT(1) NOT NULL DEFAULT 0,
  publicar_em   DATE NOT NULL,
  expira_em     DATE NULL,
  criado_por    BIGINT UNSIGNED NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_com_esc (escritorio_id, publicar_em),
  CONSTRAINT fk_com_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_com_usr FOREIGN KEY (criado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE comunicado_empresas (
  comunicado_id BIGINT UNSIGNED NOT NULL,
  empresa_id    BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (comunicado_id, empresa_id),
  KEY ix_come_emp (empresa_id),
  CONSTRAINT fk_come_com FOREIGN KEY (comunicado_id) REFERENCES comunicados(id) ON DELETE CASCADE,
  CONSTRAINT fk_come_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE comunicado_leituras (
  comunicado_id BIGINT UNSIGNED NOT NULL,
  contato_id    BIGINT UNSIGNED NOT NULL,
  lido_em       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (comunicado_id, contato_id),
  CONSTRAINT fk_coml_com FOREIGN KEY (comunicado_id) REFERENCES comunicados(id) ON DELETE CASCADE,
  CONSTRAINT fk_coml_con FOREIGN KEY (contato_id) REFERENCES contatos(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE calendario_eventos (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  empresa_id    BIGINT UNSIGNED NULL,           -- NULL = todas as empresas
  data          DATE NOT NULL,
  titulo        VARCHAR(200) NOT NULL,
  descricao     TEXT NULL,
  criado_por    BIGINT UNSIGNED NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_cal_esc (escritorio_id, data),
  KEY ix_cal_emp (empresa_id),
  CONSTRAINT fk_cal_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_cal_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_cal_usr FOREIGN KEY (criado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- Caminhos alternativos em processos ----------
ALTER TABLE processo_modelo_passos
  ADD COLUMN opcoes     TEXT NULL AFTER texto_email,          -- uma opção por linha = passo de decisão
  ADD COLUMN cond_ordem SMALLINT UNSIGNED NULL AFTER opcoes,  -- só vale se a decisão nº cond_ordem...
  ADD COLUMN cond_opcao VARCHAR(100) NULL AFTER cond_ordem;   -- ...tiver esta resposta

ALTER TABLE processo_passos
  ADD COLUMN opcoes     TEXT NULL AFTER texto_email,
  ADD COLUMN cond_ordem SMALLINT UNSIGNED NULL AFTER opcoes,
  ADD COLUMN cond_opcao VARCHAR(100) NULL AFTER cond_ordem,
  ADD COLUMN escolha    VARCHAR(100) NULL AFTER cond_opcao,
  ADD COLUMN pulado     TINYINT(1) NOT NULL DEFAULT 0 AFTER escolha;

ALTER TABLE processo_eventos MODIFY acao ENUM(
  'criado','passo_concluido','passo_reaberto','passo_incluido','passo_autorizado','passo_responsavel',
  'comentario','status','gestor','anexo_incluido','anexo_excluido','email_enviado','email_falhou','decisao'
) NOT NULL;

-- ---------- Certificados digitais ----------
CREATE TABLE certificados (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id   BIGINT UNSIGNED NOT NULL,
  empresa_id      BIGINT UNSIGNED NULL,          -- NULL = certificado do próprio escritório / pessoa física
  titular         VARCHAR(200) NOT NULL,
  documento       VARCHAR(20) NULL,              -- CNPJ ou CPF, só dígitos
  tipo            ENUM('e-CNPJ A1','e-CNPJ A3','e-CPF A1','e-CPF A3','NF-e','Outro') NOT NULL DEFAULT 'e-CNPJ A1',
  emissora        VARCHAR(120) NULL,
  numero_serie    VARCHAR(80) NULL,
  valido_de       DATE NULL,
  valido_ate      DATE NOT NULL,
  responsavel_id  BIGINT UNSIGNED NULL,
  avisar_cliente  TINYINT(1) NOT NULL DEFAULT 1,
  ultimo_aviso_em DATE NULL,
  ultimo_aviso_dias SMALLINT NULL,
  renovado        TINYINT(1) NOT NULL DEFAULT 0, -- arquivado após a renovação
  observacoes     TEXT NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_cert_esc (escritorio_id, valido_ate),
  KEY ix_cert_emp (empresa_id),
  CONSTRAINT fk_cert_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_cert_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE SET NULL,
  CONSTRAINT fk_cert_usr FOREIGN KEY (responsavel_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

ALTER TABLE configuracoes
  ADD COLUMN cert_aviso_dias VARCHAR(40) NOT NULL DEFAULT '30,15,5' AFTER envio_padrao,
  ADD COLUMN whatsapp_ativo TINYINT(1) NOT NULL DEFAULT 0 AFTER cert_aviso_dias,
  ADD COLUMN whatsapp_template VARCHAR(100) NULL AFTER whatsapp_ativo,
  ADD COLUMN whatsapp_idioma VARCHAR(10) NOT NULL DEFAULT 'pt_BR' AFTER whatsapp_template;

-- ---------- WhatsApp ----------
ALTER TABLE contatos
  ADD COLUMN whatsapp VARCHAR(20) NULL AFTER telefone,
  ADD COLUMN recebe_whatsapp TINYINT(1) NOT NULL DEFAULT 0 AFTER recebe_guias;

CREATE TABLE whatsapp_envios (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  demanda_id    BIGINT UNSIGNED NULL,
  contato_id    BIGINT UNSIGNED NULL,
  telefone      VARCHAR(20) NOT NULL,
  status        ENUM('enviado','falhou') NOT NULL,
  mensagem_id   VARCHAR(120) NULL,
  erro          VARCHAR(500) NULL,
  enviado_por   BIGINT UNSIGNED NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_wa_esc (escritorio_id, created_at),
  KEY ix_wa_dem (demanda_id),
  CONSTRAINT fk_wa_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_wa_dem FOREIGN KEY (demanda_id) REFERENCES demandas(id) ON DELETE SET NULL,
  CONSTRAINT fk_wa_con FOREIGN KEY (contato_id) REFERENCES contatos(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- API com token ----------
CREATE TABLE api_tokens (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  nome          VARCHAR(100) NOT NULL,
  prefixo       CHAR(8) NOT NULL,
  token_hash    CHAR(64) NOT NULL,
  escopo        ENUM('leitura','escrita') NOT NULL DEFAULT 'leitura',
  criado_por    BIGINT UNSIGNED NULL,
  ultimo_uso    DATETIME(3) NULL,
  usos          INT UNSIGNED NOT NULL DEFAULT 0,
  revogado_em   DATETIME(3) NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY ux_api_hash (token_hash),
  KEY ix_api_esc (escritorio_id),
  CONSTRAINT fk_api_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_api_usr FOREIGN KEY (criado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- Leitor de guias em PDF ----------
CREATE TABLE leituras_guia (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id   BIGINT UNSIGNED NOT NULL,
  arquivo_path    VARCHAR(255) NOT NULL,
  nome_original   VARCHAR(255) NOT NULL,
  tamanho_bytes   INT UNSIGNED NOT NULL,
  tipo_guia       VARCHAR(40) NULL,
  cnpj            VARCHAR(14) NULL,
  valor_centavos  BIGINT NULL,
  vencimento      DATE NULL,
  competencia     DATE NULL,
  codigo_barras   VARCHAR(60) NULL,
  empresa_id      BIGINT UNSIGNED NULL,
  demanda_id      BIGINT UNSIGNED NULL,
  status          ENUM('pendente','baixada','descartada') NOT NULL DEFAULT 'pendente',
  observacao      VARCHAR(300) NULL,
  enviado_por     BIGINT UNSIGNED NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_leit_esc (escritorio_id, status),
  CONSTRAINT fk_leit_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_leit_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE SET NULL,
  CONSTRAINT fk_leit_dem FOREIGN KEY (demanda_id) REFERENCES demandas(id) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO migracoes (nome) VALUES ('008_portal_certificados_api');
