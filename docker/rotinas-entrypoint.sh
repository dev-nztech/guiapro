#!/usr/bin/env bash
# Contêiner "rotinas": prepara o ambiente e inicia o cron em primeiro plano.
# O cron NÃO repassa as variáveis do contêiner para os comandos agendados; por isso elas são gravadas
# em /run/prazos/rotinas.env (legível só por root e pelo usuário node) e carregadas pelo rodar-rotina.sh.
set -euo pipefail

: "${TZ:=America/Sao_Paulo}"
ln -snf "/usr/share/zoneinfo/$TZ" /etc/localtime && echo "$TZ" > /etc/timezone

install -d -m 750 -o root -g node /run/prazos
install -d -m 775 -o node -g node /var/log/prazos /var/lock/prazos "${BACKUP_DIR:-/backups}"
[[ -n "${FILES_DIR:-}" ]] && install -d -o node -g node "$FILES_DIR"

# grava as variáveis (exceto as do próprio shell) em formato seguro para "source"
export -p | grep -vE '^declare -x (HOME|USER|LOGNAME|PWD|OLDPWD|SHLVL|HOSTNAME|_)=' > /run/prazos/rotinas.env
chown root:node /run/prazos/rotinas.env && chmod 640 /run/prazos/rotinas.env

# confere o essencial antes de agendar qualquer coisa
for v in DATABASE_HOST DATABASE_NAME DATABASE_USER FILES_DIR; do
  [[ -n "${!v:-}" ]] || { echo "ERRO: variável $v não definida no .env.producao" >&2; exit 1; }
done

# instala o crontab do sistema (formato /etc/cron.d: tem a coluna do usuário)
install -m 644 -o root -g root /app/docker/crontab /etc/cron.d/prazos
touch /var/log/prazos/rotinas.log && chown node:node /var/log/prazos/rotinas.log

echo "[$(date '+%Y-%m-%d %H:%M:%S %Z')] contêiner de rotinas iniciado; agenda:"
grep -vE '^\s*(#|$)' /etc/cron.d/prazos | grep -vE '^(SHELL|PATH|MAILTO)=' || true

# cron em segundo plano e o log das rotinas na saída do contêiner (docker compose logs -f rotinas)
cron
exec tail -n 0 -F /var/log/prazos/rotinas.log
