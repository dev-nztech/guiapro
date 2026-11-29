-- 003: núcleo, parte 2 (prazos em massa, avulsa, justificativa, modelos de e-mail,
-- anexos da empresa, regra do responsável ao dar OK, envio padrão, envio de hora em hora)
USE prazos_entregas;

ALTER TABLE configuracoes
  ADD COLUMN responsavel_ao_ok ENUM('manter','quem_baixou') NOT NULL DEFAULT 'manter',
  ADD COLUMN envio_padrao ENUM('nao','imediato','agendado','pre_agendado') NOT NULL DEFAULT 'nao';

ALTER TABLE departamentos
  ADD COLUMN frequencia_envio ENUM('horario','hora_em_hora') NOT NULL DEFAULT 'horario';

ALTER TABLE demandas
  ADD COLUMN avulsa TINYINT(1) NOT NULL DEFAULT 0;

ALTER TABLE demanda_eventos
  MODIFY acao ENUM('gerada','entregue','baixa_rapida','dispensada','justificada','voltou_pendente',
                   'prazo_alterado','anexo_incluido','anexo_enviado','envio_falhou','anexo_lido','comentario',
                   'responsavel_alterado','anexo_excluido','envio_cancelado','criada_avulsa') NOT NULL;

-- Modelos de e-mail editáveis (uma linha por tipo; sem linha = texto padrão do sistema)
CREATE TABLE modelos_email (
  escritorio_id BIGINT UNSIGNED NOT NULL,
  tipo          ENUM('guia','guias_agrupadas') NOT NULL,
  assunto       VARCHAR(200) NOT NULL,
  corpo         TEXT NOT NULL,
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (escritorio_id, tipo),
  CONSTRAINT fk_modelo_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Arquivos da empresa (contrato social, procurações etc.), opcionalmente por departamento
CREATE TABLE empresa_arquivos (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  empresa_id       BIGINT UNSIGNED NOT NULL,
  departamento_id  BIGINT UNSIGNED NULL,
  descricao        VARCHAR(200) NULL,
  arquivo_path     VARCHAR(255) NOT NULL,
  nome_original    VARCHAR(255) NOT NULL,
  mime             VARCHAR(100) NOT NULL,
  tamanho_bytes    INT UNSIGNED NOT NULL,
  enviado_por      BIGINT UNSIGNED NULL,
  created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_emparq_emp (empresa_id),
  KEY ix_emparq_dep (departamento_id),
  CONSTRAINT fk_emparq_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_emparq_dep FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE SET NULL,
  CONSTRAINT fk_emparq_usr FOREIGN KEY (enviado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO migracoes (nome) VALUES ('003_nucleo2');
