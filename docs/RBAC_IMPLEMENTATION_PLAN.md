# Pasakay RBAC Implementation Plan

**Date:** 2026-11-15 (Asia/Manila)
**Branch context:** `feat/authentication-rbac-issue-3`
**Status:** Planning document only; no implementation changes authorized by this document.

## Executive Summary

The existing API has a sound authentication foundation and reusable authorization primitives, but RBAC is not yet an enforceable application capability. The current code defines five roles, three scope types, `requireAuth`, `requireRoles`, and `requireScope`, but no business/resource routes consume the role or scope middleware. There is no controlled role/scope assignment workflow, no resource-level authorization test suite, and no verified MySQL execution.

This plan completes RBAC incrementally without changing the current roadmap. It treats the API as the authorization authority, keeps the web client untrusted for permissions, and requires every protected resource to enforce both role and ownership/scope rules server-side. Decisions marked **[PO APPROVAL]** require product-owner confirmation before implementation.

The plan deliberately does not add permissions or resource behavior that is already committed in the documentation. Where the documentation establishes a future domain but not a precise rule, the rule is proposed and flagged for approval.

## Role-Permission Matrix

The matrix below is the proposed baseline for the five existing roles. “Read” means view authorized data; “manage” means create/update/delete or perform the corresponding operational action. Exact CRUD semantics for future resources require approval where noted.

| Capability | PASSENGER | OPERATOR | PORT_PERSONNEL | LGU_ADMIN | SUPER_ADMIN |
|---|---|---|---|---|---|
| Register and manage own profile | Own | Own | Own | Own | Own |
| View public schedules/fares | Read public | Read | Read | Read | Read |
| Create/manage own passenger bookings | Manage own | **[PO APPROVAL]** none by default | **[PO APPROVAL]** operational lookup only | **[PO APPROVAL]** read-only support | Manage/system support |
| View own booking history/tickets | Read own | **[PO APPROVAL]** assigned operator data | **[PO APPROVAL]** assigned port manifests | **[PO APPROVAL]** reporting view | Read all for support/audit |
| Manage operator vessels/trips/fares | None | Manage assigned operator scope | None | None | Manage all |
| Manage walk-in sales/manifests | None | Manage assigned operator scope | Operate assigned port scope | None | Manage all |
| Check-in/boarding operations | None | **[PO APPROVAL]** operator oversight | Manage assigned port scope | None | Manage all |
| Publish or administer travel advisories | Read public | None | None | Manage assigned LGU scope | Manage all |
| Suspend/authorize operational changes | None | **[PO APPROVAL]** limited operator actions | **[PO APPROVAL]** limited port actions | Manage assigned LGU policy scope | Manage all |
| Manage users, roles, and scope assignments | None | None | None | None by default | Manage all |
| View security/audit events | Own security events only | Assigned operator events only if approved | Assigned port events only if approved | Assigned LGU events only if approved | Manage/read all |

The first implementation should use explicit route policies rather than infer permissions from role names. A future permissions layer may replace the matrix with named permissions, but that is not required by the current codebase and should not be introduced without approval.

## Resource Access Matrix

| Resource | PASSENGER | OPERATOR | PORT_PERSONNEL | LGU_ADMIN | SUPER_ADMIN | Scope boundary |
|---|---|---|---|---|---|---|
| User profile | Own record | Own record | Own record | Own record | Any for administration | User ID must come from token for self-service routes. |
| Users/roles | None | None | None | None | All | Administrative endpoints must be separate from `/me`. |
| Scope assignments | None | None | None | None | All | Assignment target and scope type must be server-validated. |
| Operators | None | Own operator context | Read only if explicitly approved | Read only if explicitly approved | All | Operator ID must be derived or checked server-side. |
| Ports | Public/read as needed | Read assigned/operated ports | Manage assigned ports | Read relevant ports | All | Port assignment is the boundary for port operations. |
| Routes/trips/fares | Read public | Manage assigned operator resources | Read operationally relevant data | Read/reporting | All | Operator scope is required for mutation. |
| Vessels | None/public display | Manage assigned operator vessels | Read for assigned port operations | Read/reporting | All | Never trust a client-supplied operator ID without scope check. |
| Passenger bookings | Own records | Assigned operator records if approved | Assigned port operational records | Reporting/read-only if approved | All | Passenger ownership and operational scope are separate checks. |
| Manifests/check-ins | Own ticket/status | Assigned operator | Assigned port | Read/reporting if approved | All | Port personnel must be limited to assigned port/trip context. |
| Travel advisories | Public read | Public read | Public read | Manage assigned LGU | All | LGU scope controls publication and editing. |
| Audit/security events | Own relevant events | Assigned scope if approved | Assigned scope if approved | Assigned scope if approved | All | Audit visibility requires explicit approval. |

## Scope and Ownership Rules

### OPERATOR scope

An `OPERATOR` assignment identifies the ferry operator organization whose vessels, trips, fares, schedules, manifests, and operator-owned operational records the user may manage. An operator user may not use an operator ID in the request body or URL to access another operator’s data unless a matching `ScopeAssignment` exists.

**[PO APPROVAL]** Confirm whether an operator user may manage bookings, manifests, or check-in status directly, or whether those actions belong exclusively to port personnel.

### PORT scope

A `PORT` assignment identifies the port boundary for port personnel operations: check-in, boarding confirmation, manifests, and port-facing operational views. A port user may only access records whose effective port/trip context resolves to an assigned port. A request containing a different port ID must return 403, even if the record exists.

**[PO APPROVAL]** Confirm whether personnel can operate both origin and destination sides of a trip and whether assignments are to individual ports, port groups, or an LGU-managed port authority.

### LGU scope

An `LGU` assignment identifies the local-government boundary for advisories, authorized suspensions, holiday schedules, operational monitoring, and reporting described in the roadmap. LGU users may not administer another LGU’s advisories or operational policy.

**[PO APPROVAL]** Confirm the canonical LGU identifier and whether Alabat, Atimonan, and Perez are separate LGU scopes or belong to a broader Quezon Province scope.

### Ownership and authorization order

Every protected handler should apply checks in this order:

1. `requireAuth` validates the bearer token, active account, and active refresh session.
2. `requireRoles` limits the endpoint to the allowed role set.
3. The handler loads the target resource by ID using a parameterized query.
4. `requireScope` or an equivalent resource-aware policy verifies the target’s operator, port, or LGU boundary.
5. The handler applies record ownership rules, such as passenger-owned booking access.
6. The response uses 404 for resources intentionally hidden from unauthorized principals where the product security policy requires non-disclosure; otherwise use the established 403 forbidden shape. **[PO APPROVAL]** Choose the project-wide 403 versus concealment policy.

## SUPER_ADMIN versus LGU_ADMIN

`SUPER_ADMIN` is the system-wide administrative role. It may administer users, roles, scope assignments, and all operator, port, LGU, booking, operational, and audit resources, subject to explicit audit logging and operational safeguards. It is not provisioned through public registration; the architecture document requires offline or controlled provisioning.

`LGU_ADMIN` is a scoped administrative role. It may manage only LGU-owned functions and records within its assigned LGU scope, primarily travel advisories, authorized suspensions, holiday schedules, monitoring, and reports described in the roadmap. It must not create or elevate users, assign arbitrary roles, bypass operator/port scope, or access unrelated LGU data.

**[PO APPROVAL]** Confirm whether a SUPER_ADMIN should bypass all scope checks or still require an explicit audit context/reason code for cross-scope actions. The current `requireScope` implementation allows SUPER_ADMIN bypass; retaining that behavior is the lowest-change option but requires audit controls.

## API Authorization Plan

The current routes remain the baseline:

| Route family | Required controls | Planned rule |
|---|---|---|
| `POST /api/auth/register` | Public + rate limit + schema | Always create PASSENGER; reject role input. |
| `POST /api/auth/login` | Public + rate limit + schema | Generic invalid-credential response. |
| `POST /api/auth/refresh` | Public + rate limit + schema | Rotate and detect reuse in a DB transaction. |
| `POST /api/auth/logout` | Public + rate limit + schema | Revoke presented refresh session. |
| `GET/PATCH /api/auth/me` | `requireAuth` + schema | Own profile only; no role/status/scope mutation. |

Future route families should be protected as follows, subject to domain model availability:

| Route family | Controls | Intended roles/scopes |
|---|---|---|
| `/api/admin/users` | `requireAuth`, `requireRoles('SUPER_ADMIN')` | SUPER_ADMIN only. |
| `/api/admin/scope-assignments` | `requireAuth`, `requireRoles('SUPER_ADMIN')` | SUPER_ADMIN only until a delegated admin workflow is approved. |
| `/api/operators/:operatorId/*` | `requireAuth`, role middleware, operator scope | OPERATOR for assigned operator; SUPER_ADMIN all. |
| `/api/ports/:portId/*` | `requireAuth`, `requireRoles('PORT_PERSONNEL', 'SUPER_ADMIN')`, port scope | Assigned port personnel; SUPER_ADMIN all. |
| `/api/lgus/:lguId/advisories/*` | `requireAuth`, `requireRoles('LGU_ADMIN', 'SUPER_ADMIN')`, LGU scope | Assigned LGU admin; SUPER_ADMIN all. |
| `/api/bookings/*` | `requireAuth` for private operations plus ownership/scope policy | PASSENGER own bookings; approved operational roles for assigned records. |
| `/api/public/schedules`, `/api/public/fares`, `/api/public/advisories` | Public read | No authentication, with publication/status filtering. |

Do not accept a role, operator ID, port ID, LGU ID, or ownership claim from the client as proof of authorization. Client-supplied identifiers are lookup inputs only; authorization must use server-loaded relationships and assignments.

## Role and Scope Assignment Workflow

1. Public registration creates only an active `PASSENGER`.
2. A controlled provisioning procedure creates the first `SUPER_ADMIN` offline or through a database-admin workflow, as documented in `README.md` and `ARCHITECTURE.md`.
3. `SUPER_ADMIN` creates or promotes an account through an authenticated administration route.
4. The server validates the requested role against the fixed role enum and rejects PASSENGER self-promotion or arbitrary role strings.
5. For `OPERATOR`, `PORT_PERSONNEL`, and `LGU_ADMIN`, the administrator creates one or more scope assignments in the same controlled workflow.
6. The workflow validates that the scope type is compatible with the role. **[PO APPROVAL]** Decide whether OPERATOR may have PORT/LGU assignments or only OPERATOR assignments.
7. Role and scope changes are transactional: either the complete assignment succeeds or no partial authorization state is committed.
8. Every role/scope change records actor, target user, old value, new value, scope, reason, timestamp, and request correlation ID in an audit event. **[PO APPROVAL]** Confirm audit-event retention and visibility requirements.
9. Removing a role or scope must invalidate or restrict subsequent requests immediately through database-backed authorization checks; existing access-token claims must not be treated as sufficient authority.
10. There is no public endpoint that accepts `role: SUPER_ADMIN`, and no default administrator password or seed account.

## Security Risks and Mitigations

| Risk | Mitigation / verification |
|---|---|
| Privilege escalation through registration | Strict schema, fixed PASSENGER provisioning, negative tests for role fields and unknown fields. |
| Self-promotion through profile update | Profile schema allows only full name; add regression test asserting role/status remain unchanged. |
| IDOR through resource IDs | Load resource, resolve owner/scope server-side, and test same-role users against another user/operator/port/LGU. |
| Scope confusion | Use typed scope policies; require the route resource’s actual scope to match assignment, not a client-provided scope parameter. |
| Stale authorization after role removal | Query current user/account/scope state for protected requests; test role/scope removal followed by access. |
| SUPER_ADMIN overreach | Require audit logging, explicit admin routes, and optionally reason codes; confirm bypass policy. |
| Refresh-token replay | Row lock, token hash lookup, family revocation, concurrent refresh test, and MySQL verification. |
| Migration partial state | Pass the same Sequelize transaction to migration operations and verify up/down failure behavior before implementation approval. |
| Sensitive error disclosure | Keep generic auth errors; avoid database errors, hashes, tokens, and role internals in HTTP responses. |
| Authorization bypass by unprotected route | Maintain an authorization inventory and add a test that enumerates protected route registration/policy coverage. |

## Automated Test Plan

### Authentication tests

- Registration creates PASSENGER and rejects role injection, privileged-role strings, and unknown fields.
- Duplicate emails are normalized and rejected without leaking account details.
- Login accepts correct credentials and rejects wrong credentials, malformed input, suspended users, and disabled users generically.
- Password hashes differ from plaintext and can be verified only with the correct password.
- JWT rejects invalid signature, algorithm, issuer, audience, expiry, missing subject, missing session ID, inactive user, revoked session, and expired session.
- Refresh rotates one token, rejects the old token, revokes the token family on reuse, and allows only one concurrent refresh.
- Logout prevents subsequent refresh use.
- `/me` returns only the authenticated user and never exposes password hashes.

### RBAC and authorization tests

- Missing bearer token returns 401.
- Invalid, expired, revoked, or inactive-account token returns 401.
- Each role receives 403 on routes outside its role policy.
- Each allowed role receives success on its permitted route.
- A user with matching operator/port/LGU assignment succeeds.
- A user with a different assignment receives 403.
- SUPER_ADMIN behavior matches the approved bypass policy.
- Removing a role or scope blocks the next protected request.
- A passenger cannot access another passenger’s profile or booking.
- An operator cannot access another operator’s vessel, trip, fare, manifest, or booking data.
- Port personnel cannot access another port’s check-in or manifest data.
- LGU_ADMIN cannot read or modify another LGU’s advisories or operational policies.
- Client-supplied role/scope/owner fields cannot override server authorization.

### Test structure

Use pure middleware tests for `requireRoles` and mocked `ScopeAssignment` tests for branch behavior, then add Supertest route tests for real protected endpoints. The final gate must include MySQL-backed tests because mocked model calls cannot prove foreign keys, row locks, transactions, or persistence.

## MySQL Verification Plan

1. Start `docker-compose.test.yml` and wait for the MySQL health check.
2. Copy the documented test environment values without exposing them in logs.
3. Run migration `status` against an empty test database and confirm the expected migration is pending.
4. Run migration `up`; confirm `users`, `refresh_sessions`, `scope_assignments`, and `SequelizeMeta` exist.
5. Verify foreign keys, cascade deletion, unique email/token constraints, role/status enums, and unique scope assignment constraints with targeted SQL assertions or Sequelize tests.
6. Run the complete API test suite with `RUN_MYSQL_INTEGRATION=1`; no integration tests may be skipped.
7. Verify registration, normalized duplicate detection, login, `/me` ownership, refresh rotation, concurrent refresh, reuse family revocation, and logout invalidation against MySQL.
8. Add and run role/scope fixtures for matching and mismatching assignments and IDOR attempts.
9. Run migration `down`; confirm dependent tables are removed in the correct order and `SequelizeMeta` is updated.
10. Re-run migration `up` after rollback to prove repeatability.
11. Exercise a deliberate migration failure in an isolated test database and confirm no partial schema remains. **[PO/ENGINEERING APPROVAL]** Define the safe failure-injection method before implementing it.
12. Record command results, test counts, skipped-test count, schema assertions, and cleanup outcome in CI or the next audit report. Never print passwords, tokens, or database credentials.

## Implementation Milestones

### Milestone 0 — Decisions and authorization inventory

Document approved role capabilities, scope ownership, SUPER_ADMIN bypass policy, 403 versus 404 behavior, and audit-event requirements. Produce a route/resource inventory showing every endpoint’s required auth, roles, scope, and ownership policy.

**Exit criteria:** All **[PO APPROVAL]** items resolved or explicitly deferred; no code changes required.

### Milestone 1 — Authorization policy tests and middleware coverage

Add isolated tests for `requireAuth`, `requireRoles`, and `requireScope`, including 401, 403, matching assignment, mismatched assignment, and SUPER_ADMIN behavior. Add regression tests for self-promotion and profile mutation boundaries.

**Exit criteria:** Middleware behavior is proven independently; tests do not require new business models.

### Milestone 2 — Controlled role/scope administration design

Implement only the approved administration boundary: SUPER_ADMIN-only user role changes and scope assignment/revocation, with strict schemas, transactions, audit events, and no public privileged registration. If the product owner chooses offline-only assignment for this phase, document that decision instead of adding routes.

**Exit criteria:** Assignment rules, compatibility rules, audit fields, and immediate revocation behavior are tested.

### Milestone 3 — First protected resource family

Select one resource family whose domain model already exists or is explicitly approved for implementation. Attach `requireAuth`, `requireRoles`, scope enforcement, ownership checks, and route tests. Prefer a narrow representative family such as LGU advisories or operator-scoped resources once its model exists.

**Exit criteria:** Allowed, forbidden, cross-scope, IDOR, and inactive-account paths pass against the intended persistence layer.

### Milestone 4 — Expand route policy coverage

Apply the approved policy table to additional operator, port, LGU, and booking routes. Review every route for accidental public exposure and ensure roles are not trusted from request payloads.

**Exit criteria:** Authorization inventory has no unclassified private route and every protected resource has a policy test.

### Milestone 5 — MySQL integration and migration gate

Run the Docker-backed migration and authentication suite, add RBAC fixtures, verify rollback/reapply, and resolve transaction propagation findings. Ensure the CI gate fails if integration tests are skipped.

**Exit criteria:** Zero failed and zero skipped required integration tests; migration up/down and refresh-token concurrency pass.

### Milestone 6 — Security review and Phase 1 closure evidence

Review logs, error responses, token handling, audit events, role/scope changes, and route coverage. Update only the appropriate completion evidence after approval; do not alter roadmap scope as part of this plan.

**Exit criteria:** Security review is signed off, test evidence is reproducible, and the owner accepts any explicitly deferred decisions.

## Definition of Done

RBAC may be considered complete within the approved scope only when:

- The five roles and approved permissions are documented and implemented without implicit role assumptions.
- Scope boundaries for OPERATOR, PORT, and LGU are approved, enforced against server-loaded resources, and tested.
- Role and scope assignment is controlled, validated, transactional, auditable, and cannot be performed through public registration.
- Every private business route uses the correct combination of `requireAuth`, role policy, scope policy, and ownership checks.
- SUPER_ADMIN behavior and LGU_ADMIN limitations match an approved policy.
- 401, 403, concealment/404, privilege-escalation, cross-scope, and IDOR behavior is tested.
- MySQL migration up/down, constraints, refresh persistence, rotation, reuse detection, concurrent refresh, and logout invalidation pass with no required integration tests skipped.
- No test or response exposes passwords, raw refresh tokens, hashes, database credentials, or sensitive internal errors.
- The authorization inventory contains no unclassified protected route.
- Remaining open decisions are explicitly accepted by the product owner and do not invalidate the security model.

## Approved Product-Owner Decisions for Milestone 0

The following decisions are final for the current RBAC planning scope and supersede the earlier open questions in this document:

1. **OPERATOR booking access:** Operators may access passenger bookings belonging to their assigned trips only. Authorization must load the booking’s trip and operator relationship server-side. Operator booking access does not grant passenger-account administration.
2. **Check-in and boarding:** PORT_PERSONNEL exclusively perform passenger check-in and boarding confirmation. OPERATOR cannot perform either action. PORT_PERSONNEL require the individual port assignment associated with the operation.
3. **PORT scope:** Port personnel are assigned to individual ports and may have multiple PORT assignments. One port assignment does not grant access to another port.
4. **LGU scope:** Alabat, Atimonan, and Perez are separate LGU scopes. No broader Quezon Province scope is assumed.
5. **SUPER_ADMIN scope bypass:** SUPER_ADMIN has system-wide scope access and may bypass scope restrictions. Every cross-scope administrative action must generate an audit event containing acting administrator, target user/resource, action, previous/new values where applicable, affected scope, timestamp, request/correlation ID, and reason/justification where appropriate.
6. **Role and scope assignment:** Only SUPER_ADMIN may assign, modify, or revoke roles and scope assignments. No public role assignment, self-promotion, LGU_ADMIN assignment, OPERATOR assignment, or PORT_PERSONNEL assignment is allowed. Initial SUPER_ADMIN provisioning remains controlled/offline as documented in `README.md` and `docs/ARCHITECTURE.md`.
7. **Unauthorized resources:** Authenticated but unauthorized resource access returns HTTP 403. Missing or invalid authentication remains HTTP 401. No concealed-404 policy is used for this RBAC scope.

The complete route and resource inventory is documented in [RBAC_AUTHORIZATION_INVENTORY.md](RBAC_AUTHORIZATION_INVENTORY.md). The inventory distinguishes the seven existing routes from planned route families and missing authorization coverage.

## Remaining Planning Decisions

The seven Milestone 0 product decisions are resolved. The following implementation details still require confirmation before later milestones are finalized:

1. Whether OPERATOR may read or manage manifests beyond assigned-trip booking access.
2. Whether SUPER_ADMIN audit reasons are mandatory for every action or only sensitive cross-scope mutations.
3. Audit-event retention period and visibility for delegated scoped roles.
4. Exact CRUD/reversal rules for suspensions, boarding, check-in, and booking cancellation.
5. The first real domain resource to protect once its model/routes exist.
6. Whether route-level unauthorized resources consistently use a 403 response body with a standard code beyond the existing middleware shape.

Until implementation decisions are approved and a milestone is explicitly authorized, this document remains a plan and does not authorize application-code changes.
