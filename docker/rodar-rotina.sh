#!/usr/bin/env bash
# Executa UMA rotina do sistema com trava (flock) e tempo limite (timeout).
# Chamado pelo cron (docker/crontab), como o usuário "node":
#   /app/docker/rodar-rotina.sh <rotina> [tempo_limite_em_segundos]
# Exemplo manual (dentro do contêiner rotinas):
#   su node -s /bin/bash -c "/app/docker/rodar-rotina.sh gerar-demandas"
#
# Camadas de proteção contra execução dupla:
#   1) flock -n  : se a execução anterior desta rotina ainda roda NESTE contêiner, esta sai (código 0) e registra "PULADA".
#   2) GET_LOCK  : dentro do sistema (src/lib/rotinas.ts), trava no MySQL — protege até entre contêineres/servidores.
#   3) timeout   : se travar (SMTP pendurado, banco fora), é encerrada no tempo limite (código 124) e libera a trava.
set -uo pipefail

ROTINA="${1:?informe a rotina, ex.: gerar-demandas}"
LIMITE="${2:-3600}"
APP_DIR="${APP_DIR:-/app}"
LOG_DIR="${LOG_DIR:-/var/log/prazos}"
LOCK_DIR="${LOCK_DIR:-/var/lock/prazos}"
ENV_FILE="${ROTINAS_ENV:-/run/prazos/rotinas.env}"
LOG="$LOG_DIR/rotinas.log"
LOG_MAX_BYTES=$((20 * 1024 * 1024))   # 20 MB por arquivo, guarda 5 anteriores

if [[ ! "$ROTINA" =~ ^[a-z][a-z0-9-]+$ ]] || [[ ! -f "$APP_DIR/scripts/$ROTINA.ts" ]]; then
  echo "rotina inválida: $ROTINA" >&2
  exit 2
fi

mkdir -p "$LOG_DIR" "$LOCK_DIR"
agora() { TZ=America/Sao_Paulo date '+%Y-%m-%d %H:%M:%S'; }
registrar() { echo "[$(agora)] $ROTINA: $*" >> "$LOG"; }

# rotação simples do log (com trava própria, para duas rotinas não rotacionarem juntas)
(
  flock -n 8 || exit 0
  if [[ -f "$LOG" ]] && (( $(stat -c %s "$LOG") > LOG_MAX_BYTES )); then
    for i in 4 3 2 1; do [[ -f "$LOG.$i" ]] && mv -f "$LOG.$i" "$LOG.$((i + 1))"; done
    mv -f "$LOG" "$LOG.1"
  fi
) 8>"$LOCK_DIR/.log.lock"

# variáveis do contêiner (o cron não as repassa): gravadas pelo rotinas-entrypoint.sh
if [[ -r "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
else
  registrar "ERRO: arquivo de ambiente $ENV_FILE não encontrado (o contêiner foi iniciado pelo rotinas-entrypoint.sh?)"
  exit 3
fi
export TZ=America/Sao_Paulo

# trava por rotina: o descritor 9 fica aberto enquanto o script roda; o kernel solta se o processo morrer
exec 9>"$LOCK_DIR/$ROTINA.lock"
if ! flock -n 9; then
  registrar "PULADA pelo flock: a execução anterior ainda está rodando"
  exit 0
fi

cd "$APP_DIR" || exit 4
inicio=$(date +%s)
timeout --signal=TERM --kill-after=60 "$LIMITE" \
  node node_modules/tsx/dist/cli.mjs --conditions=react-server "scripts/$ROTINA.ts" >> "$LOG" 2>&1
rc=$?
dur=$(( $(date +%s) - inicio ))

case $rc in
  0)   ;;  # o próprio script já escreveu a linha OK/PULADA no log
  124|137) registrar "ERRO: passou do tempo limite de ${LIMITE}s e foi encerrada (código $rc). Veja Sistema › Rotinas agendadas." ;;
  *)   registrar "ERRO: terminou com código $rc em ${dur}s (detalhes nas linhas acima)" ;;
esac
exit $rc
