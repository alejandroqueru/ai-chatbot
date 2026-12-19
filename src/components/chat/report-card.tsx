import { useEffect, useRef, useState } from 'react';
import {
  REPORT_ATTRIBUTION,
  REPORT_FIELDS,
  REPORT_NOTICE,
  type PreliminaryReport,
} from '@/lib/report';
import { createReportPdf } from '@/lib/report-pdf';
import { Icon } from './icon';

export function ReportCard({ report }: { report: PreliminaryReport }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(report.fields);
  const [reviewed, setReviewed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const download = async () => {
    if (!reviewed || downloading) return;
    setDownloading(true);
    setError('');
    try {
      const bytes = await createReportPdf(fields);
      const url = URL.createObjectURL(
        new Blob([Uint8Array.from(bytes).buffer], { type: 'application/pdf' }),
      );
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `alba-reporte-preliminar-${new Date().toISOString().slice(0, 10)}.pdf`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(
        'No pudimos crear el PDF. Tus cambios siguen aquí; vuelve a intentarlo.',
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <section
        className="report-card"
        aria-label="Reporte preliminar disponible"
      >
        <div className="report-card-heading">
          <Icon name="report" />
          <strong>Tu reporte preliminar</strong>
        </div>
        <p>
          Organicé lo que compartiste. Revisa los hechos, completa lo que falte
          y corrige lo que necesites antes de descargarlo.
        </p>
        <p className="report-notice">{REPORT_NOTICE}</p>
        <button
          className="report-button"
          type="button"
          onClick={() => setOpen(true)}
        >
          Revisar y editar reporte
        </button>
      </section>
      <dialog
        ref={dialog}
        className="report-dialog"
        aria-label="Revisar y editar reporte preliminar"
        onCancel={() => setOpen(false)}
        onClose={() => setOpen(false)}
      >
        <div className="report-dialog-heading">
          <div>
            <span className="report-eyebrow">A TU RITMO</span>
            <h2>Revisa tu reporte</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Cerrar reporte"
            onClick={() => setOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="report-dialog-content">
          <p className="report-notice">{REPORT_NOTICE}</p>
          <p>
            <strong>{REPORT_ATTRIBUTION}</strong> Verifica cada campo. Puedes
            corregirlo y agregar nombres únicamente si tú lo decides al editar.
          </p>
          <p className="report-privacy">
            Las ediciones se mantienen solo mientras esta conversación esté
            abierta. No se envían a Gemini ni se guardan en el historial del
            navegador. El relato original del chat conserva su tratamiento
            habitual.
          </p>
          {REPORT_FIELDS.map(({ key, label, hint }) => (
            <label className="report-field" key={key}>
              <strong>{label}</strong>
              <span>{hint}</span>
              <textarea
                aria-label={label}
                rows={key === 'what' ? 5 : 3}
                maxLength={6000}
                value={fields[key]}
                onChange={(event) => {
                  setFields((previous) => ({
                    ...previous,
                    [key]: event.target.value,
                  }));
                  setReviewed(false);
                }}
              />
            </label>
          ))}
          <label className="report-review">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(event) => setReviewed(event.target.checked)}
            />
            <span>
              Revisé el contenido y entiendo que es un reporte preliminar, no
              una denuncia ni un dictamen.
            </span>
          </label>
          {error && (
            <p role="alert" className="report-download-error">
              {error}
            </p>
          )}
        </div>
        <div className="report-dialog-actions">
          <button
            type="button"
            className="report-button report-button--quiet"
            onClick={() => setOpen(false)}
          >
            Volver al chat
          </button>
          <button
            type="button"
            className="report-button"
            disabled={!reviewed || downloading}
            onClick={() => void download()}
          >
            <Icon name="download" />
            {downloading ? 'Preparando PDF…' : 'Descargar PDF'}
          </button>
        </div>
      </dialog>
    </>
  );
}
