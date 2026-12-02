import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/Button';
import { Feedback } from '../components/Feedback';
import { ProgressSteps } from '../components/ProgressSteps';
import { ApiError, apiRequest } from '../services/api';
import type { DocumentCreationResponse, StudentFormData } from '../types/api';
import { storeDocumentAccessToken } from '../utils/document-access-token';
import {
  validateStudentForm,
  type StudentField,
  type StudentFieldErrors,
} from '../utils/student-validation';

const INITIAL_VALUES: StudentFormData = {
  fullName: '',
  email: '',
  course: '',
  observations: '',
};

export function StudentRegistrationPage() {
  const navigate = useNavigate();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState<StudentFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);

  function updateField(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = event.currentTarget;
    const field = name as StudentField;
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setSubmitError(null);
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const validationErrors = validateStudentForm(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    submitting.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    const payload: StudentFormData = {
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      course: values.course.trim(),
      observations: values.observations.trim(),
    };

    try {
      const result = await apiRequest<DocumentCreationResponse>('/documents', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!result?.id || !result.accessToken) {
        throw new Error('The server did not return the document access details.');
      }
      storeDocumentAccessToken(result.id, result.accessToken);
      navigate(`/documents/${encodeURIComponent(result.id)}`);
    } catch (error) {
      setSubmitError(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'We could not create your document. Please try again.',
      );
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  function fieldError(field: StudentField) {
    return errors[field] ? (
      <span className="field-error" id={`${field}-error`}>
        {errors[field]}
      </span>
    ) : null;
  }

  return (
    <div className="page-stack">
      <ProgressSteps currentStep={1} />

      <section className="page-intro">
        <span className="eyebrow">Student document request</span>
        <h1>Your document, made simple.</h1>
        <p>
          Share a few details and we’ll prepare your student document for review
          and signature.
        </p>
      </section>

      <div className="registration-grid">
        <section className="surface-card registration-card">
          <div className="section-heading">
            <span className="section-heading__eyebrow">Step 1 of 3</span>
            <h2>Student information</h2>
            <p>Enter your details as you’d like them to appear on the document.</p>
          </div>

          {submitError && <Feedback variant="error">{submitError}</Feedback>}

          <form className="student-form" noValidate onSubmit={submitForm}>
            <div className="form-field">
              <label htmlFor="fullName">Full name</label>
              <input
                autoComplete="name"
                id="fullName"
                name="fullName"
                type="text"
                value={values.fullName}
                onChange={updateField}
                placeholder="e.g. Alex Morgan"
                maxLength={150}
                required
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'fullName-error' : undefined}
              />
              {fieldError('fullName')}
            </div>

            <div className="form-field">
              <label htmlFor="email">Email address</label>
              <input
                autoComplete="email"
                id="email"
                name="email"
                type="email"
                value={values.email}
                onChange={updateField}
                placeholder="you@example.com"
                maxLength={255}
                required
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
              />
              {fieldError('email')}
            </div>

            <div className="form-field form-field--wide">
              <label htmlFor="course">Course or program</label>
              <input
                autoComplete="organization-title"
                id="course"
                name="course"
                type="text"
                value={values.course}
                onChange={updateField}
                placeholder="e.g. Computer Science"
                maxLength={150}
                required
                aria-invalid={Boolean(errors.course)}
                aria-describedby={errors.course ? 'course-error' : undefined}
              />
              {fieldError('course')}
            </div>

            <div className="form-field form-field--wide">
              <div className="label-row">
                <label htmlFor="observations">Additional information</label>
                <span className="field-optional">Optional</span>
              </div>
              <textarea
                id="observations"
                name="observations"
                value={values.observations}
                onChange={updateField}
                placeholder="Add any details you’d like included in your document."
                maxLength={2000}
                rows={4}
                aria-invalid={Boolean(errors.observations)}
                aria-describedby={
                  errors.observations
                    ? 'observations-error observations-count'
                    : 'observations-count'
                }
              />
              <div className="field-meta">
                {fieldError('observations')}
                <span id="observations-count">
                  {values.observations.length}/2000
                </span>
              </div>
            </div>

            <div className="form-actions form-field--wide">
              <p className="privacy-note">
                <span aria-hidden="true">⌑</span>
                Your information is used to prepare this document.
              </p>
              <Button type="submit" className="generate-button" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <span className="button-spinner" aria-hidden="true" />
                    Preparing document…
                  </>
                ) : (
                  <>
                    Generate document <span aria-hidden="true">→</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        </section>

        <aside className="guide-card" aria-labelledby="guide-title">
          <span className="guide-card__icon" aria-hidden="true">
            ✓
          </span>
          <span className="section-heading__eyebrow">A clear, simple process</span>
          <h2 id="guide-title">What happens next?</h2>
          <ol className="guide-list">
            <li>
              <span className="guide-list__number">1</span>
              <span>
                <strong>We prepare your document</strong>
                <span>Your details are placed into a downloadable PDF.</span>
              </span>
            </li>
            <li>
              <span className="guide-list__number">2</span>
              <span>
                <strong>Review it carefully</strong>
                <span>Check your information before adding a signature.</span>
              </span>
            </li>
            <li>
              <span className="guide-list__number">3</span>
              <span>
                <strong>Sign and save</strong>
                <span>Upload your signature image and download the final PDF.</span>
              </span>
            </li>
          </ol>
          <div className="guide-card__note">
            <span aria-hidden="true">i</span>
            <p>You can review your document before you decide to sign it.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
