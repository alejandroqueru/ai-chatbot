# Alba

Alba es una aplicación web de chat que ofrece orientación y apoyo inicial a personas que enfrentan situaciones de acoso en el trabajo. Funciona como la cara visible de un asistente de IA: el usuario escribe en una interfaz sencilla y recibe respuestas generadas por un agente que consulta documentos de referencia, como material legal y protocolos.

## Cómo funciona

El proyecto tiene dos partes:

1. **Frontend (este repositorio).** Una aplicación hecha con Next.js, React y TypeScript. Muestra la conversación, guarda el historial en el navegador y envía cada mensaje al agente.
2. **Agente en n8n.** Un workflow llamado *Harassment RAG Chatbot (Work & School)* que recibe el mensaje por un webhook, lo procesa con un modelo de Gemini, busca información relevante en una base de documentos (RAG) y devuelve la respuesta. Sus instrucciones se encuentran en `n8n/alba-system-message.md`.

No hay backend propio: el navegador se comunica directamente con el webhook de n8n. El workflow corre en una instancia **self-hosted** de n8n, en lugar de n8n Cloud.

## Requisitos

- Node.js 20.9 o superior
- Docker Desktop, o Docker Engine con Docker Compose v2
- Una clave de API de [Google Gemini](https://aistudio.google.com/apikey)

## Cómo correrlo

### 1. Configura n8n

Copia el archivo de entorno y pega tu clave de Gemini:

```sh
cp n8n/.env.example n8n/.env
```

Edita `n8n/.env` y completa:

```dotenv
GEMINI_API_KEY=tu_clave_de_gemini
```

La cuenta local del editor queda definida en ese mismo archivo. Puedes cambiar el correo y la contraseña antes del primer arranque.

### 2. Levanta n8n e importa el flujo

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

### 3. Arranca el frontend

```sh
npm ci
npm run dev
```

Abre [http://localhost:5173](http://localhost:5173). Para producción del frontend: `npm run build` y `npm start`.

`npm run n8n:setup` escribe `.env.local` con el webhook local. Si cambias esa URL, reinicia el servidor de desarrollo. El valor se incorpora al bundle del navegador durante la compilación.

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

El contrato corresponde al workflow **Harassment RAG Chatbot (Work & School)**: `Website Chat Endpoint` recibe `body.message`, `Conversation Memory` usa `body.sessionId` y `Send Answer to Website` devuelve `reply` y `sessionId`. Una respuesta con otro identificador de sesión se rechaza para evitar mezclar conversaciones. El campo `history` se envía como información adicional; el workflow actual usa su nodo de memoria y no lo lee.

También se aceptan los campos `output`, `text`, `message`, `response`, texto plano o un array con el objeto en la primera posición. El webhook local permite CORS desde el navegador. Usa la URL `/webhook/harassment-chatbot`, no `/webhook-test/`.

Sin URL configurada se muestra un error recuperable al enviar; no se generan respuestas simuladas.

## Documentos de consulta

La base RAG incluye:

- Ley 7476 contra el hostigamiento sexual en el empleo y la docencia
- Ley 9877 contra el acoso sexual callejero

Los textos están en `n8n/documents`. Para añadir otro PDF o TXT, abre el formulario **Upload Knowledge Documents** del workflow publicado, o copia el archivo y vuelve a cargar la base con:

```sh
curl -X POST http://localhost:5678/webhook/load-knowledge
```

Esa recarga sustituye el almacén por los documentos incluidos en el repositorio.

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

## Limitaciones

- El historial vive solo en el navegador; no se sincroniza entre dispositivos.
- Las instrucciones de seguridad del agente son guías para el modelo. No sustituyen la evaluación de un profesional ni garantizan detectar todas las situaciones de riesgo.
- Si no hay un webhook de n8n configurado, o n8n no está en marcha, la aplicación muestra un error en lugar de inventar respuestas.
- El self-host documentado aquí es local. Para publicar el chat en internet, n8n tiene que ser alcanzable por HTTPS y `NEXT_PUBLIC_N8N_WEBHOOK_URL` debe apuntar a ese webhook antes de compilar el frontend.
