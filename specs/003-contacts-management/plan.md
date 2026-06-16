# Implementation Plan: Contacts Management

**Branch**: `003-contacts-management` | **Date**: 2026-06-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/003-contacts-management/spec.md`

## Summary

Contacts Management is the foundational data module of OpsNext CRM. It enables sales reps and managers to create, search, view, edit, import, export, tag, assign, and merge customer and prospect contact records. AI capabilities — powered by the Claude API — include automated field enrichment from email addresses, duplicate detection before record creation, missing-field suggestions, and AI-generated relationship summaries. The implementation uses the OpsNext standard stack (Next.js 14+ App Router, PostgreSQL 16 via Prisma, pg-boss for async jobs) and is structured API-first with TypeScript contracts before any UI or service code.

## Technical Context

**Language/Version**: TypeScript 5.x (`"strict": true`, `@typescript-eslint/no-explicit-any: "error"`)

**Primary Dependencies**: Next.js 14+ (App Router), Prisma (ORM + migrations), Zod (API validation), NextAuth.js v5 (auth — pre-existing), pg-boss (async import/export jobs), csv-parse + csv-stringify (CSV processing), `@anthropic-ai/sdk` (Claude API — enrichment, summaries, suggestions, duplicate scoring)

**Storage**: PostgreSQL 16 — Contact table with composite unique `(organisationId, email)`, GIN index on full-text search vector; ImportJob table; ContactAuditLog table (append-only)

**Testing**: Jest + React Testing Library (unit and integration), Playwright (E2E for P1 journeys)

**Target Platform**: Web (Node.js 20 LTS, deployed as Next.js server)

**Project Type**: Web application (SaaS multi-tenant CRM)

**Performance Goals**: Search results within 2 s (p95) across 50,000 contacts per org; contact creation end-to-end within 10 s; all synchronous API routes within 2 s (p95); bulk jobs (import/export > 10 rows) asynchronous with real-time progress

**Constraints**: All queries must include `organisationId` filter (Principle VII); Claude API calls must be wrapped in typed service interfaces (Principle IX); AI suggestions must not silently overwrite user data (Principle IV); merge must have human confirmation gate (Principle VIII)

**Scale/Scope**: Multi-tenant SaaS; initial target: up to 50,000 contacts per organisation, up to 10,000-row CSV imports

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Gate Question | Status | Evidence |
|---|-----------|--------------|--------|----------|
| I | Zero Manual Data Entry | Does creation require only email? Does enrichment auto-populate the rest? | **PASS** | FR-001: only email required; FR-010: enrichment auto-populates name/phone/company/designation with source + confidence |
| II | Every Interaction Becomes Structured Memory | Is all contact history captured as Activity records? | **PASS** | FR-004: complete interaction history from Activity module displayed on contact detail; no silent discard |
| III | Response Time Under 2 s | Are all sync routes ≤ 2 s? Are bulk operations async? | **PASS** | FR-003: search < 2 s; FR-015: import/export > 10 rows is async with job reference + progress |
| IV | AI-First, CRM-Second | Are AI features proactive (not buried)? Are conflicts surfaced? | **PASS** | FR-010/011: suggestions and summaries proactively shown; FR-016: AI data MUST NOT silently overwrite user values |
| V | Test-Driven Development | Are tests written before implementation? Are P1 journeys covered by Playwright? | **PASS** | TDD enforced per constitution; Playwright E2E required for US-1 (Create) and US-2 (Search/View) |
| VI | Security and Auditability | Audit log for every mutation? PII/RTBF workflow? OAuth auth? | **PASS** | FR-013: immutable audit log (actor, timestamp, before/after); FR-014: RTBF deletion cascade; auth via existing NextAuth.js v5 |
| VII | Multi-Tenant Architecture | Is `organisationId` on every query? Cross-tenant tests required? | **PASS** | FR-012: all queries scoped to org; cross-tenant integration tests mandatory before merge |
| VIII | Human Approval for Critical AI Actions | Is merge gated on human confirmation? | **PASS** | FR-009: merge shows field-by-field preview and requires explicit confirmation; bulk ops > 10 require confirmation |
| IX | API-First Design | TypeScript interfaces defined before implementation? API contract in `src/types/`? | **PASS** | Contracts defined in `specs/003-contacts-management/contracts/` and `src/types/contacts.ts` before implementation begins |

**Constitution Check: ALL GATES PASS.** No violations. Complexity Tracking section omitted.

**Post-Phase-1 re-check**: The data model, API contracts, and quickstart all satisfy all nine gates (see individual sections below). No new violations introduced.

## Project Structure

### Documentation (this feature)

```text
specs/003-contacts-management/
├── plan.md              # This file
├── research.md          # Phase 0: technology decisions and alternatives
├── data-model.md        # Phase 1: entity definitions, field rules, indexes
├── quickstart.md        # Phase 1: end-to-end validation guide
├── contracts/           # Phase 1: API contracts
│   ├── contact.ts       # Contact CRUD + search types
│   ├── import-export.ts # Import/export job types
│   ├── merge.ts         # Merge request/response types
│   └── ai.ts            # AI summary/suggestion/enrich types
├── checklists/
│   └── requirements.md  # Spec quality checklist (from /speckit-specify)
└── tasks.md             # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
src/
├── types/
│   └── contacts.ts                   # Canonical API contracts (Principle IX)
│
├── app/
│   ├── (dashboard)/
│   │   └── contacts/
│   │       ├── page.tsx              # Contact list + search UI
│   │       ├── new/
│   │       │   └── page.tsx          # Create contact form
│   │       └── [id]/
│   │           └── page.tsx          # Contact detail + inline edit
│   │
│   └── api/
│       └── contacts/
│           ├── route.ts              # GET (list/search), POST (create)
│           ├── [id]/
│           │   └── route.ts          # GET, PUT, DELETE (soft)
│           ├── import/
│           │   ├── route.ts          # POST (submit CSV import job)
│           │   └── [jobId]/
│           │       └── route.ts      # GET (job progress)
│           ├── export/
│           │   └── route.ts          # POST (submit export job or stream small exports)
│           └── merge/
│               └── route.ts          # POST (merge two contacts after confirmation)
│
├── components/
│   └── contacts/
│       ├── ContactList.tsx           # Paginated, searchable contact list
│       ├── ContactCard.tsx           # Summary card for list and search results
│       ├── ContactDetail.tsx         # Full detail view with activity timeline
│       ├── ContactForm.tsx           # Shared create/edit form
│       ├── DuplicateAlert.tsx        # Inline duplicate warning before save
│       ├── MergeDialog.tsx           # Side-by-side merge comparison + confirmation
│       ├── ContactSummary.tsx        # AI-generated relationship summary panel
│       ├── FieldSuggestion.tsx       # AI missing-field suggestion pill
│       └── ImportDialog.tsx          # CSV upload + mapping + progress
│
└── lib/
    └── contacts/
        ├── contact-service.ts        # CRUD, search, tag, owner-assign operations
        ├── duplicate-detector.ts     # Email-exact + AI fuzzy duplicate scoring
        ├── enrichment-adapter.ts     # Typed enrichment interface + implementation
        ├── import-service.ts         # CSV parsing, row validation, pg-boss job dispatch
        ├── export-service.ts         # CSV generation, pg-boss job dispatch
        ├── merge-service.ts          # Merge execution, history consolidation
        └── ai-contact-service.ts     # Claude API: summaries, suggestions, AI dedup scoring

tests/
├── unit/
│   └── contacts/
│       ├── duplicate-detector.test.ts
│       ├── enrichment-adapter.test.ts
│       ├── import-service.test.ts
│       └── merge-service.test.ts
├── integration/
│   └── contacts/
│       ├── api-crud.test.ts          # Full API route tests against real DB
│       ├── api-import.test.ts
│       ├── api-merge.test.ts
│       └── tenant-isolation.test.ts  # Cross-tenant access must fail (Principle VII)
└── e2e/
    └── contacts/
        ├── create-contact.spec.ts    # P1: US-1 create flow
        └── search-contact.spec.ts    # P1: US-2 search + view flow
```

**Structure Decision**: Next.js App Router layout with `(dashboard)` route group, shared `lib/contacts/` service layer, and canonical types in `src/types/contacts.ts`. No additional projects or packages needed — all contact logic is colocated in the monorepo.
