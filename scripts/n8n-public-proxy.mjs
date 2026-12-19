import http from 'node:http';

const listenPort = Number(process.env.N8N_PUBLIC_PROXY_PORT || 8787);
const targetBase = process.env.N8N_BASE_URL || 'http://127.0.0.1:5678';
const allowedPath = '/webhook/harassment-chatbot';

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    ...headers,
  });
  res.end(body);
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname !== allowedPath) {
    send(res, 404, JSON.stringify({ error: 'not found' }), {
      'Content-Type': 'application/json',
    });
    return;
  }

  if (req.method === 'OPTIONS') {
    send(res, 204, '');
    return;
  }

  if (req.method !== 'POST') {
    send(res, 405, JSON.stringify({ error: 'method not allowed' }), {
      'Content-Type': 'application/json',
    });
    return;
  }

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);

  try {
    const upstream = await fetch(`${targetBase}${allowedPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': req.headers['content-type'] || 'application/json',
      },
      body: Buffer.concat(chunks),
      signal: AbortSignal.timeout(120_000),
    });
    const text = await upstream.text();
    send(res, upstream.status, text, {
      'Content-Type':
        upstream.headers.get('content-type') || 'application/json',
    });
  } catch (error) {
    send(
      res,
      502,
      JSON.stringify({
        error: 'n8n unavailable',
        detail: error instanceof Error ? error.message : 'unknown error',
      }),
      { 'Content-Type': 'application/json' },
    );
  }
});

server.listen(listenPort, '0.0.0.0', () => {
  console.log(
    `Public webhook proxy listening on http://127.0.0.1:${listenPort}${allowedPath}`,
  );
});
