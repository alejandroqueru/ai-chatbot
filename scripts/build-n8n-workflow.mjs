import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const systemMessage = (
  await readFile(join(root, 'n8n/alba-system-message.md'), 'utf8')
).trim();

const chatModel =
  process.env.N8N_GEMINI_CHAT_MODEL || 'models/gemini-3.5-flash-lite';
const embeddingModel =
  process.env.N8N_GEMINI_EMBEDDING_MODEL || 'models/gemini-embedding-2';

const credential = {
  googlePalmApi: {
    name: 'Google Gemini API Key',
  },
};

const workflow = {
  name: 'Harassment RAG Chatbot (Work & School)',
  nodes: [
    {
      parameters: {
        httpMethod: 'POST',
        path: 'harassment-chatbot',
        responseMode: 'responseNode',
        options: {
          allowedOrigins: '*',
        },
      },
      id: 'a1111111-1111-4111-8111-111111111111',
      name: 'Website Chat Endpoint',
      type: 'n8n-nodes-base.webhook',
      typeVersion: 2.3,
      position: [0, 0],
      webhookId: 'harassment-chatbot',
    },
    {
      parameters: {
        promptType: 'define',
        text: '={{ JSON.stringify({ message: $json.body.message, history: $json.body.history ?? [] }) }}',
        options: {
          systemMessage,
        },
      },
      id: 'a2222222-2222-4222-8222-222222222222',
      name: 'Harassment Support Agent',
      type: '@n8n/n8n-nodes-langchain.agent',
      typeVersion: 3.1,
      position: [280, 0],
    },
    {
      parameters: {
        modelName: chatModel,
        options: {
          temperature: 0.4,
        },
      },
      id: 'a3333333-3333-4333-8333-333333333333',
      name: 'Google Gemini Chat Model',
      type: '@n8n/n8n-nodes-langchain.lmChatGoogleGemini',
      typeVersion: 1.2,
      position: [280, 240],
      credentials: credential,
    },
    {
      parameters: {
        sessionIdType: 'customKey',
        sessionKey:
          "={{ $('Website Chat Endpoint').item.json.body.sessionId }}",
        contextWindowLength: 12,
      },
      id: 'a4444444-4444-4444-8444-444444444444',
      name: 'Conversation Memory',
      type: '@n8n/n8n-nodes-langchain.memoryBufferWindow',
      typeVersion: 1.4,
      position: [500, 240],
    },
    {
      parameters: {
        mode: 'retrieve-as-tool',
        toolName: 'harassment_knowledge_base',
        toolDescription:
          'Busca fragmentos relevantes en los documentos de referencia sobre acoso laboral y hostigamiento sexual en el trabajo en Costa Rica. Úsala antes de responder preguntas sustantivas o cuando la persona relata una experiencia laboral y pide un siguiente paso.',
        memoryKey: {
          __rl: true,
          mode: 'list',
          value: 'harassment_knowledge_base',
        },
        topK: 5,
        includeDocumentMetadata: true,
      },
      id: 'a5555555-5555-4555-8555-555555555555',
      name: 'harassment_knowledge_base',
      type: '@n8n/n8n-nodes-langchain.vectorStoreInMemory',
      typeVersion: 1.4,
      position: [720, 240],
    },
    {
      parameters: {
        modelName: embeddingModel,
      },
      id: 'a6666666-6666-4666-8666-666666666666',
      name: 'Gemini Embeddings',
      type: '@n8n/n8n-nodes-langchain.embeddingsGoogleGemini',
      typeVersion: 1,
      position: [720, 460],
      credentials: credential,
    },
    {
      parameters: {
        respondWith: 'json',
        responseBody:
          '={{ JSON.stringify({ reply: $json.output, sessionId: $("Website Chat Endpoint").item.json.body.sessionId }) }}',
        options: {},
      },
      id: 'a7777777-7777-4777-8777-777777777777',
      name: 'Send Answer to Website',
      type: 'n8n-nodes-base.respondToWebhook',
      typeVersion: 1.5,
      position: [560, 0],
    },
    {
      parameters: {
        httpMethod: 'POST',
        path: 'load-knowledge',
        responseMode: 'lastNode',
        options: {
          allowedOrigins: '*',
        },
      },
      id: 'b1111111-1111-4111-8111-111111111111',
      name: 'Reload Knowledge Base',
      type: 'n8n-nodes-base.webhook',
      typeVersion: 2.3,
      position: [0, 520],
      webhookId: 'load-knowledge',
    },
    {
      parameters: {
        operation: 'read',
        fileSelector: '/documents/knowledge-base.txt',
        options: {},
      },
      id: 'b2222222-2222-4222-8222-222222222222',
      name: 'Read Bundled Documents',
      type: 'n8n-nodes-base.readWriteFile',
      typeVersion: 1.1,
      position: [280, 520],
    },
    {
      parameters: {
        dataType: 'binary',
        binaryMode: 'specificField',
        binaryDataKey: 'data',
        loader: 'textLoader',
        textSplittingMode: 'simple',
        options: {
          metadata: {
            metadataValues: [
              {
                name: 'source',
                value: 'Leyes 7476 y 9877 de Costa Rica',
              },
            ],
          },
        },
      },
      id: 'b3333333-3333-4333-8333-333333333333',
      name: 'Load Bundled Documents',
      type: '@n8n/n8n-nodes-langchain.documentDefaultDataLoader',
      typeVersion: 1.1,
      position: [500, 700],
    },
    {
      parameters: {
        mode: 'insert',
        memoryKey: {
          __rl: true,
          mode: 'list',
          value: 'harassment_knowledge_base',
        },
        clearStore: true,
      },
      id: 'b4444444-4444-4444-8444-444444444444',
      name: 'Insert Bundled Documents',
      type: '@n8n/n8n-nodes-langchain.vectorStoreInMemory',
      typeVersion: 1.4,
      position: [560, 520],
    },
    {
      parameters: {
        authentication: 'none',
        formTitle: 'Upload Knowledge Documents',
        formDescription:
          'Carga un PDF o TXT para añadirlo a la base de consulta del agente.',
        formFields: {
          values: [
            {
              fieldLabel: 'documento',
              fieldType: 'file',
              acceptFileTypes: '.pdf,.txt,.md',
              requiredField: true,
            },
          ],
        },
        responseMode: 'lastNode',
        options: {},
      },
      id: 'c1111111-1111-4111-8111-111111111111',
      name: 'Upload Knowledge Documents',
      type: 'n8n-nodes-base.formTrigger',
      typeVersion: 2.8,
      position: [0, 860],
      webhookId: 'upload-knowledge',
    },
    {
      parameters: {
        dataType: 'binary',
        binaryMode: 'allInputData',
        loader: 'auto',
        textSplittingMode: 'simple',
        options: {},
      },
      id: 'c2222222-2222-4222-8222-222222222222',
      name: 'Load Uploaded Documents',
      type: '@n8n/n8n-nodes-langchain.documentDefaultDataLoader',
      typeVersion: 1.1,
      position: [280, 1040],
    },
    {
      parameters: {
        mode: 'insert',
        memoryKey: {
          __rl: true,
          mode: 'list',
          value: 'harassment_knowledge_base',
        },
        clearStore: false,
      },
      id: 'c3333333-3333-4333-8333-333333333333',
      name: 'Insert Uploaded Documents',
      type: '@n8n/n8n-nodes-langchain.vectorStoreInMemory',
      typeVersion: 1.4,
      position: [320, 860],
    },
  ],
  connections: {
    'Website Chat Endpoint': {
      main: [[{ node: 'Harassment Support Agent', type: 'main', index: 0 }]],
    },
    'Harassment Support Agent': {
      main: [[{ node: 'Send Answer to Website', type: 'main', index: 0 }]],
    },
    'Google Gemini Chat Model': {
      ai_languageModel: [
        [
          {
            node: 'Harassment Support Agent',
            type: 'ai_languageModel',
            index: 0,
          },
        ],
      ],
    },
    'Conversation Memory': {
      ai_memory: [
        [{ node: 'Harassment Support Agent', type: 'ai_memory', index: 0 }],
      ],
    },
    harassment_knowledge_base: {
      ai_tool: [
        [{ node: 'Harassment Support Agent', type: 'ai_tool', index: 0 }],
      ],
    },
    'Gemini Embeddings': {
      ai_embedding: [
        [
          {
            node: 'harassment_knowledge_base',
            type: 'ai_embedding',
            index: 0,
          },
          {
            node: 'Insert Bundled Documents',
            type: 'ai_embedding',
            index: 0,
          },
          {
            node: 'Insert Uploaded Documents',
            type: 'ai_embedding',
            index: 0,
          },
        ],
      ],
    },
    'Reload Knowledge Base': {
      main: [[{ node: 'Read Bundled Documents', type: 'main', index: 0 }]],
    },
    'Read Bundled Documents': {
      main: [[{ node: 'Insert Bundled Documents', type: 'main', index: 0 }]],
    },
    'Load Bundled Documents': {
      ai_document: [
        [{ node: 'Insert Bundled Documents', type: 'ai_document', index: 0 }],
      ],
    },
    'Upload Knowledge Documents': {
      main: [[{ node: 'Insert Uploaded Documents', type: 'main', index: 0 }]],
    },
    'Load Uploaded Documents': {
      ai_document: [
        [{ node: 'Insert Uploaded Documents', type: 'ai_document', index: 0 }],
      ],
    },
  },
  settings: {
    executionOrder: 'v1',
    callerPolicy: 'workflowsFromSameOwner',
    saveDataSuccessExecution: 'none',
    saveDataErrorExecution: 'none',
    saveManualExecutions: false,
    saveExecutionProgress: false,
  },
};

const output = join(root, 'n8n/workflows/harassment-rag-chatbot.json');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(workflow, null, 2)}\n`);
console.log(`Wrote ${output}`);
