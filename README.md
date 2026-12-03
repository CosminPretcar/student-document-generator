# Student Document Generator

A full-stack application for generating, signing, previewing, downloading, and
administratively managing student PDF documents.

## Screenshots

### Student document workflow

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/student-form.png" alt="Student registration form with fields for name, email, course, and additional information" width="100%" />
      <br />
      <strong>Student Registration</strong><br />Enter student details to generate a document.
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/document-preview.png" alt="Preview of the generated student PDF before signing" width="100%" />
      <br />
      <strong>Document Preview</strong><br />Review the generated PDF and student information before signing.
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/signature-canvas.png" alt="On-screen signature canvas with controls to clear or preview the signature" width="100%" />
      <br />
      <strong>Digital Signature</strong><br />Draw a signature directly in the browser.
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/document-signed.png" alt="Generated student document with the signature embedded in its signature area" width="100%" />
      <br />
      <strong>Signed Document</strong><br />The completed PDF displays the signature in the designated area.
    </td>
  </tr>
</table>

### Administration

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/admin-dashboard.png" alt="Administrator dashboard showing student and document totals and recently signed documents" width="100%" />
      <br />
      <strong>Admin Dashboard</strong><br />View high-level activity and recently signed documents.
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/admin-documents.png" alt="Admin document list with search, course and date filters, and signed document records" width="100%" />
      <br />
      <strong>Document Management</strong><br />Search and filter signed student document records.
    </td>
  </tr>
</table>

## Technologies

- Frontend: React, TypeScript, Vite, React Router
- Backend: NestJS, TypeScript, TypeORM, PostgreSQL
- Validation: class-validator and class-transformer
- PDF generation: pdf-lib
- Authentication: JWT and bcrypt
- Testing: Vitest

## Project Structure

```text
TaskVoluntariat/
├── backend/
│   ├── src/
│   │   ├── auth/
│   │   ├── admin/
│   │   ├── common/
│   │   ├── database/
│   │   ├── documents/
│   │   └── students/
│   └── .env.example
├── docs/
│   └── screenshots/
│       ├── admin-dashboard.png
│       ├── admin-documents.png
│       ├── document-preview.png
│       ├── document-signed.png
│       ├── signature-canvas.png
│       └── student-form.png
└── frontend/
    ├── src/
    │   ├── components/
    │   ├── pages/
    │   ├── services/
    │   ├── hooks/
    │   └── types/
    └── .env.example
```

## Prerequisites

- Node.js 24 or newer
- npm
- PostgreSQL 14 or newer

## Installation

```powershell
cd backend
npm install
if (-not (Test-Path -LiteralPath .env)) {
  Copy-Item .env.example .env
} else {
  Write-Output "Preserving existing backend .env"
}

cd ../frontend
npm install
if (-not (Test-Path -LiteralPath .env)) {
  Copy-Item .env.example .env
} else {
  Write-Output "Preserving existing frontend .env"
}
```

## Environment Configuration

Configure [backend/.env.example](backend/.env.example) in `backend/.env`.
At minimum, set `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USERNAME`,
`DATABASE_PASSWORD`, `DATABASE_NAME`, and `FRONTEND_URL`. Set a new
`JWT_SECRET` of at least 32 bytes; `JWT_EXPIRES_IN` must remain `30m`.
Generate a secret with Node.js:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Set `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` locally for the one-time
administrator setup. Use a unique password of at least 12 characters and no
more than 72 UTF-8 bytes. `ADMIN_API_ENABLED` defaults to `false`.

Configure [frontend/.env.example](frontend/.env.example) in `frontend/.env`.
Set `VITE_API_URL` to the backend API, for example
`http://localhost:3000/api`.

Never commit `.env`, `.env.local`, credentials, or generated uploads.

## PostgreSQL and Database Setup

Create the database:

```sql
CREATE DATABASE student_document_generator;
```

TypeORM schema synchronization is disabled. Apply the checked-in migrations
after configuring the database:

```powershell
cd backend
npm run migration:run
```

The Phase 6A migration creates the administrator table and adds the
document-token hash column. Existing document records receive random,
unrecoverable access-token hashes; students must create a new request to
continue using the student document endpoints for those records.

## Running the Application

Start the backend:

```powershell
cd backend
npm run start:dev
```

The API is available at `http://localhost:3000/api`.

Start the frontend in another terminal:

```powershell
cd frontend
npm run dev
```

Vite is available at `http://localhost:5173`.

## Health Check

- `GET /api/health`
- Response:

```json
{
  "status": "ok",
  "timestamp": "2026-01-01T00:00:00.000Z"
}
```

## API Endpoints

Current and planned application endpoints:

- `POST /api/documents`
- `GET /api/documents/:id`
- `GET /api/documents/:id/pdf`
- `POST /api/documents/:id/signature`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/admin/dashboard/stats` (disabled by default)
- `GET /api/admin/documents` (disabled by default)
- `GET /api/admin/documents/:id` (disabled by default)
- `GET /api/admin/documents/:id/download` (disabled by default)
- `GET /api/admin/documents/:id/signature` (disabled by default)

All mutating HTTP errors use a consistent JSON response containing `statusCode`,
`message`, `error`, `timestamp`, and `path`.

The admin API requires both a valid administrator session and
`ADMIN_API_ENABLED=true` with `NODE_ENV=development`. The setting is an
additional feature switch, not authentication. Admin endpoints must not be
exposed publicly before deployment-specific security review and hardening.
Student document details, PDF, and signature requests require the
`X-Document-Access-Token` returned once by `POST /api/documents`; the frontend
keeps it in tab-scoped `sessionStorage` and sends it in the request header, not
in a URL.

File writes are compensated when an operation reports an error, but a process
or host failure during a signing operation can still leave staging or backup
files behind. A lightweight startup reconciliation should remove stale staging
files and restore or quarantine backups before serving requests; this recovery
is not currently automatic.

To set up and try the admin dashboard locally:

1. Copy `backend/.env.example` to `backend/.env` if you have not already done so.
   Do not overwrite an existing local `.env`.
2. Set `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD`, and a fresh `JWT_SECRET`.
3. Run `npm run migration:run` from `backend`.
4. Run `npm run admin:create` from `backend`. The command refuses to create a
   second administrator and never prints the password or its hash.
5. Set `ADMIN_API_ENABLED=true` and `NODE_ENV=development` in `backend/.env`,
   then restart the backend.
6. Open `http://localhost:5173/admin/login` and sign in with the seed account.

Keep `ADMIN_API_ENABLED=false` outside local development. Never expose the
unauthenticated student registration endpoint or the locally enabled admin
dashboard publicly without deployment-specific abuse controls and a security
review. The JWT is held only in an HttpOnly cookie; the frontend does not store
it in browser storage.

## Testing and Quality

Backend:

```powershell
cd backend
npm run build
npm test
npm run lint
```

Frontend:

```powershell
cd frontend
npm run build
npm run lint
npm run test
```

