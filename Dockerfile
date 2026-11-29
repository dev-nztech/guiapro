# GuiaPro — imagem única para o site (app) e para as rotinas agendadas (rotinas).
# Build:  docker compose build
FROM node:22-bookworm-slim

ENV TZ=America/Sao_Paulo \
    DEBIAN_FRONTEND=noninteractive \
    NEXT_TELEMETRY_DISABLED=1

# Pacotes do sistema (veja requirements.txt):
#   tzdata          fuso America/Sao_Paulo (o cron usa o relógio local do contêiner)
#   poppler-utils   pdftoppm: transforma a página do PDF escaneado em imagem para o OCR
#   tesseract-ocr + tesseract-ocr-por   OCR em português
#   cron            agendador das rotinas
#   util-linux      flock (trava das rotinas) — já vem no Debian, listado por garantia
#   coreutils       timeout (tempo limite de cada rotina)
#   ca-certificates HTTPS para SMTP/WhatsApp/BrasilAPI
#   tini            init do contêiner (repassa sinais e recolhe processos)
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      tzdata poppler-utils tesseract-ocr tesseract-ocr-por cron util-linux coreutils ca-certificates tini \
 && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# dependências primeiro (cache de camadas)
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

# arquivos .sh/crontab editados no Windows podem vir com CRLF: o bash e o cron não aceitam
RUN sed -i 's/\r$//' docker/*.sh docker/crontab \
 && chmod 755 docker/*.sh \
 && mkdir -p /dados/arquivos /backups /var/log/prazos /var/lock/prazos \
 && chown -R node:node /app /dados /backups /var/log/prazos /var/lock/prazos

# o build não conecta no banco, mas o código exige que as variáveis existam
RUN DATABASE_NAME=build DATABASE_USER=build AUTH_SECRET=build-somente FILES_DIR=/dados/arquivos npm run build \
 && chown -R node:node /app/.next

USER node
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--"]
# migra o banco e sobe o site (docker/app-entrypoint.sh); o serviço "rotinas" troca o comando
CMD ["/app/docker/app-entrypoint.sh"]
