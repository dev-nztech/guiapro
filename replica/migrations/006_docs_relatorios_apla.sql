-- 006: AC Docs (cobrança de documentos), relatórios e método APLA
USE prazos_entregas;

-- APLA: custo e tempo útil de cada colaborador
ALTER TABLE usuarios
  ADD COLUMN custo_mensal_centavos INT UNSIGNED NULL,
  ADD COLUMN minutos_uteis_dia SMALLINT UNSIGNED NOT NULL DEFAULT 480;

CREATE TABLE doc_matrizes (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id       BIGINT UNSIGNED NOT NULL,
  nome                VARCHAR(150) NOT NULL,
  departamento_id     BIGINT UNSIGNED NULL,
  frequencia          ENUM('mensal','unica') NOT NULL DEFAULT 'mensal',
  dia_vencimento      TINYINT UNSIGNED NOT NULL DEFAULT 10,   -- dia do mês em que o cliente deve enviar
  lembrar_dias_antes  TINYINT UNSIGNED NOT NULL DEFAULT 3,
  ativo               TINYINT(1) NOT NULL DEFAULT 1,
  created_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_docmat_nome (escritorio_id, nome),
  CONSTRAINT fk_docmat_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_docmat_dep FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE doc_matriz_itens (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  matriz_id   BIGINT UNSIGNED NOT NULL,
  ordem       SMALLINT UNSIGNED NOT NULL,
  nome        VARCHAR(150) NOT NULL,
  descricao   VARCHAR(500) NULL,
  ativo       TINYINT(1) NOT NULL DEFAULT 1,
  KEY ix_docitem (matriz_id, ordem),
  CONSTRAINT fk_docitem_mat FOREIGN KEY (matriz_id) REFERENCES doc_matrizes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE doc_matriz_empresas (
  matriz_id   BIGINT UNSIGNED NOT NULL,
  empresa_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (matriz_id, empresa_id),
  KEY ix_docmatemp_emp (empresa_id),
  CONSTRAINT fk_docmatemp_mat FOREIGN KEY (matriz_id) REFERENCES doc_matrizes(id) ON DELETE CASCADE,
  CONSTRAINT fk_docmatemp_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE doc_cobrancas (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id   BIGINT UNSIGNED NOT NULL,
  empresa_id      BIGINT UNSIGNED NOT NULL,
  matriz_id       BIGINT UNSIGNED NULL,
  item_id         BIGINT UNSIGNED NULL,
  nome            VARCHAR(150) NOT NULL,
  competencia     DATE NOT NULL,
  vencimento      DATE NOT NULL,
  status          ENUM('pendente','recebido','validado','recusado','dispensado') NOT NULL DEFAULT 'pendente',
  motivo          VARCHAR(500) NULL,                   -- motivo da recusa ou da dispensa
  recebido_em     DATETIME(3) NULL,
  analisado_em    DATETIME(3) NULL,
  analisado_por   BIGINT UNSIGNED NULL,
  lembrete_em     DATETIME(3) NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_doccob (item_id, empresa_id, competencia),
  KEY ix_doccob_lista (escritorio_id, status, vencimento),
  KEY ix_doccob_emp (empresa_id, competencia),
  CONSTRAINT fk_doccob_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_doccob_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_doccob_mat FOREIGN KEY (matriz_id) REFERENCES doc_matrizes(id) ON DELETE SET NULL,
  CONSTRAINT fk_doccob_item FOREIGN KEY (item_id) REFERENCES doc_matriz_itens(id) ON DELETE SET NULL,
  CONSTRAINT fk_doccob_usr FOREIGN KEY (analisado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE doc_cobranca_arquivos (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cobranca_id    BIGINT UNSIGNED NOT NULL,
  arquivo_path   VARCHAR(255) NOT NULL,
  nome_original  VARCHAR(255) NOT NULL,
  mime           VARCHAR(100) NOT NULL,
  tamanho_bytes  INT UNSIGNED NOT NULL,
  contato_id     BIGINT UNSIGNED NULL,
  usuario_id     BIGINT UNSIGNED NULL,
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_doccobarq (cobranca_id),
  CONSTRAINT fk_doccobarq_cob FOREIGN KEY (cobranca_id) REFERENCES doc_cobrancas(id) ON DELETE CASCADE,
  CONSTRAINT fk_doccobarq_cont FOREIGN KEY (contato_id) REFERENCES contatos(id) ON DELETE SET NULL,
  CONSTRAINT fk_doccobarq_usr FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Link de envio sem login (um por empresa; o cliente envia os documentos pendentes por ele)
CREATE TABLE doc_links (
  token_hash     CHAR(64) PRIMARY KEY,
  escritorio_id  BIGINT UNSIGNED NOT NULL,
  empresa_id     BIGINT UNSIGNED NOT NULL,
  expira_em      DATETIME(3) NOT NULL,
  criado_por     BIGINT UNSIGNED NULL,
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_doclink_emp (empresa_id),
  CONSTRAINT fk_doclink_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_doclink_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_doclink_usr FOREIGN KEY (criado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO migracoes (nome) VALUES ('006_docs_relatorios_apla');
