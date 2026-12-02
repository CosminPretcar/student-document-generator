import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/Button';
import { Feedback } from '../components/Feedback';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ProgressSteps } from '../components/ProgressSteps';
import { SignatureUploader } from '../components/SignatureUploader';
import { ApiError, apiBlob, apiRequest } from '../services/api';
import type { DocumentDetailResponse } from '../types/api';

type DocumentLoadState =
  | { key: string; kind: 'ready'; document: DocumentDetailResponse; pdfUrl: string }
  | { key: string; kind: 'error'; message: string };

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

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'This document access token is missing or invalid. Start a new document request to receive a valid access token.';
  }
  if (error instanceof ApiError) return error.message;
  return error instanceof Error
    ? error.message
    : 'We could not load this document. Please try again.';
}

export function DocumentPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [loadState, setLoadState] = useState<DocumentLoadState | null>(null);
  const [signatureSuccess, setSignatureSuccess] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const downloadInProgress = useRef(false);
  const requestKey = `${id}:${refreshVersion}`;
  const currentState =
    loadState?.key === requestKey ? loadState : undefined;

  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;

    Promise.all([
      apiRequest<DocumentDetailResponse>(`/documents/${encodeURIComponent(id)}`),
      apiBlob(`/documents/${encodeURIComponent(id)}/pdf`),
    ])
      .then(([document, pdf]) => {
        if (!active) return;
        if (!document) {
          throw new Error('The server did not return document details.');
        }
        objectUrl = URL.createObjectURL(pdf);
        setLoadState({
          key: requestKey,
          kind: 'ready',
          document,
          pdfUrl: objectUrl,
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadState({
          key: requestKey,
          kind: 'error',
          message: errorMessage(error),
        });
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, requestKey]);

  async function downloadPdf() {
    if (!currentState || currentState.kind !== 'ready' || downloadInProgress.current) {
      return;
    }
    downloadInProgress.current = true;
    setIsDownloading(true);
    setDownloadError(null);
    let temporaryUrl: string | undefined;

    try {
      const blob = await apiBlob(`/documents/${encodeURIComponent(id)}/pdf`);
      temporaryUrl = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = temporaryUrl;
      anchor.download = `student-document-${id}.pdf`;
      anchor.style.display = 'none';
      window.document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => {
        if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
      }, 1000);
    } catch (error) {
      if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
      setDownloadError(errorMessage(error));
    } finally {
      downloadInProgress.current = false;
      setIsDownloading(false);
    }
  }

  function refreshAfterSignature() {
    setSignatureSuccess(true);
    setRefreshVersion((version) => version + 1);
  }

  if (!currentState) {
    return (
      <div className="page-stack">
        <LoadingSpinner label="Loading your document…" />
      </div>
    );
  }

  if (currentState.kind === 'error') {
    return (
      <div className="page-stack">
        <section className="error-panel surface-card">
          <span className="error-panel__icon" aria-hidden="true">
            !
          </span>
          <span className="eyebrow">Document unavailable</span>
          <h1>We couldn’t open this document.</h1>
          <p>{currentState.message}</p>
          <div className="error-panel__actions">
            <Button type="button" variant="secondary" onClick={() => setRefreshVersion((value) => value + 1)}>
              Try again
            </Button>
            <Link className="text-link" to="/">
              Start a new request
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const { document, pdfUrl } = currentState;
  const isSigned = document.status === 'SIGNED';

  return (
    <div className="page-stack">
      <ProgressSteps currentStep={isSigned ? 3 : 2} completeAll={isSigned} />

      <section className="page-intro document-intro">
        <span className="eyebrow">Your student document</span>
        <div className="document-title-row">
          <div>
            <h1>{isSigned ? 'Your document is complete.' : 'Review your document.'}</h1>
            <p>
              {isSigned
                ? 'Your signed document is ready to download.'
                : 'Check your details, then add your signature when you’re ready.'}
            </p>
          </div>
          <span className={`status-pill status-pill--${isSigned ? 'signed' : 'draft'}`}>
            <span aria-hidden="true" />
            {document.status}
          </span>
        </div>
      </section>

      {signatureSuccess && isSigned && (
        <Feedback variant="success">
          Signature uploaded successfully. Your signed document is ready.
        </Feedback>
      )}

      <div className="document-grid">
        <section className="pdf-card surface-card" aria-labelledby="preview-title">
          <div className="pdf-card__header">
            <div>
              <h2 id="preview-title">Document preview</h2>
              <p>Review the PDF before downloading or signing.</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="download-button"
              onClick={() => void downloadPdf()}
              disabled={isDownloading}
            >
              {isDownloading ? 'Preparing…' : '↓  Download PDF'}
            </Button>
          </div>
          {downloadError && <Feedback variant="error">{downloadError}</Feedback>}
          <iframe
            className="pdf-frame"
            src={pdfUrl}
            title={`PDF preview for document ${document.id}`}
          />
        </section>

        <aside className="document-sidebar">
          <section className="surface-card detail-card" aria-labelledby="details-title">
            <div className="section-heading">
              <span className="section-heading__eyebrow">Document details</span>
              <h2 id="details-title">Student information</h2>
            </div>
            <dl className="detail-list">
              <div>
                <dt>Full name</dt>
                <dd>{document.student.fullName}</dd>
              </div>
              <div>
                <dt>Email address</dt>
                <dd>{document.student.email}</dd>
              </div>
              <div>
                <dt>Course</dt>
                <dd>{document.student.course}</dd>
              </div>
              {document.student.observations && (
                <div>
                  <dt>Additional information</dt>
                  <dd className="detail-list__observations">
                    {document.student.observations}
                  </dd>
                </div>
              )}
              <div>
                <dt>Generated</dt>
                <dd>{formatDate(document.generatedAt)}</dd>
              </div>
              {isSigned && (
                <div>
                  <dt>Signed</dt>
                  <dd>{formatDate(document.signedAt)}</dd>
                </div>
              )}
            </dl>
          </section>

          {isSigned ? (
            <section className="signed-card" aria-labelledby="signed-title">
              <span className="signed-card__icon" aria-hidden="true">
                ✓
              </span>
              <h2 id="signed-title">Document signed</h2>
              <p>Your signed PDF is ready. You can download another copy any time.</p>
              <Button
                type="button"
                className="signed-card__button"
                onClick={() => void downloadPdf()}
                disabled={isDownloading}
              >
                {isDownloading ? 'Preparing…' : 'Download signed PDF'}
              </Button>
            </section>
          ) : (
            <SignatureUploader
              documentId={document.id}
              onUploaded={refreshAfterSignature}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
