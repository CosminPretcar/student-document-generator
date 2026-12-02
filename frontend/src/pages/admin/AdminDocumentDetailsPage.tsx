import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { Feedback } from '../../components/Feedback';
import {
  AdminLoading,
  AdminRequestError,
} from '../../components/admin/AdminRequestState';
import {
  getAdminDocument,
  getAdminPdf,
  getAdminSignature,
} from '../../services/admin-api';
import { ApiError } from '../../services/api';
import type { AdminDocumentDetails } from '../../types/admin';
import { downloadBlob } from '../../utils/download-blob';

type DetailsState =
  | {
      key: string;
      kind: 'ready';
      document: AdminDocumentDetails;
      pdfUrl: string;
      signatureUrl?: string;
      signatureError?: unknown;
    }
  | { key: string; kind: 'error'; error: unknown };

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: 'long',
        timeStyle: 'short',
      }).format(date);
}

export function AdminDocumentDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [state, setState] = useState<DetailsState | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<unknown>(null);
  const downloadInProgress = useRef(false);
  const currentState = state?.key === id ? state : undefined;

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];

    async function load() {
      try {
        const document = await getAdminDocument(id);
        const pdf = await getAdminPdf(id);
        if (pdf.type && pdf.type !== 'application/pdf') {
          throw new ApiError('The server did not return a PDF document.', 502);
        }
        const pdfUrl = URL.createObjectURL(pdf);
        objectUrls.push(pdfUrl);

        let signatureUrl: string | undefined;
        let signatureError: unknown;
        if (document.status === 'SIGNED') {
          try {
            const signature = await getAdminSignature(id);
            if (
              signature.type !== 'image/png' &&
              signature.type !== 'image/jpeg'
            ) {
              throw new ApiError('The server returned an invalid signature image.', 502);
            }
            signatureUrl = URL.createObjectURL(signature);
            objectUrls.push(signatureUrl);
          } catch (error) {
            signatureError = error;
          }
        }

        if (active) {
          setState({
            key: id,
            kind: 'ready',
            document,
            pdfUrl,
            signatureUrl,
            signatureError,
          });
        }
      } catch (error) {
        if (active) setState({ key: id, kind: 'error', error });
      }
    }
    void load();

    return () => {
      active = false;
      for (const objectUrl of objectUrls) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  async function downloadPdf() {
    if (
      !currentState ||
      currentState.kind !== 'ready' ||
      currentState.document.status !== 'SIGNED' ||
      downloadInProgress.current
    ) {
      return;
    }
    downloadInProgress.current = true;
    setIsDownloading(true);
    setDownloadError(null);
    try {
      const pdf = await getAdminPdf(id);
      if (pdf.type && pdf.type !== 'application/pdf') {
        throw new ApiError('The server did not return a PDF document.', 502);
      }
      downloadBlob(pdf, `student-document-${id}.pdf`);
    } catch (error) {
      setDownloadError(error);
    } finally {
      downloadInProgress.current = false;
      setIsDownloading(false);
    }
  }

  if (!currentState) return <AdminLoading label="Loading document details…" />;
  if (currentState.kind === 'error') {
    return <AdminRequestError error={currentState.error} />;
  }

  const { document } = currentState;
  const isSigned = document.status === 'SIGNED';

  return (
    <div className="admin-page-stack">
      <section className="admin-page-intro admin-detail-intro">
        <div>
          <Link className="admin-back-link" to="/admin/documents">
            ← Back to documents
          </Link>
          <span className="admin-eyebrow">Document record</span>
          <h2>{document.student.fullName}</h2>
          <p>Document ID <span className="admin-document-id">{document.id}</span></p>
        </div>
        <div className="admin-detail-actions">
          <span className={`admin-status${isSigned ? ' admin-status--signed' : ' admin-status--draft'}`}>
            <span aria-hidden="true" />
            {document.status}
          </span>
          <Button
            type="button"
            variant="primary"
            onClick={() => void downloadPdf()}
            disabled={!isSigned || isDownloading}
          >
            {isDownloading ? 'Preparing…' : '↓ Download PDF'}
          </Button>
        </div>
      </section>

      {Boolean(downloadError) && (
        <AdminRequestError error={downloadError} />
      )}

      <div className="admin-detail-grid">
        <section className="admin-panel admin-preview-panel">
          <div className="admin-panel__heading">
            <div>
              <span className="admin-eyebrow">PDF document</span>
              <h2>Preview</h2>
            </div>
          </div>
          <iframe
            className="admin-pdf-frame"
            src={currentState.pdfUrl}
            title={`PDF preview for document ${document.id}`}
          />
        </section>

        <aside className="admin-detail-sidebar">
          <section className="admin-panel">
            <div className="admin-panel__heading">
              <div>
                <span className="admin-eyebrow">Student record</span>
                <h2>Information</h2>
              </div>
            </div>
            <dl className="admin-detail-list">
              <div><dt>Full name</dt><dd>{document.student.fullName}</dd></div>
              <div><dt>Email</dt><dd>{document.student.email}</dd></div>
              <div><dt>Course</dt><dd>{document.student.course}</dd></div>
              <div><dt>Generated</dt><dd>{formatDate(document.generatedAt)}</dd></div>
              <div><dt>Signed</dt><dd>{formatDate(document.signedAt)}</dd></div>
              <div><dt>Status</dt><dd>{document.status}</dd></div>
              {document.student.observations && (
                <div>
                  <dt>Observations</dt>
                  <dd className="admin-observations">{document.student.observations}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="admin-panel admin-signature-panel">
            <div className="admin-panel__heading">
              <div>
                <span className="admin-eyebrow">Signature</span>
                <h2>Signature preview</h2>
              </div>
            </div>
            {!isSigned ? (
              <Feedback variant="info">This document has not been signed.</Feedback>
            ) : currentState.signatureUrl ? (
              <div className="admin-signature-preview">
                <img
                  src={currentState.signatureUrl}
                  alt={`Signature for ${document.student.fullName}`}
                />
              </div>
            ) : currentState.signatureError ? (
              <Feedback variant="error">
                Signature preview is unavailable. The signature may be missing from storage.
              </Feedback>
            ) : (
              <p className="admin-muted">No signature image is available.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
