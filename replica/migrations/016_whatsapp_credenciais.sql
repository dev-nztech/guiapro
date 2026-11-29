-- 016: credenciais do WhatsApp na tela (Configurações > Integrações), não mais no .env
-- O token fica cifrado (AES-256-GCM, CHAVE_CIFRA) e nunca volta para o navegador.
USE prazos_entregas;

CREATE TABLE whatsapp_conta (
  escritorio_id BIGINT UNSIGNED PRIMARY KEY,
  token_cifrado TEXT NOT NULL,
  token_final CHAR(4) NOT NULL,              -- só os 4 últimos caracteres, para identificar na tela
  phone_number_id VARCHAR(40) NOT NULL,
  business_account_id VARCHAR(40) NULL,
  api_versao VARCHAR(10) NOT NULL DEFAULT 'v21.0',
  atualizado_por BIGINT UNSIGNED NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  testado_em DATETIME(3) NULL,               -- último "Testar conexão" com sucesso
  numero_exibicao VARCHAR(40) NULL,          -- telefone devolvido pela Meta no teste
  CONSTRAINT fk_wa_conta_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
);

INSERT INTO migracoes (nome) VALUES ('016_whatsapp_credenciais');
