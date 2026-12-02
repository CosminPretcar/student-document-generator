import { describe, expect, it } from 'vitest';
import { validateStudentForm } from './student-validation';

describe('validateStudentForm', () => {
  it('accepts Romanian names and optional observations', () => {
    expect(
      validateStudentForm({
        fullName: 'Ștefan Țepeș',
        email: 'madalina@example.com',
        course: 'Cătălin Șerbănescu',
        observations: 'ă â î ș ț Ă Â Î Ș Ț',
      }),
    ).toEqual({});
  });

  it('rejects missing required fields, malformed email, and oversized observations', () => {
    const errors = validateStudentForm({
      fullName: ' ',
      email: 'not-an-email',
      course: '',
      observations: 'x'.repeat(2001),
    });

    expect(errors).toMatchObject({
      fullName: expect.any(String),
      email: expect.any(String),
      course: expect.any(String),
      observations: expect.any(String),
    });
  });
});
