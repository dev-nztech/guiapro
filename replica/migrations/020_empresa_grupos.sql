-- 020: cadastro de grupos de empresas (antes o grupo era texto livre na empresa).
-- A empresa continua guardando o nome do grupo em empresas.grupo (usado em restrições de usuário, filtros, API);
-- esta tabela define os grupos válidos. Renomear um grupo atualiza empresas.grupo e usuario_restricoes.
USE prazos_entregas;

CREATE TABLE IF NOT EXISTS empresa_grupos (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  escritorio_id BIGINT UNSIGNED NOT NULL,
  nome          VARCHAR(80) NOT NULL,
  UNIQUE KEY ux_egrp (escritorio_id, nome),
  CONSTRAINT fk_egrp_esc FOREIGN KEY (escritorio_id) REFERENCES escritorios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- grupos que já existem nas empresas + "Geral" (padrão) em todo escritório
INSERT IGNORE INTO empresa_grupos (escritorio_id, nome)
  SELECT DISTINCT escritorio_id, TRIM(grupo) FROM empresas WHERE TRIM(grupo) <> '';
INSERT IGNORE INTO empresa_grupos (escritorio_id, nome)
  SELECT id, 'Geral' FROM escritorios;
