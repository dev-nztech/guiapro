-- 007: gestores de departamento (veem e gerenciam tudo do departamento)
USE prazos_entregas;

CREATE TABLE departamento_gestores (
  departamento_id  BIGINT UNSIGNED NOT NULL,
  usuario_id       BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (departamento_id, usuario_id),
  KEY ix_deptoges_usr (usuario_id),
  CONSTRAINT fk_deptoges_dep FOREIGN KEY (departamento_id) REFERENCES departamentos(id) ON DELETE CASCADE,
  CONSTRAINT fk_deptoges_usr FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT INTO migracoes (nome) VALUES ('007_gestores');
