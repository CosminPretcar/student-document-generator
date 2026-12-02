import { useEffect, useRef, useState } from 'react';
import SignaturePad from 'react-signature-canvas';
import type SignaturePadRef from 'react-signature-canvas';
import { ApiError, apiRequest } from '../services/api';
import type { SignatureUploadResponse } from '../types/api';
import {
  MAX_SIGNATURE_FILE_SIZE,
  MAX_SIGNATURE_HEIGHT,
  MAX_SIGNATURE_PIXELS,
  MAX_SIGNATURE_WIDTH,
} from '../utils/signature-validation';
import { Button } from './Button';
import { Feedback } from './Feedback';
import { LoadingSpinner } from './LoadingSpinner';

const SignaturePadComponent =
  (SignaturePad as typeof SignaturePad & { default?: typeof SignaturePad }).default ??
  SignaturePad;

type SignatureStep = 'draw' | 'preview' | 'confirm' | 'complete';

interface SignatureCanvasProps {
  documentId: string;
  disabled?: boolean;
  onUploaded: () => void;
  onSubmittingChange?: (isSubmitting: boolean) => void;
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('The signature image could not be created.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

function validateCanvasOutput(canvas: HTMLCanvasElement, blob: Blob): string | null {
  if (
    canvas.width < 1 ||
    canvas.height < 1 ||
    canvas.width > MAX_SIGNATURE_WIDTH ||
    canvas.height > MAX_SIGNATURE_HEIGHT ||
    canvas.width * canvas.height > MAX_SIGNATURE_PIXELS
  ) {
    return 'The signature image dimensions exceed the allowed limits.';
  }
  if (blob.type !== 'image/png') {
    return 'The signature could not be exported as a PNG image.';
  }
  if (blob.size < 1 || blob.size > MAX_SIGNATURE_FILE_SIZE) {
    return 'The signature image must be 5 MB or smaller.';
  }
  return null;
}

function uploadErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'This document access token is missing or invalid. Start a new document request to receive a valid access token.';
  }
  if (error instanceof ApiError) return error.message;
  return error instanceof Error
    ? error.message
    : 'We could not upload your signature. Please try again.';
}

export function SignatureCanvas({
  documentId,
  disabled = false,
  onUploaded,
  onSubmittingChange,
}: SignatureCanvasProps) {
  const signaturePadRef = useRef<SignaturePadRef | null>(null);
  const uploadInProgress = useRef(false);
  const [step, setStep] = useState<SignatureStep>('draw');
  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const busy = disabled || isPreparing || isUploading || step === 'complete';

  function redraw() {
    signaturePadRef.current?.clear();
    setSignatureBlob(null);
    setPreviewUrl(null);
    setError(null);
    setStep('draw');
  }

  async function preparePreview() {
    if (busy) return;
    const pad = signaturePadRef.current;
    if (!pad || pad.isEmpty()) {
      setError('Draw your signature in the box before previewing it.');
      return;
    }

    setError(null);
    setIsPreparing(true);
    try {
      const trimmedCanvas = pad.getTrimmedCanvas();
      const blob = await canvasToPng(trimmedCanvas);
      const validationError = validateCanvasOutput(trimmedCanvas, blob);
      if (validationError) {
        setError(validationError);
        return;
      }

      setSignatureBlob(blob);
      setPreviewUrl(URL.createObjectURL(blob));
      setStep('preview');
    } catch (prepareError) {
      setError(
        prepareError instanceof Error
          ? prepareError.message
          : 'The signature preview could not be created.',
      );
    } finally {
      setIsPreparing(false);
    }
  }

  async function submitSignature() {
    if (
      !signatureBlob ||
      busy ||
      uploadInProgress.current
    ) {
      return;
    }

    uploadInProgress.current = true;
    setIsUploading(true);
    setError(null);
    onSubmittingChange?.(true);
    const formData = new FormData();
    formData.append('signature', signatureBlob, 'drawn-signature.png');

    try {
      await apiRequest<SignatureUploadResponse>(
        `/documents/${encodeURIComponent(documentId)}/signature`,
        { method: 'POST', body: formData },
      );
      setStep('complete');
      setSignatureBlob(null);
      onUploaded();
    } catch (uploadError) {
      setError(uploadErrorMessage(uploadError));
    } finally {
      uploadInProgress.current = false;
      setIsUploading(false);
      onSubmittingChange?.(false);
    }
  }

  return (
    <section className="signature-card canvas-signature-card" aria-labelledby="canvas-signature-title">
      <div className="section-heading">
        <span className="section-heading__eyebrow">Draw your signature</span>
        <h2 id="canvas-signature-title">Sign on screen</h2>
        <p>
          Use your mouse, touchscreen, or stylus to sign in the box below.
        </p>
      </div>

      {error && <Feedback variant="error">{error}</Feedback>}

      {step === 'draw' && (
        <>
          <div className="signature-canvas-frame">
            <SignaturePadComponent
              ref={signaturePadRef}
              backgroundColor="rgba(0,0,0,0)"
              penColor="#14284b"
              minWidth={1.5}
              maxWidth={3}
              velocityFilterWeight={0.7}
              canvasProps={{
                className: 'signature-canvas-pad',
                role: 'img',
                'aria-label': 'Signature drawing area',
              }}
              onBegin={() => setError(null)}
            />
          </div>
          <p className="signature-canvas-hint">
            Sign using a steady stroke. The background stays transparent.
          </p>
          <div className="signature-canvas-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={redraw}
              disabled={busy}
            >
              Clear signature
            </Button>
            <Button
              type="button"
              onClick={() => void preparePreview()}
              disabled={busy}
            >
              Preview signature
            </Button>
          </div>
        </>
      )}

      {(step === 'preview' || step === 'confirm') && previewUrl && (
        <>
          {step === 'confirm' ? (
            <p className="signature-confirmation" role="status">
              Confirm that this is the signature you want to add. The document
              will be signed once you continue.
            </p>
          ) : (
            <p className="signature-canvas-hint">
              Preview your signature before adding it to the document.
            </p>
          )}
          <div className="signature-canvas-preview">
            <img src={previewUrl} alt="Preview of your drawn signature" />
          </div>
          <div className="signature-canvas-actions">
            {step === 'preview' ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={redraw}
                  disabled={busy}
                >
                  Redraw
                </Button>
                <Button
                  type="button"
                  onClick={() => setStep('confirm')}
                  disabled={busy}
                >
                  Continue to confirmation
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep('preview')}
                  disabled={busy}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => void submitSignature()}
                  disabled={busy || !signatureBlob}
                >
                  {isUploading ? 'Signing…' : 'Confirm signature and sign'}
                </Button>
              </>
            )}
          </div>
        </>
      )}

      {step === 'complete' && (
        <LoadingSpinner label="Signature submitted. Updating your document…" />
      )}
      {isPreparing && (
        <LoadingSpinner label="Preparing signature preview…" compact />
      )}
    </section>
  );
}
