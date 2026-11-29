#!/usr/bin/env bash
# Aplica o schema e as migrações que ainda não foram aplicadas, na ordem.
# Rode NO SERVIDOR (fora do contêiner), na pasta do projeto:
#   MySQL em contêiner (profile banco):  ./docker/migrar.sh
#   MySQL externo:                        MYSQL="mysql -h 10.0.0.5 -u root -p" ./docker/migrar.sh
# Lê MYSQL_ROOT_PASSWORD do arquivo .env (para o MySQL em contêiner).
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] && set -a && source .env && set +a
BANCO="${DATABASE_NAME:-prazos_entregas}"
MYSQL_CMD="${MYSQL:-docker compose exec -T -e MYSQL_PWD=${MYSQL_ROOT_PASSWORD:-} db mysql -uroot}"

sql() { $MYSQL_CMD --default-character-set=utf8mb4 "$@"; }

if ! sql -N -e "SELECT 1 FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='$BANCO'" | grep -q 1; then
  echo ">> banco $BANCO não existe: aplicando replica/schema.sql"
  sql < replica/schema.sql
fi

aplicadas=$(sql -N -e "SELECT nome FROM $BANCO.migracoes" 2>/dev/null || true)
for f in replica/migrations/[0-9][0-9][0-9]_*.sql; do
  nome=$(basename "$f" .sql)
  if grep -qx "$nome" <<<"$aplicadas"; then
    echo "   já aplicada: $nome"
  else
    echo ">> aplicando $nome"
    sql < "$f"
  fi
done
echo "Migrações em dia."
