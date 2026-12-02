import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DocumentsTable } from '../../components/admin/DocumentsTable';
import {
  AdminLoading,
  AdminRequestError,
} from '../../components/admin/AdminRequestState';
import { StatCard } from '../../components/admin/StatCard';
import {
  getAdminDashboardStats,
  getAdminDocuments,
} from '../../services/admin-api';
import type {
  AdminDashboardStats,
  AdminDocumentListItem,
} from '../../types/admin';

type DashboardState =
  | { kind: 'ready'; stats: AdminDashboardStats; documents: AdminDocumentListItem[] }
  | { kind: 'error'; error: unknown };

export function AdminDashboardPage() {
  const [state, setState] = useState<DashboardState | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      getAdminDashboardStats(),
      getAdminDocuments({
        page: 1,
        limit: 5,
        sortBy: 'generatedAt',
        sortOrder: 'DESC',
      }),
    ])
      .then(([stats, documents]) => {
        if (active) {
          setState({ kind: 'ready', stats, documents: documents.data });
        }
      })
      .catch((error: unknown) => {
        if (active) setState({ kind: 'error', error });
      });

    return () => {
      active = false;
    };
  }, [retry]);

  if (!state) return <AdminLoading label="Loading dashboard…" />;
  if (state.kind === 'error') {
    return (
      <AdminRequestError
        error={state.error}
        onRetry={() => setRetry((current) => current + 1)}
      />
    );
  }

  return (
    <div className="admin-page-stack">
      <section className="admin-page-intro">
        <div>
          <span className="admin-eyebrow">Overview</span>
          <h2>Dashboard</h2>
          <p>Monitor student records and signed document activity.</p>
        </div>
        <Link className="button button--primary" to="/admin/documents">
          Browse documents <span aria-hidden="true">→</span>
        </Link>
      </section>

      <section className="admin-stat-grid" aria-label="Document statistics">
        <StatCard
          label="Total students"
          value={state.stats.totalStudents}
          description="Student records"
          icon="♙"
        />
        <StatCard
          label="Total documents"
          value={state.stats.totalDocuments}
          description="Generated documents"
          icon="▤"
        />
        <StatCard
          label="Signed documents"
          value={state.stats.signedDocuments}
          description="Ready to review or download"
          icon="✓"
        />
        <StatCard
          label="Generated this month"
          value={state.stats.documentsThisMonth}
          description="Documents created this month"
          icon="◷"
        />
      </section>

      <section className="admin-panel">
        <div className="admin-panel__heading">
          <div>
            <span className="admin-eyebrow">Recently signed</span>
            <h2>Recent documents</h2>
          </div>
          <Link className="admin-inline-link" to="/admin/documents">
            View all documents <span aria-hidden="true">→</span>
          </Link>
        </div>
        {state.documents.length ? (
          <DocumentsTable
            documents={state.documents}
            sortOrder="DESC"
          />
        ) : (
          <div className="admin-empty-state">
            <span aria-hidden="true">▤</span>
            <h3>No signed documents yet</h3>
            <p>Signed student documents will appear here when available.</p>
          </div>
        )}
      </section>
    </div>
  );
}
