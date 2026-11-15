# Pasakay Docker Readiness Audit

**Audit date:** 2026-11-15 (Asia/Manila)
**Branch:** `feat/authentication-rbac-issue-3`
**Scope:** Initial read-only inspection followed by local-development Docker implementation. No production deployment configuration was added. No containers were started, stopped, restarted, built, removed, or modified because the Docker daemon was unavailable.

**Post-audit implementation status:** Development Docker support has now been added through `apps/api/Dockerfile.dev`, `apps/web/Dockerfile.dev`, `docker-compose.dev.yml`, and `.dockerignore`. The existing `docker-compose.test.yml` MySQL service remains the base service. `apps/api/src/server.ts` now binds the API to `0.0.0.0`, which is required for container access. Sections below describing the pre-implementation state should be read together with this update.

## A. Executive Summary

Pasakay is **not fully Dockerized**. The repository contains one Docker Compose file intended only for a test MySQL service. There are no Dockerfiles for the Next.js frontend or Express API, no application Compose service definitions, no `.dockerignore`, no production Compose file, and no container network configuration for the application stack.

The available Compose file is sufficient to describe a persistent MySQL 8.0.36 test container with a health check and host port mapping. It is not sufficient to run the complete Pasakay system in Docker. The API and web applications currently depend on locally installed Node.js/npm and local workspace dependencies. The API can theoretically connect to the MySQL container through the host-mapped port for tests, but the API itself is not containerized.

**Overall status: PARTIALLY DOCKERIZED — test database only.**

Docker CLI version 29.6.1 was available. The Docker daemon was not reachable during the audit, so no running-container state could be verified. Compose file syntax validation completed successfully with `docker compose ... config --quiet`.

## B. Dockerization Status by Component

| Component | Status | Evidence |
|---|---|---|
| Frontend / Next.js | NOT DOCKERIZED | No Dockerfile, Compose service, or production container configuration found. |
| Backend / Express API | NOT DOCKERIZED | No Dockerfile or Compose service found; API uses local npm workspace scripts. |
| MySQL test database | PARTIALLY DOCKERIZED | `docker-compose.test.yml` defines MySQL 8.0.36, volume, port, credentials, and health check. |
| Complete development stack | NOT DOCKERIZED | No web, API, or application network services are defined. |
| Complete production stack | NOT DOCKERIZED | No production Dockerfiles, Compose file, runtime image, or deployment configuration found. |
| API integration-test environment | PARTIALLY DOCKERIZED | MySQL can be supplied by Compose, but tests/API run on the host and were not executed against the container during this audit. |
| Supporting services | NOT CONFIGURED | No Redis, worker, queue, email, or notification containers found. |

## C. Existing Docker Files and Their Purposes

### `docker-compose.test.yml`

The file defines one service:

- Service: `mysql-test`
- Image: MySQL `8.0.36`
- Container name: `pasakay-mysql-test`
- Host-to-container port: `3307:3306`
- Persistent named volume mounted at MySQL’s data directory.
- Restart policy: `unless-stopped`.
- Health check: `mysqladmin ping` executed inside the container.
- Test database/user/password/root-password values supplied through Compose environment configuration.

The file has no API, web, or network declarations. Compose will still provide its default project network for the single service, but there is no application service that uses it.

### Files not found

The repository contains no:

- `Dockerfile` or component-specific Dockerfiles.
- `.dockerignore`.
- `docker-compose.yml` or production `compose.yaml`.
- Compose override files.
- Frontend/API container entrypoints.
- Container-specific health checks for the web or API.
- Production image or registry configuration.

## D. Current Container and Service Configuration

### MySQL

The test Compose service provides persistent storage through the named volume `pasakay_mysql_test_data`. It exposes MySQL on host port 3307, which matches `apps/api/.env.test.example` (`MYSQL_HOST=127.0.0.1`, `MYSQL_PORT=3307`) when the API/tests run on the host.

Credentials are configured through Compose environment keys, but they are literal development/test values in the repository file rather than injected from an external `.env` or secret manager. They must be treated as local-only credentials and must not be reused in production. This report does not reproduce them.

The health check is present and has a 5-second interval, 5-second timeout, and 20 retries. There is no `depends_on` relationship because no API service is defined.

### Networks

No explicit Docker networks are configured. The single MySQL service would use Compose’s implicit default network, but the host-run API reaches it via `127.0.0.1:3307`, not by Docker service name.

### Volumes

One named persistent test volume is configured. There are no backup, snapshot, production storage, or cleanup policies documented.

## E. Development Versus Production Readiness

### Frontend development

The Next.js app has a local `dev` script and binds to its default development port through the workspace. No Dockerfile or volume/watch configuration exists, so hot reload inside Docker is not configured. A future development container would need source-code bind mounts, dependency handling, file-watch polling considerations for Windows, and port 3000 exposure.

### Frontend production

The web app has a successful local `next build`, but there is no production container image, standalone-output configuration, runtime command, non-root user configuration, or health check. Production Docker readiness is therefore absent.

### API development

The API has a local `tsx watch` development script. No container image, source bind mount, hot-reload command, or API health check container configuration exists. The API currently exposes port 4000 through environment configuration when run locally.

### API production

The API has a local TypeScript build and `node dist/server.js` start script, but no Docker runtime. A future production image would need compiled output, production-only runtime dependencies, environment injection, port 4000 exposure, a health check, non-root execution, and a clear database startup/readiness policy.

### MySQL development/test

The MySQL test service is the only usable Dockerized component. It is suitable as a local integration-test dependency once the daemon is running and the host API is configured to use port 3307. It is not a complete production database deployment because credentials are inline test values and no production backup, secret, initialization, or operational policy is provided.

## F. Development and Testing Assessment

### API tests in Docker

The API tests are not containerized. The repository has no API Dockerfile and no test-runner service. Unit and middleware tests can run on the host with local Node/npm dependencies. A MySQL-backed test can use the Compose database while the API test process remains on the host, but this was not executed because the Docker daemon was unavailable.

### MySQL integration tests

The intended topology is supported partially:

1. Start `mysql-test` through `docker-compose.test.yml`.
2. Run the API tests on the host with the test environment pointing to `127.0.0.1:3307`.
3. Enable `RUN_MYSQL_INTEGRATION=1`.

The existing integration suite is conditionally skipped unless the required environment is present. No containerized API test runner exists, and no CI service waits on the MySQL health check before running tests.

### Frontend development in Docker

Not currently supported. The frontend depends on local Node/npm workspace execution. No container, volume, port, or hot-reload configuration exists.

### Local dependencies

The current development workflow depends on locally installed Node.js/npm and installed workspace dependencies. The database is optional for health-check-only local API startup, but authentication/persistence require MySQL. There is no Dockerized Node toolchain to eliminate host Node/npm dependency.

## G. Current Runtime Status

Read-only Docker commands executed:

- `docker --version` — Docker CLI available, version 29.6.1.
- `docker info --format '{{.ServerVersion}}'` — daemon unavailable; Docker Engine named pipe was not reachable.
- `docker ps --format ...` — could not inspect containers because the daemon was unavailable.
- `docker compose -f docker-compose.test.yml config --quiet` — exited 0; Compose configuration syntax is valid.

The Docker CLI also reported an access warning for the local Docker config file. The decisive runtime limitation was that the Docker Engine pipe was unavailable. No container lifecycle command was run.

## H. Missing Docker Configuration and Risks

### High priority

1. **No application images.** The web and API cannot be run as containers from this repository.
2. **No complete Compose topology.** There is no coordinated web/API/MySQL development stack, no service dependency/readiness wiring, and no application network policy.
3. **No production configuration.** No production Dockerfiles, secret injection, non-root runtime, image hardening, health checks, or deployment instructions exist.
4. **Database credentials are literal Compose values.** They are test-only values but remain repository-visible configuration and must not become production credentials.

### Medium priority

5. **No `.dockerignore`.** Future image builds could accidentally include `.git`, local environment files, build output, or dependencies.
6. **No API/web health checks.** Compose cannot determine application readiness because only MySQL has a health check.
7. **Host-only test execution.** The intended MySQL integration topology is not reproducible as one containerized command and has no CI orchestration.
8. **No explicit network contract.** Service-name connectivity and internal-only database access are not defined.

### Low priority

9. **No documented volume lifecycle.** Test volume cleanup, reset, and persistence expectations are not stated.
10. **No image versioning/scanning policy.** There is no registry, tagging, vulnerability scanning, or base-image update policy.

## I. Recommended Next Steps, Prioritized

1. Add a read-only-approved design for a development Compose topology containing `web`, `api`, and `mysql-test`, with an explicit internal network and health/readiness dependencies.
2. Add separate production-oriented Dockerfiles for the Next.js web app and Express API using multi-stage builds, non-root users, minimal runtime images, and explicit health checks.
3. Add `.dockerignore` files or a root policy that excludes dependencies, build output, environment files, Git metadata, and local test artifacts.
4. Move Compose credentials to an ignored environment file or secret mechanism; retain only sanitized examples in the repository.
5. Make API and web ports explicit and document container-to-container URLs separately from host-browser URLs.
6. Add a Dockerized integration-test runner that waits for MySQL health, runs migrations, runs the API suite with integration enabled, and fails if required tests are skipped.
7. Add migration up/down verification and volume reset instructions for the test database.
8. Add image build, vulnerability scanning, tagging, and CI policy before production deployment.

No recommendations above were implemented during this audit.

## J. Exact Commands to Start and Verify Existing Docker Setup

These commands were **not executed** except for the read-only Compose config validation noted above.

From the repository root:

```powershell
# Start only the existing MySQL test service
docker compose -f docker-compose.test.yml up -d mysql-test

# Verify service status and health
docker compose -f docker-compose.test.yml ps
docker inspect --format '{{.State.Health.Status}}' pasakay-mysql-test

# Verify the host port is published without printing credentials
docker port pasakay-mysql-test

# Prepare the host API/test environment using the documented test values
# without committing or exposing secrets.
$env:NODE_ENV='test'
$env:RUN_MYSQL_INTEGRATION='1'
$env:MYSQL_HOST='127.0.0.1'
$env:MYSQL_PORT='3307'
$env:MYSQL_DATABASE='pasakay_test'
$env:MYSQL_USER='pasakay_test'
$env:MYSQL_PASSWORD='<local-test-password>'
$env:DATABASE_MODE='required'
$env:JWT_SECRET='<test-only-secret>'

# Run migrations and integration tests from the host workspace
npm.cmd run migrate:status --workspace @pasakay/api
npm.cmd run migrate --workspace @pasakay/api
npm.cmd run test --workspace @pasakay/api

# Verify rollback and repeatability
npm.cmd run migrate:down --workspace @pasakay/api
npm.cmd run migrate --workspace @pasakay/api

# Validate Compose configuration without starting services
docker compose -f docker-compose.test.yml config --quiet
```

The exact test credentials should come from the local ignored environment setup; placeholders above intentionally avoid reproducing repository credentials.

## Files Inspected

- `docker-compose.test.yml`
- `.env.example`
- `apps/api/.env.test.example`
- `package.json`
- `apps/api/package.json`
- `apps/web/package.json`
- `apps/api/src/db.ts`
- `apps/api/src/config.ts`
- `apps/api/src/server.ts`
- `apps/api/src/migrate.ts`
- `README.md`
- `docs/ARCHITECTURE.md`
- `docs/RBAC_IMPLEMENTATION_PLAN.md`
- `docs/PHASE_1_COMPLETION_AUDIT.md`
- `docs/RBAC_COMPLETION_AUDIT.md`
- `docs/RBAC_MILESTONE_1_TEST_REPORT.md`
- Repository file inventory for Dockerfile, Compose, and `.dockerignore` discovery.

## Final Confirmation

- Branch inspected: `feat/authentication-rbac-issue-3`.
- Existing working-tree changes were preserved.
- No containers were started, stopped, restarted, built, removed, or modified.
- No application source, Docker configuration, environment file, schema, migration, dependency, or existing documentation was modified by this audit.
- Audit document created: `docs/DOCKER_READINESS_AUDIT.md`.

## Post-Audit Implementation Status

The Dockerization work requested after this audit is now represented as follows:

| Component | Current status | Configuration |
|---|---|---|
| API local development | CONFIGURED, RUNTIME NOT VERIFIED | `apps/api/Dockerfile.dev`, `api` service in `docker-compose.dev.yml`, port 4000, `tsx watch`, MySQL host `mysql-test:3306`. |
| Web local development | CONFIGURED, RUNTIME NOT VERIFIED | `apps/web/Dockerfile.dev`, `web` service in `docker-compose.dev.yml`, port 3000, Next dev server, polling-based watch. |
| MySQL test service | PRESERVED | Existing `docker-compose.test.yml`, MySQL 8.0.36, named persistent volume, port 3307, existing health check and credentials configuration. |
| Development Compose topology | CONFIGURED, STATICALLY VALIDATED | Use `docker-compose.test.yml` as the base and `docker-compose.dev.yml` as the override. |
| Production Dockerization | NOT IMPLEMENTED | No production images or deployment configuration were requested for this local-development task. |

The development services use bind mounts for source files and anonymous named volumes for workspace dependency directories, so host `node_modules` is not mounted over container dependencies. The browser-facing API URL is `http://localhost:4000`; container-to-MySQL traffic uses the Compose service hostname and internal port.

Validation performed after implementation:

- `docker compose -f docker-compose.test.yml -f docker-compose.dev.yml config --quiet` — expected static validation command; runtime validation is blocked by the unavailable Docker daemon.
- Docker image builds — **not run**; daemon unavailable.
- Container startup — **not run**; daemon unavailable.
- MySQL health — **not run**; daemon unavailable.
- API health/frontend availability — **not run**; containers unavailable.
- API-to-MySQL connectivity/migrations — **not run**; containers unavailable.
- Existing API tests/typecheck — not rerun as part of the Docker-only change; previous API test/typecheck evidence remains documented in the RBAC milestone report.

The exact startup and verification commands are:

```powershell
docker compose -f docker-compose.test.yml -f docker-compose.dev.yml up --build
docker compose -f docker-compose.test.yml -f docker-compose.dev.yml ps
docker compose -f docker-compose.test.yml -f docker-compose.dev.yml logs -f api
docker compose -f docker-compose.test.yml -f docker-compose.dev.yml logs -f web
Invoke-WebRequest http://localhost:4000/api/health
Invoke-WebRequest http://localhost:3000
docker inspect --format '{{.State.Health.Status}}' pasakay-mysql-test
docker compose -f docker-compose.test.yml -f docker-compose.dev.yml exec api npm run migrate:status --workspace @pasakay/api
docker compose -f docker-compose.test.yml -f docker-compose.dev.yml exec api npm run migrate --workspace @pasakay/api
docker compose -f docker-compose.test.yml -f docker-compose.dev.yml down
```

`docker compose ... down` removes containers and the default network but preserves the named MySQL volume unless `--volumes` is supplied. Do not use `--volumes` when preserving local database data is required.

## Runtime Verification Update

The Docker daemon became available and the development stack was verified on 2026-11-15.

### Pre-flight and configuration

- Branch: `feat/authentication-rbac-issue-3`.
- Existing working-tree changes were inspected and preserved.
- Docker Engine reported version 29.6.1.
- `docker compose -f docker-compose.dev.yml config --quiet`: **PASSED** after correcting the development service inheritance/port override.
- The existing host `mysqld` process was listening on port 3307. No existing Pasakay container owned that port.
- The base test mapping remains 3307; the development Compose service maps MySQL to host port 3308 to avoid the conflict while retaining internal port 3306 and service name `mysql-test`.

### Image build

Command:

```text
docker compose -f docker-compose.dev.yml build
```

Result: **PASSED** for both application images:

- `pasakay-api` built from `apps/api/Dockerfile.dev`.
- `pasakay-web` built from `apps/web/Dockerfile.dev`.

The npm install layer reported dependency audit warnings inside the image build. No dependency changes or audit fixes were performed.

### Container startup

Command:

```text
docker compose -f docker-compose.dev.yml up -d
```

Result: **PASSED** after the development-only MySQL host-port override.

| Service | Status | Published port |
|---|---|---|
| `pasakay-mysql-test` | Running, healthy | `3308 -> 3306` |
| `pasakay-api-1` | Running | `4000 -> 4000` |
| `pasakay-web-1` | Running | `3000 -> 3000` |

Named volumes were created for MySQL data and container dependency directories. No existing volume was deleted or reset.

### Database verification

- MySQL health: **PASSED** (`running healthy`).
- API startup log: **PASSED** — `MySQL connection ready`.
- Direct API-container TCP check to `mysql-test:3306`: **PASSED**.
- Sequelize migration status from the API container: **PASSED**; `001-create-auth-tables` is pending.
- Migrations applied: **NONE**. The requested verification did not apply pending migrations.
- MySQL persistent volume: **PRESENT and mounted** as `pasakay_pasakay_mysql_test_data`.

### API verification

- API health endpoint `http://localhost:4000/api/health`: **PASSED**, HTTP 200 with `status: ok`.
- API container logs: **PASSED**; `tsx watch` started and API bound to `0.0.0.0:4000`.
- API typecheck inside the container: **PASSED**.
- API tests inside the container: **PASSED**, 43 tests passed, 0 failed, 4 MySQL integration tests skipped.

The integration tests remain skipped because migrations were intentionally not applied and the test command was not run with an enabled database integration setup.

### Frontend verification

- Frontend HTTP availability `http://localhost:3000`: **PASSED**, HTTP 200.
- Next.js development startup: **PASSED**; logs reported `Network: http://0.0.0.0:3000` and `Ready`.
- Hot-reload configuration: **CONFIGURED**, source bind mount plus `WATCHPACK_POLLING=true`; browser edit/reload behavior was not manually exercised.
- Frontend typecheck inside the container: **PASSED**.
- Existing workspace lint command `npm run lint --workspace @pasakay/web`: **FAILED** because `eslint .` scans generated `.next` files and reports seven `@next/next/no-assign-module-variable` errors plus two existing configuration warnings. Source-only lint from the web workspace (`npx eslint app`): **PASSED**.
- Frontend production build with the development container’s default `NODE_ENV=development`: **FAILED** during prerendering with the existing Next error `Html should not be imported outside of pages/_document`.
- Frontend production build with `NODE_ENV=production` in an isolated one-off container: **PASSED**; all 11 static pages generated successfully.

The production build result is the authoritative build result. Running `next build` concurrently with `next dev` was also avoided because both processes share the bind-mounted `.next` directory.

### Integration result

- Browser → web container: **PASSED** at `http://localhost:3000`.
- Browser/host → API container: **PASSED** at `http://localhost:4000/api/health`.
- API container → MySQL container: **PASSED** using `mysql-test:3306`.
- MySQL health/readiness: **PASSED**.
- Migration status: **PASSED**, pending migration reported without mutation.
- Full browser-level frontend-to-API interaction: **NOT VERIFIED**; no browser automation was run.

### Remaining issues

1. Development MySQL uses host port 3308 because host port 3307 is occupied by an existing local `mysqld` process. Internal service connectivity is unaffected.
2. Required MySQL migrations remain pending by instruction.
3. Required MySQL integration tests remain skipped.
4. The web ESLint flat config now ignores generated `.next`, `dist`, `build`, `coverage`, and dependency directories. Workspace lint passes with two pre-existing configuration warnings.
5. Production Docker images and production Compose configuration remain out of scope.

## Follow-up Verification: Browser, Isolated MySQL, and Workspace Lint

Follow-up verification was performed on 2026-11-15 without changing application business logic.

### Task 1 — Browser-level integration

**Status: BLOCKED for actual browser automation; static/runtime checks PASS.**

- The configured browser automation surface was unavailable (`iab` browser not available), so browser DevTools network and console evidence could not be collected.
- `apps/web/app/api-status.tsx` uses `NEXT_PUBLIC_API_URL` and falls back to `http://localhost:4000`; the Compose development value is `http://localhost:4000`.
- No `mysql-test` hostname is present in frontend API URL configuration. `mysql-test` is used only by the API container for internal MySQL connectivity.
- Host HTTP checks remained successful: frontend `http://localhost:3000` returned HTTP 200 and API health `http://localhost:4000/api/health` returned HTTP 200.
- CORS is configured for `http://localhost:3000` in the development API environment.
- The API status component exists but is not demonstrated as mounted in the primary booking flow; therefore this does not prove a user-visible browser API request occurred.

### Task 2 — MySQL integration tests

**Status: FAIL — isolated execution reached MySQL, but one existing test failed.**

- A separate `pasakay_integration_test` schema was created in the existing MySQL container and granted only to the existing test user. The development schema remained `pasakay_test`.
- Read-only schema inspection showed authentication tables in `pasakay_integration_test` and no authentication tables in `pasakay_test`; the development schema was not used for the integration test migration setup.
- The integration-enabled command was run with `RUN_MYSQL_INTEGRATION=1`, `NODE_ENV=test`, and `MYSQL_DATABASE=pasakay_integration_test`.
- Result: 5 test files executed; 46 tests passed, 1 failed, and 0 were skipped. The four MySQL tests were no longer skipped.
- The failing assertion is in `auth-mysql.integration.test.ts`: after refresh-token reuse, the test expected every session in the family to have `revokedAt !== null`, but at least one persisted session remained unrevoked against MySQL.
- No source fix was applied. No application migration was applied to `pasakay_test`; the isolated test suite created its own test schema as a test-only setup step.

### Task 3 — Workspace lint

**Status: PASS with warnings.**

- `apps/web/eslint.config.mjs` was updated only to ignore generated/dependency output: `.next/**`, `node_modules/**`, `dist/**`, `build/**`, and `coverage/**`.
- Root `npm.cmd run lint` now passes with exit code 0.
- Two existing non-fatal warnings remain for anonymous default exports in `apps/web/eslint.config.mjs` and `apps/web/postcss.config.mjs`.
- Existing source lint rules were preserved.

### Follow-up commands and outcomes

```text
docker compose -f docker-compose.dev.yml exec -T -e RUN_MYSQL_INTEGRATION=1 -e NODE_ENV=test -e MYSQL_DATABASE=pasakay_integration_test api npm run test --workspace @pasakay/api
FAIL: 46 passed, 1 failed, 0 skipped; refresh-token family revocation assertion failed.

npm.cmd run lint
PASS: exit 0; 2 warnings.

docker compose -f docker-compose.dev.yml exec -T api npm run migrate:status --workspace @pasakay/api
PASS: development schema remains pending; no application migration applied.
```

### Updated limitations

1. Actual browser network/console verification remains blocked by unavailable browser automation in this environment.
2. MySQL integration execution is no longer skipped, but the refresh-token family revocation test fails against the isolated MySQL schema and requires a separately approved authentication-code investigation.
3. The isolated integration schema remains separate from `pasakay_test`; no development data was deleted or reset.
