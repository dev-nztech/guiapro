# Nginx do GuiaPro: recebe do Traefik (que faz o HTTPS) e repassa para o contêiner "app".
FROM nginx:1.27-alpine
RUN rm -f /etc/nginx/conf.d/default.conf
COPY docker/nginx/nginx.conf /etc/nginx/conf.d/guiapro.conf
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/nginx-saude || exit 1
