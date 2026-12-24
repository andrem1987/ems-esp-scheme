FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY *.js mapping.default.json ./
COPY public ./public

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN apk add --no-cache su-exec \
 && chmod +x /usr/local/bin/docker-entrypoint.sh \
 && mkdir -p /app/config \
 && chown -R node:node /app

# Startet kurz als root, korrigiert die Rechte von /app/config und läuft dann
# als PUID:PGID (Standard 1000:1000 = Benutzer node) weiter.
ENTRYPOINT ["docker-entrypoint.sh"]

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1

CMD ["node", "server.js"]
