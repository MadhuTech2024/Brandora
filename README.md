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
DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:5173
DJANGO_COOKIE_SECURE=false
DJANGO_COOKIE_SAMESITE=Lax
DJANGO_FRONTEND_URL=http://localhost:5173
DJANGO_EMAIL_BACKEND=django.core.mail.backends.locmem.EmailBackend
DJANGO_EMAIL_HOST=<SMTP host for production>
DJANGO_EMAIL_PORT=587
DJANGO_EMAIL_HOST_USER=<optional SMTP username>
DJANGO_EMAIL_HOST_PASSWORD=<optional SMTP password>
DJANGO_EMAIL_USE_TLS=true
DJANGO_EMAIL_TIMEOUT=10
DJANGO_DEFAULT_FROM_EMAIL=<verified sender address>
DATABASE_URL=<postgresql placeholder>
DATABASE_URL_UNPOOLED=<direct postgresql placeholder>
POSTGRES_DB=<database name>
POSTGRES_USER=<database user>
POSTGRES_PASSWORD=<placeholder>
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
DJANGO_LOCAL_DATABASE_URL=<optional loopback PostgreSQL URL>
VITE_API_BASE_URL=http://localhost:8000/api
```

Generate a strong Django secret locally. Never place real credentials or
database URLs in source files or in `.env.example`.

Development database isolation:

- `config.settings.development` ignores inherited `DATABASE_URL` and
  `DJANGO_DATABASE_URL` values.
- With `DJANGO_LOCAL_DATABASE_URL` unset, development uses the repository-root
  `db.sqlite3` file, which is excluded by Git.
- SQLite is suitable for local development and is already covered by the test
  suite. It must not be used as a substitute for production Neon/PostgreSQL
  configuration.
- To use the detected local PostgreSQL instance, set
  `DJANGO_LOCAL_DATABASE_URL` to a dedicated loopback database, for example:
  `postgresql://local-user:local-password@127.0.0.1:5432/brandora_dev`.
- Remote hosts are rejected by development settings. `production.py` continues
  to use the existing production database configuration unchanged.

### 2. Backend

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
Set-Location backend
python manage.py migrate --settings=config.settings.development
python manage.py runserver
```

The development API is normally available at `http://localhost:8000`.
`GET /api/health/` is a liveness check; `GET /api/ready/` verifies that the API
can reach its configured database and is suitable for deployment readiness
checks.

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
| POST | `/api/auth/password-reset/request/` | Public, rate limited |
| POST | `/api/auth/password-reset/confirm/` | Public, rate limited |
| POST | `/api/auth/refresh/` | Public, refresh cookie |
| POST | `/api/auth/logout/` | Authenticated |
| GET | `/api/auth/me/` | Authenticated |
| PATCH | `/api/auth/profile/language/` | Authenticated |
| GET, PATCH | `/api/auth/creator/profile/` | Creator only |
| GET, PUT, PATCH | `/api/advertiser/profile/` | Advertiser only |

JWT access tokens are used as bearer authorization headers. Refresh tokens are
stored in HttpOnly cookies and rotated according to Django REST Framework
SimpleJWT settings. Development defaults to a non-Secure refresh cookie so it
works over local HTTP. Production requires `DJANGO_COOKIE_SECURE=true` and
fails during settings initialization if the value is missing or false. Keep
the existing HttpOnly, SameSite, and `/api/auth/` cookie-path behavior.

Password reset requests always return the same response regardless of whether
the email belongs to an account. Reset links expire after one hour, are
single-use, and invalidate previously issued access and refresh tokens. The
development environment uses Django's in-memory email backend and does not
deliver real email. Production must set `DJANGO_FRONTEND_URL`,
`DJANGO_EMAIL_HOST`, and `DJANGO_DEFAULT_FROM_EMAIL`; SMTP credentials and TLS
settings are configured through the corresponding environment variables.

## Profile Privacy and Connections

Creator and organization profiles default to `PRIVATE`. Owners can switch their
profile to `PUBLIC` or `PRIVATE`; public profile responses use explicit public
serializers and do not include email, phone, internal account data, private
campaign briefs, or private portfolio media.

Creator and advertiser accounts can send connection requests to each other.
Pending and rejected requests do not grant profile access. Accepted connections
grant access to private profile details and private portfolio items; disconnecting
an accepted connection removes that access immediately. Request status is
`PENDING`, `ACCEPTED`, `REJECTED`, or `CANCELLED`.

Connection endpoints are `/api/connections/requests/`,
`/api/connections/requests/{id}/accept/`,
`/api/connections/requests/{id}/reject/`,
`/api/connections/requests/{id}/cancel/`, and
`DELETE /api/connections/{id}/`. Public read-only profile endpoints are
`/api/connections/profiles/creator/{id}/` and
`/api/connections/profiles/organization/{id}/`. Profile visibility is managed by
`GET/PATCH /api/auth/profile/visibility/`.

## Live Discovery

Two-sided discovery uses:

- `GET /api/discovery/creators/`
- `GET /api/discovery/organizations/`

Creator discovery supports `search`, `category`, `niche`, `skill`, `language`,
`location`, `page`, `page_size`, and the supported safe `ordering` values.
Organization discovery supports `search`, `industry`, `category`, `location`,
`page`, `page_size`, and safe organization-name or industry ordering.

Discovery uses the existing page-number pagination format with a maximum
`page_size` of 50. Public profiles appear anonymously. Private profiles appear
only to their owners or approved connections and never leak private fields,
private portfolio media, email, or internal organization information.

## Portfolios and Protected Media

Creator portfolio items support public/private visibility and publish/unpublish
controls. Items linked to approved deliverables retain their source approval
history. Public portfolio responses exclude unpublished items and private media.

Uploaded portfolio files are stored outside the public media/static paths and are
delivered only through `/api/collaborations/portfolio/{item_id}/media/`. The
endpoint validates the portfolio item, owner, profile visibility, connection
status, and published state on every request. The implementation supports local
authenticated delivery only; cloud object storage and short-lived signed URLs
would require a separate storage provider configuration.

Completed campaigns owned by an advertiser can be published to the organization
portfolio only after approved deliverables are present. Publication actions are
owned by the advertiser and do not create duplicate campaign records.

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

Campaign status changes follow `DRAFT -> PUBLISHED -> IN_PROGRESS -> COMPLETED`;
completed and cancelled campaigns are terminal.
`POST /api/campaigns/{id}/cancel/` cancels an owned draft, published, or
in-progress campaign. The existing
`DELETE /api/campaigns/{id}/` endpoint is retained as a backward-compatible
cancellation alias and no longer deletes a campaign.
Repeated cancellation is safe. Cancellation preserves collaboration requests,
deliverables, reviews, and their statuses. It blocks new collaboration requests
and acceptance of pending invitations, but already accepted collaborations
continue their submission, review, and revision workflow. Pending invitations
may still be rejected.

Creator campaign discovery is available through the read-only public endpoints:

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/campaigns/discover/` | Public; published campaigns only |
| GET | `/api/campaigns/discover/{id}/` | Public; published campaigns only |

Only campaigns whose lifecycle status is `PUBLISHED` are discoverable; the
separate completed-campaign portfolio flag does not control discovery. The list
supports `search`, `category`, `location`, `min_budget`, `max_budget`, `page`,
and `page_size` query parameters. Private advertiser profiles do not hide an
explicitly published campaign, but their brand name, logo, and location remain
private in discovery responses. Public advertiser profiles may provide those
display fields. Creator interest uses the existing connection request workflow;
campaign applications are not currently supported.

### Creator Discovery and Saved Creators

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/collaborations/creators/` | Advertiser |
| GET | `/api/collaborations/creators/{id}/` | Advertiser |
| GET, POST, DELETE | `/api/collaborations/saved-creators/` | Advertiser |

The creator directory is strictly read-only. It supports only list and retrieve
operations; POST, PUT, PATCH, and DELETE are rejected. Creator profile records
must be edited through the creator-specific profile endpoints. Public
`/creators` routes do not expose this directory; live profiles are available only
to authenticated advertisers in the advertiser workspace.

List endpoints use page-number pagination through the `page` query parameter
(12 results per page). The creator directory supports `search`, `category`, and
`platform`; supported ordering fields are `profile__audience_size` and
`profile__starting_price`. The saved-creator list accepts a comma-separated
`creator_ids` filter for checking saved state on a visible directory page.

### Collaboration Invitations

| Method | Endpoint | Access |
|---|---|---|
| GET, POST | `/api/collaborations/requests/` | Advertiser |
| GET | `/api/collaborations/creator/requests/` | Creator |
| GET | `/api/collaborations/creator/requests/{id}/` | Owning creator |
| POST | `/api/collaborations/creator/requests/{id}/respond/` | Owning creator |

The creator invitation collection is read-only:
`POST /api/collaborations/creator/requests/` returns `405`; accept/reject remains
available only through the per-invitation `/respond/` action.
Advertisers may only create requests for their own campaigns and view their
own requests. Creators may only view and respond to invitations for themselves.
An active request for the same creator and campaign is prevented by validation
and a database-level conditional unique constraint. A new request is allowed
after the previous request is `REJECTED` or `COMPLETED`.
Creator invitation lists accept an exact `status` filter; `active=true` returns
accepted, in-progress, submitted, and revision-requested collaborations while
excluding pending, rejected, and completed records.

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

### Messaging

| Method | Endpoint | Access |
|---|---|---|
| GET, POST | `/api/messaging/conversations/` | Authenticated participants; creation requires an accepted connection or active collaboration |
| GET | `/api/messaging/conversations/{id}/` | Conversation participants |
| GET, POST | `/api/messaging/conversations/{id}/messages/` | Conversation participants |
| POST | `/api/messaging/conversations/{id}/read/` | Conversation participants |
| POST | `/api/messaging/conversations/{id}/attachments/` | Participant with active messaging eligibility |
| POST | `/api/messaging/conversations/{id}/voice/` | Participant with active messaging eligibility |
| GET | `/api/messaging/conversations/{id}/attachments/{attachment_id}/` | Conversation participants |

Conversation creation accepts a `recipient_id` for a general conversation, a
`campaign_id` for a campaign context, or a `collaboration_id` for an accepted
collaboration context. Campaigns and collaborations are validated server-side;
a published campaign by itself does not permit messaging. Existing conversations
remain readable after a connection is cancelled, but sending is disabled unless
an accepted or active collaboration still permits it. Message history uses an
opaque signed `before` cursor and defaults to 50 messages per page. Text is
limited to 4,000 characters and requires a client-generated `client_message_id`
UUID. JPEG, PNG, WebP, and PDF attachments are limited to 10 MB and are validated
by extension, MIME type, and file signature. Browser voice recordings support
WebM, Ogg, MP4, MP3, and WAV containers, are limited to 10 MB and 2 minutes,
and are delivered through the authenticated attachment endpoint. Private media
storage is never exposed by public URL.

Message polling runs while a conversation is visible and uses an `after_id`
message cursor to fetch only newer messages. Browser drafts are isolated by
authenticated account and conversation ID in local storage; storage failure
falls back to memory-only drafts.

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
Advertiser and creator deliverable lists accept an exact `status` filter.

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

### Reviews and Reputation

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/reviews/` | Authenticated collaboration participant |
| GET | `/api/reviews/eligibility/` | Authenticated creator or advertiser |
| GET | `/api/reviews/me/received/` | Authenticated profile owner |
| GET | `/api/reviews/me/submitted/` | Authenticated reviewer |
| GET | `/api/reviews/profiles/{profile_id}/` | Public profile; owner or approved connection for private profiles |
| GET | `/api/reviews/{review_id}/` | Published review visible through profile privacy |

Only the creator and advertiser participants of a collaboration whose existing
status is `COMPLETED` may submit one review each. Reviewer and reviewee identities
are derived from the collaboration and authenticated request; frontend-provided
identity fields are ignored. Overall ratings are from 1 to 5, feedback is optional
and limited to 1,000 characters, and role-specific dimension ratings are mandatory.

Reviews remain `PENDING` until both participants submit. When both participants
submit, both reviews become `PUBLISHED` together to prevent response-driven rating
changes. Pending and hidden reviews are not included in public profile results or
reputation summaries. Administrators can moderate reviews through Django admin;
only published reviews contribute to average ratings, rating distributions, and
dimension averages. Publishing also creates idempotent in-app notifications for
both reviewees without exposing written feedback.

### Payments, Earnings, Payouts and Refund Foundations

Phase 14D reuses `CollaborationRequest.budget`, transferred from
`CampaignApplication.proposed_compensation` when an application is accepted, as
the authoritative agreed compensation. Compensation remains absent for
applications that specify no amount. Agreements use `USD` as an explicitly
configured default currency; the application does not assume INR.

Financial endpoints are:

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/payments/earnings/summary/` | Creator |
| GET | `/api/payments/earnings/` | Creator |
| GET | `/api/payments/earnings/{id}/` | Creator owner |
| GET | `/api/payments/organization/` | Advertiser |
| GET | `/api/payments/organization/{id}/` | Organization owner |
| POST | `/api/payments/organization/initiate/` | Organization owner |
| GET | `/api/payments/payouts/` | Creator |
| POST | `/api/payments/payouts/request/` | Creator |
| GET | `/api/payments/payouts/{id}/` | Creator owner |
| GET, POST | `/api/payments/refunds/` | Organization owner |
| POST | `/api/payments/webhooks/payment/` | Signed provider webhook |

Payment calculations use `DecimalField` values and two-decimal precision. The
platform fee is explicitly zero because no configured commission policy exists.
Ordinary APIs cannot mark transactions successful or payouts paid. Webhook
confirmation is signed and state-transition controlled. Idempotency keys prevent
duplicate payments, payouts, earnings, and refund records. Duplicate provider
webhooks do not duplicate earnings.

The only built-in provider is a test-only fake adapter. It creates pending
records and safe fake references. No real provider credentials or real-money
processing are activated. Provider payout accounts and payout account details
must be integrated by a separately verified provider phase.

### Admin Moderation and Governance

Authenticated users can submit reports for users, campaigns, portfolio items,
reviews, conversations, or messages. Reports use `PENDING`, `UNDER_REVIEW`,
`RESOLVED`, and `DISMISSED` states. Self-reports and duplicate active reports
from the same reporter are rejected. Message and conversation evidence endpoints
do not expose private message bodies.

Only users with the `ADMIN` role can assign or resolve reports, apply moderation
actions, read audit logs, or decide appeals. Supported actions are warnings,
account suspension/reinstatement, portfolio hiding/restoration, review
hiding/restoration, and campaign restriction/restoration. Account suspension
sets the Django account inactive and removes the user profile suspension state
on reinstatement. Login and refresh-token issuance reject suspended accounts.

Moderation actions preserve previous and resulting state and append to an
administrative audit trail. Permanent deletion is not used for moderation.
Appeals reference an existing moderation action and prevent duplicate active
appeals. Accepted appeals execute only the corresponding controlled restoration
action.

Moderation endpoints:

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/moderation/reports/` | Authenticated |
| GET | `/api/moderation/reports/mine/` | Reporter |
| POST | `/api/moderation/appeals/` | Eligible affected user |
| GET | `/api/moderation/appeals/mine/` | Appeal owner |
| GET | `/api/moderation/admin/overview/` | Administrator |
| GET | `/api/moderation/admin/reports/` | Administrator |
| GET | `/api/moderation/admin/reports/{id}/` | Administrator |
| POST | `/api/moderation/admin/reports/{id}/assign/` | Administrator |
| POST | `/api/moderation/admin/reports/{id}/resolve/` | Administrator |
| POST | `/api/moderation/admin/reports/{id}/dismiss/` | Administrator |
| POST | `/api/moderation/admin/actions/` | Administrator |
| GET | `/api/moderation/admin/audit-logs/` | Administrator |
| GET | `/api/moderation/admin/appeals/` | Administrator |
| POST | `/api/moderation/admin/appeals/{id}/decide/` | Administrator |

Internal moderation notes and audit state are never exposed through ordinary
reporter APIs. Existing collaboration, deliverable, payment and payout records
are preserved by moderation actions.

### Analytics and Reporting

Analytics are derived only from persisted campaign, application, collaboration,
payment, payout, earning, and published-review records. There is no separate
analytics event store and no fabricated portfolio engagement or marketing data.

Available analytics endpoints:

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/analytics/creator/overview/` | Creator |
| GET | `/api/analytics/creator/earnings/` | Creator |
| GET | `/api/analytics/creator/collaborations/` | Creator |
| GET | `/api/analytics/creator/reviews/` | Creator |
| GET | `/api/analytics/organization/overview/` | Advertiser |
| GET | `/api/analytics/organization/campaigns/` | Advertiser |
| GET | `/api/analytics/organization/applications/` | Advertiser |
| GET | `/api/analytics/organization/spending/` | Advertiser |
| GET | `/api/analytics/campaigns/{campaign_id}/` | Owning advertiser |
| GET | `/api/analytics/admin/overview/` | Administrator |

Supported filters are `period=7d|30d|90d|12m` or paired ISO `start_date` and
`end_date` values. Custom ranges are limited to 366 days. Campaign and application
creation dates, collaboration creation dates, review creation dates, payout
request dates, payment success dates, and earning creation dates are not
intermixed within individual metrics.

Application conversion is explicitly defined as accepted applications divided
by total applications. Collaboration completion excludes applications and only
counts collaboration records once. Successful spending includes only
`SUCCEEDED` payment transactions. Refund totals include only `SUCCEEDED`
refund records. Financial totals remain grouped by currency.

Portfolio impressions, views, clicks, and engagement are not tracked by the
current application. These metrics are intentionally unavailable rather than
estimated or fabricated.

### Localization, Speech and Accessibility

Brandora includes a centralized React localization provider for English,
Telugu, Hindi, Tamil, and Kannada. The UI preference is saved to the authenticated account and kept in account-
scoped browser storage; guest preferences are stored separately.
`preferred_language` accepts `en`, `te`, `hi`, `ta`, or `kn`. Missing
translation keys fall back to English rather than exposing a blank label.
The language preference is separate from original campaign and message language.

The current voice-first campaign workflow uses the browser Web Speech
recognition API when supported. It records a maximum of 120 seconds, supports
cancel and stop actions, preserves the editable transcript in account-local
browser storage, and does not upload audio to a server. It does not claim
provider-quality transcription for every browser/language combination.
Browser speech recognition is device/browser dependent and requires manual
microphone permission testing.

Browser Speech Synthesis provides read-aloud controls. It is user initiated;
private content is not read automatically. Translation is optional and
preserves original message text. Translation requires an explicit
`VITE_TRANSLATION_API_URL` endpoint and is not enabled by default. No external
translation or transcription provider is configured in source code.
Translation only runs after the user chooses the translate action; requests
time out after ten seconds and can be cancelled if the message view changes.

Campaign voice transcripts are not published or extracted automatically.
Only explicitly reviewed fields are copied into the existing campaign form.
Missing fields remain blank and require user confirmation.

Main workspaces include skip links, visible focus styles, native form labels,
ARIA live status/error regions where existing interactions require them,
reduced-motion CSS, and account/conversation isolated browser drafts.

### Media, Production and Deployment Readiness

Private uploads continue to use the existing private-media implementation and
authenticated delivery endpoints. Local filesystem storage is not suitable for
all horizontally scaled or cloud deployments. Production object storage,
malware scanning, video transcoding, thumbnail generation, retention, and backup
procedures require separate provider configuration.

The fake payment provider remains test-only. Real payment provider credentials,
webhooks, payout account setup, and payment/KYC processing are not activated.
PostgreSQL-only concurrency behavior remains unverified under the in-memory
SQLite test configuration.

Frontend routes for messaging, reviews, payments, analytics, and moderation use
React route-level lazy loading. The complete production bundle should still be
measured before deployment because the main bundle currently exceeds Vite's
500 kB warning threshold.

### Provider Deployment Steps

The repository does not contain Render or Vercel account identifiers or
production credentials. Configure these values in the providers' environment
settings; do not commit them.

For a Render backend web service, use the repository root as the service root:

- Build command: `pip install -r requirements.txt && cd backend && python manage.py collectstatic --no-input`
- Start command: `cd backend && waitress-serve --listen=0.0.0.0:$PORT config.wsgi:application`
- Readiness path: `/api/ready/`
- Set `DJANGO_SETTINGS_MODULE=config.settings.production`, `DJANGO_COOKIE_SECURE=true`,
  `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_FRONTEND_URL`,
  `DJANGO_CORS_ALLOWED_ORIGINS`, `DJANGO_CSRF_TRUSTED_ORIGINS`,
  `DJANGO_EMAIL_HOST`, `DJANGO_DEFAULT_FROM_EMAIL`, and an SSL-required
  `DATABASE_URL` from Neon. Set SMTP credentials through the matching
  `DJANGO_EMAIL_*` variables. Do not select the in-memory email backend in
  production. Production refresh and CSRF cookies use `SameSite=None; Secure`
  so credentialed requests work when Vercel and Render are on different sites.
- Do not run migrations automatically as part of the build. Review
  `python manage.py migrate --plan` against the configured production database,
  arrange a backup, then apply approved migrations as a separate operation.

For Vercel, use `frontend` as the project root, `npm run build` as the build
command, and `dist` as the output directory. Set `VITE_API_BASE_URL` to the
HTTPS Render API origin ending in `/api`. `frontend/vercel.json` sends SPA routes
to the Vite entry point. Set the exact Vercel origin in the Render CORS, CSRF,
and frontend URL variables.

Production deployment remains blocked until provider accounts, the production
Neon database, SMTP, Vercel/Render origins, and a durable private-media storage
decision are configured. The current local private-media filesystem is not
persistent on Render. No production migration or deployment has been run.

Optional environment placeholders:

- `VITE_TRANSLATION_API_URL=<translation-provider-endpoint>`
- `PAYMENT_PROVIDER=fake`
- `PAYMENT_WEBHOOK_SECRET=<local-only-placeholder>`

Do not commit real credentials. Never expose database URLs, payment secrets,
refresh tokens, access tokens, or private message contents in logs or docs.

### Production Readiness Summary

- Frontend build: **NEEDS FINAL DEPLOYMENT CONFIGURATION**
- Backend test settings: **READY**
- Authentication and role authorization: **READY WITH MANUAL REVIEW**
- Database migrations: **REQUIRE APPLICATION OUTSIDE TEST ENVIRONMENT**
- PostgreSQL concurrency: **NOT VERIFIED**
- HTTPS and secure cookies: **NEEDS CONFIGURATION**
- CORS and CSRF: **NEEDS CONFIGURATION REVIEW**
- Media storage: **LOCAL DEVELOPMENT ONLY**
- Malware scanning: **NOT IMPLEMENTED**
- Speech recognition: **BROWSER DEPENDENT / NOT VERIFIED ALL DEVICES**
- Translation: **NOT CONFIGURED**
- Payment provider: **TEST-ONLY**
- Monitoring and backups: **NOT CONFIGURED**
- Mobile/device verification: **NOT FULLY VERIFIED**
- Accessibility: **FOUNDATION IMPLEMENTED / MANUAL WCAG REVIEW REQUIRED**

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
