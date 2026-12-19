export const REPORT_REQUEST =
  'Quiero que prepares un reporte preliminar con lo que he contado en esta conversación, sin nombres y para revisarlo antes de descargarlo.';

export const REPORT_NOTICE =
  'Reporte preliminar generado por una herramienta automatizada de orientación. No constituye una denuncia ni un dictamen.';

export const REPORT_ATTRIBUTION = 'Según lo relatado por la persona usuaria.';

export const REPORT_FIELDS = [
  {
    key: 'what',
    label: 'Qué pasó',
    hint: 'Conductas descritas en tercera persona, sin calificativos.',
  },
  {
    key: 'when',
    label: 'Cuándo',
    hint: 'Fechas o período y si la situación se repitió.',
  },
  {
    key: 'where',
    label: 'Dónde',
    hint: 'Lugar o medio: oficina, reunión, chat, correo…',
  },
  {
    key: 'participants',
    label: 'Quiénes participaron',
    hint: 'Por rol, sin nombres: jefatura directa, compañero de equipo…',
  },
  {
    key: 'witnesses',
    label: 'Testigos',
    hint: 'Si se mencionaron testigos y sus roles.',
  },
  {
    key: 'evidence',
    label: 'Evidencias mencionadas',
    hint: 'Solo correos, mensajes u otros registros que la persona dice tener.',
  },
  {
    key: 'suggestedChannels',
    label: 'Instancias sugeridas',
    hint: 'Únicamente las que Alba recomendó durante esta conversación.',
  },
] as const;

export type ReportField = (typeof REPORT_FIELDS)[number]['key'];
export type ReportFields = Record<ReportField, string>;
export interface PreliminaryReport {
  type: 'alba_report';
  version: 1;
  fields: ReportFields;
}

/** Reports travel as text inside the existing { reply, sessionId } contract. */
export function parseReport(content: string): PreliminaryReport | null {
  const raw = content
    .trim()
    .replace(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i, '$1');
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !value ||
    typeof value !== 'object' ||
    !('type' in value) ||
    value.type !== 'alba_report'
  )
    return null;
  if (
    !('version' in value) ||
    value.version !== 1 ||
    !('fields' in value) ||
    !value.fields ||
    typeof value.fields !== 'object'
  )
    return null;
  const fields = value.fields as Record<string, unknown>;
  if (
    !REPORT_FIELDS.every(
      ({ key }) =>
        typeof fields[key] === 'string' &&
        fields[key].trim().length > 0 &&
        fields[key].length <= 6000,
    )
  )
    return null;
  return {
    type: 'alba_report',
    version: 1,
    fields: Object.fromEntries(
      REPORT_FIELDS.map(({ key }) => [key, (fields[key] as string).trim()]),
    ) as ReportFields,
  };
}

export function isReportEnvelope(content: string): boolean {
  return /"type"\s*:\s*"alba_report"/.test(content);
}

export const REPORT_HISTORY_PLACEHOLDER =
  'Se preparó un reporte preliminar para revisión. Su contenido y sus ediciones no se conservan en el historial del navegador. Puedes solicitar uno nuevo.';
