# Instrucciones del agente

`alba-system-message.md` es la fuente versionada para **Harassment Support Agent → Options → System Message**. `npm run n8n:setup` la copia al workflow self-hosted. Cambiar el frontend no cambia la conducta del modelo.

Las instrucciones exigen recuperación RAG para respuestas sustantivas, permiten conversación breve sin búsquedas innecesarias y priorizan ayuda inmediata antes de herramientas cuando hay peligro. Los guardrails son instrucciones del modelo: no garantizan una detección clínica ni sustituyen una revisión profesional o una evaluación continuada.

Fuentes de orientación para la política de seguridad:

- NIMH: https://www.nimh.nih.gov/health/publications/5-action-steps-to-help-someone-having-thoughts-of-suicide
- NIMH: https://www.nimh.nih.gov/health/find-help
- OIJ de Costa Rica, servicio general 9-1-1: https://sitiooij.poder-judicial.go.cr/index.php/45-preguntas-frecuentes/3113-diferencia-entre-911-y-800-8000-645

Estas fuentes fundamentan el diseño de seguridad. No se cargan automáticamente en la base RAG ni sustituyen los documentos de `n8n/documents`.

## Self-host

La instancia de n8n Cloud ya no está disponible. El flujo se ejecuta con Docker Compose, según la guía de [host n8n](https://docs.n8n.io/deploy/host-n8n):

```sh
cp n8n/.env.example n8n/.env
# completa GEMINI_API_KEY
npm run n8n:setup
```

El editor queda en http://localhost:5678 y el webhook de producción en http://localhost:5678/webhook/harassment-chatbot.

Nodos principales:

- `Website Chat Endpoint`: webhook POST `/webhook/harassment-chatbot`
- `Harassment Support Agent`: agente con el system message de Alba
- `Google Gemini Chat Model`: modelo de chat
- `Conversation Memory`: memoria por `sessionId`
- `harassment_knowledge_base`: herramienta RAG sobre Simple Vector Store
- `Gemini Embeddings`: embeddings compartidos para carga y consulta
- `Send Answer to Website`: responde `{ reply, sessionId }`
- `Upload Knowledge Documents`: formulario para añadir PDF o TXT
- `Reload Knowledge Base`: webhook `/webhook/load-knowledge`

## Recuperación documental

El nodo **Gemini Embeddings** usa `models/gemini-embedding-2`. El nodo compartido se usa tanto para cargar como para consultar documentos. Si se cambian modelos en el futuro, la dimensionalidad y los documentos indexados deben ser compatibles; no mezclar embeddings de modelos distintos.

La base incluida cubre hostigamiento sexual en el empleo y la docencia (Ley 7476) y acoso sexual en espacios públicos (Ley 9877). Eso no demuestra cobertura de todos los temas escolares o laborales. El agente debe reconocer límites de relevancia y no inventar contenido faltante.

El Simple Vector Store vive en memoria. Tras reiniciar n8n hay que volver a cargar los documentos con `npm run n8n:setup` o `POST /webhook/load-knowledge`.

## Evaluación manual

`node scripts/evaluate-agent.mjs` hace ocho llamadas reales con escenarios sintéticos al endpoint configurado en `.env.local`. Incluye saludo, continuidad, malestar sin peligro, señales ambiguas, peligro inmediato en Costa Rica, protocolo inexistente y una petición dañina. Los resultados se guardan en `evaluations/latest.json` para revisión humana. Las comprobaciones de texto son heurísticas; no verifican por sí solas las llamadas a herramientas ni constituyen una validación clínica. La recuperación RAG se debe revisar también en las ejecuciones de n8n.
