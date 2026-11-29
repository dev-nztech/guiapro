-- Réplica interna — módulo de Prazos de Entregas
-- MySQL 8.0.16+ (CHECK constraints). InnoDB, utf8mb4.
-- Timestamps em UTC (a aplicação conecta com timezone 'Z'); prazos/competências são DATE.

CREATE DATABASE IF NOT EXISTS prazos_entregas
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE prazos_entregas;

CREATE TABLE escritorios (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome        VARCHAR(150) NOT NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE usuarios (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id   BIGINT UNSIGNED NOT NULL,
  nome            VARCHAR(120) NOT NULL,
  email           VARCHAR(190) NOT NULL,
  senha_hash      VARCHAR(100) NOT NULL,
  papel           ENUM('admin','colaborador') NOT NULL DEFAULT 'colaborador',
  pode_dispensar  ENUM('nao','sim','sim_justificativa') NOT NULL DEFAULT 'nao',
  ativo           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_usuario_email (email),
  KEY ix_usuarios_escritorio (escritorio_id),
  CONSTRAINT fk_usuarios_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE departamentos (
  id                     BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id          BIGINT UNSIGNED NOT NULL,
  nome                   VARCHAR(80) NOT NULL,
  responsavel_padrao_id  BIGINT UNSIGNED NULL,
  horario_envio_agendado TIME NOT NULL DEFAULT '17:00:00',
  created_at             DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at             DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_depto_nome (escritorio_id, nome),
  KEY ix_depto_resp (responsavel_padrao_id),
  CONSTRAINT fk_depto_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_depto_resp FOREIGN KEY (responsavel_padrao_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE regimes_tributarios (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id  BIGINT UNSIGNED NOT NULL,
  nome           VARCHAR(80) NOT NULL,
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_regime_nome (escritorio_id, nome),
  CONSTRAINT fk_regime_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE obrigacoes (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id        BIGINT UNSIGNED NOT NULL,
  departamento_id      BIGINT UNSIGNED NOT NULL,
  nome                 VARCHAR(150) NOT NULL,
  mininome             VARCHAR(30) NOT NULL,
  tipo                 ENUM('obrigacao','tarefa_agendada') NOT NULL DEFAULT 'obrigacao',
  tempo_previsto_min   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  lembrar_dias_antes   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  tipo_dias_antes      ENUM('uteis','corridos') NOT NULL DEFAULT 'uteis',
  dia_nao_util         ENUM('antecipar','postergar','manter') NOT NULL DEFAULT 'antecipar',
  sabado_util          BOOLEAN NOT NULL DEFAULT FALSE,
  competencia_ref      ENUM('mes_anterior','2_meses_antes','3_meses_antes','ano_anterior','ano_atual','mes_atual','mes_seguinte')
                       NOT NULL DEFAULT 'mes_anterior',
  exigir_robo          BOOLEAN NOT NULL DEFAULT FALSE,
  passivel_multa       BOOLEAN NOT NULL DEFAULT FALSE,
  alerta_guia_nao_lida BOOLEAN NOT NULL DEFAULT TRUE,
  ativa                BOOLEAN NOT NULL DEFAULT TRUE,
  comentario_padrao    TEXT NULL,
  created_at           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_obrigacao_nome (escritorio_id, nome),
  KEY ix_obrigacao_depto (departamento_id),
  KEY ix_obrigacao_ativa (escritorio_id, ativa),
  CONSTRAINT fk_obrig_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_obrig_depto FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 12 linhas por obrigação (mes 1..12)
CREATE TABLE obrigacao_prazos (
  obrigacao_id  BIGINT UNSIGNED NOT NULL,
  mes           TINYINT UNSIGNED NOT NULL,
  tipo          ENUM('nao_tem','dia_util','ultimo_dia_util','dia_fixo') NOT NULL DEFAULT 'nao_tem',
  dia           TINYINT UNSIGNED NULL,
  PRIMARY KEY (obrigacao_id, mes),
  CONSTRAINT ck_prazo_mes CHECK (mes BETWEEN 1 AND 12),
  CONSTRAINT ck_prazo_dia CHECK (
       (tipo = 'dia_util'  AND dia IS NOT NULL AND dia BETWEEN 1 AND 20)
    OR (tipo = 'dia_fixo'  AND dia IS NOT NULL AND dia BETWEEN 1 AND 31)
    OR (tipo IN ('nao_tem','ultimo_dia_util') AND dia IS NULL)
  ),
  CONSTRAINT fk_prazo_obrig FOREIGN KEY (obrigacao_id) REFERENCES obrigacoes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE regime_obrigacoes (
  regime_id     BIGINT UNSIGNED NOT NULL,
  obrigacao_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (regime_id, obrigacao_id),
  KEY ix_regobr_obrig (obrigacao_id),
  CONSTRAINT fk_regobr_regime FOREIGN KEY (regime_id) REFERENCES regimes_tributarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_regobr_obrig  FOREIGN KEY (obrigacao_id) REFERENCES obrigacoes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE empresas (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id       BIGINT UNSIGNED NOT NULL,
  codigo_interno      INT UNSIGNED NULL,
  cnpj_cpf            VARCHAR(18) NOT NULL,          -- só dígitos/letras, aceita CNPJ alfanumérico
  razao_social        VARCHAR(200) NOT NULL,
  nome_fantasia       VARCHAR(200) NOT NULL,
  cidade              VARCHAR(100) NULL,
  uf                  CHAR(2) NULL,
  municipio_ibge      CHAR(7) NULL,                  -- para feriados municipais
  regime_id           BIGINT UNSIGNED NULL,
  grupo               VARCHAR(80) NOT NULL DEFAULT 'Geral',
  honorario_centavos  INT UNSIGNED NULL,
  ativa               BOOLEAN NOT NULL DEFAULT TRUE,
  motivo_inativacao   VARCHAR(255) NULL,
  created_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_empresa_doc (escritorio_id, cnpj_cpf),
  UNIQUE KEY uq_empresa_codigo (escritorio_id, codigo_interno),
  KEY ix_empresa_nome (escritorio_id, razao_social),
  KEY ix_empresa_regime (regime_id),
  KEY ix_empresa_ativa (escritorio_id, ativa),
  CONSTRAINT fk_emp_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_emp_regime FOREIGN KEY (regime_id) REFERENCES regimes_tributarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE empresa_obrigacoes (
  empresa_id          BIGINT UNSIGNED NOT NULL,
  obrigacao_id        BIGINT UNSIGNED NOT NULL,
  avulsa              BOOLEAN NOT NULL DEFAULT FALSE,
  tempo_previsto_min  SMALLINT UNSIGNED NULL,         -- override da obrigação
  a_partir_de         DATE NULL,
  created_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (empresa_id, obrigacao_id),
  KEY ix_empobr_obrig (obrigacao_id),
  CONSTRAINT fk_empobr_emp   FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_empobr_obrig FOREIGN KEY (obrigacao_id) REFERENCES obrigacoes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE empresa_responsaveis (
  empresa_id       BIGINT UNSIGNED NOT NULL,
  departamento_id  BIGINT UNSIGNED NOT NULL,
  usuario_id       BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (empresa_id, departamento_id),
  KEY ix_empresp_usuario (usuario_id),
  KEY ix_empresp_depto (departamento_id),
  CONSTRAINT fk_empresp_emp   FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_empresp_depto FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE CASCADE,
  CONSTRAINT fk_empresp_user  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE contatos (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  empresa_id    BIGINT UNSIGNED NOT NULL,
  nome          VARCHAR(120) NOT NULL,
  cargo         VARCHAR(80) NULL,
  telefone      VARCHAR(20) NULL,
  email         VARCHAR(190) NULL,
  recebe_guias  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_contato_emp (empresa_id),
  CONSTRAINT fk_contato_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- '' em vez de NULL para que o UNIQUE funcione
CREATE TABLE feriados (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  data            DATE NOT NULL,
  abrangencia     ENUM('nacional','estadual','municipal') NOT NULL,
  uf              CHAR(2) NOT NULL DEFAULT '',
  municipio_ibge  CHAR(7) NOT NULL DEFAULT '',
  descricao       VARCHAR(120) NOT NULL,
  UNIQUE KEY uq_feriado (data, abrangencia, uf, municipio_ibge),
  KEY ix_feriado_data (data),
  CONSTRAINT ck_feriado_escopo CHECK (
       (abrangencia = 'nacional'  AND uf = '' AND municipio_ibge = '')
    OR (abrangencia = 'estadual'  AND uf <> '' AND municipio_ibge = '')
    OR (abrangencia = 'municipal' AND municipio_ibge <> '')
  )
) ENGINE=InnoDB;

CREATE TABLE demandas (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id       BIGINT UNSIGNED NOT NULL,
  empresa_id          BIGINT UNSIGNED NOT NULL,
  obrigacao_id        BIGINT UNSIGNED NOT NULL,
  competencia         DATE NOT NULL,                  -- sempre dia 1 do mês de competência
  prazo_legal         DATE NOT NULL,
  prazo_tecnico       DATE NOT NULL,
  status              ENUM('pendente','entregue','dispensada','justificada') NOT NULL DEFAULT 'pendente',
  responsavel_id      BIGINT UNSIGNED NULL,
  protocolo           VARCHAR(120) NULL,
  entregue_em         DATETIME(3) NULL,
  entregue_por        BIGINT UNSIGNED NULL,
  dispensada_em       DATETIME(3) NULL,
  dispensada_por      BIGINT UNSIGNED NULL,
  justificativa       TEXT NULL,
  comentario_interno  TEXT NULL,
  prazo_alterado      BOOLEAN NOT NULL DEFAULT FALSE,  -- não sobrescrever em regeneração
  created_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_demanda (empresa_id, obrigacao_id, competencia),
  KEY ix_dem_lista      (escritorio_id, status, prazo_legal),
  KEY ix_dem_tecnico    (escritorio_id, status, prazo_tecnico),
  KEY ix_dem_resp       (responsavel_id, status, prazo_tecnico),
  KEY ix_dem_comp       (escritorio_id, competencia),
  KEY ix_dem_obrig      (obrigacao_id),
  KEY ix_dem_entregue   (escritorio_id, entregue_em),
  KEY ix_dem_entr_por   (entregue_por),
  KEY ix_dem_disp_por   (dispensada_por),
  CONSTRAINT ck_dem_competencia CHECK (DAY(competencia) = 1),
  CONSTRAINT ck_dem_prazos CHECK (prazo_tecnico <= prazo_legal),
  CONSTRAINT fk_dem_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_dem_empresa    FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE,
  CONSTRAINT fk_dem_obrigacao  FOREIGN KEY (obrigacao_id) REFERENCES obrigacoes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_dem_resp       FOREIGN KEY (responsavel_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_dem_entr_por   FOREIGN KEY (entregue_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_dem_disp_por   FOREIGN KEY (dispensada_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE demanda_anexos (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demanda_id          BIGINT UNSIGNED NOT NULL,
  arquivo_path        VARCHAR(255) NOT NULL,          -- nome aleatório dentro de FILES_DIR
  nome_original       VARCHAR(255) NOT NULL,
  mime                VARCHAR(100) NOT NULL,
  tamanho_bytes       INT UNSIGNED NOT NULL,
  vencimento          DATE NULL,
  envio               ENUM('nao','imediato','agendado','pre_agendado') NOT NULL DEFAULT 'nao',
  envio_status        ENUM('nao_enviar','na_fila','enviado','falhou') NOT NULL DEFAULT 'nao_enviar',
  envio_tentativas    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  envio_erro          VARCHAR(500) NULL,
  comentario_cliente  TEXT NULL,
  enviado_em          DATETIME(3) NULL,
  token_leitura       CHAR(32) NULL,
  lido_em             DATETIME(3) NULL,
  enviado_por         BIGINT UNSIGNED NULL,
  created_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_anexo_token (token_leitura),
  KEY ix_anexo_demanda (demanda_id),
  KEY ix_anexo_fila (envio_status, envio),
  KEY ix_anexo_user (enviado_por),
  CONSTRAINT ck_anexo_tamanho CHECK (tamanho_bytes <= 31457280),   -- 30 MB
  CONSTRAINT fk_anexo_demanda FOREIGN KEY (demanda_id) REFERENCES demandas(id) ON DELETE CASCADE,
  CONSTRAINT fk_anexo_user FOREIGN KEY (enviado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE demanda_eventos (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demanda_id  BIGINT UNSIGNED NOT NULL,
  usuario_id  BIGINT UNSIGNED NULL,                  -- NULL = sistema/worker
  acao        ENUM('gerada','entregue','baixa_rapida','dispensada','justificada','voltou_pendente',
                   'prazo_alterado','anexo_incluido','anexo_enviado','envio_falhou','anexo_lido','comentario')
              NOT NULL,
  detalhe     JSON NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_evt_demanda (demanda_id, created_at),
  KEY ix_evt_usuario (usuario_id),
  CONSTRAINT fk_evt_demanda FOREIGN KEY (demanda_id) REFERENCES demandas(id) ON DELETE CASCADE,
  CONSTRAINT fk_evt_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE configuracoes (
  escritorio_id        BIGINT UNSIGNED PRIMARY KEY,
  protocolo_vazio      ENUM('considerar_entregue','exigir_protocolo') NOT NULL DEFAULT 'considerar_entregue',
  remetente_nome       VARCHAR(120) NULL,
  remetente_email      VARCHAR(190) NULL,
  janela_geracao_meses TINYINT UNSIGNED NOT NULL DEFAULT 2,
  updated_at           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_config_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
) ENGINE=InnoDB;
