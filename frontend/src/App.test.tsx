import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppLayout } from './components/AppLayout';
import { AppRoutes } from './App';

describe('application routes', () => {
  it('renders the not-found page for unknown paths', () => {
    render(
      <MemoryRouter initialEntries={['/unknown-route']}>
        <AppLayout>
          <AppRoutes />
        </AppLayout>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: 'This page isn’t here.' }),
    ).toBeInTheDocument();
  });
});
