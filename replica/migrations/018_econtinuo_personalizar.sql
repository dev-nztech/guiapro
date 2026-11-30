-- 018: e-Contínuo: o escritório pode redefinir o reconhecimento dos templates do sistema
-- (o padrão continua guardado em robo_templates; "Restaurar padrão" apaga a personalização)
USE prazos_entregas;

ALTER TABLE robo_template_config
  ADD COLUMN regras_proprias JSON NULL COMMENT 'regras do escritório no lugar das do template do sistema' AFTER conferir_sempre,
  ADD COLUMN prioridade_propria INT NULL AFTER regras_proprias,
  ADD COLUMN inativo TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = o escritório desligou este template do sistema' AFTER prioridade_propria;
