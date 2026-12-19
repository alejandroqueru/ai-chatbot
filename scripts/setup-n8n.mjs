import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { access, copyFile, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const n8nDir = join(root, 'n8n');
const envPath = join(n8nDir, '.env');
const examplePath = join(n8nDir, '.env.example');
const workflowPath = join(n8nDir, 'workflows/harassment-rag-chatbot.json');
const baseUrl = process.env.N8N_BASE_URL || 'http://localhost:5678';

const parseEnv = (raw) =>
  Object.fromEntries(
    raw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => {
        const index = line.indexOf('=');
        return [line.slice(0, index), line.slice(index + 1)];
      }),
  );

const serializeEnv = (values) =>
  `${Object.entries(values)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n')}\n`;

const fileExists = async (path) => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    cwd: root,
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed`);
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const request = async (path, { method = 'GET', body, cookie, apiKey } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (apiKey) headers['X-N8N-API-KEY'] = apiKey;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Keep raw text for non-JSON responses.
  }
  return {
    ok: response.ok,
    status: response.status,
    cookie: response.headers.get('set-cookie')?.split(';')[0],
    data,
    text,
  };
};

const waitForN8n = async () => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const health = await fetch(`${baseUrl}/healthz/readiness`);
      const settings = await request('/rest/settings');
      const configuration = settings.data?.data ?? settings.data;
      if (
        health.ok &&
        settings.ok &&
        configuration &&
        typeof configuration === 'object' &&
        configuration.userManagement
      )
        return configuration;
    } catch {
      // n8n is still starting.
    }
    await sleep(2000);
  }
  throw new Error(`n8n did not become ready on ${baseUrl}`);
};

const ensureEnvFile = async () => {
  if (!(await fileExists(envPath))) {
    await copyFile(examplePath, envPath);
    console.log('Created n8n/.env from n8n/.env.example');
  }
  const values = parseEnv(await readFile(envPath, 'utf8'));
  if (!values.N8N_OWNER_PASSWORD) {
    values.N8N_OWNER_PASSWORD = `Alba-${randomBytes(6).toString('hex')}`;
  }
  if (!values.N8N_OWNER_EMAIL) values.N8N_OWNER_EMAIL = 'alba@localhost.local';
  if (!values.N8N_OWNER_FIRST_NAME) values.N8N_OWNER_FIRST_NAME = 'Alba';
  if (!values.N8N_OWNER_LAST_NAME) values.N8N_OWNER_LAST_NAME = 'Admin';
  await writeFile(envPath, serializeEnv(values));
  return values;
};

const login = async (email, password) => {
  const result = await request('/rest/login', {
    method: 'POST',
    body: { emailOrLdapLoginId: email, password },
  });
  if (!result.ok || !result.cookie) {
    throw new Error(`Could not log in to n8n: ${result.status} ${result.text}`);
  }
  return result.cookie;
};

const ensureOwner = async (settings, env) => {
  if (settings?.userManagement?.showSetupOnFirstLoad) {
    const setup = await request('/rest/owner/setup', {
      method: 'POST',
      body: {
        email: env.N8N_OWNER_EMAIL,
        firstName: env.N8N_OWNER_FIRST_NAME,
        lastName: env.N8N_OWNER_LAST_NAME,
        password: env.N8N_OWNER_PASSWORD,
      },
    });
    if (!setup.ok) {
      throw new Error(`Owner setup failed: ${setup.status} ${setup.text}`);
    }
    console.log(`Created n8n owner ${env.N8N_OWNER_EMAIL}`);
  }
  return login(env.N8N_OWNER_EMAIL, env.N8N_OWNER_PASSWORD);
};

const ensureCredential = async (cookie, apiKey) => {
  const listed = await request('/rest/credentials', { cookie });
  const existing = (listed.data?.data ?? []).find(
    (item) => item.name === 'Google Gemini API Key',
  );
  const payload = {
    name: 'Google Gemini API Key',
    type: 'googlePalmApi',
    data: {
      host: 'https://generativelanguage.googleapis.com',
      apiKey,
    },
  };
  if (existing) {
    const updated = await request(`/rest/credentials/${existing.id}`, {
      method: 'PATCH',
      cookie,
      body: payload,
    });
    if (!updated.ok) {
      throw new Error(
        `Could not update Gemini credential: ${updated.status} ${updated.text}`,
      );
    }
    return existing.id;
  }
  const created = await request('/rest/credentials', {
    method: 'POST',
    cookie,
    body: payload,
  });
  if (!created.ok) {
    throw new Error(
      `Could not create Gemini credential: ${created.status} ${created.text}`,
    );
  }
  return created.data.data.id;
};

const attachCredential = (workflow, credentialId) => {
  for (const node of workflow.nodes) {
    if (node.credentials?.googlePalmApi) {
      node.credentials.googlePalmApi = {
        id: credentialId,
        name: 'Google Gemini API Key',
      };
    }
  }
  return workflow;
};

const upsertWorkflow = async (cookie, workflow) => {
  const listed = await request('/rest/workflows', { cookie });
  const existing = (listed.data?.data ?? []).find(
    (item) => item.name === workflow.name,
  );
  if (existing) {
    const updated = await request(`/rest/workflows/${existing.id}`, {
      method: 'PATCH',
      cookie,
      body: {
        name: workflow.name,
        nodes: workflow.nodes,
        connections: workflow.connections,
        settings: workflow.settings,
      },
    });
    if (!updated.ok) {
      throw new Error(
        `Could not update workflow: ${updated.status} ${updated.text}`,
      );
    }
    return updated.data.data;
  }
  const created = await request('/rest/workflows', {
    method: 'POST',
    cookie,
    body: workflow,
  });
  if (!created.ok) {
    throw new Error(
      `Could not create workflow: ${created.status} ${created.text}`,
    );
  }
  return created.data.data;
};

const publishWorkflow = async (cookie, workflow) => {
  const activated = await request(`/rest/workflows/${workflow.id}/activate`, {
    method: 'POST',
    cookie,
    body: { versionId: workflow.versionId },
  });
  if (!activated.ok) {
    throw new Error(
      `Could not publish workflow: ${activated.status} ${activated.text}`,
    );
  }
};

const loadKnowledge = async () => {
  let response;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    response = await fetch(`${baseUrl}/webhook/load-knowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'setup' }),
    });
    if (response.status !== 404 || attempt === 9) break;
    await response.text();
    await sleep(1000);
  }
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Knowledge load failed: ${response.status} ${text}`);
  }
  console.log('Loaded bundled legal documents into the vector store');
};

const writeFrontendEnv = async () => {
  const webhook = 'http://localhost:5678/webhook/harassment-chatbot';
  await writeFile(
    join(root, '.env.local'),
    `NEXT_PUBLIC_N8N_WEBHOOK_URL=${webhook}\n`,
  );
  await writeFile(
    join(root, '.env.example'),
    `NEXT_PUBLIC_N8N_WEBHOOK_URL=${webhook}\n`,
  );
};

const env = await ensureEnvFile();
if (!env.GEMINI_API_KEY) {
  throw new Error(
    'Set GEMINI_API_KEY in n8n/.env before running setup. The agent cannot answer without a Gemini API key.',
  );
}

run('node', ['scripts/build-n8n-workflow.mjs'], {
  env: { ...process.env, ...env },
});
const skipDocker = process.env.N8N_SKIP_DOCKER === '1';
if (!skipDocker) {
  run('docker', [
    'compose',
    '-f',
    'n8n/docker-compose.yml',
    '--env-file',
    'n8n/.env',
    'up',
    '-d',
  ]);
}

const settings = await waitForN8n();
const cookie = await ensureOwner(settings, env);
const credentialId = await ensureCredential(cookie, env.GEMINI_API_KEY);
const workflow = attachCredential(
  JSON.parse(await readFile(workflowPath, 'utf8')),
  credentialId,
);
const saved = await upsertWorkflow(cookie, workflow);
await publishWorkflow(cookie, saved);
await loadKnowledge();
if (!skipDocker) {
  await writeFrontendEnv();
}

console.log(`n8n editor: ${baseUrl}`);
console.log(`Webhook: ${baseUrl}/webhook/harassment-chatbot`);
console.log(`Owner: ${env.N8N_OWNER_EMAIL}`);
