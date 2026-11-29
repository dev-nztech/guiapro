#!/usr/bin/env bash
# Primeira instalação do GuiaPro na VPS (rodar UMA vez, como root, no terminal da VPS).
# Gera as senhas NO PRÓPRIO SERVIDOR (ninguém vê, nada passa por chat ou GitHub), cria o banco e o usuário
# só do GuiaPro no mysql_shared (não altera nenhum outro banco/usuário) e sobe o projeto.
set -euo pipefail
cd /docker/guiapro

touch .env && chmod 600 .env
add() { grep -q "^$1=" .env && echo "  $1 já existe (mantido)" || { echo "$1=$2" >> .env; echo "  $1 gerado"; }; }
echo ">> gerando segredos em /docker/guiapro/.env"
add DATABASE_PASSWORD "$(openssl rand -hex 24)"
add AUTH_SECRET "$(openssl rand -hex 48)"
add CHAVE_CIFRA "$(openssl rand -hex 32)"
add SEED_ADMIN_SENHA "$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | cut -c1-20)"

GP=$(grep '^DATABASE_PASSWORD=' .env | cut -d= -f2-)
echo ">> criando banco prazos_entregas e usuário guiapro no mysql_shared"
docker exec -i mysql_shared sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD"' 2>/dev/null <<SQL
CREATE DATABASE IF NOT EXISTS prazos_entregas CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'guiapro'@'%' IDENTIFIED BY '${GP}';
GRANT ALL PRIVILEGES ON prazos_entregas.* TO 'guiapro'@'%';
SQL
docker exec -i mysql_shared sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "SHOW GRANTS FOR guiapro"' 2>/dev/null

echo ">> subindo o GuiaPro"
docker compose up -d
echo
echo "Pronto. Login inicial: admin  /  senha: $(grep '^SEED_ADMIN_SENHA=' .env | cut -d= -f2-)"
echo "Troque essa senha no primeiro acesso e depois apague a linha SEED_ADMIN_SENHA do /docker/guiapro/.env"
