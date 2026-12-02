import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminLoading, AdminRequestError } from '../../components/admin/AdminRequestState';
import {
  DocumentFilters,
  type DocumentFilterValues,
} from '../../components/admin/DocumentFilters';
import { DocumentsTable } from '../../components/admin/DocumentsTable';
import { getAdminDocuments } from '../../services/admin-api';
import type { AdminDocumentsResponse } from '../../types/admin';

function safePage(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

type ListState =
  | { key: string; kind: 'ready'; response: AdminDocumentsResponse }
  | { key: string; kind: 'error'; error: unknown };

export function AdminDocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [listState, setListState] = useState<ListState | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const queryString = searchParams.toString();
  const page = safePage(searchParams.get('page'));
  const sortOrder = searchParams.get('sortOrder') === 'ASC' ? 'ASC' : 'DESC';
  const requestKey = `${queryString}:${refreshVersion}`;
  const currentState =
    listState?.key === requestKey ? listState : undefined;

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(queryString);
    getAdminDocuments({
      page: safePage(params.get('page')),
      limit: 10,
      search: params.get('search') || undefined,
      course: params.get('course') || undefined,
      from: params.get('from') || undefined,
      to: params.get('to') || undefined,
      sortBy: 'generatedAt',
      sortOrder: params.get('sortOrder') === 'ASC' ? 'ASC' : 'DESC',
    })
      .then((response) => {
        if (active) setListState({ key: requestKey, kind: 'ready', response });
      })
      .catch((error: unknown) => {
        if (active) setListState({ key: requestKey, kind: 'error', error });
      });
    return () => {
      active = false;
    };
  }, [queryString, requestKey]);

  const filterValues: DocumentFilterValues = {
    search: searchParams.get('search') ?? '',
    course: searchParams.get('course') ?? '',
    from: searchParams.get('from') ?? '',
    to: searchParams.get('to') ?? '',
  };

  function applyFilters(values: DocumentFilterValues) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
    }
    setSearchParams(params);
  }

  function toggleSort() {
    const params = new URLSearchParams(searchParams);
    params.set('sortOrder', sortOrder === 'DESC' ? 'ASC' : 'DESC');
    params.delete('page');
    setSearchParams(params);
  }

  function changePage(nextPage: number) {
    const params = new URLSearchParams(searchParams);
    if (nextPage === 1) params.delete('page');
    else params.set('page', String(nextPage));
    setSearchParams(params);
  }

  return (
    <div className="admin-page-stack">
      <section className="admin-page-intro">
        <div>
          <span className="admin-eyebrow">Records</span>
          <h2>Documents</h2>
          <p>Search, filter and review signed student documents.</p>
        </div>
        <button
          className="button button--secondary"
          type="button"
          onClick={() => setRefreshVersion((current) => current + 1)}
        >
          ↻ Refresh
        </button>
      </section>

      <section className="admin-panel admin-list-panel">
        <DocumentFilters
          key={queryString}
          values={filterValues}
          onApply={applyFilters}
          onClear={() => setSearchParams(new URLSearchParams())}
        />
        {!currentState ? (
          <AdminLoading label="Loading signed documents…" />
        ) : currentState.kind === 'error' ? (
          <AdminRequestError
            error={currentState.error}
            onRetry={() => setRefreshVersion((current) => current + 1)}
          />
        ) : currentState.response.data.length === 0 ? (
          <div className="admin-empty-state">
            <span aria-hidden="true">⌕</span>
            <h3>No documents found</h3>
            <p>Try adjusting your search or clearing the filters.</p>
          </div>
        ) : (
          <>
            <div className="admin-results-summary">
              <span>
                {currentState.response.meta.total.toLocaleString()} signed{' '}
                {currentState.response.meta.total === 1 ? 'document' : 'documents'}
              </span>
              <span>Page {currentState.response.meta.page} of {Math.max(1, currentState.response.meta.totalPages)}</span>
            </div>
            <DocumentsTable
              documents={currentState.response.data}
              sortOrder={sortOrder}
              onSort={toggleSort}
            />
            <nav className="admin-pagination" aria-label="Document pages">
              <button
                className="button button--secondary"
                type="button"
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
              >
                ← Previous
              </button>
              <span>
                Page {currentState.response.meta.page} of{' '}
                {Math.max(1, currentState.response.meta.totalPages)}
              </span>
              <button
                className="button button--secondary"
                type="button"
                disabled={
                  page >= currentState.response.meta.totalPages ||
                  currentState.response.meta.totalPages === 0
                }
                onClick={() => changePage(page + 1)}
              >
                Next →
              </button>
            </nav>
          </>
        )}
      </section>
    </div>
  );
}
