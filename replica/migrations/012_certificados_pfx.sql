-- 012: arquivo do certificado (.pfx/.cer) guardado cifrado, senha opcional cifrada, registro de acessos
--      e relatório diário de certificados aos administradores
USE prazos_entregas;

ALTER TABLE certificados
  ADD COLUMN arquivo_cifrado MEDIUMTEXT NULL COMMENT 'arquivo em base64, cifrado com AES-256-GCM (CHAVE_CIFRA)',
  ADD COLUMN arquivo_nome VARCHAR(200) NULL,
  ADD COLUMN arquivo_tipo ENUM('pfx','cer') NULL,
  ADD COLUMN senha_cifrada TEXT NULL COMMENT 'senha do .pfx cifrada (só se o usuário pediu para guardar)';

CREATE TABLE certificado_acessos (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  certificado_id BIGINT UNSIGNED NOT NULL,
  usuario_id BIGINT UNSIGNED NOT NULL,
  acao ENUM('enviou_arquivo','baixou_arquivo','viu_senha','removeu_arquivo') NOT NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_cert_acessos (certificado_id, created_at),
  CONSTRAINT fk_cert_acessos FOREIGN KEY (certificado_id) REFERENCES certificados(id) ON DELETE CASCADE
);

ALTER TABLE configuracoes
  ADD COLUMN cert_relatorio_admin TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'relatório diário de certificados aos administradores',
  ADD COLUMN cert_relatorio_dias SMALLINT NOT NULL DEFAULT 5,
  ADD COLUMN cert_relatorio_enviado_em DATE NULL;

INSERT INTO migracoes (nome) VALUES ('012_certificados_pfx');
