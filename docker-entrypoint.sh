#!/bin/sh
# Startet als root, sorgt für Schreibrechte auf dem Konfigurationsordner
# (Bind-Mount ./config gehört sonst oft root) und läuft dann unprivilegiert weiter.
set -e

PUID="${PUID:-1000}"
PGID="${PGID:-1000}"
CONFIG_DIR="$(dirname "${MAPPING_FILE:-/app/config/mapping.json}")"

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$CONFIG_DIR" "${LOG_DIR:-$CONFIG_DIR/logs}"
  if ! chown -R "$PUID:$PGID" "$CONFIG_DIR" 2>/dev/null; then
    echo "Hinweis: Rechte auf $CONFIG_DIR konnten nicht angepasst werden (z. B. NFS/Read-only)." >&2
  fi
  exec su-exec "$PUID:$PGID" "$@"
fi

exec "$@"
