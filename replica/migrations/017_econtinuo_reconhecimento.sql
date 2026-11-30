-- 017: e-Contínuo: reconhecimento por palavra inteira, aprendizado com PDF e identificação segura do cliente
USE prazos_entregas;

-- Como achar o cliente, por template (configuração do escritório)
ALTER TABLE robo_template_config
  ADD COLUMN cliente_modo ENUM('automatico','rotulo','codigo') NOT NULL DEFAULT 'automatico' AFTER mensagem_antecipado,
  ADD COLUMN cliente_rotulo VARCHAR(120) NULL AFTER cliente_modo,
  ADD COLUMN ignorar_docs VARCHAR(600) NULL COMMENT 'CNPJs/CPFs que nunca são o cliente (emissor, o escritório), separados por vírgula' AFTER cliente_rotulo,
  ADD COLUMN conferir_sempre TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = nunca dá baixa/envia sozinho' AFTER ignorar_docs;

-- Códigos que ligam um documento a um cliente (instalação de energia, RGI de água, inscrição municipal...)
CREATE TABLE empresa_codigos_documento (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  empresa_id BIGINT UNSIGNED NOT NULL,
  codigo VARCHAR(40) NOT NULL COMMENT 'só letras e números, sem zeros à esquerda',
  descricao VARCHAR(120) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ecd_codigo (escritorio_id, codigo),
  KEY ix_ecd_emp (empresa_id),
  CONSTRAINT fk_ecd_emp FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
);

-- Novo resultado: o robô achou o documento, mas a identificação do cliente precisa de uma pessoa
ALTER TABLE robo_documentos
  MODIFY status ENUM('processado','ignorado','sem_template','sem_empresa','sem_obrigacao','sem_demanda','conferir','erro') NOT NULL;

-- Com a comparação por palavra inteira, ajusta termos dos templates do sistema
UPDATE robo_templates SET regras = JSON_SET(regras, '$.todas', JSON_ARRAY('ISS|ISSQN|IMPOSTO SOBRE SERVICOS'))
  WHERE escritorio_id IS NULL AND mininome = 'ISS';
UPDATE robo_templates SET regras = JSON_SET(regras, '$.todas', JSON_ARRAY('PROVISAO|PROVISOES'))
  WHERE escritorio_id IS NULL AND mininome = 'PROVISOES';
UPDATE robo_templates SET regras = JSON_SET(regras, '$.alguma', JSON_ARRAY('13 SALARIO', '13O SALARIO', 'DECIMO TERCEIRO'))
  WHERE escritorio_id IS NULL AND mininome = '13 SALARIO';
