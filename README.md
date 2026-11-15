# Pasakay

Pasakay is a centralized provincial ferry reservation and port-management platform for Alabat, Atimonan, and Perez in Quezon Province, Philippines.

The platform is intended to serve passengers, ferry operators, port personnel, and LGU administrators. The repository currently contains a passenger-facing web foundation, an Express API foundation, authentication security, reusable RBAC middleware, and a Docker-based local development environment. Booking, operational, administrative, and payment workflows remain planned or incomplete unless explicitly listed below.

## Current implementation status

### Implemented and verified

- Next.js passenger-facing web foundation with routes for the homepage, search results, schedules/fares, travel advisories, help, booking summary, review/payment, and confirmation.
- Express API with `GET /api/health`.
- Passenger registration and login routes.
- Argon2id password hashing and verification.
- JWT access-token issuance and validation with issuer, audience, algorithm, signature, and expiry checks.
- Database-backed refresh sessions with hashed refresh tokens, rotation, reuse detection, family-wide revocation, and logout invalidation.
- Five roles: `PASSENGER`, `OPERATOR`, `PORT_PERSONNEL`, `LGU_ADMIN`, and `SUPER_ADMIN`.
- Reusable `requireAuth`, `requireRoles`, and `requireScope` middleware.
- Sequelize models and migration for users, refresh sessions, and scope assignments.
- Docker Compose local development services for the web app, API, and MySQL.
- API authentication/security tests, MySQL integration tests, typechecks, linting, and production-build validation exist in the repository.

### Not yet complete

- No protected business/resource routes currently demonstrate operator, port, LGU, booking, or IDOR enforcement.
- No role-management or scope-assignment API exists.
- No persistent audit-event model or migration exists.
- Operator booking authorization by trip relationship is designed but not implemented.
- Port check-in and boarding operations are not implemented.
- LGU advisory administration is not implemented.
- The web booking journey is not a complete database-backed reservation flow.

See the [Phase 1 completion audit](docs/PHASE_1_COMPLETION_AUDIT.md), [RBAC completion audit](docs/RBAC_COMPLETION_AUDIT.md), and [Milestone 2 design](docs/RBAC_MILESTONE_2_DESIGN.md) for evidence and limitations.

## Technology stack

| Area | Technology/configuration |
|---|---|
| Frontend | Next.js `^15.1.3`, React `^19.0.0`, React DOM `^19.0.0`, TypeScript `^5.7.2` |
| Styling | Tailwind CSS 4 tooling through `@tailwindcss/postcss` `^4.0.0` |
| Backend | Node.js, Express `^4.21.2`, TypeScript |
| ORM/database access | Sequelize `^6.37.5`, `mysql2` `^3.11.5` |
| Database | MySQL Docker image `8.0.36` |
| Authentication/security | Argon2 `^0.45.2`, JOSE `^6.2.17`, Helmet, CORS, Zod, express-rate-limit |
| Testing | Vitest `^2.1.8`, Supertest `^7.0.0` |
| Local orchestration | Docker and Docker Compose |
| Package management | npm workspaces with a root `package-lock.json` |

The development Dockerfiles use `node:22-bookworm-slim`. The repository does not declare an `engines` field; Node.js 22 is the recommended local version because it matches the development containers.

## Architecture

```text
Browser
  │
  ├── Next.js web app :3000
  │     └── browser API calls use NEXT_PUBLIC_API_URL
  │
  └── Express API :4000
        ├── authentication and authorization middleware
        ├── Sequelize ORM
        └── MySQL :3306 inside the Compose network
```

The frontend owns presentation and passenger-facing navigation. The API is the authority for authentication, current account state, sessions, roles, and scope checks. MySQL stores users, refresh sessions, and scope assignments through Sequelize. The browser must not be trusted for role or scope decisions.

The API currently exposes authentication routes under `/api/auth`:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `PATCH /api/auth/me`

Role and scope administration endpoints are proposed in the [RBAC Milestone 2 design](docs/RBAC_MILESTONE_2_DESIGN.md); they do not currently exist.

More detail is available in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Prerequisites

- Git
- Node.js 22 recommended for non-Docker development
- npm, included with Node.js
- Docker Desktop with Docker Compose support for the containerized workflow
- MySQL only when running the API without the provided Docker database

## Repository layout

```text
apps/
  api/          Express, Sequelize, authentication, migrations, and API tests
  web/          Next.js application
docs/           Architecture, roadmap, audits, and implementation designs
docker-compose.dev.yml
docker-compose.test.yml
package.json
package-lock.json
```

## Local development with Docker

Docker is the recommended local workflow because it supplies the API, web app, and MySQL service together.

### Start the development environment

From the repository root:

```bash
docker compose -f docker-compose.dev.yml up --build -d
docker compose -f docker-compose.dev.yml ps
```

The services are:

| Service | Container/dev address | Host address |
|---|---|---|
| `web` | `web:3000` | `http://localhost:3000` |
| `api` | `api:4000` | `http://localhost:4000` |
| `mysql-test` | `mysql-test:3306` | `localhost:3308` in the dev Compose file |

The API uses `mysql-test:3306` inside the Compose network. The host MySQL mapping is `3308` in `docker-compose.dev.yml` to avoid a local port-3307 conflict observed during verification. The named MySQL volume is preserved when containers are stopped normally.

### View logs and manage services

```bash
docker compose -f docker-compose.dev.yml logs -f api
docker compose -f docker-compose.dev.yml logs -f web
docker compose -f docker-compose.dev.yml restart api
docker compose -f docker-compose.dev.yml stop
docker compose -f docker-compose.dev.yml down
```

Do not add `--volumes` to `down` when preserving local MySQL data is required.

### Verify the running services

```bash
curl http://localhost:4000/api/health
curl -I http://localhost:3000
docker compose -f docker-compose.dev.yml ps
```

The API health endpoint should return HTTP 200 when the API is running. The MySQL service should report `healthy`.

### Run migrations in Docker

Check status without changing the schema:

```bash
docker compose -f docker-compose.dev.yml exec api npm run migrate:status --workspace @pasakay/api
```

Apply the development migration only when explicitly intended:

```bash
docker compose -f docker-compose.dev.yml exec api npm run migrate --workspace @pasakay/api
```

Revert the latest migration in an isolated development database when appropriate:

```bash
docker compose -f docker-compose.dev.yml exec api npm run migrate:down --workspace @pasakay/api
```

These commands use the API container’s configured database. Do not run destructive migration commands against production or an unintended database. This project uses explicit migrations; do not use `sequelize.sync({ alter: true })` as a production migration strategy.

## Local development without Docker

The root workspace scripts can run the web and API processes directly, but the API’s database-backed features require a reachable MySQL instance.

Install dependencies:

```bash
npm install
```

Create a local environment file from the committed example and replace placeholder values, especially `JWT_SECRET` and database credentials:

```powershell
Copy-Item .env.example .env
# or: cp .env.example .env on macOS/Linux
```

The example uses `MYSQL_HOST=localhost`, `MYSQL_PORT=3306`, and `DATABASE_MODE=health-check-only`. In this mode the API can report database unavailability for local foundation work, but authentication and persistence cannot function without MySQL. Set `DATABASE_MODE=required` when the API must fail startup if the database is unavailable.

Start both workspaces:

```bash
npm run dev
```

Or start them separately:

```bash
npm run dev --workspace @pasakay/api
npm run dev --workspace @pasakay/web
```

On PowerShell systems where `npm.ps1` is blocked by execution policy, use `npm.cmd` instead.

## Tests, typechecks, lint, and builds

Root scripts:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

Workspace-specific scripts:

```bash
npm run typecheck --workspace @pasakay/api
npm run typecheck --workspace @pasakay/web
npm run test --workspace @pasakay/api
npm run lint --workspace @pasakay/web
npm run build --workspace @pasakay/api
npm run build --workspace @pasakay/web
```

The root test script runs the API Vitest suite. MySQL integration tests are conditional and require a separate database named according to the test convention, `RUN_MYSQL_INTEGRATION=1`, `NODE_ENV=test`, and `DATABASE_MODE=required`. Use `apps/api/.env.test.example` as the reference for test configuration. Never point destructive integration setup at a development or production database.

## Database and migrations

The current migration creates:

- `users`
- `refresh_sessions`
- `scope_assignments`

Migration commands are defined in `apps/api/package.json`:

```bash
npm run migrate:status --workspace @pasakay/api
npm run migrate --workspace @pasakay/api
npm run migrate:down --workspace @pasakay/api
```

`DATABASE_MODE` has two supported values:

- `health-check-only`: database connection failures are reported for health diagnostics, allowing local foundation startup without usable persistence.
- `required`: database authentication is required; the API should not listen when the required database connection cannot be established. Production configuration enforces this mode.

Use a dedicated database for tests. The Docker test service is MySQL `8.0.36`, normally mapped to host port `3307` in `docker-compose.test.yml`; the development Compose overlay maps its reused service to host port `3308`.

## Authentication and security

### Roles and scopes

The supported roles are:

- `PASSENGER`
- `OPERATOR`
- `PORT_PERSONNEL`
- `LGU_ADMIN`
- `SUPER_ADMIN`

Scope types are `OPERATOR`, `PORT`, and `LGU`. The current middleware can require authentication, restrict roles, and verify a user’s assigned scope. `SUPER_ADMIN` has scope bypass behavior in the middleware.

Public registration always provisions a `PASSENGER` and rejects a submitted role. Users cannot change their role or account status through `/api/auth/me`.

Role assignment, scope assignment/revocation, and persistent administrative audit events are not implemented yet. No first-login administrator password rotation or administrator provisioning script is present in the repository. The controlled provisioning design for future work is documented in [RBAC_MILESTONE_2_DESIGN.md](docs/RBAC_MILESTONE_2_DESIGN.md).

### Tokens and sessions

- Access tokens are JWTs signed with HS256.
- `JWT_ISSUER` and `JWT_AUDIENCE` are validated on access-token verification.
- `JWT_SECRET` is environment-driven. Production configuration requires a unique secret of at least 64 characters.
- `ACCESS_TOKEN_TTL` defaults to `15m`.
- Refresh sessions default to `30` days through `REFRESH_TOKEN_TTL_DAYS`.
- Raw refresh tokens are returned at issuance, while SHA-256 token hashes are stored in the database.
- Refresh rotation uses token families, row locking, reuse detection, and family-wide revocation.

### CORS and rate limits

`CORS_ORIGINS` is a comma-separated HTTP(S) allowlist. Wildcard origins and origins containing credentials, paths, queries, or fragments are rejected by configuration validation. The Docker development configuration allows `http://localhost:3000`.

Authentication routes have separate rate-limit settings:

| Variable | Default |
|---|---:|
| `RATE_LIMIT_REGISTER` | 5 |
| `RATE_LIMIT_LOGIN` | 10 |
| `RATE_LIMIT_REFRESH` | 20 |
| `RATE_LIMIT_LOGOUT` | 20 |

Helmet, bounded JSON request bodies, Zod validation, generic authentication errors, and environment-driven secrets are also configured.

## Roadmap

The official roadmap in [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) defines these phases:

1. **Phase 1 — Foundation (current):** monorepo, responsive passenger landing page, API health endpoint, environment and Sequelize setup, architecture documentation, and verification scripts.
2. **Phase 2 — Authentication:** users, roles, password hashing, JWT sessions, operator tenancy, port assignments, and audit middleware.
3. **Phase 3 — Passenger booking:** ports/routes/trips, fares, capacity ledger, transactional reservations, QR e-tickets, booking history, and cancellation rules.
4. **Phase 4 — Operator dashboard:** vessels, schedules, fares, manifests, walk-in sales, trip status, and availability monitoring.
5. **Phase 5 — Port operations:** QR scanning, check-in, boarding confirmation, assigned manifests, and manual verification.
6. **Phase 6 — LGU administration:** advisories, authorized suspensions, holiday schedules, operations monitoring, and reports.
7. **Phase 7 — Payments and notifications:** payment provider integration, webhook reconciliation, email/SMS notifications, and retries.
8. **Phase 8 — Hardening:** security review, load/concurrency tests, observability, deployment automation, backup/restore, and production runbook.

The roadmap remains the source of truth for phase names and status. The repository contains substantial authentication work ahead of the roadmap’s current Phase 1 wording, but that does not mean later business capabilities are complete.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Development roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Docker readiness audit](docs/DOCKER_READINESS_AUDIT.md)
- [Phase 1 completion audit](docs/PHASE_1_COMPLETION_AUDIT.md)
- [RBAC completion audit](docs/RBAC_COMPLETION_AUDIT.md)
- [RBAC authorization inventory](docs/RBAC_AUTHORIZATION_INVENTORY.md)
- [RBAC implementation plan](docs/RBAC_IMPLEMENTATION_PLAN.md)
- [RBAC Milestone 1 test report](docs/RBAC_MILESTONE_1_TEST_REPORT.md)
- [RBAC Milestone 2 design](docs/RBAC_MILESTONE_2_DESIGN.md)

## Project status

This repository is under active development. Do not treat the current static booking interfaces, authentication foundation, or reusable RBAC middleware as a production reservation and port-operations system until the documented route, database, integration, and security gaps are closed.
