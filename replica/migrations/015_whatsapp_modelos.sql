-- 015: WhatsApp com um modelo (template aprovado na Meta) por tipo de envio de guia
-- As credenciais ficam na tela (tabela whatsapp_conta, migração 016).
USE prazos_entregas;

CREATE TABLE whatsapp_modelos (
  escritorio_id BIGINT UNSIGNED NOT NULL,
  tipo VARCHAR(40) NOT NULL,                 -- guia | guia_agendada | lembrete_vencimento
  template VARCHAR(100) NOT NULL,            -- nome do modelo na Meta (minúsculas, números, _)
  idioma VARCHAR(10) NOT NULL DEFAULT 'pt_BR',
  formato ENUM('posicional','nomeado') NOT NULL DEFAULT 'posicional',  -- {{1}} ou {{empresa}}
  variaveis VARCHAR(255) NULL,               -- nomeado: as variáveis que o modelo usa (a Meta recusa variável a mais)
  ativo TINYINT(1) NOT NULL DEFAULT 0,       -- envia automático junto com o e-mail
  verificado_em DATETIME(3) NULL,            -- última conferência com a Meta (status APPROVED)
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (escritorio_id, tipo),
  CONSTRAINT fk_wa_mod_escritorio FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
);

-- leva o modelo único que existia antes para os dois tipos de envio de guia
INSERT INTO whatsapp_modelos (escritorio_id, tipo, template, idioma, ativo)
SELECT escritorio_id, 'guia', whatsapp_template, whatsapp_idioma, 0 FROM configuracoes WHERE whatsapp_template IS NOT NULL AND whatsapp_template <> '';
INSERT INTO whatsapp_modelos (escritorio_id, tipo, template, idioma, ativo)
SELECT escritorio_id, 'guia_agendada', whatsapp_template, whatsapp_idioma, whatsapp_ativo FROM configuracoes WHERE whatsapp_template IS NOT NULL AND whatsapp_template <> '';

-- histórico: qual tipo de envio gerou a mensagem
ALTER TABLE whatsapp_envios ADD COLUMN tipo VARCHAR(40) NULL AFTER demanda_id;

INSERT INTO migracoes (nome) VALUES ('015_whatsapp_modelos');
