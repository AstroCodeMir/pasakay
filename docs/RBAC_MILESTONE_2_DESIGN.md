# Pasakay RBAC — Milestone 2 Role and Scope Administration Design

**Date:** 2026-11-15 (Asia/Manila)
**Branch:** `feat/authentication-rbac-issue-3`
**Status:** Read-only reassessment and implementation design. This document does not authorize implementation.

## 1. Current Implementation Findings

The current backend provides a substantial authentication foundation:

- Public registration creates `PASSENGER` accounts and rejects submitted roles.
- Login uses Argon2id password verification and generic credential errors.
- Access JWTs contain user and session identifiers and are validated for signature, algorithm, issuer, audience, expiry, active user, and active refresh session.
- Refresh sessions are persisted with hashed tokens, family IDs, expiry, rotation, revocation, row locking, and transactional rotation.
- Refresh-token reuse now commits family-wide revocation before returning `REFRESH_TOKEN_REUSE`; the error is raised after the transaction commits.
- Logout revokes the presented refresh session.
- `GET/PATCH /api/auth/me` are protected and profile updates do not accept role or account-status fields.
- `requireAuth`, `requireRoles`, and `requireScope` exist. `requireScope` supports `OPERATOR`, `PORT`, and `LGU` assignments and permits `SUPER_ADMIN` scope bypass.

The current implementation does not yet provide role or scope administration:

- No administrative user-role endpoint exists.
- No scope-assignment create, update, or revoke endpoint exists.
- No audit-event model, migration, repository, or persistence mechanism exists.
- No business/resource route currently consumes `requireRoles` or `requireScope`.
- No route-level IDOR or cross-scope resource authorization is currently demonstrable.

The current database migration contains `users`, `refresh_sessions`, and `scope_assignments`. It does not contain an audit-event table, operator/port/LGU resource tables, or domain relationships needed to authorize bookings by trip/operator.

## 2. Authentication and Refresh-Security Reassessment

The latest refresh correction was verified against fresh isolated MySQL schemas:

- Focused integration suite: 4 passed, 0 failed.
- Complete API suite: 47 passed, 0 failed, 0 skipped.
- API typecheck passed.

The correction addresses the previous transaction rollback defect: throwing inside the reuse-detection transaction rolled back the revocation update. The current flow updates all non-revoked sessions in the family, commits, then raises the security error. The same commit-before-error pattern is used for inactive-account family revocation.

Remaining authentication design considerations for Milestone 2:

1. Access-token claims contain a role, but protected middleware obtains the current user through `verifyAccess`; future authorization must use current persisted role and scope state, not trust stale client claims.
2. Role or scope revocation must therefore be checked on every protected administrative/resource request, or the access-token/session revocation policy must explicitly invalidate affected sessions.
3. The existing tests prove authentication and refresh behavior, but do not prove authorization after a role or scope change because no administration endpoint exists.
4. The integration test setup currently requires a separately named `pasakay_*_test` database. The development schema must not be used for destructive test setup.

## 3. Architecture Gaps

| Gap | Consequence | Milestone 2 response |
|---|---|---|
| No role administration API | Roles cannot be safely assigned after registration | Add SUPER_ADMIN-only role administration endpoints. |
| No scope administration API | Operator, port, and LGU authority cannot be provisioned or revoked | Add validated scope-assignment endpoints. |
| No audit persistence | Privileged changes cannot be independently reconstructed | Add append-only audit events and transactional writes. |
| No audit correlation context | Administrative actions cannot be tied reliably to requests | Add request/correlation ID propagation. |
| Scope assignments have no role compatibility enforcement | A user could receive semantically invalid scope types if an assignment path is later added | Enforce role/scope compatibility in the service layer and database-facing workflow. |
| No protected domain routes | Resource authorization remains unverified | Keep administration design separate; select a domain route in the next milestone. |
| No audit read policy | Visibility and privacy of audit records are undefined | Restrict audit reads to SUPER_ADMIN initially and define retention. |

## 4. Approved Authorization Rules

The implementation must preserve these decisions:

- Only `SUPER_ADMIN` may assign, modify, or revoke roles and scopes.
- Public registration always creates `PASSENGER`; no privileged self-assignment is allowed.
- Users cannot modify their own role or account status through `/api/auth/me`.
- `OPERATOR` access to passenger bookings is limited to bookings whose trip belongs to an assigned operator; authorization must resolve this relationship server-side.
- `PORT_PERSONNEL` exclusively performs check-in and boarding confirmation and is bounded by individual `PORT` assignments. Multiple port assignments are allowed.
- `LGU_ADMIN` is bounded to one or more individual LGU scopes; Alabat, Atimonan, and Perez remain separate scopes.
- `SUPER_ADMIN` has system-wide scope access. Cross-scope administrative actions always require an audit event.
- Missing/invalid authentication returns `401`; authenticated but unauthorized access returns `403`; invalid request data returns `400` where applicable.

## 5. Proposed Database Changes

### 5.1 Audit events

Add an `audit_events` table through a new migration. Proposed columns:

| Column | Proposed type/rule |
|---|---|
| `id` | UUID primary key |
| `actor_user_id` | UUID, non-null foreign key to `users`; retain actor identity even if target is deleted where operational policy requires it |
| `target_user_id` | Nullable UUID foreign key to `users` |
| `action` | Short controlled string or database enum, indexed |
| `resource_type` | Controlled string, non-null |
| `resource_id` | Nullable UUID/string for the affected resource |
| `previous_values` | JSON, nullable; allowlisted fields only |
| `new_values` | JSON, nullable; allowlisted fields only |
| `affected_scope_type` | Nullable `OPERATOR`, `PORT`, or `LGU` |
| `affected_scope_id` | Nullable UUID/string |
| `reason` | Nullable bounded text; mandatory for approved sensitive actions if policy requires it |
| `correlation_id` | Bounded string, indexed |
| `created_at` | Non-null timestamp, server generated |

Do not store passwords, password hashes, access tokens, refresh tokens, raw token hashes, or database credentials in audit payloads. JSON values must be constructed from an allowlist rather than serializing full Sequelize instances.

### 5.2 Existing model considerations

The existing `User.role` and `ScopeAssignment` tables are sufficient for the first administration workflow. No new role table is required because the role enum is fixed and explicitly approved. `ScopeAssignment` already supports multiple individual port assignments through its unique `(user_id, scope_type, scope_id)` index.

The service must enforce role/scope compatibility. Proposed initial compatibility:

| Target role | Allowed assignment type |
|---|---|
| `PASSENGER` | None |
| `OPERATOR` | `OPERATOR` only |
| `PORT_PERSONNEL` | `PORT` only; multiple rows allowed |
| `LGU_ADMIN` | `LGU` only |
| `SUPER_ADMIN` | No scope assignment required; system-wide access |

This mapping is the direct implementation of the approved scope decisions. Any mixed-scope exception requires product-owner approval before implementation.

### 5.3 Migration requirements

The audit migration must:

1. Create `audit_events` with indexes for actor, target, action, correlation ID, and creation time.
2. Define foreign-key behavior deliberately; audit retention may require `SET NULL` for deleted targets rather than cascading audit deletion.
3. Be reversible with a `down` migration in dependency-safe order.
4. Pass the migration transaction explicitly to every table/index operation.
5. Be tested with migration up, rollback, reapply, foreign-key checks, and a failure/rollback scenario in an isolated MySQL database.

No migration was executed or modified during this audit.

## 6. Proposed API Design

These are proposed endpoints; they do not currently exist.

### 6.1 Role administration

`PATCH /api/admin/users/:userId/role`

Controls: `requireAuth` then `requireRoles('SUPER_ADMIN')`, strict body validation, transactional role update plus audit event.

Request:

```json
{
  "role": "PORT_PERSONNEL",
  "reason": "Assigned to port operations"
}
```

Response `200`:

```json
{
  "user": {
    "id": "user-uuid",
    "role": "PORT_PERSONNEL",
    "accountStatus": "ACTIVE"
  },
  "auditEventId": "audit-uuid"
}
```

The response must not include a password hash or token. A role change to `PASSENGER` must remove incompatible scope assignments in the same transaction, or reject the request if explicit cleanup is not approved. The safer default is reject until the operator explicitly requests scope revocation through a separate audited action.

### 6.2 Scope assignment

`POST /api/admin/users/:userId/scopes`

Controls: `requireAuth`, `requireRoles('SUPER_ADMIN')`, strict role/type compatibility validation, duplicate prevention, and audit persistence.

Request:

```json
{
  "scopeType": "PORT",
  "scopeId": "port-uuid",
  "reason": "Assigned to North Port operations"
}
```

Response `201`:

```json
{
  "scope": {
    "id": "assignment-uuid",
    "userId": "user-uuid",
    "scopeType": "PORT",
    "scopeId": "port-uuid"
  },
  "auditEventId": "audit-uuid"
}
```

### 6.3 Scope revocation

`DELETE /api/admin/users/:userId/scopes/:scopeType/:scopeId`

Controls: `requireAuth`, `requireRoles('SUPER_ADMIN')`, strict path validation, transactional deletion plus audit event.

Response: `204 No Content` on successful revocation. A missing assignment may return `404` or an idempotent `204`; choose one consistently before implementation. The initial recommendation is `404` for an explicitly requested nonexistent assignment, with `403` reserved for an unauthorized actor.

### 6.4 Administrative reads

`GET /api/admin/users/:userId/authorization`

Controls: SUPER_ADMIN only. Returns role and scope assignments, never credentials or tokens. This endpoint is optional for the first implementation but useful for operational verification and should be read-only.

`GET /api/admin/audit-events`

Controls: SUPER_ADMIN only, paginated and filterable by actor, target, action, scope, and time range. This endpoint must not allow mutation, arbitrary JSON filtering, or secret-bearing fields.

## 7. Role and Scope Assignment Workflow

1. `POST /api/auth/register` creates only `PASSENGER`.
2. A controlled/offline process provisions the initial `SUPER_ADMIN`.
3. The SUPER_ADMIN authenticates and submits a role or scope administration request.
4. The API authenticates the actor and checks the current persisted actor role.
5. The API validates the target user, role enum, scope type, scope identifier format, compatibility, and reason requirements.
6. The API loads current target role/scopes and constructs an allowlisted before/after audit payload.
7. The API updates the role or assignment and inserts the audit event in one transaction.
8. The API commits before responding. If any write fails, both the authorization change and audit event roll back.
9. Subsequent protected requests must use current database-backed role/scope state. Existing access tokens must not preserve revoked authority.
10. The API returns only safe authorization metadata and an audit event identifier.

No endpoint may accept a caller-supplied actor ID, role claim, scope ownership claim, or privileged authorization header as proof of authority.

## 8. Audit-Event Design

Every role/scope mutation creates one immutable event. Required event content:

- authenticated actor user ID;
- target user ID, when applicable;
- action such as `ROLE_ASSIGNED`, `ROLE_CHANGED`, `ROLE_REVOKED`, `SCOPE_ASSIGNED`, or `SCOPE_REVOKED`;
- resource type and ID;
- allowlisted previous and new values;
- affected scope type and ID;
- server timestamp;
- request/correlation ID;
- reason when mandatory by policy.

Cross-scope SUPER_ADMIN actions must never be silently bypassed. The administrative service should require an audit record before considering the operation successful. Audit inserts must be in the same transaction as the authorization mutation.

Audit records must be append-only from ordinary API paths. No update/delete endpoint should be implemented for audit records. Database-level access to audit tables should be restricted operationally outside the application user’s normal privileges where feasible.

## 9. Transaction Strategy

Use one Sequelize transaction per administrative command:

```text
BEGIN
  lock target user
  lock/read relevant scope assignment rows
  validate current state and role/scope compatibility
  apply role or scope mutation
  insert audit event
COMMIT
```

If a mutation fails, throw inside the transaction so the authorization update and audit insert roll back together. This differs from refresh reuse handling, where the security revocation must commit before the error is returned.

For concurrent changes:

- lock the target user row for role mutations;
- lock the specific assignment or use the unique index for duplicate scope creation;
- treat duplicate-key races as a safe conflict response;
- use a deterministic ordering when locking user and assignment rows;
- never trust a pre-transaction authorization decision after the transaction begins.

## 10. Error Handling and Status Codes

| Condition | Response |
|---|---|
| Missing bearer token | `401 UNAUTHENTICATED` |
| Invalid/expired/revoked session | `401 UNAUTHENTICATED` |
| Authenticated non-SUPER_ADMIN | `403 FORBIDDEN` |
| Invalid role/scope/body/path | `400 VALIDATION_ERROR` |
| Target user not found | `404 NOT_FOUND` |
| Scope assignment not found for revoke | Recommended `404 NOT_FOUND` |
| Duplicate scope assignment | `409 CONFLICT` |
| Role/scope incompatibility | `400 INVALID_SCOPE_ASSIGNMENT` |
| Transaction/database failure | Generic `500 INTERNAL_ERROR`; no SQL or sensitive values |

Error responses must not disclose whether an unrelated privileged account exists when that distinction is not required by the approved administrative workflow.

## 11. Automated Test Matrix

### Authentication and current-session behavior

| Scenario | Expected |
|---|---|
| Missing/invalid access token | 401 |
| Suspended/disabled user on protected route | 401 |
| Refresh rotation | New session succeeds; old token is invalid |
| Refresh reuse | All sessions in family persisted as revoked; 401 reuse error |
| Logout | Presented refresh session cannot be reused |

### Role administration

| Scenario | Expected |
|---|---|
| Missing auth assigns role | 401 |
| PASSENGER assigns own role | 403 |
| LGU_ADMIN assigns another role | 403 |
| SUPER_ADMIN assigns valid role | 200; role and audit event committed |
| Invalid role string | 400; no mutation/audit event |
| Client targets actor ID different from token | Target is authorized only by SUPER_ADMIN role; actor identity comes from token |
| Self-escalation through `/me` | Role unchanged; validation failure or ignored unknown field |
| Failed role mutation | Role and audit event both roll back |

### Scope administration

| Scenario | Expected |
|---|---|
| Non-SUPER_ADMIN scope assignment/revocation | 403 |
| OPERATOR with PORT scope | 400; no row/audit event |
| PORT_PERSONNEL with two individual ports | Both assignments succeed and are independently returned |
| Duplicate port assignment | 409; one assignment and no duplicate audit event |
| LGU_ADMIN assigned Alabat | Assignment succeeds only as `LGU`; no Atimonan/Perez access implied |
| Scope revocation | Row removed; next protected request denied |
| SUPER_ADMIN cross-scope change | Mutation succeeds and mandatory audit event exists |
| Failed scope mutation | Scope row and audit event roll back |

### Security and concurrency

- IDOR attempts against another target user’s administration record.
- Client-supplied actor, role, owner, or scope claims cannot override server authorization.
- Concurrent role changes produce one deterministic final state and corresponding audit history.
- Concurrent identical scope creation produces one row and one successful audit event.
- Concurrent revoke/assign operations do not leave an audit event without the matching authorization state.
- Audit responses contain no passwords, password hashes, access tokens, refresh tokens, or token hashes.

Tests should use unit tests for schemas/policies, mocked service tests for transaction branches, Supertest tests for route status behavior, and MySQL integration tests for constraints, persistence, locks, rollback, and audit consistency.

## 12. Implementation Sequence

### Milestone 2.0 — Confirm remaining decisions

Approve audit retention, reason requirements, audit visibility, role downgrade behavior when scopes exist, audit foreign-key deletion policy, and the exact initial admin endpoint set.

### Milestone 2.1 — Audit model and migration

Implement the audit model, migration, repository/service, safe serialization, indexes, and migration tests. Do not expose an endpoint yet until persistence behavior is proven.

### Milestone 2.2 — Authorization administration service

Implement role and scope validation policies, compatibility rules, transaction boundaries, and service-level tests. Keep actor identity derived from `req.auth`.

### Milestone 2.3 — SUPER_ADMIN routes

Add only the approved administrative routes with strict Zod schemas, `requireAuth`, `requireRoles('SUPER_ADMIN')`, safe responses, and centralized error handling.

### Milestone 2.4 — MySQL and concurrency verification

Run the complete suite against a fresh isolated test schema. Verify role/scope changes, audit consistency, rollback, duplicate races, and immediate authorization effects. Required integration tests must have zero skips.

### Milestone 2.5 — Security review

Review route inventory, IDOR boundaries, audit payloads, logs, error responses, database privileges, and stale-token behavior. Obtain approval before selecting the first business resource route.

## 13. Definition of Done

Milestone 2 is complete only when:

- only SUPER_ADMIN can mutate roles and scope assignments;
- public registration and self-service profile updates cannot escalate privileges;
- role and scope compatibility is enforced server-side;
- multiple individual PORT assignments work and are independently revocable;
- Alabat, Atimonan, and Perez remain isolated LGU scope IDs;
- role/scope mutations and audit events commit or roll back together;
- SUPER_ADMIN cross-scope operations always create complete audit events;
- audit records are immutable through ordinary API endpoints and contain no secrets;
- subsequent authorization uses current persisted role/scope state;
- 401, 403, 400, 404, 409, rollback, IDOR, and concurrency behavior is tested;
- MySQL migration, constraints, persistence, and integration tests pass with zero required skips;
- no business route is added without an authorization inventory entry and a corresponding policy test.

## 14. Risks and Unresolved Decisions

1. Whether a role downgrade should automatically revoke incompatible scopes or require explicit scope revocation first. Recommendation: reject downgrade until incompatible scopes are explicitly removed, avoiding silent privilege-state changes.
2. Whether audit reasons are mandatory for every administrative action or only cross-scope/sensitive mutations.
3. Audit retention period, archival, and visibility requirements.
4. Whether deleted users remain represented by nullable target references or immutable denormalized target metadata.
5. The exact first business resource for post-Milestone-2 route enforcement.
6. Whether an audit read endpoint is in scope immediately or only persistence is required.
7. Database privileges required to make audit tables append-only operationally.

## 15. Files and Read-Only Confirmation

Created:

- `docs/RBAC_MILESTONE_2_DESIGN.md`

No application source code, models, migrations, routes, middleware, Docker configuration, dependencies, environment files, or database structure were modified. No migrations were executed. Existing uncommitted changes were preserved; no reset, stash, stage, commit, push, or cleanup operation was performed.
