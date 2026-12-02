import { Link } from 'react-router-dom';
import type { AdminDocumentListItem } from '../../types/admin';

interface DocumentsTableProps {
  documents: AdminDocumentListItem[];
  sortOrder: 'ASC' | 'DESC';
  onSort?: () => void;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
}

export function DocumentsTable({
  documents,
  sortOrder,
  onSort,
}: DocumentsTableProps) {
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th scope="col">Student</th>
            <th scope="col">Email</th>
            <th scope="col">Course</th>
            <th scope="col">
              {onSort ? (
                <button
                  type="button"
                  className="admin-sort-button"
                  onClick={onSort}
                  aria-label={`Sort by generated date, currently ${sortOrder === 'DESC' ? 'newest first' : 'oldest first'}`}
                >
                  Generated <span aria-hidden="true">{sortOrder === 'DESC' ? '↓' : '↑'}</span>
                </button>
              ) : (
                'Generated'
              )}
            </th>
            <th scope="col">Signed</th>
            <th scope="col">Status</th>
            <th scope="col"><span className="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {documents.map((document) => (
            <tr key={document.id}>
              <td data-label="Student">
                <strong className="admin-table__student">
                  {document.student.fullName}
                </strong>
              </td>
              <td data-label="Email">{document.student.email}</td>
              <td data-label="Course">{document.student.course}</td>
              <td data-label="Generated">{formatDate(document.generatedAt)}</td>
              <td data-label="Signed">{formatDate(document.signedAt)}</td>
              <td data-label="Status">
                <span className="admin-status admin-status--signed">
                  <span aria-hidden="true" />
                  {document.status}
                </span>
              </td>
              <td data-label="Actions">
                <Link
                  className="admin-table__action"
                  to={`/admin/documents/${encodeURIComponent(document.id)}`}
                  aria-label={`View document for ${document.student.fullName}`}
                >
                  View <span aria-hidden="true">→</span>
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
