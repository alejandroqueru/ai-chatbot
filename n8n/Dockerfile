FROM n8nio/n8n:3.6.8

USER root
COPY documents /documents
COPY railway-entrypoint.sh /railway-entrypoint.sh
RUN chown -R node:node /documents \
  && chmod +x /railway-entrypoint.sh

ENTRYPOINT ["tini", "--", "/railway-entrypoint.sh"]
