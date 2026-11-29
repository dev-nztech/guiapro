-- 009: funcionalidades restantes (usuários, departamentos, configurações, obrigações, empresas,
--      lista de entregas, painel, processos, solicitações, portal e robô de guias)
USE prazos_entregas;

-- ---------- Usuários ----------
ALTER TABLE usuarios
  ADD COLUMN acesso_dias    VARCHAR(20)  NULL AFTER minutos_uteis_dia,   -- "1,2,3,4,5" (0 = domingo); NULL = todos
  ADD COLUMN acesso_inicio  TIME         NULL AFTER acesso_dias,
  ADD COLUMN acesso_fim     TIME         NULL AFTER acesso_inicio,
  ADD COLUMN totp_segredo   VARCHAR(200) NULL AFTER acesso_fim,         -- cifrado
  ADD COLUMN totp_ativo     TINYINT(1)   NOT NULL DEFAULT 0 AFTER totp_segredo,
  ADD COLUMN smtp_host      VARCHAR(120) NULL AFTER totp_ativo,
  ADD COLUMN smtp_porta     SMALLINT UNSIGNED NULL AFTER smtp_host,
  ADD COLUMN smtp_usuario   VARCHAR(190) NULL AFTER smtp_porta,
  ADD COLUMN smtp_senha     VARCHAR(400) NULL AFTER smtp_usuario,       -- cifrada
  ADD COLUMN email_assinatura TEXT       NULL AFTER smtp_senha,
  ADD COLUMN email_cco      VARCHAR(190) NULL AFTER email_assinatura,
  ADD COLUMN painel_config  JSON         NULL AFTER email_cco;

CREATE TABLE usuario_restricoes (
  usuario_id BIGINT UNSIGNED NOT NULL,
  tipo       ENUM('departamento','grupo','tag') NOT NULL,
  valor      VARCHAR(80) NOT NULL,
  PRIMARY KEY (usuario_id, tipo, valor),
  CONSTRAINT fk_ures_usr FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE usuario_logs (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NULL,
  usuario_id    BIGINT UNSIGNED NULL,
  login         VARCHAR(190) NOT NULL,
  acao          ENUM('login','login_falhou','fora_do_horario','codigo_2fa_falhou','2fa_ativado','2fa_desativado','senha_alterada','permissoes_copiadas') NOT NULL,
  ip            VARCHAR(45) NULL,
  detalhe       VARCHAR(300) NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_ulog_usr (usuario_id, created_at),
  KEY ix_ulog_esc (escritorio_id, created_at),
  CONSTRAINT fk_ulog_usr FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- Departamentos e configurações ----------
ALTER TABLE departamentos
  ADD COLUMN pai_id BIGINT UNSIGNED NULL AFTER nome,
  ADD CONSTRAINT fk_depto_pai FOREIGN KEY (pai_id) REFERENCES departamentos(id) ON DELETE SET NULL;

ALTER TABLE configuracoes
  ADD COLUMN lembrete_venc_dias TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER whatsapp_idioma,  -- 0 = desligado
  ADD COLUMN envelope_regra    ENUM('algum','todos') NOT NULL DEFAULT 'algum' AFTER lembrete_venc_dias,
  ADD COLUMN expediente_inicio TIME NOT NULL DEFAULT '08:00:00' AFTER envelope_regra,
  ADD COLUMN expediente_fim    TIME NOT NULL DEFAULT '18:00:00' AFTER expediente_inicio,
  ADD COLUMN expediente_minutos SMALLINT UNSIGNED NOT NULL DEFAULT 480 AFTER expediente_fim,
  ADD COLUMN logo_path         VARCHAR(255) NULL AFTER expediente_minutos,
  ADD COLUMN nps_ativo         TINYINT(1) NOT NULL DEFAULT 1 AFTER logo_path;

ALTER TABLE demanda_anexos
  ADD COLUMN lembrete_enviado_em DATETIME(3) NULL AFTER lido_em;

ALTER TABLE demanda_eventos MODIFY acao ENUM(
  'gerada','entregue','baixa_rapida','dispensada','justificada','voltou_pendente','prazo_alterado',
  'anexo_incluido','anexo_enviado','envio_falhou','anexo_lido','comentario','responsavel_alterado',
  'anexo_excluido','envio_cancelado','criada_avulsa','lembrete_vencimento'
) NOT NULL;

-- ---------- Obrigações ----------
CREATE TABLE obrigacao_grupos (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  nome          VARCHAR(80) NOT NULL,
  UNIQUE KEY ux_ogrp (escritorio_id, nome),
  CONSTRAINT fk_ogrp_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

ALTER TABLE obrigacoes
  ADD COLUMN grupo_id BIGINT UNSIGNED NULL AFTER departamento_id,
  ADD CONSTRAINT fk_obr_grupo FOREIGN KEY (grupo_id) REFERENCES obrigacao_grupos(id) ON DELETE SET NULL;

ALTER TABLE empresa_obrigacoes
  ADD COLUMN data_unica DATE NULL AFTER a_partir_de;  -- tarefa agendada: vence só nesta data

-- ---------- Empresas ----------
ALTER TABLE empresas
  ADD COLUMN apelido          VARCHAR(100) NULL AFTER nome_fantasia,
  ADD COLUMN cei_cno          VARCHAR(20)  NULL AFTER nire,
  ADD COLUMN cpf_responsavel  VARCHAR(11)  NULL AFTER cei_cno,
  ADD COLUMN envio_unificado  TINYINT(1)   NOT NULL DEFAULT 0 AFTER cpf_responsavel,
  ADD COLUMN bloquear_envio   TINYINT(1)   NOT NULL DEFAULT 0 AFTER envio_unificado;

CREATE TABLE email_bloqueados (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  email         VARCHAR(190) NOT NULL,
  motivo        VARCHAR(200) NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY ux_eblq (escritorio_id, email),
  CONSTRAINT fk_eblq_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE empresa_eventos (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  empresa_id BIGINT UNSIGNED NOT NULL,
  usuario_id BIGINT UNSIGNED NULL,
  acao       ENUM('criada','alterada','obrigacoes','responsaveis','inativada','reativada','contato_incluido','contato_removido','tags') NOT NULL,
  detalhe    JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_emev (empresa_id, created_at),
  CONSTRAINT fk_emev_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_emev_usr FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- Lista de entregas e painel ----------
CREATE TABLE filtros_salvos (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  usuario_id BIGINT UNSIGNED NOT NULL,
  tela       VARCHAR(40) NOT NULL,
  nome       VARCHAR(80) NOT NULL,
  consulta   VARCHAR(2000) NOT NULL,
  no_painel  TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_fs_usr (usuario_id, tela),
  CONSTRAINT fk_fs_usr FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- Processos ----------
ALTER TABLE processo_modelo_passos
  ADD COLUMN sub_modelo_id BIGINT UNSIGNED NULL AFTER cond_opcao,
  ADD CONSTRAINT fk_pmp_sub FOREIGN KEY (sub_modelo_id) REFERENCES processo_modelos(id) ON DELETE SET NULL;

ALTER TABLE processo_modelos
  ADD COLUMN visivel_portal TINYINT(1) NOT NULL DEFAULT 1 AFTER ativo;

ALTER TABLE processos
  ADD COLUMN visivel_portal TINYINT(1) NOT NULL DEFAULT 1 AFTER observacoes,
  ADD COLUMN docs_token     CHAR(48) NULL AFTER visivel_portal,
  ADD COLUMN docs_expira_em DATETIME(3) NULL AFTER docs_token,
  ADD UNIQUE KEY ux_proc_docs (docs_token);

CREATE TABLE processo_docs (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  processo_id BIGINT UNSIGNED NOT NULL,
  nome        VARCHAR(200) NOT NULL,
  status      ENUM('pendente','recebido','dispensado') NOT NULL DEFAULT 'pendente',
  recebido_em DATETIME(3) NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_pdoc (processo_id),
  CONSTRAINT fk_pdoc_proc FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE CASCADE
) ENGINE=InnoDB;

ALTER TABLE processo_anexos
  ADD COLUMN processo_doc_id BIGINT UNSIGNED NULL AFTER passo_id,
  ADD CONSTRAINT fk_pane_doc FOREIGN KEY (processo_doc_id) REFERENCES processo_docs(id) ON DELETE SET NULL;

ALTER TABLE processo_eventos MODIFY acao ENUM(
  'criado','passo_concluido','passo_reaberto','passo_incluido','passo_autorizado','passo_responsavel',
  'comentario','status','gestor','anexo_incluido','anexo_excluido','email_enviado','email_falhou','decisao',
  'docs_pedidos','doc_recebido','email_cliente'
) NOT NULL;

-- ---------- Solicitações e portal ----------
CREATE TABLE solicitacao_silenciadas (
  solicitacao_id BIGINT UNSIGNED NOT NULL,
  usuario_id     BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (solicitacao_id, usuario_id),
  CONSTRAINT fk_ssil_sol FOREIGN KEY (solicitacao_id) REFERENCES solicitacoes(id) ON DELETE CASCADE,
  CONSTRAINT fk_ssil_usr FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE solicitacao_formularios (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id   BIGINT UNSIGNED NOT NULL,
  nome            VARCHAR(120) NOT NULL,
  descricao       VARCHAR(500) NULL,
  departamento_id BIGINT UNSIGNED NULL,
  campos          JSON NOT NULL,
  ativo           TINYINT(1) NOT NULL DEFAULT 1,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_sform (escritorio_id),
  CONSTRAINT fk_sform_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_sform_dep FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE SET NULL
) ENGINE=InnoDB;

ALTER TABLE solicitacoes
  ADD COLUMN formulario_id BIGINT UNSIGNED NULL AFTER processo_id,
  ADD COLUMN respostas     JSON NULL AFTER formulario_id,
  ADD CONSTRAINT fk_sol_form FOREIGN KEY (formulario_id) REFERENCES solicitacao_formularios(id) ON DELETE SET NULL;

CREATE TABLE nps_respostas (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  empresa_id    BIGINT UNSIGNED NOT NULL,
  contato_id    BIGINT UNSIGNED NULL,
  nota          TINYINT UNSIGNED NOT NULL,
  comentario    VARCHAR(1000) NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_nps (escritorio_id, created_at),
  KEY ix_nps_ct (contato_id, created_at),
  CONSTRAINT fk_nps_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_nps_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_nps_con FOREIGN KEY (contato_id) REFERENCES contatos(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- Robô de guias (e-Contínuo) ----------
ALTER TABLE leituras_guia
  ADD COLUMN origem ENUM('manual','robo') NOT NULL DEFAULT 'manual' AFTER status;

INSERT INTO migracoes (nome) VALUES ('009_completar');
