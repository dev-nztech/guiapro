-- 005: Solicitações (atendimento) e portal do cliente
USE prazos_entregas;

-- Acesso do contato ao portal
ALTER TABLE contatos
  ADD COLUMN portal_ativo TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN portal_senha_hash VARCHAR(100) NULL,
  ADD COLUMN portal_ultimo_acesso DATETIME(3) NULL,
  ADD COLUMN portal_falhas TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN portal_bloqueado_ate DATETIME(3) NULL,
  ADD KEY ix_contato_email (email);

CREATE TABLE portal_sessoes (
  token_hash  CHAR(64) PRIMARY KEY,
  contato_id  BIGINT UNSIGNED NOT NULL,
  expira_em   DATETIME(3) NOT NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_portalsess_contato (contato_id),
  CONSTRAINT fk_portalsess_contato FOREIGN KEY (contato_id) REFERENCES contatos(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE respostas_padrao (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id  BIGINT UNSIGNED NOT NULL,
  titulo         VARCHAR(120) NOT NULL,
  texto          TEXT NOT NULL,
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_resp_titulo (escritorio_id, titulo),
  CONSTRAINT fk_resp_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE solicitacoes (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id        BIGINT UNSIGNED NOT NULL,
  empresa_id           BIGINT UNSIGNED NULL,            -- NULL = solicitação interna sem empresa
  departamento_id      BIGINT UNSIGNED NULL,
  responsavel_id       BIGINT UNSIGNED NULL,
  assunto              VARCHAR(200) NOT NULL,
  origem               ENUM('interna','cliente') NOT NULL DEFAULT 'interna',
  status               ENUM('aberta','em_andamento','aguardando_cliente','finalizada') NOT NULL DEFAULT 'aberta',
  prazo                DATE NULL,
  aberta_por_usuario   BIGINT UNSIGNED NULL,
  aberta_por_contato   BIGINT UNSIGNED NULL,
  processo_id          BIGINT UNSIGNED NULL,
  nao_lida_escritorio  TINYINT(1) NOT NULL DEFAULT 0,   -- cliente escreveu e o escritório ainda não abriu
  nao_lida_cliente     TINYINT(1) NOT NULL DEFAULT 0,
  finalizada_em        DATETIME(3) NULL,
  avaliacao            TINYINT UNSIGNED NULL,           -- 1 a 5, dada pelo cliente
  avaliacao_comentario VARCHAR(500) NULL,
  created_at           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_sol_lista (escritorio_id, status, updated_at),
  KEY ix_sol_emp (empresa_id),
  KEY ix_sol_resp (responsavel_id),
  CONSTRAINT fk_sol_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_sol_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_sol_dep FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE SET NULL,
  CONSTRAINT fk_sol_resp FOREIGN KEY (responsavel_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_sol_usr FOREIGN KEY (aberta_por_usuario) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_sol_cont FOREIGN KEY (aberta_por_contato) REFERENCES contatos(id) ON DELETE SET NULL,
  CONSTRAINT fk_sol_proc FOREIGN KEY (processo_id) REFERENCES processos(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE solicitacao_mensagens (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  solicitacao_id  BIGINT UNSIGNED NOT NULL,
  usuario_id      BIGINT UNSIGNED NULL,
  contato_id      BIGINT UNSIGNED NULL,
  tipo            ENUM('mensagem','nota_interna','evento') NOT NULL DEFAULT 'mensagem',
  texto           TEXT NOT NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_solmsg (solicitacao_id, created_at),
  CONSTRAINT fk_solmsg_sol FOREIGN KEY (solicitacao_id) REFERENCES solicitacoes(id) ON DELETE CASCADE,
  CONSTRAINT fk_solmsg_usr FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_solmsg_cont FOREIGN KEY (contato_id) REFERENCES contatos(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE solicitacao_anexos (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  solicitacao_id  BIGINT UNSIGNED NOT NULL,
  mensagem_id     BIGINT UNSIGNED NULL,
  interno         TINYINT(1) NOT NULL DEFAULT 0,
  arquivo_path    VARCHAR(255) NOT NULL,
  nome_original   VARCHAR(255) NOT NULL,
  mime            VARCHAR(100) NOT NULL,
  tamanho_bytes   INT UNSIGNED NOT NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_solanx (solicitacao_id),
  CONSTRAINT fk_solanx_sol FOREIGN KEY (solicitacao_id) REFERENCES solicitacoes(id) ON DELETE CASCADE,
  CONSTRAINT fk_solanx_msg FOREIGN KEY (mensagem_id) REFERENCES solicitacao_mensagens(id) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO migracoes (nome) VALUES ('005_solicitacoes_portal');
