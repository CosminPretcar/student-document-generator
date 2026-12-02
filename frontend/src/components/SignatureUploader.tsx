import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { ApiError, apiRequest } from '../services/api';
import type { SignatureUploadResponse } from '../types/api';
import { validateSignatureFile } from '../utils/signature-validation';
import { Button } from './Button';
import { Feedback } from './Feedback';

interface SignatureUploaderProps {
  documentId: string;
  disabled?: boolean;
  onUploaded: () => void;
  onSubmittingChange?: (isSubmitting: boolean) => void;
}

export function SignatureUploader({
  documentId,
  disabled = false,
  onUploaded,
  onSubmittingChange,
}: SignatureUploaderProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadInProgress = useRef(false);
  const validationSequence = useRef(0);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  async function selectFile(candidate?: File) {
    if (!candidate) return;
    const sequence = ++validationSequence.current;
    setFile(null);
    setPreviewUrl(null);
    setError(null);
    setSuccess(null);
    setIsValidating(true);
    const validationError = await validateSignatureFile(candidate);
    if (sequence !== validationSequence.current) return;
    setIsValidating(false);
    if (validationError) {
      setError(validationError);
      return;
    }
    setFile(candidate);
    setPreviewUrl(URL.createObjectURL(candidate));
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    void selectFile(selected);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    void selectFile(event.dataTransfer.files[0]);
  }

  function onDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(true);
  }

  async function uploadSignature(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || uploadInProgress.current || disabled) return;

    uploadInProgress.current = true;
    setIsUploading(true);
    onSubmittingChange?.(true);
    setError(null);
    setSuccess(null);
    const formData = new FormData();
    formData.append('signature', file);

    try {
      await apiRequest<SignatureUploadResponse>(
        `/documents/${documentId}/signature`,
        { method: 'POST', body: formData },
      );
      setFile(null);
      setPreviewUrl(null);
      setSuccess('Your signature was added and the document is now signed.');
      onUploaded();
    } catch (uploadError) {
      setError(
        uploadError instanceof ApiError && uploadError.status === 401
          ? 'This document access token is missing or invalid. Start a new document request to receive a valid access token.'
          : uploadError instanceof ApiError
            ? uploadError.message
          : 'We could not upload your signature. Please try again.',
      );
    } finally {
      uploadInProgress.current = false;
      setIsUploading(false);
      onSubmittingChange?.(false);
    }
  }

  const busy = disabled || isValidating || isUploading;

  return (
    <section className="signature-card" aria-labelledby="signature-heading">
      <div className="section-heading">
        <span className="section-heading__eyebrow">Last step</span>
        <h2 id="signature-heading">Add your signature</h2>
        <p>Upload an image of your signature to complete the document.</p>
      </div>

      {success && <Feedback variant="success">{success}</Feedback>}
      {error && <Feedback variant="error">{error}</Feedback>}

      <form onSubmit={uploadSignature}>
        <div
          className={`upload-dropzone${isDragging ? ' upload-dropzone--active' : ''}`}
          onDragOver={onDragOver}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={fileInputRef}
            id="signature-file"
            className="visually-hidden"
            type="file"
            accept="image/png,image/jpeg"
            aria-label="Choose signature image"
            onChange={onInputChange}
            disabled={busy}
          />
          {previewUrl ? (
            <div className="signature-preview">
              <img src={previewUrl} alt="Selected signature preview" />
              <div className="signature-preview__details">
                <strong>{file?.name}</strong>
                <span>
                  {file ? `${(file.size / 1024).toFixed(0)} KB` : ''}
                </span>
              </div>
              <Button
                type="button"
                variant="secondary"
                className="button--small"
                onClick={() => {
                  setFile(null);
                  setPreviewUrl(null);
                  setError(null);
                }}
                disabled={busy}
              >
                Remove image
              </Button>
            </div>
          ) : (
            <div className="upload-empty">
              <span className="upload-empty__icon" aria-hidden="true">
                ↑
              </span>
              <strong>Drop your signature image here</strong>
              <span>or choose a file from your device</span>
              <Button
                type="button"
                variant="secondary"
                className="button--small"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
              >
                Choose image
              </Button>
              <span className="upload-hint">
                PNG or JPEG · up to 5 MB · maximum 3000 × 1500 px
              </span>
            </div>
          )}
        </div>

        <Button
          type="submit"
          className="signature-submit"
          disabled={!file || busy}
        >
          {isValidating
            ? 'Checking image…'
            : isUploading
              ? 'Uploading signature…'
              : 'Confirm and sign'}
        </Button>
      </form>
    </section>
  );
}
