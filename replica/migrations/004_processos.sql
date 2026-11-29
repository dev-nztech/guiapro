-- 004: Gestão de processos (modelos com passos, processos por empresa, recorrentes)
USE prazos_entregas;

CREATE TABLE processo_modelos (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id    BIGINT UNSIGNED NOT NULL,
  nome             VARCHAR(150) NOT NULL,
  departamento_id  BIGINT UNSIGNED NULL,
  descricao        TEXT NULL,
  dias_previstos   SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  ativo            TINYINT(1) NOT NULL DEFAULT 1,
  created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_procmod_nome (escritorio_id, nome),
  CONSTRAINT fk_procmod_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_procmod_dep FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE processo_modelo_passos (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  modelo_id         BIGINT UNSIGNED NOT NULL,
  ordem             SMALLINT UNSIGNED NOT NULL,
  titulo            VARCHAR(200) NOT NULL,
  descricao         TEXT NULL,
  dias_apos_inicio  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  responsavel_id    BIGINT UNSIGNED NULL,           -- NULL = o gestor do processo
  pede_autorizacao  TINYINT(1) NOT NULL DEFAULT 0,  -- o gestor precisa autorizar antes de concluir
  email_cliente     TINYINT(1) NOT NULL DEFAULT 0,  -- ao concluir, avisa os contatos da empresa
  texto_email       TEXT NULL,
  KEY ix_procmodpasso_mod (modelo_id, ordem),
  CONSTRAINT fk_procmodpasso_mod FOREIGN KEY (modelo_id) REFERENCES processo_modelos(id) ON DELETE CASCADE,
  CONSTRAINT fk_procmodpasso_usr FOREIGN KEY (responsavel_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE processos_recorrentes (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id   BIGINT UNSIGNED NOT NULL,
  empresa_id      BIGINT UNSIGNED NOT NULL,
  modelo_id       BIGINT UNSIGNED NOT NULL,
  gestor_id       BIGINT UNSIGNED NULL,
  frequencia      ENUM('mensal','bimestral','trimestral','semestral','anual') NOT NULL DEFAULT 'mensal',
  proxima_data    DATE NOT NULL,
  ativo           TINYINT(1) NOT NULL DEFAULT 1,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_procrec_prox (escritorio_id, ativo, proxima_data),
  CONSTRAINT fk_procrec_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_procrec_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_procrec_mod FOREIGN KEY (modelo_id) REFERENCES processo_modelos(id) ON DELETE CASCADE,
  CONSTRAINT fk_procrec_ges FOREIGN KEY (gestor_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE processos (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id   BIGINT UNSIGNED NOT NULL,
  empresa_id      BIGINT UNSIGNED NOT NULL,
  modelo_id       BIGINT UNSIGNED NULL,
  recorrente_id   BIGINT UNSIGNED NULL,
  nome            VARCHAR(150) NOT NULL,
  gestor_id       BIGINT UNSIGNED NULL,
  status          ENUM('em_andamento','concluido','suspenso','desistencia') NOT NULL DEFAULT 'em_andamento',
  iniciado_em     DATE NOT NULL,
  previsao        DATE NOT NULL,
  concluido_em    DATETIME(3) NULL,
  observacoes     TEXT NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_proc_lista (escritorio_id, status, previsao),
  KEY ix_proc_emp (empresa_id),
  KEY ix_proc_gestor (gestor_id),
  UNIQUE KEY uq_proc_recorrente (recorrente_id, iniciado_em),
  CONSTRAINT fk_proc_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_proc_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_proc_mod FOREIGN KEY (modelo_id) REFERENCES processo_modelos(id) ON DELETE SET NULL,
  CONSTRAINT fk_proc_rec FOREIGN KEY (recorrente_id) REFERENCES processos_recorrentes(id) ON DELETE SET NULL,
  CONSTRAINT fk_proc_ges FOREIGN KEY (gestor_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE processo_passos (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  processo_id       BIGINT UNSIGNED NOT NULL,
  ordem             SMALLINT UNSIGNED NOT NULL,
  titulo            VARCHAR(200) NOT NULL,
  descricao         TEXT NULL,
  prazo             DATE NULL,
  responsavel_id    BIGINT UNSIGNED NULL,
  pede_autorizacao  TINYINT(1) NOT NULL DEFAULT 0,
  autorizado_em     DATETIME(3) NULL,
  autorizado_por    BIGINT UNSIGNED NULL,
  email_cliente     TINYINT(1) NOT NULL DEFAULT 0,
  texto_email       TEXT NULL,
  concluido_em      DATETIME(3) NULL,
  concluido_por     BIGINT UNSIGNED NULL,
  KEY ix_procpasso_proc (processo_id, ordem),
  KEY ix_procpasso_resp (responsavel_id, concluido_em),
  CONSTRAINT fk_procpasso_proc FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE,
  CONSTRAINT fk_procpasso_resp FOREIGN KEY (responsavel_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_procpasso_aut FOREIGN KEY (autorizado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_procpasso_conc FOREIGN KEY (concluido_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE processo_anexos (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  processo_id    BIGINT UNSIGNED NOT NULL,
  passo_id       BIGINT UNSIGNED NULL,
  arquivo_path   VARCHAR(255) NOT NULL,
  nome_original  VARCHAR(255) NOT NULL,
  mime           VARCHAR(100) NOT NULL,
  tamanho_bytes  INT UNSIGNED NOT NULL,
  enviado_por    BIGINT UNSIGNED NULL,
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_procanx_proc (processo_id),
  CONSTRAINT fk_procanx_proc FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE,
  CONSTRAINT fk_procanx_passo FOREIGN KEY (passo_id) REFERENCES processo_passos(id) ON DELETE SET NULL,
  CONSTRAINT fk_procanx_usr FOREIGN KEY (enviado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE processo_eventos (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  processo_id  BIGINT UNSIGNED NOT NULL,
  passo_id     BIGINT UNSIGNED NULL,
  usuario_id   BIGINT UNSIGNED NULL,
  acao         ENUM('criado','passo_concluido','passo_reaberto','passo_incluido','passo_autorizado','passo_responsavel',
                    'comentario','status','gestor','anexo_incluido','anexo_excluido','email_enviado','email_falhou') NOT NULL,
  detalhe      JSON NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_procevt_proc (processo_id, created_at),
  CONSTRAINT fk_procevt_proc FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE,
  CONSTRAINT fk_procevt_usr FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO migracoes (nome) VALUES ('004_processos');
