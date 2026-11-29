-- 013: controle das rotinas pela tela — pedidos "Rodar agora", pausas com prazo, avisos configuráveis
USE prazos_entregas;

ALTER TABLE rotinas_execucoes MODIFY COLUMN status ENUM('rodando','ok','erro','pulada','pausada') NOT NULL;

-- "Rodar agora": a tela só registra o pedido; o vigia (cron a cada minuto, contêiner rotinas) executa
CREATE TABLE rotinas_pedidos (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rotina VARCHAR(40) NOT NULL,
  pedido_por BIGINT UNSIGNED NOT NULL,
  pedido_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  status ENUM('pendente','iniciado','cancelado') NOT NULL DEFAULT 'pendente',
  iniciado_em DATETIME(3) NULL,
  execucao_id BIGINT UNSIGNED NULL,
  KEY ix_rot_pedidos (status, pedido_em)
);

-- pausa: sempre com motivo e prazo; retoma sozinha no fim do prazo
CREATE TABLE rotinas_pausas (
  rotina VARCHAR(40) PRIMARY KEY,
  pausada_por BIGINT UNSIGNED NOT NULL,
  pausada_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ate DATETIME(3) NOT NULL,
  motivo VARCHAR(255) NOT NULL
);

-- estado dos avisos de atraso (um aviso ao atrasar, outro ao normalizar)
CREATE TABLE rotinas_alertas (
  rotina VARCHAR(40) PRIMARY KEY,
  atrasada_desde DATETIME(3) NOT NULL
);

-- configuração geral das rotinas (linha única id=1) e sinal de vida do vigia
CREATE TABLE rotinas_config (
  id TINYINT UNSIGNED PRIMARY KEY,
  alerta_emails VARCHAR(500) NULL,
  alerta_erro TINYINT(1) NOT NULL DEFAULT 1,
  alerta_atraso TINYINT(1) NOT NULL DEFAULT 1,
  vigia_desde DATETIME(3) NULL,
  vigia_em DATETIME(3) NULL
);
INSERT INTO rotinas_config (id) VALUES (1);

INSERT INTO migracoes (nome) VALUES ('013_rotinas_controle');
