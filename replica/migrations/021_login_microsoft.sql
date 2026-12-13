-- 021: integração com Microsoft 365 (login com a conta Microsoft / Entra ID) para usuários do escritório.
-- Nunca para contatos de clientes (o portal tem login próprio).
-- usuarios.azure_oid: identificador fixo da conta Microsoft, gravado no primeiro login (depois o vínculo é por ele).
-- microsoft365: credenciais do aplicativo registrado no Azure, por escritório (segredo cifrado com a chave do sistema).
USE prazos_entregas;

ALTER TABLE usuarios
  ADD COLUMN azure_oid VARCHAR(64) NULL AFTER senha_hash,
  ADD UNIQUE KEY ux_usuarios_azure_oid (azure_oid);

CREATE TABLE IF NOT EXISTS microsoft365 (
  escritorio_id   BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  tenant_id       VARCHAR(64)  NOT NULL,
  client_id       VARCHAR(64)  NOT NULL,
  segredo_cifrado VARCHAR(600) NOT NULL,
  segredo_final   VARCHAR(4)   NOT NULL,
  segredo_vence   DATE NULL,
  modo            ENUM('desligado','cadastrados','automatico') NOT NULL DEFAULT 'desligado',
  testado_em      DATETIME(3) NULL,
  atualizado_por  BIGINT UNSIGNED NULL,
  updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY ux_m365_tenant (tenant_id),
  CONSTRAINT fk_m365_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE,
  CONSTRAINT fk_m365_usr FOREIGN KEY (atualizado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;
