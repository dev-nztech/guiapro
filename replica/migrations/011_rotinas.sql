-- 011: registro das rotinas agendadas (cron) e controle do planejamento semanal
USE prazos_entregas;

CREATE TABLE rotinas_execucoes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rotina VARCHAR(40) NOT NULL,
  status ENUM('rodando','ok','erro','pulada') NOT NULL,
  inicio DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  fim DATETIME(3) NULL,
  resumo VARCHAR(1000) NULL,
  erro TEXT NULL,
  host VARCHAR(80) NULL,
  KEY ix_rotinas_exec (rotina, inicio)
);

-- planejamento semanal: segunda-feira da última semana enviada (evita e-mail em dobro)
ALTER TABLE usuarios ADD COLUMN planejamento_enviado_em DATE NULL;

INSERT INTO migracoes (nome) VALUES ('011_rotinas');
