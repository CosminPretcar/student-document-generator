import type { StudentFormData } from '../types/api';

export type StudentField = keyof StudentFormData;
export type StudentFieldErrors = Partial<Record<StudentField, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateStudentForm(
  values: StudentFormData,
): StudentFieldErrors {
  const errors: StudentFieldErrors = {};
  const fullName = values.fullName.trim();
  const email = values.email.trim();
  const course = values.course.trim();
  const observations = values.observations.trim();

  if (!fullName) errors.fullName = 'Enter your full name.';
  else if (fullName.length > 150) {
    errors.fullName = 'Full name must be 150 characters or fewer.';
  }

  if (!email) errors.email = 'Enter your email address.';
  else if (email.length > 255 || !EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address (maximum 255 characters).';
  }

  if (!course) errors.course = 'Enter your course.';
  else if (course.length > 150) {
    errors.course = 'Course must be 150 characters or fewer.';
  }

  if (observations.length > 2000) {
    errors.observations = 'Observations must be 2000 characters or fewer.';
  }
  return errors;
}
