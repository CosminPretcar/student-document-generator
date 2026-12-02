# Student Document Generator

A full-stack application for generating, signing, previewing, downloading, and
administratively managing student PDF documents.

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
│   │   ├── common/
│   │   ├── database/
│   │   ├── documents/
│   │   └── students/
│   └── .env.example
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
copy .env.example .env

cd ../frontend
npm install
copy .env.example .env
```

## Environment Configuration

Configure [backend/.env.example](backend/.env.example) in `backend/.env`.
At minimum, set `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USERNAME`,
`DATABASE_PASSWORD`, and `DATABASE_NAME`.

Configure [frontend/.env.example](frontend/.env.example) in `frontend/.env`.
Set `VITE_API_URL` to the backend API, for example
`http://localhost:3000/api`.

Never commit `.env`, `.env.local`, credentials, or generated uploads.

## PostgreSQL and Database Setup

Create the database:

```sql
CREATE DATABASE student_documents;
```

TypeORM schema synchronization is disabled. Database schema changes must use
TypeORM migrations in `backend/src/database/migrations`. During migration setup,
generate and run migrations with the documented npm scripts rather than relying
on `synchronize: true`.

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
- `GET /api/admin/dashboard/stats` (disabled by default)
- `GET /api/admin/documents` (disabled by default)
- `GET /api/admin/documents/:id` (disabled by default)
- `GET /api/admin/documents/:id/download` (disabled by default)
- `GET /api/admin/documents/:id/signature` (disabled by default)
- `POST /api/auth/login`

All mutating HTTP errors use a consistent JSON response containing `statusCode`,
`message`, `error`, `timestamp`, and `path`.

The student document endpoints currently have no authentication or authorization.
The admin API is disabled unless `ADMIN_API_ENABLED=true` and `NODE_ENV=development`.
Enable it only for local development. Neither student nor admin endpoints may
be exposed publicly until appropriate access control is implemented in Phase 6.
File writes are compensated when an operation reports an error, but a process
or host failure during a signing operation can still leave staging or backup
files behind. A lightweight startup reconciliation should remove stale staging
files and restore or quarantine backups before serving requests; this recovery
is not currently automatic.

To try the admin dashboard locally, set `NODE_ENV=development` and
`ADMIN_API_ENABLED=true` in `backend/.env`, restart the backend, then open
`http://localhost:5173/admin`. The dashboard has no authentication in this
phase; do not enable or expose it in a shared or production environment.

## Administrator Setup

JWT authentication and administrator account setup are not implemented yet.
The admin dashboard is intended only for local development in this phase.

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

