# Implementation Plan: Organizations and Users

**Branch**: `002-org-user-management` | **Date**: 2026-06-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-org-user-management/spec.md`

**Note**: This plan is filled in by the `/speckit-plan` command. Downstream commands: `/speckit-tasks` generates `tasks.md`.

## Summary

Build the multi-tenant organization and user management foundation for OpsNext CRM. A user creates an organization (becoming its Owner), then invites team members by email. Roles (Owner/Admin/Manager/User) control administrative capabilities; role and status changes take effect immediately on every request via server-side DB lookups. Teams (many-to-many) and Departments (one-to-one) provide structural groupings. Every administrative action is recorded in an immutable audit log. All data is strictly scoped to the requesting user's organization with no cross-tenant access possible.

## Technical Context

**Language/Version**: TypeScript 5.x (`"strict": true`)

**Primary Dependencies**: Next.js 14+ (App Router), Prisma (ORM), NextAuth.js v5 (auth), Zod (input validation), Tailwind CSS (UI), pg-boss (async invitation dispatch)

**Storage**: PostgreSQL 16 — primary data store; all tables include `organizationId` FK for tenant isolation

**Testing**: Jest + React Testing Library (unit/integration), Playwright (E2E for P1 journeys)

**Target Platform**: Next.js web application, server-rendered, desktop-first UI

**Project Type**: Full-stack web application (Next.js App Router — routes + server components + API routes)

**Performance Goals**:
- All admin screens: < 2s p95 (Principle III, SC-004)
- Role change / deactivation effect: < 1s (SC-002)
- Audit log write: < 5s of action (SC-003)
- Invitation API response: < 2s (notification delivery is async via pg-boss)

**Constraints**:
- Tenant isolation enforced on every DB query (`organizationId` filter mandatory)
- No Redis; pg-boss is the only job queue
- Role/status checked live from DB on every protected request — never from JWT claims
- Ownership transfer must be atomic (Prisma transaction)
- Audit log is append-only; no update/delete at application layer

**Scale/Scope**: Up to 10,000 active members per organization (SC-004)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Gate | Status | Notes |
|-----------|------|--------|-------|
| **I. Zero Manual Data Entry** | Is manual input minimized? | ✅ Pass | Only email + role needed to invite; membership auto-created on acceptance. |
| **II. Every Interaction Becomes Structured Memory** | Are all admin actions captured as structured records? | ✅ Pass | FR-018 mandates immutable AuditLogEntry for every administrative action. |
| **III. Response Time < 2s** | Will all user-facing routes respond within 2s p95? | ✅ Pass | Invitation notification delivery offloaded to pg-boss. All other operations are single indexed DB queries. |
| **IV. AI-First** | Has AI involvement been evaluated? | ✅ Pass (v1 justified) | AI enhancement (auto-suggest team/dept on invite) noted as post-v1. Core membership management requires human intent. |
| **V. Test-Driven Development** | Will tests be written before implementation? | ✅ Required | Unit: permission hierarchy, token expiry, ownership invariants. Integration: all 20 FRs. E2E: P1 journeys. Coverage ≥ 80%. |
| **VI. Security and Auditability** | Are auth, audit trail, and privacy controls addressed? | ✅ Pass | Invitation tokens stored as SHA-256 hashes. Role/status enforced server-side on every request. Audit log is immutable. |
| **VII. Multi-Tenant Architecture** | Is every DB query scoped to `organizationId`? | ✅ Pass | `requireOrgPermission()` is the single enforcement gate. Integration tests MUST include cross-tenant access tests. |
| **VIII. Human Approval for Critical AI Actions** | Any AI actions requiring confirmation? | ✅ N/A | No AI-driven actions in v1. Ownership transfer requires two-step human confirmation per FR-012. |
| **IX. API-First Design** | Are contracts defined before implementation? | ✅ Pass | TypeScript interfaces in `specs/002-org-user-management/contracts/` defined in Phase 1. Canonical `src/types/organizations.ts` created before route implementation. |

**Post-Design Re-check**: All gates pass after Phase 1 design. No constitution violations.

## Project Structure

### Documentation (this feature)

```text
specs/002-org-user-management/
├── plan.md              ← this file
├── research.md          ← Phase 0: 10 design decisions resolved
├── data-model.md        ← Phase 1: entities, fields, relationships, state transitions
├── quickstart.md        ← Phase 1: end-to-end validation scenarios
├── contracts/
│   ├── api-endpoints.md      ← Phase 1: REST endpoint contracts
│   └── typescript-types.md   ← Phase 1: TypeScript interface definitions
└── tasks.md             ← Phase 2 (/speckit-tasks — NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── (authenticated)/
│   │   └── settings/
│   │       ├── members/
│   │       │   └── page.tsx             # Member list + invite UI
│   │       ├── teams/
│   │       │   └── page.tsx             # Team management UI
│   │       └── departments/
│   │           └── page.tsx             # Department management UI
│   └── api/
│       ├── organizations/
│       │   └── route.ts                 # POST — create organization
│       ├── org/
│       │   └── [orgId]/
│       │       ├── members/
│       │       │   ├── route.ts         # GET list, POST invite
│       │       │   └── [memberId]/
│       │       │       ├── route.ts     # GET, PATCH (role/status)
│       │       │       └── department/
│       │       │           └── route.ts # PATCH (assign/clear dept)
│       │       ├── teams/
│       │       │   ├── route.ts         # GET, POST
│       │       │   └── [teamId]/
│       │       │       ├── route.ts     # PATCH, DELETE
│       │       │       └── members/
│       │       │           ├── route.ts           # POST (add member)
│       │       │           └── [memberId]/
│       │       │               └── route.ts       # DELETE (remove)
│       │       ├── departments/
│       │       │   ├── route.ts         # GET, POST
│       │       │   └── [deptId]/
│       │       │       └── route.ts     # PATCH, DELETE
│       │       └── transfer-ownership/
│       │           └── route.ts         # POST
│       └── invitations/
│           └── [token]/
│               ├── accept/
│               │   └── route.ts         # POST
│               └── decline/
│                   └── route.ts         # POST
├── lib/
│   ├── auth/
│   │   ├── permissions.ts               # requireOrgPermission(), role hierarchy map
│   │   └── org-context.ts              # getActiveOrgId(session)
│   └── org/
│       ├── members.ts                   # Member CRUD + business rules
│       ├── invitations.ts               # Token generation, expiry, job dispatch
│       ├── teams.ts                     # Team CRUD + membership
│       ├── departments.ts               # Department CRUD
│       ├── audit.ts                     # Append-only audit log writes
│       └── ownership.ts                # Atomic ownership transfer (Prisma tx)
├── types/
│   └── organizations.ts                # Canonical TypeScript interfaces
└── prisma/
    └── schema.prisma                    # Organization domain models

tests/
├── unit/
│   ├── permissions.test.ts              # Role hierarchy, requireOrgPermission
│   ├── invitations.test.ts              # Token expiry, duplicate detection
│   └── ownership.test.ts               # Atomic transfer, sole-owner guard
├── integration/
│   ├── org-members.test.ts             # FR-001–FR-011, FR-018–FR-019
│   ├── invitations.test.ts             # FR-003–FR-005
│   ├── teams.test.ts                   # FR-014–FR-015, FR-020
│   ├── departments.test.ts             # FR-016–FR-017, FR-020
│   ├── ownership-transfer.test.ts      # FR-012–FR-013
│   └── tenant-isolation.test.ts        # FR-002, SC-005 — cross-tenant leakage tests
└── e2e/
    ├── org-creation.spec.ts             # P1: User Story 1
    └── user-invitation.spec.ts          # P1: User Story 2
```

**Structure Decision**: Next.js App Router with route groups for authenticated pages and `api/` for all server-side REST endpoints. Service layer in `lib/org/` is called exclusively from API routes — no direct DB access from React components (Principle IX). TypeScript interfaces in `src/types/organizations.ts` are the single canonical contract; `specs/002-org-user-management/contracts/` provides pre-implementation documentation.

## Complexity Tracking

> No constitution violations requiring justification.
