#!/bin/sh
set -e

# Railway mounts the persistent volume as root. n8n runs as node and
# cannot write /home/node/.n8n/config until the mount is owned by node.
if [ "$(id -u)" = "0" ]; then
  mkdir -p /home/node/.n8n
  chown -R node:node /home/node/.n8n
  if [ -d /documents ]; then
    chown -R node:node /documents
  fi
  exec su node /docker-entrypoint.sh "$@"
fi

exec /docker-entrypoint.sh "$@"
