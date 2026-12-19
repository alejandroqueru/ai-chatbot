import {
  REPORT_ATTRIBUTION,
  REPORT_FIELDS,
  REPORT_NOTICE,
  type ReportFields,
} from './report';

/** Lazy-loaded only after the person reviews and requests the download. */
export async function createReportPdf(
  fields: ReportFields,
): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const margin = 22;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const bottom = 274;
  let y = 25;
  const paragraph = (text: string, size: number, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const lines: string[] = doc.splitTextToSize(text, width);
    const lineHeight = size * 0.48;
    for (const line of lines) {
      if (y + lineHeight > bottom) {
        doc.addPage();
        y = 25;
      }
      doc.text(line, margin, y);
      y += lineHeight;
    }
    y += 4;
  };
  doc.setTextColor(52, 56, 48);
  paragraph('alba. | Reporte preliminar', 20, true);
  paragraph(REPORT_NOTICE, 10);
  paragraph(REPORT_ATTRIBUTION, 11, true);
  paragraph(
    'Documento revisado por la persona usuaria antes de su descarga. Su contenido no ha sido verificado de forma independiente.',
    10,
  );
  y += 3;
  for (const { key, label } of REPORT_FIELDS) {
    // Keep the heading together with at least one line of its content.
    if (y + 22 > bottom) {
      doc.addPage();
      y = 25;
    }
    paragraph(label, 12, true);
    paragraph(fields[key].trim() || 'No indicado por la persona usuaria.', 11);
    y += 3;
  }
  paragraph(REPORT_NOTICE, 10);
  const count = doc.getNumberOfPages();
  for (let page = 1; page <= count; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(105, 112, 95);
    doc.text(`Alba - Reporte preliminar | ${page} / ${count}`, margin, 287);
  }
  return new Uint8Array(doc.output('arraybuffer'));
}
