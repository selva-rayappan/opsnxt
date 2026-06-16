# Implementation Plan: Companies Module

**Branch**: `004-companies` | **Date**: 2026-06-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/004-companies/spec.md`

## Summary

Build the Companies module — the organisational account layer of OpsNext CRM. Users create company records by entering only a name; the system auto-enriches them asynchronously via Apollo.io (industry, employee count, revenue range, address, social links). Contacts are linked via a many-to-many association table; opportunities are surfaced read-only from the Opportunities module. AI-powered industry classification and on-demand account summaries (both via Claude API) complete the feature. All data is tenant-scoped with `organisationId`, every mutation is audit-logged, and enrichment runs as a pg-boss background job so the creation API returns immediately.

## Technical Context

**Language/Version**: TypeScript 5.x (`"strict": true`, `@typescript-eslint/no-explicit-any: "error"`)

**Primary Dependencies**: Next.js 14+ (App Router), Prisma (ORM + migrations), NextAuth.js v5 (auth), Zod (input validation), pg-boss (async enrichment jobs), Apollo.io REST API (company enrichment), Anthropic SDK / `claude-sonnet-4-6` (industry classification + account summaries)

**Storage**: PostgreSQL 16 — Company, ContactCompany, EnrichmentJob, CompanyFieldOverride tables; shared AuditLog table (defined in 002-org-user-management)

**Testing**: Jest + React Testing Library (unit/integration, ≥80% line coverage on new code), Playwright (E2E for P1 user journey: create + enrich)

**Target Platform**: Next.js 14 App Router web application, Node.js 20 LTS server runtime

**Project Type**: Web application — co-located API routes (`src/app/api/`) and React UI (`src/app/(dashboard)/`)

**Performance Goals**: All synchronous API routes < 2 s (p95); company search < 2 s (p95) for ≤10,000 records/tenant; AI account summary < 10 s (p95)

**Constraints**: Enrichment offloaded to pg-boss so creation route stays under 2 s; all queries include `organisationId`; no direct DB calls from React components (Principle IX); Claude streaming used for account summary to show progressive output

**Scale/Scope**: Multi-tenant SaaS; up to 10,000 company records/tenant; concurrent enrichment jobs handled by pg-boss worker pool

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Requirement | Status | Notes |
|-----------|-------------|--------|-------|
| I. Zero Manual Data Entry | Company creation requires name only; all other fields auto-populated via Apollo.io enrichment job triggered on creation | ✅ PASS | Graceful degradation: partial results saved, gaps surfaced, single-field correction offered |
| II. Every Customer Interaction Becomes Structured Memory | Every create/update/archive action on Company produces an AuditLog record; enrichment job lifecycle captured in EnrichmentJob | ✅ PASS | AuditLog stores actorId, timestamp, before/after JSON; shared model from 002-org-user-management |
| III. Response Time Under 2 Seconds | Synchronous routes (CRUD, search, link) respond < 2 s; enrichment is async via pg-boss, returning a job reference immediately | ✅ PASS | Enrichment status endpoint (`/enrich-status`) polled by UI at 2 s intervals; SSE considered as upgrade path |
| IV. AI-First, CRM-Second | Auto-enrichment on creation; AI industry classification with top-3 confidence display requiring user confirmation when low-confidence; on-demand AI account summary with source attribution | ✅ PASS | Conflicts (user data vs AI data) surfaced via CompanyFieldOverride; no silent overwrites |
| V. Test-Driven Development | Tests written before implementation; ≥80% coverage on new code; Playwright E2E for US1 (P1 journey) | ✅ PASS | tasks.md will enforce Red→Green→Refactor ordering; cross-tenant tests mandatory |
| VI. Security and Auditability | NextAuth.js v5 OAuth; AuditLog on every company mutation; structured JSON log (`requestId`, `userId`, `orgId`, `method`, `path`, `durationMs`, `statusCode`) on every API route; secrets in env vars | ✅ PASS | Apollo.io API key and Claude API key stored as env vars, never logged |
| VII. Multi-Tenant Architecture | `organisationId` on Company, ContactCompany, EnrichmentJob; Prisma middleware enforces filter on every read/write; cross-tenant access tests required | ✅ PASS | Middleware added; integration tests verify cross-tenant isolation |
| VIII. Human Approval for Critical AI Actions | Archive (soft-delete) requires confirmation dialog; contact link removal requires confirmation; industry classification with low confidence requires user selection | ✅ PASS | Hard-delete blocked; bulk ops (>10 records) surfaced as a confirmation flow |
| IX. API-First Design | TypeScript interfaces canonical in `src/types/companies.ts` defined before implementation; all UI data access via API routes only | ✅ PASS | Contracts committed to `specs/004-companies/contracts/` before any implementation begins |

**Constitution Check result: ALL GATES PASS — proceed to Phase 0.**

*Post-Phase 1 re-check*: Confirmed. Data model, contracts, and source structure all comply with Principles I–IX. No violations.

## Project Structure

### Documentation (this feature)

```text
specs/004-companies/
├── plan.md              # This file
├── research.md          # Phase 0: enrichment provider, search, AI patterns
├── data-model.md        # Phase 1: Prisma schema, entity relationships
├── quickstart.md        # Phase 1: validation scenarios
├── contracts/           # Phase 1: TypeScript interfaces
│   ├── company.types.ts
│   ├── company-api.types.ts
│   └── enrichment.types.ts
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── api/
│   │   └── companies/
│   │       ├── route.ts                         # GET (list + search), POST (create)
│   │       └── [id]/
│   │           ├── route.ts                     # GET, PATCH, DELETE (archive)
│   │           ├── contacts/
│   │           │   ├── route.ts                 # GET (linked contacts), POST (link)
│   │           │   └── [contactId]/
│   │           │       └── route.ts             # DELETE (unlink)
│   │           ├── opportunities/
│   │           │   └── route.ts                 # GET (read-only from Opportunities module)
│   │           ├── enrich/
│   │           │   └── route.ts                 # POST (trigger re-enrichment)
│   │           ├── enrich-status/
│   │           │   └── route.ts                 # GET (enrichment job status polling)
│   │           └── summary/
│   │               └── route.ts                 # POST (AI account summary, streaming)
│   └── (dashboard)/
│       └── companies/
│           ├── page.tsx                         # Companies list + search
│           └── [id]/
│               └── page.tsx                     # Company detail profile
├── components/
│   └── companies/
│       ├── CompanyForm.tsx                      # Create / edit form
│       ├── CompanyCard.tsx                      # List item card
│       ├── CompanySearch.tsx                    # Search input + results
│       ├── EnrichmentStatusBadge.tsx            # Progress indicator during enrichment
│       ├── FieldConflictResolver.tsx            # Surface user-vs-AI data conflicts
│       ├── ContactLinkPanel.tsx                 # Link / unlink contacts
│       ├── OpportunitiesPanel.tsx               # Read-only opportunity list
│       └── AccountSummary.tsx                   # AI summary streaming display
├── lib/
│   └── services/
│       ├── company-service.ts                   # CRUD + tenant-scoped queries
│       ├── enrichment-service.ts                # Apollo.io typed adapter
│       └── company-ai-service.ts                # Claude API: classification + summary
├── jobs/
│   └── enrichment-job.ts                        # pg-boss worker: processes companies-enrich queue
└── types/
    └── companies.ts                             # Canonical TypeScript interfaces (Principle IX)

prisma/
└── schema.prisma                                # Company, ContactCompany, EnrichmentJob additions

tests/
├── unit/
│   ├── services/
│   │   ├── company-service.test.ts
│   │   ├── enrichment-service.test.ts
│   │   └── company-ai-service.test.ts
│   └── jobs/
│       └── enrichment-job.test.ts
├── integration/
│   ├── companies-api.test.ts                    # All REST endpoints
│   └── tenant-isolation.test.ts                 # Cross-tenant access verification
└── e2e/
    └── companies.spec.ts                        # Playwright: US1 P1 journey
```

**Structure Decision**: Next.js App Router web application. API routes under `src/app/api/companies/`. Dashboard UI under `src/app/(dashboard)/companies/`. Business logic in `src/lib/services/`. Enrichment worker in `src/jobs/`. Canonical types in `src/types/companies.ts`. This follows the same pattern as other OpsNext modules.
