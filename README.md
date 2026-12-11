# Brandora

Brandora is an advertiser–creator collaboration platform for discovering creators,
managing campaigns, sending collaboration invitations, exchanging deliverables,
and tracking work through approval or revision.

## Technology

- React and Vite
- JavaScript and Tailwind CSS
- Django and Django REST Framework
- PostgreSQL
- JWT access tokens with refresh-token cookies
- Axios and React Router

The repository is a modular monolith: Django applications provide separate
backend domains, while the React frontend is maintained in an independent
Vite project.

## Project Structure

```text
Brandora/
|-- backend/
|   |-- manage.py
|   |-- config/
|   |   `-- settings/
|   |       |-- base.py
|   |       |-- development.py
|   |       |-- production.py
|   |       `-- test.py
|   |-- accounts/
|   |-- advertisers/
|   |-- creators/
|   |-- campaigns/
|   |-- collaborations/
|   |-- content/
|   |-- messaging/
|   |-- payments/
|   |-- reviews/
|   `-- notifications/
|-- frontend/
|   |-- src/
|   |   |-- components/
|   |   |-- context/
|   |   |-- data/
|   |   |-- hooks/
|   |   |-- layouts/
|   |   |-- pages/
|   |   |-- services/
|   |   |-- test/
|   |   `-- utils/
|   |-- index.html
|   |-- package.json
|   `-- vite.config.js
|-- .env.example
|-- .gitignore
`-- requirements.txt
```

Backend domains for messaging, payments, reviews, notifications, content, and
creators may contain scaffolding or incomplete implementations. They should not
be described as implemented features unless they are backed by current routes
and application behavior.

## Prerequisites

- Python 3.13 or newer
- Node.js 20.19 or newer
- npm
- PostgreSQL

## Installation

### 1. Environment Configuration

From the repository root, copy the example environment file and replace
placeholder values:

```powershell
Copy-Item .env.example .env.local
```

For a shell environment that expects a standard `.env` file, `.env` may be used
instead. Django loads `.env` followed by `.env.local`; never commit either file.
Use `.env.example` as the public template.

Useful environment variables include:

```text
DJANGO_SETTINGS_MODULE=config.settings.development
DJANGO_SECRET_KEY=<placeholder>
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
DJANGO_CORS_ALLOWED_ORIGINS=http://localhost:5173
DATABASE_URL=<postgresql placeholder>
DATABASE_URL_UNPOOLED=<direct postgresql placeholder>
POSTGRES_DB=<database name>
POSTGRES_USER=<database user>
POSTGRES_PASSWORD=<placeholder>
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
VITE_API_BASE_URL=http://localhost:8000/api
```

Generate a strong Django secret locally. Never place real credentials or
database URLs in source files or in `.env.example`.

### 2. Backend

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
Set-Location backend
python manage.py migrate --settings=config.settings.development
python manage.py runserver
```

The development API is normally available at `http://localhost:8000`.
The health endpoint is `GET /api/health/`.

Use an isolated test database configuration for test runs. The test settings
use an in-memory SQLite database and must not be used against production.

### 3. Frontend

```powershell
Set-Location frontend
npm install
npm run dev
```

The Vite development server normally runs at `http://localhost:5173`.

## Authentication and Profiles

Authentication endpoints use Django REST Framework and SimpleJWT:

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/auth/csrf/` | Public |
| POST | `/api/auth/register/` | Public |
| POST | `/api/auth/login/` | Public |
| POST | `/api/auth/refresh/` | Public, refresh cookie |
| POST | `/api/auth/logout/` | Authenticated |
| GET | `/api/auth/me/` | Authenticated |
| GET, PATCH | `/api/auth/creator/profile/` | Creator only |
| GET, PUT, PATCH | `/api/advertiser/profile/` | Advertiser only |

JWT access tokens are used as bearer authorization headers. Refresh tokens are
stored in HttpOnly cookies and rotated according to Django REST Framework
SimpleJWT settings.

## API Reference

### Health

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/health/` | Public |

### Campaigns

| Method | Endpoint | Access |
|---|---|---|
| GET, POST | `/api/campaigns/` | Advertiser |
| GET, PUT, PATCH, DELETE | `/api/campaigns/{id}/` | Advertiser; owned campaign |
| GET | `/api/campaigns/summary/` | Advertiser |

Campaign records are scoped to the authenticated advertiser.

### Creator Discovery and Saved Creators

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/collaborations/creators/` | Advertiser |
| GET | `/api/collaborations/creators/{id}/` | Advertiser |
| GET, POST, DELETE | `/api/collaborations/saved-creators/` | Advertiser |

The creator directory is strictly read-only. It supports only list and retrieve
operations; POST, PUT, PATCH, and DELETE are rejected. Creator profile records
must be edited through the creator-specific profile endpoints.

### Collaboration Invitations

| Method | Endpoint | Access |
|---|---|---|
| GET, POST | `/api/collaborations/requests/` | Advertiser |
| GET | `/api/collaborations/creator/requests/` | Creator |
| POST | `/api/collaborations/creator/requests/{id}/respond/` | Owning creator |

Advertisers may only create requests for their own campaigns and view their
own requests. Creators may only view and respond to invitations for themselves.
An active request for the same creator and campaign is prevented by validation
and a database-level conditional unique constraint. A new request is allowed
after the previous request is `REJECTED` or `COMPLETED`.

Invitation statuses are:

- `PENDING`
- `ACCEPTED`
- `REJECTED`
- `IN_PROGRESS`
- `SUBMITTED`
- `REVISION_REQUESTED`
- `COMPLETED`

Only `PENDING` invitations may be accepted or rejected. Deliverable rejection
also moves the collaboration to `REJECTED`; terminal collaborations cannot be
completed or reopened through the current workflow.

### Deliverables

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/collaborations/deliverables/` | Advertiser, own collaborations |
| GET | `/api/collaborations/deliverables/{id}/` | Advertiser, own collaborations |
| POST | `/api/collaborations/deliverables/{id}/review/` | Owning advertiser |
| GET, PATCH | `/api/collaborations/creator/deliverables/` | Creator |
| GET, PATCH | `/api/collaborations/creator/deliverables/{id}/` | Owning creator |

The generic advertiser deliverable endpoint is read-only from the advertiser
perspective. It does not allow direct creation, modification, replacement, or
deletion. Direct collection POST is rejected with `405`; PUT, PATCH, and DELETE
are also disallowed by the endpoint method configuration.

Creators submit or resubmit through the creator-specific PATCH endpoint only
after the invitation is accepted or otherwise active. Repeated submission is
prevented unless the advertiser has requested a revision.

Advertisers review submitted or resubmitted work through the dedicated review
action. Valid decisions are `APPROVED`, `REVISION_REQUESTED`, and `REJECTED`.
A collaboration becomes `COMPLETED` only when every deliverable is `APPROVED`.
If any deliverable is `REJECTED`, the collaboration becomes `REJECTED`.

Deliverable statuses are:

- `DRAFT`
- `SUBMITTED`
- `APPROVED`
- `REVISION_REQUESTED`
- `RESUBMITTED`
- `REJECTED`

### Creator Portfolio

| Method | Endpoint | Access |
|---|---|---|
| GET, POST | `/api/collaborations/creator/portfolio/` | Creator |
| GET, PUT, PATCH, DELETE | `/api/collaborations/creator/portfolio/{id}/` | Owning creator |

## Validation

Run backend validation from the `backend` directory:

```powershell
python manage.py check --settings=config.settings.test
python manage.py test --settings=config.settings.test
python manage.py makemigrations --check --dry-run --settings=config.settings.test
python manage.py migrate --plan --settings=config.settings.development
```

Run frontend validation from the `frontend` directory:

```powershell
npm test
npm run lint
npm run build
```

Do not run migrations or test database writes against a production Neon or
PostgreSQL target without an explicit migration plan and verified database
configuration.

## Environment and Secret Safety

Never commit `.env`, `.env.local`, private keys, database passwords, JWT secrets,
API keys, OAuth secrets, or real connection URLs.

Keep `.env.example` limited to variable names and placeholders. `.env` and
`.env.local` are local-only configuration files and must remain excluded from
Git.
