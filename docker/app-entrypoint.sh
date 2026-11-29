#!/usr/bin/env bash
# Subida do contêiner "app": migra o banco, cria o primeiro administrador (só se pedido) e inicia o site.
# Se a migração falhar, o contêiner não sobe: a versão nova não entra no ar com o banco pela metade.
set -euo pipefail
cd /app

echo "[app] aplicando migrações pendentes…"
node node_modules/tsx/dist/cli.mjs --conditions=react-server scripts/migrar.ts

# Primeiro acesso: com SEED_ADMIN_SENHA definida, cria o escritório e o login "admin" (se ainda não existir).
# Depois do primeiro login, troque a senha na tela e apague SEED_ADMIN_SENHA das variáveis do projeto.
if [[ -n "${SEED_ADMIN_SENHA:-}" ]]; then
  node node_modules/tsx/dist/cli.mjs --conditions=react-server scripts/seed.ts \
    --senha "$SEED_ADMIN_SENHA" --escritorio "${SEED_ESCRITORIO:-Meu escritório}" || echo "[app] seed não executado (veja a mensagem acima)"
fi

echo "[app] iniciando o GuiaPro na porta 3000"
exec node node_modules/next/dist/bin/next start -p 3000 -H 0.0.0.0
