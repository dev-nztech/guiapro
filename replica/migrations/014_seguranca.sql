-- 014: auditoria de segurança
-- Índices para o bloqueio de força bruta no login (src/lib/limite-login.ts):
-- a cada tentativa de login o sistema conta as falhas recentes por login e por IP.
USE prazos_entregas;

ALTER TABLE usuario_logs
  ADD KEY ix_ulog_login (login, created_at),
  ADD KEY ix_ulog_ip (ip, created_at);

INSERT INTO migracoes (nome) VALUES ('014_seguranca');
