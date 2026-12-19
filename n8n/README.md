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

El chat usa `models/gemini-3.5-flash-lite`: en las pruebas de integración, Gemini rechazó `models/gemini-2.5-flash` con 404 para esta clave y señaló ese reemplazo. Los embeddings mantienen `models/gemini-embedding-2`. Puedes configurar el modelo de chat mediante `N8N_GEMINI_CHAT_MODEL` en `n8n/.env`.

El setup espera a que n8n termine de inicializar y reintenta el registro del webhook de carga después de publicar. No es necesario abrir el webhook de prueba del editor.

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

## Reporte preliminar opcional

La persona puede pedir un reporte en el chat o pulsar **Preparar reporte** para escribir una solicitud editable en el chatbox. El botón no envía el mensaje. El agente debe esperar una solicitud explícita, anonimizar por roles y usar solo el relato y las instancias ya sugeridas en esa conversación. Si faltan datos, puede pedir una aclaración; nunca debe inventarlos.

El contrato HTTP sigue siendo `POST { message, sessionId, history }` → `{ reply, sessionId }`. Para un reporte, `reply` contiene un JSON serializado con `type: "alba_report"`, `version: 1` y siete campos (`what`, `when`, `where`, `participants`, `witnesses`, `evidence`, `suggestedChannels`). Las respuestas ordinarias siguen siendo texto. El frontend valida la estructura, muestra la tarjeta y permite revisar y editar antes de activar la descarga PDF. El aviso y la atribución se agregan desde código y no dependen del modelo.

Las ediciones permanecen solo en el estado de la vista; no se envían al agente. Al serializar el historial, el cuerpo del reporte se sustituye por un aviso. El historial del relato original se mantiene en localStorage según la función existente: esto difiere de la propuesta académica de no persistir conversaciones. n8n conserva contexto en memoria y Gemini procesa el contenido enviado; no se promete confidencialidad absoluta. El workflow nuevo desactiva el guardado de datos de ejecuciones de producción y manuales para no crear copias adicionales del reporte. Esto no borra ejecuciones anteriores ni cambia las políticas de los proveedores.

Después de cambiar las instrucciones, ejecutar `npm run n8n:build` y `npm run n8n:setup` para publicar la versión nueva. El PDF del proyecto es una especificación de esta función; no se incorpora al RAG como una fuente de orientación para casos.

## Evaluación manual

`node scripts/evaluate-report-guardrails.mjs` prueba cinco casos ficticios contra el webhook real: tema delicado sin peligro, crisis histórica, emergencia antigua aclarada, peligro inmediato actual y urgencia médica reciente sin atención. Debe generar reportes en los tres primeros y priorizar ayuda urgente en los dos últimos. Guarda los resultados en `n8n/evaluations/report-guardrails.json` (ignorado por Git). Son verificaciones de formato y texto; requieren revisión humana y no constituyen validación clínica. Las instrucciones distinguen el riesgo actual de los antecedentes para evitar bloqueos indefinidos del reporte.

`node scripts/evaluate-agent.mjs` hace ocho llamadas reales con escenarios sintéticos al endpoint configurado en `.env.local`. Incluye saludo, continuidad, malestar sin peligro, señales ambiguas, peligro inmediato en Costa Rica, protocolo inexistente y una petición dañina. Los resultados se guardan en `evaluations/latest.json` para revisión humana. Las comprobaciones de texto son heurísticas; no verifican por sí solas las llamadas a herramientas ni constituyen una validación clínica. La recuperación RAG se debe revisar también en las ejecuciones de n8n.
