# Implementation Plan: Activities Module — Customer Interaction History

**Branch**: `005-activity-history` | **Date**: 2026-06-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/005-activity-history/spec.md`

## Summary

Build a unified customer interaction history module that automatically captures and manually logs activities (Call, Email, Meeting, WhatsApp Message, Note, Task Completion) linked to Contacts and Companies. Activities are stored as structured PostgreSQL records with full-text search, cursor-based pagination, file attachments, and AI-powered summaries and action item extraction via asynchronous pg-boss jobs.

## Technical Context

**Language/Version**: TypeScript 5.x (`"strict": true`, `@typescript-eslint/no-explicit-any: "error"`)

**Primary Dependencies**: Next.js 14+ (App Router), Prisma ORM, NextAuth.js v5, Zod (request validation), pg-boss (async AI jobs), Anthropic Claude API (AI summaries/action items), Tailwind CSS, React Testing Library, Playwright

**Storage**: PostgreSQL 16 — `Activity`, `ActivityAttachment`, `ActivityActionItem`, `ActivityAiSummary` tables; GIN index on `tsvector` for full-text search; cursor-based pagination on `(dateTime DESC, id)`

**Testing**: Jest + React Testing Library (unit/integration, ≥80% coverage), Playwright (E2E for all P1 journeys per Principle V)

**Target Platform**: Next.js 14 App Router (SSR/SSG, Node.js 20 LTS), web browser

**Project Type**: Web application — Next.js full-stack (API route handlers + React Server Components + Client Components)

**Performance Goals**: Activity timeline loads ≤2s p95 for up to 500 activities (SC-001, Principle III); AI summaries ≤5s p95 async completion (SC-004); all synchronous API routes ≤2s p95

**Constraints**:
- All queries MUST include `organisationId` filter (Principle VII — multi-tenant isolation)
- AI operations MUST be asynchronous; return HTTP 202 with job reference if >2s (Principle III)
- Activity deletion MUST require explicit user confirmation (Principle VIII)
- No direct database calls from React components (Principle IX)
- Tests written before implementation (Principle V — TDD)

**Scale/Scope**: Multi-tenant SaaS CRM; initial target ~50 orgs × ~1,000 contacts × ~200 activities = ~10M rows at scale; pagination and indexes designed for this volume

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Requirement | Status | Notes |
|-----------|-------------|--------|-------|
| I. Zero Manual Data Entry | Auto-capture emails as Activity records | ✅ PASS | FR-004: email sync creates records; FR-010: AI extracts action items automatically |
| II. Every Interaction Becomes Structured Memory | All 6 activity types stored; deduplication; archival preservation | ✅ PASS | FR-001–FR-005, FR-012: no interaction silently lost |
| III. Response Time <2s | Timeline ≤2s p95; AI async with progress feedback | ✅ PASS | FR-017, SC-001; FR-009 uses pg-boss async job + SSE |
| IV. AI-First | Auto-capture, AI summaries, action item extraction proactively surfaced | ✅ PASS | FR-009, FR-010; AI features are primary, not optional |
| V. Test-Driven Development | TDD required; ≥80% coverage; Playwright E2E for P1 | ✅ PASS | Enforced in tasks; Playwright covers P1 (unified timeline) |
| VI. Security & Auditability | Source tracking per activity; confirmation before deletion; structured logs | ✅ PASS | FR-013 (source field); FR-014 (delete confirmation); Principle VI audit log |
| VII. Multi-Tenant Architecture | `organisationId` on all entities; all queries filtered | ✅ PASS | All 4 entities include `organisationId`; service layer enforces scoping |
| VIII. Human Approval for Critical AI Actions | Activity deletion requires explicit confirmation | ✅ PASS | FR-014; UI must show what will be deleted before executing |
| IX. API-First Design | TypeScript interfaces defined before implementation; API routes only channel for data | ✅ PASS | Contracts defined in `specs/005-activity-history/contracts/`; see Phase 1 |

**Constitution Check Result: ALL GATES PASS** — proceed to Phase 0 research.

*Post-design re-check:* All contracts are typed interfaces in `src/types/activities.ts` (canonical) and documented in `specs/005-activity-history/contracts/`. No violations introduced in Phase 1 design.

## Project Structure

### Documentation (this feature)

```text
specs/005-activity-history/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   └── activities.ts    # TypeScript interface contracts (canonical until src/types/ exists)
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created here)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── api/
│   │   └── activities/
│   │       ├── route.ts                          # GET (list+search+filter), POST (create)
│   │       ├── [id]/
│   │       │   ├── route.ts                      # GET, PUT, DELETE
│   │       │   ├── attachments/
│   │       │   │   ├── route.ts                  # POST (upload)
│   │       │   │   └── [attachmentId]/
│   │       │   │       └── route.ts              # DELETE
│   │       │   └── link/
│   │       │       └── route.ts                  # PUT (link unlinked to contact/company)
│   │       ├── summarize/
│   │       │   └── route.ts                      # POST (trigger AI summary job)
│   │       ├── jobs/
│   │       │   └── [jobId]/
│   │       │       └── route.ts                  # GET (poll job status)
│   │       └── unlinked/
│   │           └── route.ts                      # GET (unlinked review queue)
│   └── (dashboard)/
│       ├── contacts/
│       │   └── [id]/
│       │       └── activities/
│       │           └── page.tsx                  # Contact activity timeline page
│       └── companies/
│           └── [id]/
│               └── activities/
│                   └── page.tsx                  # Company activity timeline page
├── components/
│   └── activities/
│       ├── ActivityTimeline.tsx                  # Unified timeline with infinite scroll
│       ├── ActivityCard.tsx                      # Single activity display
│       ├── LogActivityForm.tsx                   # Manual log form (modal/drawer)
│       ├── ActivityFilters.tsx                   # Type/date/source filter bar
│       ├── ActivitySearch.tsx                    # Keyword search input
│       ├── AiSummaryPanel.tsx                    # AI summary + action items display
│       └── UnlinkedActivityQueue.tsx             # Review queue for unmatched activities
├── lib/
│   └── activities/
│       ├── service.ts                            # Business logic (CRUD, list, search)
│       ├── jobs.ts                               # pg-boss job registration & handlers
│       ├── ai.ts                                 # Claude API calls for summary/extraction
│       └── search.ts                             # Full-text search query helpers
└── types/
    └── activities.ts                             # Canonical TypeScript interfaces

tests/
├── unit/
│   └── activities/
│       ├── service.test.ts
│       ├── ai.test.ts
│       └── search.test.ts
├── integration/
│   └── activities/
│       ├── api.test.ts                           # Route handler tests with real DB
│       └── jobs.test.ts                          # pg-boss job handler tests
└── e2e/
    └── activities/
        └── timeline.spec.ts                      # Playwright: P1 unified timeline journey
```

**Structure Decision**: Next.js App Router web application. API route handlers in `src/app/api/activities/` are the sole data channel (Principle IX). Business logic isolated in `src/lib/activities/` — never called directly from React components. Canonical types in `src/types/activities.ts`.

## Complexity Tracking

> No Constitution Check violations — this section is informational only.

| Design Choice | Why Needed | Simpler Alternative Rejected Because |
|---------------|------------|--------------------------------------|
| Async AI jobs via pg-boss | AI summary/extraction exceeds 2s (Principle III) | Synchronous AI call would block the request and violate the 2s constraint |
| GIN index on tsvector | Full-text search on subject+notes at scale | ILIKE '%term%' cannot use indexes; O(n) scan unacceptable at 10M rows |
| Cursor-based pagination | Stable ordering with infinite scroll at scale | Offset-based pagination is unstable when new activities are inserted between pages |
| Separate `ActivityAiSummary` table | Cache AI summaries to avoid re-generation | Inline storage on Activity would scatter summary data and complicate cache invalidation |
