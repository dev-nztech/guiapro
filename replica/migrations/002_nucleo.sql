-- 002 — núcleo: tipos e permissões de usuário, tags, cadastro completo da empresa,
-- contatos por departamento, regimes ativos. MySQL 8.0.16+.
USE prazos_entregas;

-- Usuários
ALTER TABLE usuarios
  ADD COLUMN tipo ENUM('socio','contador','gerente','analista','assistente','auxiliar') NOT NULL DEFAULT 'analista' AFTER papel,
  ADD COLUMN permissoes JSON NULL AFTER pode_dispensar,
  ADD COLUMN ultimo_acesso DATETIME(3) NULL,
  ADD COLUMN ultimo_ip VARCHAR(45) NULL,
  MODIFY COLUMN pode_dispensar ENUM('nao','sim','sim_justificativa','massa') NOT NULL DEFAULT 'nao';
UPDATE usuarios SET tipo = 'socio', pode_dispensar = 'massa' WHERE papel = 'admin';

-- Regimes podem ser inativados
ALTER TABLE regimes_tributarios ADD COLUMN ativo BOOLEAN NOT NULL DEFAULT TRUE;

-- Empresas: cadastro completo
ALTER TABLE empresas
  ADD COLUMN endereco VARCHAR(200) NULL,
  ADD COLUMN numero VARCHAR(20) NULL,
  ADD COLUMN complemento VARCHAR(100) NULL,
  ADD COLUMN bairro VARCHAR(100) NULL,
  ADD COLUMN cep CHAR(8) NULL,
  ADD COLUMN inscricao_estadual VARCHAR(40) NULL,
  ADD COLUMN ie_isenta BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN inscricao_municipal VARCHAR(40) NULL,
  ADD COLUMN nire VARCHAR(20) NULL,
  ADD COLUMN telefones VARCHAR(100) NULL,
  ADD COLUMN website VARCHAR(190) NULL,
  ADD COLUMN data_abertura DATE NULL,
  ADD COLUMN cliente_desde DATE NULL,
  ADD COLUMN cliente_ate DATE NULL,
  ADD COLUMN observacoes TEXT NULL;

-- Tags
CREATE TABLE tags (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id  BIGINT UNSIGNED NOT NULL,
  nome           VARCHAR(60) NOT NULL,
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_tag_nome (escritorio_id, nome),
  CONSTRAINT fk_tag_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE empresa_tags (
  empresa_id  BIGINT UNSIGNED NOT NULL,
  tag_id      BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (empresa_id, tag_id),
  KEY ix_emptag_tag (tag_id),
  CONSTRAINT fk_emptag_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_emptag_tag FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Contato recebe guias só de certos departamentos (sem linhas = todos)
CREATE TABLE contato_departamentos (
  contato_id       BIGINT UNSIGNED NOT NULL,
  departamento_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (contato_id, departamento_id),
  KEY ix_contdep_dep (departamento_id),
  CONSTRAINT fk_contdep_cont FOREIGN KEY (contato_id) REFERENCES contatos(id) ON DELETE CASCADE,
  CONSTRAINT fk_contdep_dep FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Controle de migrações aplicadas
CREATE TABLE IF NOT EXISTS migracoes (
  nome        VARCHAR(100) PRIMARY KEY,
  aplicada_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;
INSERT INTO migracoes (nome) VALUES ('001_schema'), ('002_nucleo');
