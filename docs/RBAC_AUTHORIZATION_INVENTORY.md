# Pasakay RBAC Authorization Inventory

**Date:** 2026-11-15 (Asia/Manila)
**Branch context:** `feat/authentication-rbac-issue-3`
**Scope:** Documentation-only inventory of the currently registered API and planned authorization boundaries. No source, model, migration, dependency, environment, or test changes were made.

## Executive Summary

The currently registered API contains seven implemented routes: one health route and six authentication/profile routes. Only the authenticated profile routes use `requireAuth`; no existing route uses `requireRoles` or `requireScope`. The business/resource routes needed for operator, port, LGU, booking, and administrative authorization do not yet exist in the API.

The approved planning decisions are reflected here: operators may access bookings only through assigned trips, PORT_PERSONNEL exclusively perform check-in and boarding within individual port assignments, Alabat/Atimonan/Perez are separate LGU scopes, SUPER_ADMIN bypasses scope restrictions but every cross-scope administrative action requires an audit event, only SUPER_ADMIN may assign roles/scopes, unauthorized resource access returns 403, and missing/invalid authentication remains 401.

## Approved Authorization Decisions

1. **Operator booking access:** OPERATOR may access passenger bookings only when the server-loaded booking belongs to a trip belonging to an assigned operator. Client-supplied operator/trip claims are never authorization evidence. This does not grant passenger-account administration.
2. **Check-in and boarding:** PORT_PERSONNEL exclusively perform passenger check-in and boarding confirmation. OPERATOR is explicitly denied these actions. PORT_PERSONNEL must hold the individual port assignment associated with the operation.
3. **Port scope:** PORT_PERSONNEL are assigned to individual ports and may have multiple assignments. Assignment to one port grants no access to another.
4. **LGU scope:** Alabat, Atimonan, and Perez are separate LGU scopes. No broader Quezon Province scope is assumed.
5. **SUPER_ADMIN:** SUPER_ADMIN has system-wide scope bypass. Every cross-scope administrative action must create an audit event containing actor, target, action, previous/new values where applicable, affected scope, timestamp, request/correlation ID, and reason/justification where appropriate.
6. **Role/scope assignment:** Only SUPER_ADMIN may assign, modify, or revoke user roles and scope assignments. No public or self-service assignment is allowed. Initial SUPER_ADMIN provisioning remains controlled/offline as described in `README.md` and `docs/ARCHITECTURE.md`.
7. **Unauthorized resource access:** Use HTTP 403 for an authenticated principal lacking authorization. Preserve 401 for missing or invalid authentication.

## Existing Implemented API Route Inventory

Source reviewed: `apps/api/src/app.ts`, `apps/api/src/auth-routes.ts`, `apps/api/src/auth-middleware.ts`.

| Method | Route | Resource | Authentication | Allowed Roles | Scope Rule | Ownership Rule | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/health` | Service health | None | Public | None | None | PUBLIC |
| POST | `/api/auth/register` | User registration | None; rate limit; Zod schema | Public input creates PASSENGER only | None | New account is caller-created | PUBLIC |
| POST | `/api/auth/login` | User login | None; rate limit; Zod schema | Public | None | Credential match handled by service | PUBLIC |
| POST | `/api/auth/refresh` | Refresh session | None; rate limit; Zod schema | Public token exchange | Refresh family/session checked in service | Presented refresh token must hash-match persisted session | PUBLIC |
| POST | `/api/auth/logout` | Refresh-session revocation | None; rate limit; Zod schema | Public token revocation | Refresh session checked in service | Presented refresh token identifies only its own session | PUBLIC |
| GET | `/api/auth/me` | User profile | `requireAuth` | Any active authenticated role | None | Token subject identifies returned user | OWNERSHIP_PROTECTED |
| PATCH | `/api/auth/me` | Own profile update | `requireAuth` + Zod schema | Any active authenticated role | None | Token subject identifies updated user; schema permits `fullName` only | OWNERSHIP_PROTECTED |

### Existing route observations

- No implemented route composes `requireRoles`.
- No implemented route composes `requireScope`.
- `/api/auth/me` is protected by authentication and token ownership, but it is not role- or scope-protected.
- Registration correctly rejects a submitted role and always provisions PASSENGER in the service.
- Logout is intentionally token-based rather than bearer-authenticated; the presented refresh token is validated/revoked by the service.
- No existing route performs resource-level operator, port, LGU, booking, manifest, check-in, boarding, advisory, or administrative authorization.

## Planned Future Route Inventory

The following are planning boundaries only. They are **NOT IMPLEMENTED** and must not be treated as existing API coverage.

| Method / family | Resource | Authentication | Allowed Roles | Scope Rule | Ownership Rule | Status |
|---|---|---|---|---|---|---|
| POST/PATCH/DELETE `/api/admin/users/*` | User administration | `requireAuth` + `requireRoles('SUPER_ADMIN')` | SUPER_ADMIN | System-wide | Target user is server-loaded | NOT_IMPLEMENTED |
| POST/PATCH/DELETE `/api/admin/scope-assignments/*` | Scope assignments | `requireAuth` + `requireRoles('SUPER_ADMIN')` | SUPER_ADMIN | System-wide; validate role/type compatibility | Target user/scope server-loaded | NOT_IMPLEMENTED |
| GET/PATCH `/api/operators/:operatorId/*` | Operator resources | `requireAuth` + role policy + operator scope | OPERATOR, SUPER_ADMIN | Assigned operator; SUPER_ADMIN bypass with audit event | Resource relationship server-loaded | NOT_IMPLEMENTED |
| GET/PATCH `/api/ports/:portId/*` | Port operations | `requireAuth` + `requireRoles('PORT_PERSONNEL','SUPER_ADMIN')` + port scope | PORT_PERSONNEL, SUPER_ADMIN | Individual assigned port; multiple assignments supported | Resource’s actual port must match | NOT_IMPLEMENTED |
| GET/POST/PATCH `/api/lgus/:lguId/advisories/*` | Travel advisories | `requireAuth` + LGU role + LGU scope | LGU_ADMIN, SUPER_ADMIN | One of Alabat, Atimonan, Perez; no broad province scope | Advisory’s actual LGU must match | NOT_IMPLEMENTED |
| GET/POST/PATCH `/api/bookings/*` | Passenger bookings | `requireAuth` plus ownership/scope policy | PASSENGER, approved operational roles, SUPER_ADMIN | OPERATOR via server-loaded trip/operator; PORT via assigned port if approved | PASSENGER owns own booking; operational roles only assigned records | NOT_IMPLEMENTED |
| POST `/api/ports/:portId/check-ins/*` | Passenger check-in | `requireAuth` + `requireRoles('PORT_PERSONNEL','SUPER_ADMIN')` + port scope | PORT_PERSONNEL, SUPER_ADMIN | Individual assigned port | Booking/trip/port relationship server-loaded | NOT_IMPLEMENTED |
| POST `/api/ports/:portId/boarding/*` | Boarding confirmation | `requireAuth` + `requireRoles('PORT_PERSONNEL','SUPER_ADMIN')` + port scope | PORT_PERSONNEL, SUPER_ADMIN | Individual assigned port | Ticket/manifest/trip/port relationship server-loaded | NOT_IMPLEMENTED |
| GET/POST/PATCH `/api/operators/:operatorId/vessels/*` | Vessels | `requireAuth` + operator role + operator scope | OPERATOR, SUPER_ADMIN | Assigned operator | Vessel’s operator relationship server-loaded | NOT_IMPLEMENTED |
| GET/POST/PATCH `/api/operators/:operatorId/trips/*` | Trips/schedules/fares | `requireAuth` + operator role + operator scope | OPERATOR, SUPER_ADMIN | Assigned operator | Trip’s operator relationship server-loaded | NOT_IMPLEMENTED |
| GET `/api/reports/*` | Reports | `requireAuth` + report-specific role/scope | Approved operational/admin roles | Report filters must be constrained to assignment | No client-supplied unrestricted scope | NOT_IMPLEMENTED |
| GET `/api/audit-events/*` | Security/audit events | `requireAuth` + explicit role policy | SUPER_ADMIN; delegated visibility requires approval | SUPER_ADMIN system-wide; others only if approved | Events server-filtered | NOT_IMPLEMENTED |
| GET `/api/public/schedules` | Public schedules | None | Public | Published records only | None | NOT_IMPLEMENTED |
| GET `/api/public/fares` | Public fares | None | Public | Published records only | None | NOT_IMPLEMENTED |
| GET `/api/public/advisories` | Public advisories | None | Public | Published/active records only | None | NOT_IMPLEMENTED |

## Resource Authorization Matrix

The matrix documents policy boundaries, not implemented routes. CRUD actions remain subject to the approved product decisions and actual domain models.

| Resource | Read | Create | Update | Delete/revoke | Required scope | Ownership / restrictions |
|---|---|---|---|---|---|---|
| User profiles | Any user: own; SUPER_ADMIN: all | Registration creates PASSENGER | User: own `fullName`; SUPER_ADMIN: approved admin fields | SUPER_ADMIN only if approved | None | No self role/status/scope mutation. |
| User administration | SUPER_ADMIN | SUPER_ADMIN | SUPER_ADMIN | SUPER_ADMIN | System-wide | No public role assignment; audit every privileged change. |
| Role assignments | SUPER_ADMIN | SUPER_ADMIN | SUPER_ADMIN | SUPER_ADMIN | System-wide | Target and role server-validated; no self-promotion. |
| Scope assignments | SUPER_ADMIN | SUPER_ADMIN | SUPER_ADMIN | SUPER_ADMIN | System-wide | Individual PORT scopes; separate Alabat/Atimonan/Perez LGU scopes. |
| Operators | SUPER_ADMIN; operational read only if approved | SUPER_ADMIN only unless approved | SUPER_ADMIN; assigned OPERATOR resources only | SUPER_ADMIN only unless approved | Operator scope | Never trust client operator ownership claims. |
| Ports | Public/approved operational roles | SUPER_ADMIN unless approved | SUPER_ADMIN; assigned PORT_PERSONNEL operations only | SUPER_ADMIN unless approved | Individual port scope | One port assignment does not imply another. |
| Vessels | Public display/assigned operational roles | Assigned OPERATOR or SUPER_ADMIN | Assigned OPERATOR or SUPER_ADMIN | SUPER_ADMIN or approved operator action | OPERATOR | Vessel’s actual operator relationship is authoritative. |
| Trips | Public schedule/assigned operational roles | Assigned OPERATOR or SUPER_ADMIN | Assigned OPERATOR or SUPER_ADMIN | SUPER_ADMIN or approved operator action | OPERATOR | Booking access follows server-loaded trip/operator relation. |
| Schedules | Public published; assigned operational roles | Approved operator/admin roles | Approved operator/admin roles | Approved operator/admin roles | Operator or approved LGU context | Publication/status rules require domain approval. |
| Fares | Public published; assigned operational roles | Assigned OPERATOR or SUPER_ADMIN | Assigned OPERATOR or SUPER_ADMIN | SUPER_ADMIN or approved operator action | OPERATOR | No cross-operator mutation. |
| Passenger bookings | Passenger own; OPERATOR assigned trips; PORT_PERSONNEL assigned port records; SUPER_ADMIN all | PASSENGER own booking; other creators require approval | Owner/assigned operational role according to action | Owner cancellation or approved operational/admin action | Trip operator or port as applicable | Ownership and operational scope are separate checks. |
| Passenger manifests | Assigned OPERATOR/PORT_PERSONNEL; SUPER_ADMIN | System-generated/approved operational role | PORT_PERSONNEL for assigned port; other actions require approval | Approved operational/admin role | Port and/or operator relationship | No cross-port access. |
| Check-in | Passenger own status read; PORT_PERSONNEL/SUPER_ADMIN operational access | PORT_PERSONNEL/SUPER_ADMIN | PORT_PERSONNEL/SUPER_ADMIN | Reversal policy requires approval | Individual assigned port | OPERATOR is explicitly prohibited. |
| Boarding | Passenger own status read; PORT_PERSONNEL/SUPER_ADMIN operational access | PORT_PERSONNEL/SUPER_ADMIN | PORT_PERSONNEL/SUPER_ADMIN | Reversal policy requires approval | Individual assigned port | OPERATOR is explicitly prohibited. |
| Travel advisories | Public published; approved operational roles read | LGU_ADMIN assigned LGU; SUPER_ADMIN | LGU_ADMIN assigned LGU; SUPER_ADMIN | LGU_ADMIN assigned LGU or SUPER_ADMIN, subject to approval | Separate Alabat/Atimonan/Perez LGU | No cross-LGU management. |
| Operational suspensions | Public effective status; LGU/SUPER_ADMIN policy views | LGU_ADMIN assigned LGU or SUPER_ADMIN, subject to approval | Same | SUPER_ADMIN or approved LGU action | Separate LGU | Exact authority and emergency override remain product questions. |
| Reports | Scope-limited operational/admin roles; SUPER_ADMIN all | Generated by system | Not directly updated | Not applicable or SUPER_ADMIN retention policy | Relevant operator/port/LGU | Report filters cannot widen scope. |
| Audit/security events | SUPER_ADMIN; delegated scoped visibility only if approved | System-generated | Append-only/system policy | No normal deletion; retention policy required | Affected scope; SUPER_ADMIN system-wide | Cross-scope SUPER_ADMIN actions must log required fields. |

## Scope and Ownership Policies

### Operator bookings

Authorization must load the booking, then its trip, then the trip’s operator relationship, and compare that server-derived operator to the user’s OPERATOR assignment. A client-provided `operatorId`, `tripId`, or ownership field is only a lookup input. Operator access does not expose passenger-account administration.

### Port operations

Check-in, boarding, and manifest access are PORT_PERSONNEL-only operational actions. The server must load the actual port associated with the booking/trip/operation and compare it with at least one of the user’s individual PORT assignments. OPERATOR must receive 403 for these operations even if the operator owns the trip.

### LGU resources

LGU_ADMIN authorization must compare the actual advisory/suspension/report LGU to the user’s assigned LGU. Alabat, Atimonan, and Perez are separate scope identifiers. No assignment to one permits access to another.

### SUPER_ADMIN audit requirement

`requireScope` currently permits SUPER_ADMIN to bypass the scope lookup. The implementation plan must add an audit obligation around every cross-scope administrative action. Current code does not provide audit-event persistence, correlation IDs, reason capture, or previous/new value capture; these are explicit missing controls.

### Authentication response policy

- Missing or invalid authentication: HTTP 401 with the existing generic error shape.
- Authenticated but unauthorized resource access: HTTP 403.
- No concealed-404 policy is included in this scope.

## Security Findings and Coverage Gaps

| Finding | Relevant source | Existing protection | Missing protection | Recommended policy |
|---|---|---|---|---|
| Cross-operator booking access | `apps/api/src/auth-middleware.ts`, no booking route | Generic scope helper exists | No booking/trip/operator route or relationship check | Load booking → trip → operator and enforce assigned operator; test unrelated operator denial. |
| Cross-port manifest/boarding access | `auth-middleware.ts`, no port routes | Generic PORT scope type exists | No port resource route or operational handler | Require PORT_PERSONNEL + actual port assignment; test multiple ports and unrelated port denial. |
| Cross-LGU advisory access | `auth-middleware.ts`, no LGU routes | Generic LGU scope type exists | No LGU route or advisory relation | Compare actual LGU to assignment; test Alabat/Atimonan/Perez isolation. |
| Passenger booking ownership | `auth-routes.ts` only protects `/me` | Token subject protects profile | No booking ownership policy | Passenger may read/update only own booking; test another passenger ID denial. |
| Operator check-in attempt | No check-in route | None | No explicit route to deny | Any future check-in/boarding route must allow PORT_PERSONNEL/SUPER_ADMIN only and test OPERATOR 403. |
| Port personnel managing operator resources | No operator resource route | None | No role/scope composition | Operator mutations require OPERATOR scope; PORT_PERSONNEL must receive 403. |
| LGU_ADMIN privilege escalation | `auth-routes.ts` profile schema blocks role mutation | Profile patch accepts only full name | No admin routes or assignment controls | Only SUPER_ADMIN role/scope administration; test LGU_ADMIN 403. |
| SUPER_ADMIN bypass without audit | `auth-middleware.ts` bypasses scope | Bypass is explicit | No audit event system or required fields | Wrap cross-scope admin actions with mandatory audit event creation. |
| Stale role/scope state | `auth-service.ts` loads user/session; scope helper queries assignment | Active account/session checks exist | No role/scope-change workflow or tests | Protected handlers must use current persisted role/scope state; test revocation immediately. |
| Client-supplied IDs/ownership | No resource handlers exist | No current bypass observed | No resource-level authorization implementation | Treat IDs as lookup inputs; authorize against server-loaded relationships. |

## Missing Authorization Coverage

The following route families and resource policies are absent from the current API, not merely untested:

- SUPER_ADMIN-only user administration.
- SUPER_ADMIN-only role assignment and revocation.
- SUPER_ADMIN-only scope assignment and revocation.
- Operator-scoped vessels, trips, schedules, fares, and operator resources.
- Operator booking access constrained to assigned trips.
- Port-scoped manifests, check-in, and boarding.
- Separate LGU-scoped advisories and operational suspensions.
- Passenger booking ownership endpoints.
- Reports with scope-limited filters.
- Audit/security event persistence and read policy.

## Remaining Open Decisions

The seven decisions in this inventory are approved and no longer open. The following implementation details remain unresolved and should be confirmed before Milestone 1 tests are finalized:

1. Whether OPERATOR may read or manage manifests beyond assigned-trip booking access.
2. Whether SUPER_ADMIN audit reasons are mandatory for every action or only sensitive cross-scope mutations.
3. Audit-event retention period and visibility for delegated scoped roles.
4. Exact CRUD/reversal rules for suspensions, boarding, check-in, and booking cancellation.
5. The first real domain resource to protect once its model/routes exist.
6. Whether route-level unauthorized resources consistently use a 403 response body with a standard code beyond the existing middleware shape.

## Milestone 0 Exit Criteria

1. All seven approved decisions are reflected above and in `docs/RBAC_IMPLEMENTATION_PLAN.md`.
2. All seven currently registered API routes are inventoried.
3. Existing, planned, and missing routes are separated.
4. Every requested resource has a policy or an explicit unresolved requirement.
5. Operator assigned-trip booking access and port-only check-in/boarding are explicit.
6. Individual port assignments and separate LGU scopes are explicit.
7. SUPER_ADMIN bypass and mandatory audit fields are explicit.
8. 403 is documented for authenticated unauthorized resources; 401 remains for missing/invalid authentication.
9. Remaining questions are listed separately.
10. No application implementation was performed.

## Recommended Milestone 1 Starting Point

Begin with authorization-policy tests and route-policy scaffolding only after the first real domain route is selected. The safest first test set is:

1. Pure middleware tests for `requireRoles` and `requireScope` covering 401, 403, matching assignment, mismatched assignment, multiple PORT assignments, separate LGU scopes, and SUPER_ADMIN bypass.
2. Regression tests proving public registration and `/me` cannot change roles, statuses, or scopes.
3. A representative protected route test for the first approved domain resource, including cross-operator, cross-port, cross-LGU, passenger ownership, and OPERATOR check-in denial cases as applicable.
4. A MySQL-backed gate that runs migrations and the existing refresh-token integration tests without skips.

No Milestone 1 implementation was performed by this inventory.
