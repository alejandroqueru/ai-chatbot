# Alba

Alba es una aplicación web de chat que ofrece orientación y apoyo inicial a personas que enfrentan situaciones de acoso en el trabajo. Funciona como la cara visible de un asistente de IA: el usuario escribe en una interfaz sencilla y recibe respuestas generadas por un agente que consulta documentos de referencia, como material legal y protocolos.

## Cómo funciona

El proyecto tiene dos partes:

1. **Frontend (este repositorio).** Una aplicación hecha con Next.js, React y TypeScript. Muestra la conversación, guarda el historial en el navegador y envía cada mensaje al agente.
2. **Agente en n8n.** Un workflow llamado _Harassment RAG Chatbot (Work & School)_ que recibe el mensaje por un webhook, lo procesa con un modelo de Gemini, busca información relevante en una base de documentos (RAG) y devuelve la respuesta. Sus instrucciones se encuentran en `n8n/alba-system-message.md`.

No hay backend propio: el navegador se comunica directamente con el webhook de n8n. El workflow corre en una instancia **self-hosted** de n8n, en lugar de n8n Cloud.

## Requisitos

- Node.js 22 LTS con npm (versión utilizada para validar el proyecto)
- Docker Desktop, o Docker Engine con Docker Compose v2
- Una clave de API de [Google Gemini](https://aistudio.google.com/apikey)

## Cómo correrlo

### 1. Descarga el repositorio e instala las dependencias

```sh
git clone https://github.com/alejandroqueru/ai-chatbot.git
cd ai-chatbot
npm ci
```

Abre Docker Desktop y espera a que el motor esté listo. En Linux, inicia Docker Engine. Puedes comprobarlo con `docker info`.

### 2. Configura n8n

Copia el archivo de entorno y pega tu clave de Gemini:

```sh
cp n8n/.env.example n8n/.env
```

En Windows PowerShell, usa `Copy-Item n8n/.env.example n8n/.env`. Haz esta copia solo la primera vez para no sobrescribir tu configuración.

Edita `n8n/.env` y completa:

```dotenv
GEMINI_API_KEY=tu_clave_de_gemini
```

La cuenta local del editor queda definida en ese mismo archivo. Puedes cambiar el correo y la contraseña antes del primer arranque.

No subas `n8n/.env` ni `.env.local` al repositorio. La clave de Gemini se configura únicamente en n8n; nunca en una variable `NEXT_PUBLIC_*`. El modelo de chat predeterminado es `models/gemini-3.5-flash-lite`; los embeddings usan `models/gemini-embedding-2`.

### 3. Levanta n8n e importa el flujo

```sh
npm run n8n:setup
```

Ese comando:

- genera el workflow a partir de `n8n/alba-system-message.md`
- inicia n8n en [http://localhost:5678](http://localhost:5678)
- crea la cuenta local, la credencial de Gemini y el flujo
- publica el webhook de producción
- carga las leyes 7476 y 9877 de Costa Rica en la base RAG
- apunta el frontend a `http://localhost:5678/webhook/harassment-chatbot`

El editor de n8n queda en [http://localhost:5678](http://localhost:5678). Entra con el correo y la contraseña de `n8n/.env`.

Para detener n8n:

```sh
npm run n8n:down
```

Los workflows, la cuenta y las credenciales se conservan en el volumen de Docker. La memoria de conversación y el almacén vectorial viven en el proceso: si reinicias n8n, vuelve a ejecutar `npm run n8n:setup` para recargar los documentos.

### 4. Arranca el frontend

```sh
npm run dev
```

Abre [http://localhost:5173](http://localhost:5173). Para producción del frontend: `npm run build` y `npm start`.

`npm run n8n:setup` escribe `.env.local` con el webhook local. Si cambias esa URL, reinicia el servidor de desarrollo. El valor se incorpora al bundle del navegador durante la compilación.

### Arranques posteriores

Con Docker encendido, desde la carpeta del repositorio:

```sh
npm run n8n:setup
npm run dev
```

Deja la terminal de Next.js abierta. No hace falta ejecutar `npm ci` ni copiar los archivos de entorno en cada arranque. Para apagarlo, detén Next.js con `Ctrl+C` y ejecuta `npm run n8n:down`; no borres el volumen si quieres conservar la configuración de n8n.

### Verifica la conexión

En PowerShell:

```powershell
Invoke-RestMethod -Uri 'http://localhost:5678/webhook/harassment-chatbot' -Method Post -ContentType 'application/json' -Body '{"message":"Hola","sessionId":"test-session","history":[]}'
```

En macOS o Linux:

```sh
curl -X POST http://localhost:5678/webhook/harassment-chatbot \
  -H 'Content-Type: application/json' \
  -d '{"message":"Hola","sessionId":"test-session","history":[]}'
```

La respuesta debe incluir `reply` y `sessionId: "test-session"`.

### Problemas frecuentes

- **Docker no conecta:** abre Docker Desktop y espera a que `docker info` responda antes de ejecutar el setup.
- **Falta la clave o Gemini devuelve un error:** revisa `GEMINI_API_KEY` en `n8n/.env`, el acceso a los modelos y la cuota de tu cuenta. Repite el setup tras corregirlo.
- **Webhook 404 o base vacía después de reiniciar:** ejecuta `npm run n8n:setup` para publicar el flujo y recargar el RAG. No uses `/webhook-test/`.
- **Puerto ocupado:** detén el proceso que ya usa 5173 o 5678 antes de levantar otra instancia. Evita abrir dos servidores de Next.js para este repositorio.
- **El chat local funciona pero Vercel no responde:** `localhost` apunta al equipo de cada visitante. El despliegue necesita una URL HTTPS pública para n8n, por ejemplo mediante un túnel, y volver a compilar el frontend con esa URL. El repositorio no configura ese túnel automáticamente.

## Qué ofrece

- Chat con interfaz responsive para móvil y escritorio.
- Historial de conversaciones guardado localmente, con búsqueda y descarga en JSON.
- Memoria por conversación mediante un identificador de sesión.
- Cancelación de peticiones, tiempo límite y reintento de mensajes con error.
- Un agente que prioriza la ayuda inmediata cuando detecta posible peligro y reconoce los límites de la información que tiene.

## Conexión con n8n

El frontend hace POST directamente al webhook con este contrato:

```json
{
  "message": "Hola",
  "sessionId": "uuid-de-la-conversacion",
  "history": [{ "role": "user", "content": "Hola" }]
}
```

Usa `sessionId` para la memoria del agente. Devuelve la respuesta en la misma solicitud:

```json
{
  "reply": "Hola, ¿en qué puedo ayudarte?",
  "sessionId": "uuid-de-la-conversacion"
}
```

El contrato corresponde al workflow **Harassment RAG Chatbot (Work & School)**, cuyo alcance actual es exclusivamente laboral: `Website Chat Endpoint` recibe `body.message`, `Conversation Memory` usa `body.sessionId` y `Send Answer to Website` devuelve `reply` y `sessionId`. Una respuesta con otro identificador de sesión se rechaza para evitar mezclar conversaciones. El agente recibe también `history` como contexto del relato, además de la memoria de sesión.

También se aceptan los campos `output`, `text`, `message`, `response`, texto plano o un array con el objeto en la primera posición. El webhook local permite CORS desde el navegador. Usa la URL `/webhook/harassment-chatbot`, no `/webhook-test/`.

Sin URL configurada se muestra un error recuperable al enviar; no se generan respuestas simuladas.

## Documentos de consulta

La base RAG incluye:

- Ley 7476 contra el hostigamiento sexual en el empleo y la docencia
- Ley 9877 contra el acoso sexual callejero

Los textos están en `n8n/documents`. Para añadir otro PDF o TXT durante la sesión, abre el formulario **Upload Knowledge Documents** del workflow publicado. Esas cargas se pierden al reiniciar el almacén en memoria. La recarga incluida lee específicamente `n8n/documents/knowledge-base.txt`; copiar otro archivo a la carpeta no lo incorpora automáticamente. Para incluir una fuente de forma reproducible, integra su texto revisado y su identificación en ese archivo o adapta el flujo de ingesta.

Para recargar el conjunto incluido:

```sh
curl -X POST http://localhost:5678/webhook/load-knowledge
```

Esa recarga sustituye el almacén por los documentos incluidos en el repositorio.

## Reporte preliminar

Escribe «Quiero un reporte preliminar de lo que te conté» o pulsa **Preparar reporte**. El botón únicamente rellena el mensaje; puedes editarlo antes de enviarlo. Alba prepara siete campos a partir de esta conversación, sin nombres ni conclusiones sobre si hubo acoso. Si faltan hechos, pide una aclaración.

La tarjeta **Revisar y editar reporte** abre el borrador. Corrige cada campo y marca la revisión para habilitar **Descargar PDF**. Incluye siempre el aviso de que no constituye una denuncia ni un dictamen. El documento se genera en el navegador; no se envía a ninguna institución. El cuerpo del reporte y sus ediciones no se conservan en el historial, aunque el relato original del chat sigue guardándose localmente.

Más detalles del contrato y la privacidad en [n8n/README.md](n8n/README.md#reporte-preliminar-opcional).

Los temas delicados y las crisis pasadas no deben bloquear el reporte. Solo se pospone ante peligro inmediato actual o una urgencia médica pendiente; se retoma al aclararse que la persona está a salvo, sin indicios actuales contradictorios. Estas decisiones dependen de instrucciones al modelo y requieren evaluación continuada.

## Estructura

- `src/app`: página, layout y estilos globales.
- `src/components/chat`: componentes de la interfaz (barra lateral, bienvenida, mensajes y editor).
- `src/hooks/use-chat.ts`: estado del chat, persistencia y ciclo de vida de las peticiones.
- `src/lib`: tipos, validación del historial, cliente de n8n y pruebas.
- `n8n`: instrucciones del agente, documentos RAG, Compose y workflow exportable.
- `scripts/setup-n8n.mjs`: arranque e importación del flujo self-hosted.

## Validación

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

`node scripts/evaluate-agent.mjs` hace ocho llamadas reales al webhook configurado en `.env.local`. Revisa también las ejecuciones en n8n para confirmar que el agente consulta la base RAG.

`node scripts/evaluate-report-guardrails.mjs` prueba cinco escenarios ficticios de generación y aplazamiento de reportes. Requiere n8n activo y consume la API de Gemini. Los resultados se guardan bajo `n8n/evaluations/`, excluido de Git. El workflow desactiva por defecto el guardado de datos de ejecución para evitar copias adicionales de los relatos; no presupongas que habrá trazas de producción disponibles para inspección.

## Limitaciones

- El historial vive solo en el navegador; no se sincroniza entre dispositivos.
- Las instrucciones de seguridad del agente son guías para el modelo. No sustituyen la evaluación de un profesional ni garantizan detectar todas las situaciones de riesgo.
- Si no hay un webhook de n8n configurado, o n8n no está en marcha, la aplicación muestra un error en lugar de inventar respuestas.
- El self-host documentado aquí es local. Para publicar el chat en internet, n8n tiene que ser alcanzable por HTTPS y `NEXT_PUBLIC_N8N_WEBHOOK_URL` debe apuntar a ese webhook antes de compilar el frontend.
