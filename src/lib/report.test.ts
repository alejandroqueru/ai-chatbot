import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseReport,
  REPORT_FIELDS,
  REPORT_NOTICE,
  type PreliminaryReport,
} from './report';
import { serializeHistory, parseConversations } from './chat-storage';
import { requestReply } from './n8n-client';
import { createReportPdf } from './report-pdf';

const report: PreliminaryReport = {
  type: 'alba_report',
  version: 1,
  fields: {
    what: 'Según lo relatado por la persona usuaria, la jefatura hizo comentarios sobre su apariencia.',
    when: 'Durante noviembre, en dos ocasiones.',
    where: 'En reuniones de equipo.',
    participants: 'La persona usuaria y su jefatura directa.',
    witnesses: 'No indicado por la persona usuaria.',
    evidence: 'La persona usuaria refiere conservar mensajes.',
    suggestedChannels: 'No se sugirieron instancias durante la conversación.',
  },
};

test('recognizes complete reports and fenced JSON without treating ordinary conversation as a report', () => {
  assert.deepEqual(parseReport(JSON.stringify(report)), report);
  assert.deepEqual(
    parseReport('```json\n' + JSON.stringify(report) + '\n```'),
    report,
  );
  for (const text of [
    'Hola',
    'Quiero un reporte',
    '{}',
    '```json\n{invalid}\n```',
  ])
    assert.equal(parseReport(text), null);
  for (const { key } of REPORT_FIELDS) {
    assert.equal(
      parseReport(
        JSON.stringify({ ...report, fields: { ...report.fields, [key]: '' } }),
      ),
      null,
    );
    assert.equal(
      parseReport(
        JSON.stringify({ ...report, fields: { ...report.fields, [key]: 42 } }),
      ),
      null,
    );
  }
  assert.equal(parseReport(JSON.stringify({ ...report, version: 2 })), null);
  assert.equal(
    parseReport(
      JSON.stringify({
        ...report,
        fields: { ...report.fields, what: 'x'.repeat(6001) },
      }),
    ),
    null,
  );
});

test('report bodies are omitted from persisted history while original chat and ids are retained', () => {
  const conversations = [
    {
      id: 'session',
      title: 'Prueba',
      createdAt: '2026-12-19',
      messages: [
        { id: 'user', role: 'user' as const, content: 'Quiero un reporte' },
        {
          id: 'report',
          role: 'assistant' as const,
          content: JSON.stringify(report),
        },
      ],
    },
  ];
  const saved = serializeHistory(conversations);
  assert.equal(saved.includes(report.fields.what), false);
  const restored = parseConversations(saved);
  assert.equal(restored[0].messages[0].content, 'Quiero un reporte');
  assert.equal(restored[0].messages[1].id, 'report');
  assert.equal(parseReport(restored[0].messages[1].content), null);
  assert.equal(conversations[0].messages[1].content, JSON.stringify(report));
});

test('malformed report responses fail without changing the webhook contract', async (t) => {
  const previous = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
  process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL = 'https://example.invalid/webhook';
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
    else process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL = previous;
  });
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      reply: '{"type":"alba_report","version":1,"fields":{}}',
      sessionId: 'session',
    }),
  );
  await assert.rejects(
    requestReply({
      conversationId: 'session',
      messages: [{ id: '1', role: 'user', content: 'Quiero un reporte' }],
      signal: new AbortController().signal,
    }),
    /reporte válido/,
  );
});

test('builds a paginated PDF for long reports with the mandatory notice', async () => {
  const bytes = await createReportPdf({
    ...report.fields,
    what: report.fields.what.repeat(50),
  });
  const raw = new TextDecoder('latin1').decode(bytes);
  assert.ok(raw.startsWith('%PDF-'));
  assert.ok((raw.match(/\/Type \/Page\b/g) ?? []).length > 1);
  const text = Array.from(
    raw.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g),
    (match) => match[1],
  ).join(' ');
  assert.ok(text.includes('No constituye una denuncia ni un dictamen.'));
  assert.ok(REPORT_NOTICE.includes('Reporte preliminar'));
});
