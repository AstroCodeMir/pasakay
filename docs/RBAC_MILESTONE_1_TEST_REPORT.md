# Pasakay RBAC Milestone 1 Test Report

**Date:** 2026-11-15 (Asia/Manila)
**Branch context:** `feat/authentication-rbac-issue-3`
**Scope:** Isolated authorization middleware and security-boundary tests only. No business routes, models, migrations, dependencies, environment files, or application implementation were changed.

## Summary

Milestone 1 added isolated tests for the existing `requireAuth`, `requireRoles`, and `requireScope` middleware, plus regression coverage for public role assignment, profile role/status mutation, and the approved SUPER_ADMIN-only assignment boundary.

The existing middleware behavior passed all isolated tests. The tests prove 401 handling for missing/invalid authentication, 403 handling for disallowed roles and scopes, supported-role behavior, multiple PORT assignments, separate LGU scope isolation, and SUPER_ADMIN scope bypass.

This milestone does not prove business-route authorization because no business/resource routes currently exist. It also does not prove SUPER_ADMIN audit logging: the current implementation has no audit-event persistence or audit middleware.

## Tests Added

Added `apps/api/src/auth-middleware.test.ts` with 20 tests covering:

### `requireAuth`

- Missing authorization header returns 401.
- Failed access-token verification returns 401.
- A valid verified active principal is attached to the request and calls `next`.

### `requireRoles`

- PASSENGER, OPERATOR, PORT_PERSONNEL, LGU_ADMIN, and SUPER_ADMIN are accepted when explicitly allowed.
- Multiple allowed roles work.
- A disallowed role returns 403.
- Missing authenticated context returns 401.

### `requireScope`

- Matching OPERATOR assignment succeeds.
- Missing/mismatched PORT assignment returns 403.
- Multiple individual PORT assignments allow each assigned port and deny an unassigned port.
- An LGU_ADMIN assigned to Alabat is denied access to Atimonan, demonstrating separate LGU scope isolation.
- SUPER_ADMIN bypasses the scope lookup.
- Missing authenticated context returns 401.

### Security boundaries

- Public registration rejects a privileged role field.
- Profile schema rejects role mutation.
- Profile schema rejects account-status mutation.
- Only a SUPER_ADMIN principal satisfies the approved role/scope assignment policy boundary; no administrative route was invented.

## Middleware Behavior Verified

The tests verify the existing response behavior:

- Missing or invalid authentication: HTTP 401 with `{ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } }`.
- Authenticated but disallowed role: HTTP 403 with `{ error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } }`.
- Authenticated but missing/out-of-scope resource: HTTP 403 with `{ error: { code: 'FORBIDDEN', message: 'Resource is outside your authorized scope' } }`.
- SUPER_ADMIN bypasses `ScopeAssignment.findOne` as currently implemented.

The test suite uses mocked `ScopeAssignment.findOne` calls and mocked access-token verification for isolated middleware behavior. It does not require MySQL.

## Validation Results

### API typecheck

Command:

```text
npm.cmd run typecheck --workspace @pasakay/api
```

Result: **PASSED**, exit code 0.

### API test suite

Command:

```text
npm.cmd run test --workspace @pasakay/api
```

Result:

- Test files passed: **5**
- Test files failed: **0**
- Test files skipped: **1**
- Tests passed: **43**
- Tests failed: **0**
- Tests skipped: **4**
- New middleware tests: **20 passed**

Skipped tests:

- `apps/api/src/auth-mysql.integration.test.ts`: 4 tests skipped because the MySQL integration suite was not enabled/available in this run.
- Skipped scenarios include database-backed registration, `/me` ownership, refresh rotation/reuse, concurrent refresh, and logout invalidation.

### API lint

No API lint script is configured in `apps/api/package.json`. No API lint command was available to run.

## SUPER_ADMIN Audit Logging Assessment

The existing `requireScope` middleware allows SUPER_ADMIN to bypass scope lookup, which matches the approved scope-bypass decision. However, the current implementation does not record an audit event when that bypass is used.

The repository currently lacks:

- An audit-event model or persistence table.
- Audit middleware or an audit service.
- Cross-scope action detection/context.
- Acting administrator identity capture for administrative mutations.
- Target resource/user capture.
- Previous and new values.
- Affected scope capture.
- Timestamp and request/correlation ID persistence.
- Reason/justification capture.
- Tests proving audit events are generated for SUPER_ADMIN cross-scope actions.

Therefore, SUPER_ADMIN scope bypass behavior is **VERIFIED**, but the mandatory audit logging requirement is **NOT IMPLEMENTED**. No claim is made that audit logging works.

## Passed and Failed Test Counts

| Category | Passed | Failed | Skipped |
|---|---:|---:|---:|
| New isolated middleware/security tests | 20 | 0 | 0 |
| Existing API unit/security tests | 23 | 0 | 0 |
| MySQL integration tests | 0 | 0 | 4 |
| Total | 43 | 0 | 4 |

## Remaining Gaps

The following are outside isolated middleware coverage and remain unresolved:

1. No protected business/resource routes use `requireRoles` or `requireScope`.
2. Operator booking access is not implemented or tested through booking → trip → operator relationships.
3. PORT_PERSONNEL-only check-in and boarding routes do not exist.
4. Passenger booking ownership and cross-passenger IDOR behavior are not route-tested.
5. Cross-operator, cross-port, and cross-LGU resource access cannot be tested without domain routes/models.
6. Only SUPER_ADMIN assignment authority is represented as a policy test; no role/scope administration route exists.
7. SUPER_ADMIN cross-scope audit logging is absent.
8. Database-backed role/scope persistence and refresh-token behavior remain unverified.
9. Migration up/down and transaction behavior remain unverified.

## Required Corrections Before Business-Route Work

No middleware failure was found in this milestone, so no source correction is being requested for the tested branches. Before business-route implementation, the project still requires:

- An approved audit-event design and persistence strategy for SUPER_ADMIN cross-scope actions.
- A first domain resource and route policy selected from the authorization inventory.
- MySQL integration execution with no required tests skipped.
- Route-level tests for ownership, role enforcement, scope isolation, and IDOR prevention.

## Recommended Next Milestone

Proceed to the next milestone only after approval of the audit-event design and first protected resource. The recommended next step is to implement and test one narrow, real resource family with:

1. `requireAuth`.
2. Explicit role policy.
3. Server-loaded ownership/scope relationship checks.
4. HTTP 401/403 assertions.
5. Cross-scope and IDOR negative tests.
6. SUPER_ADMIN cross-scope audit-event assertions.

The existing plan identifies operator-scoped resources, port operations, LGU advisories, and bookings as candidates. No one of these is selected or implemented by this report.

## File and Change Confirmation

Files added/modified for this milestone:

- `apps/api/src/auth-middleware.test.ts` — added test-only middleware/security coverage.
- `docs/RBAC_MILESTONE_1_TEST_REPORT.md` — added this report.

No application source code, middleware, models, migrations, routes, package files, environment files, or existing user changes were modified. No dependencies were installed or updated. No routes were added. No changes were staged, committed, pushed, reset, stashed, restored, or discarded.
