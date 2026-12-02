import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '../services/api';
import type { DocumentCreationResponse } from '../types/api';
import { StudentRegistrationPage } from './StudentRegistrationPage';

vi.mock('../services/api', () => ({
  ApiError: class ApiError extends Error {
    status: number;

    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  apiBlob: vi.fn(),
  apiRequest: vi.fn(),
}));

const apiRequestMock = vi.mocked(apiRequest);
const createdDocument: DocumentCreationResponse = {
  id: 'doc-123',
  accessToken: 'secure-document-token',
  status: 'DRAFT',
  generatedAt: '2025-01-01T10:00:00.000Z',
  student: {
    id: 'student-123',
    fullName: 'Ștefan Țepeș',
    email: 'stefan@example.com',
    course: 'Computer Science',
    observations: null,
  },
};

function renderRegistrationPage() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<StudentRegistrationPage />} />
        <Route path="/documents/:id" element={<p>Document page loaded</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function completeStudentForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Full name'), 'Ștefan Țepeș');
  await user.type(screen.getByLabelText('Email address'), 'stefan@example.com');
  await user.type(screen.getByLabelText('Course or program'), 'Computer Science');
}

describe('StudentRegistrationPage', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
    window.sessionStorage.clear();
  });

  it('validates required fields before making a request', async () => {
    const user = userEvent.setup();
    renderRegistrationPage();

    await user.click(screen.getByRole('button', { name: /generate document/i }));

    expect(await screen.findByText('Enter your full name.')).toBeInTheDocument();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('creates a document and navigates to its ID', async () => {
    apiRequestMock.mockResolvedValue(createdDocument as never);
    const user = userEvent.setup();
    renderRegistrationPage();

    await completeStudentForm(user);
    await user.click(screen.getByRole('button', { name: /generate document/i }));

    expect(await screen.findByText('Document page loaded')).toBeInTheDocument();
    expect(
      window.sessionStorage.getItem('student-document-access:doc-123'),
    ).toBe('secure-document-token');
    expect(apiRequestMock).toHaveBeenCalledWith(
      '/documents',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          fullName: 'Ștefan Țepeș',
          email: 'stefan@example.com',
          course: 'Computer Science',
          observations: '',
        }),
      }),
    );
  });

  it('prevents duplicate submissions while creation is pending', async () => {
    let resolveRequest: (value: DocumentCreationResponse) => void = () => undefined;
    apiRequestMock.mockReturnValue(
      new Promise<DocumentCreationResponse>((resolve) => {
        resolveRequest = resolve;
      }),
    );
    const user = userEvent.setup();
    renderRegistrationPage();
    await completeStudentForm(user);

    await user.dblClick(screen.getByRole('button', { name: /generate document/i }));
    expect(apiRequestMock).toHaveBeenCalledOnce();

    resolveRequest(createdDocument);
    expect(await screen.findByText('Document page loaded')).toBeInTheDocument();
  });

  it('displays the API error and permits retrying', async () => {
    apiRequestMock.mockRejectedValue(new ApiError('Document service unavailable', 503));
    const user = userEvent.setup();
    renderRegistrationPage();
    await completeStudentForm(user);

    await user.click(screen.getByRole('button', { name: /generate document/i }));

    expect(
      await screen.findByText('Document service unavailable'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /generate document/i })).toBeEnabled();
  });
});
