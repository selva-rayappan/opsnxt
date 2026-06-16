<!--
SYNC IMPACT REPORT
==================
Version change: 1.0.0 → 2.0.0 (MAJOR)

Reason for MAJOR bump:
  - Principle III (Simplicity / YAGNI) REMOVED as a standalone principle
  - Principle IV (Type Safety) REMOVED as a standalone principle (absorbed into Technology Standards)
  - Principle V (Observability) REMOVED as a standalone principle (aspects absorbed into Principle VI)
  - 6 new principles added (I, II, III, IV, VII, VIII)
  - Core product philosophy restructured from engineering-only to product + engineering hybrid
  - All principle numbers changed (breaking reference)

Modified principles (old → new):
  - v1 I. API-First → v2 IX. API-First Design (expanded, renumbered)
  - v1 II. Test-First → v2 V. Test-Driven Development (renamed, content preserved)
  - v1 III. Simplicity / YAGNI → REMOVED (guidance moved to Governance notes)
  - v1 IV. Type Safety → REMOVED (retained in Technology Standards section)
  - v1 V. Observability → REMOVED (logging/monitoring aspects merged into VI. Security and Auditability)

Added principles:
  - I. Zero Manual Data Entry
  - II. Every Customer Interaction Becomes Structured Memory
  - III. Response Time Under 2 Seconds
  - IV. AI-First, CRM-Second
  - VI. Security and Auditability by Default (expanded from v1 Observability)
  - VII. Multi-Tenant Architecture
  - VIII. Human Approval for Critical AI Actions

Resolved TODOs from v1.0.0:
  - TODO(DATABASE) → PostgreSQL 16 (decided in plan.md Phase 0)
  - TODO(AUTH_PROVIDER) → NextAuth.js v5 (decided in plan.md Phase 0)

Templates:
  ✅ .specify/templates/plan-template.md — Constitution Check section updated: reference
     "Principles I–IX" instead of "Principles I–V"
  ✅ .specify/templates/spec-template.md — mandatory sections still align with Principles
     V (Test-Driven) and IX (API-First)
  ⚠️  .specify/templates/tasks-template.md — tests still marked "OPTIONAL"; Principle V
     makes them mandatory for all OpsNext features — ensure specs request tests explicitly
  ⚠️  specs/001-ai-crm-platform/plan.md — Constitution Check gates reference v1 principles;
     update to reference v2 principles I–IX before proceeding to /speckit-tasks

Follow-up TODOs: None
-->

# OpsNext Constitution

## Core Principles

### I. Zero Manual Data Entry

The system MUST automate every data capture that can be inferred, enriched, or observed —
manual entry is permitted only when no reliable automated source exists.

- Contact creation MUST require only an email address; all other fields MUST be auto-populated
  from public data sources or prior system knowledge
- Any field the system can fill in MUST NOT be left blank for the user to complete manually
- When automation fails, the system MUST degrade gracefully: save what it has, surface the gap,
  and offer the user a single-field correction — never a full empty form
- Enrichment quality MUST be measured and displayed (source, confidence) so users trust automation

**Rationale**: The 90% data-entry reduction goal (SC-002) is only achievable if automation is
the default path, not an optional enhancement. Every manual step the system requires is a
failure of this principle.

### II. Every Customer Interaction Becomes Structured Memory

No interaction between a user and a CRM contact may be silently discarded. Every email, call,
meeting, deal change, and note MUST be captured as a structured Activity record linked to the
relevant Contact, Company, or Opportunity.

- Auto-captured activities MUST include: type, subject, date/time, direction, linked record,
  and the source that captured them (email sync, manual log, AI inference)
- Duplicate interactions MUST be deduplicated by external ID (e.g., email message-ID) before
  creating Activity records
- Deleted contacts MUST have their activity history preserved in an archived state; data is
  never silently destroyed

**Rationale**: A CRM that misses interactions loses its value as the single source of truth.
This principle is the foundation of the AI's ability to surface context at the right moment.

### III. Response Time Under 2 Seconds

Every user-facing action MUST respond within 2 seconds (p95) under normal load conditions.

- Synchronous API routes (CRUD, search, navigation) MUST return within 2 s (p95)
- Any operation that cannot complete within 2 s MUST be executed asynchronously; the API MUST
  return immediately with a job reference, and the UI MUST provide real-time progress feedback
  (SSE or polling)
- Background/async jobs (enrichment, email sync, CSV import) are exempt from the 2 s constraint
  but MUST expose progress and completion status
- Performance regression tests MUST be added for any route that previously violated this limit

**Rationale**: User adoption fails when a CRM feels slow. The 2-second threshold is the
industry-standard point at which users lose focus. Async offloading is the primary tool for
meeting this constraint without sacrificing feature richness.

### IV. AI-First, CRM-Second

Every workflow MUST evaluate whether AI can reduce or eliminate a manual step before the step
is designed as manual.

- AI suggestions (enrichment, next action, lead scoring, duplicate detection) MUST be surfaced
  proactively, not buried in settings menus
- AI outputs MUST be explainable: the system MUST show which data sources were used and what
  confidence level the AI has
- When AI and manual data conflict, the system MUST surface the conflict and ask the user to
  resolve it — never silently overwrite user-entered data with AI data
- Features that do not leverage AI MUST be justified in the feature plan; the default assumption
  is that AI involvement is possible

**Rationale**: OpsNext's competitive differentiation is AI capability. Features that treat AI
as an afterthought commoditise the product. Every design session starts by asking "what would
make this invisible to the user?"

### V. Test-Driven Development (NON-NEGOTIABLE)

Tests MUST be written before implementation begins. No code ships without a corresponding test
that failed before the implementation made it pass.

- Unit and integration tests MUST be written first; they MUST fail (red) before implementation
  starts
- The Red-Green-Refactor cycle is strictly enforced — no exceptions
- Test coverage for new code MUST be ≥ 80% (line coverage)
- E2E tests (Playwright) MUST cover every P1 user journey
- AI-generated code is subject to the same TDD requirement as hand-written code

**Rationale**: AI-driven auto-capture and enrichment pipelines are opaque by nature. TDD is the
primary quality gate that ensures these pipelines behave correctly and regressions are caught
before reaching customers.

### VI. Security and Auditability by Default

Security controls and a complete audit trail are first-class requirements, not post-launch
additions.

- **Authentication**: OAuth 2.0 or equivalent MUST be used; plaintext passwords MUST NOT be
  stored; all OAuth tokens MUST be encrypted at rest
- **Audit trail**: Every action that creates, modifies, or deletes a record MUST be logged in
  an immutable audit log containing: actor ID, timestamp, action type, record type, record ID,
  and before/after field values
- **Secrets**: API keys, OAuth tokens, and credentials MUST never appear in logs, error messages,
  or source code; they MUST be injected via environment variables and encrypted at rest
- **Data privacy**: Contact PII MUST be exportable per-subject on request; deletion MUST cascade
  to all linked records; the system MUST support a Right-to-Be-Forgotten workflow
- **Observability**: Every API route MUST emit a structured JSON log entry containing:
  `requestId`, `userId`, `orgId`, `method`, `path`, `durationMs`, `statusCode`. Unhandled
  errors MUST be captured by an error-tracking service before reaching the user

**Rationale**: A multi-tenant CRM holds sensitive sales pipeline and contact data for multiple
organisations. Security and auditability cannot be retrofitted; a breach or compliance failure
destroys trust irreparably.

### VII. Multi-Tenant Architecture

OpsNext MUST enforce strict tenant isolation. Cross-tenant data access is a critical defect
equivalent to a security breach.

- Every database query MUST include an `organisationId` filter; the absence of this filter in
  any write or read operation is a blocking defect
- Tenant isolation MUST be enforced at the application layer (not solely by database row-level
  security) — defence in depth
- Background jobs MUST include `organisationId` in their payload and validate it on execution
- New features MUST include a tenant-isolation review checklist item before merging
- Integration tests MUST include cross-tenant access tests that verify no data leaks

**Rationale**: OpsNext is a SaaS product serving multiple independent organisations. A single
tenant-isolation bug can expose one customer's pipeline data to a competitor — an existential
reputational risk.

### VIII. Human Approval for Critical AI Actions

AI MUST NOT autonomously perform actions that cannot be trivially reversed or that could
damage customer relationships.

- The following actions MUST require explicit human confirmation before execution:
  - Sending any communication on behalf of a user (email, SMS, notification)
  - Merging or deduplicating contact or company records
  - Deleting any record (contact, company, opportunity, activity)
  - Changing an opportunity's monetary value or close date
  - Bulk operations affecting more than 10 records
- Before executing a critical action, the system MUST display: what it will do, which records
  are affected, and what the outcome will be — in plain language
- AI MUST NOT escalate permissions to perform these actions; if a user lacks the permission,
  the AI suggestion is surfaced as a request to an appropriate admin

**Rationale**: AI errors in a CRM can damage customer relationships, corrupt sales forecasts, or
trigger accidental mass emails. Human oversight is the last defence against automated harm at
scale.

### IX. API-First Design

All features MUST define their API contract before any UI or backend implementation begins.

- API contracts MUST be expressed as TypeScript interfaces in `src/types/` (the canonical source)
  and documented in `specs/<feature>/contracts/` before implementation starts
- API routes are the sole channel through which the UI accesses data — no direct database calls
  from React components
- API contract changes MUST be backward-compatible unless a MAJOR version bump is declared and
  all consumers updated
- Third-party integrations (email, enrichment) MUST be accessed through a typed service
  interface, never called directly from route handlers

**Rationale**: API-First enforces separation of concerns, enables parallel front-end/back-end
development, and makes OpsNext integrable by third-party tools and customer automations.

## Technology Standards

OpsNext is built on the following stack. Deviations require a constitution amendment.

- **Language**: TypeScript 5.x (`"strict": true`; `@typescript-eslint/no-explicit-any: "error"`)
- **Framework**: Next.js 14+ (App Router)
- **Runtime**: Node.js 20 LTS
- **Database**: PostgreSQL 16 (primary store + pg-boss job tables)
- **ORM**: Prisma (migrations and typed client)
- **Auth**: NextAuth.js v5 (OAuth 2.0; supports Gmail, future Outlook)
- **Validation**: Zod (all external API responses validated at runtime before typing)
- **Testing**: Jest + React Testing Library (unit/integration), Playwright (E2E)
- **Linting / Formatting**: ESLint (`next/core-web-vitals`), Prettier
- **Styling**: Tailwind CSS
- **Job Queue**: pg-boss (co-located with PostgreSQL; no Redis required)

All packages MUST be pinned to exact versions in `package.json`; CI MUST use `npm ci`.

## Development Workflow

- All work happens on feature branches off `main`; direct commits to `main` are forbidden
- Every PR MUST pass all of the following before merge:
  - Constitution Check gates (Principles I–IX, documented in plan-template.md)
  - Tenant isolation review (Principle VII)
  - Human-approval audit for any AI-driven action (Principle VIII)
  - Type-check (`tsc --noEmit`)
  - Linting (`eslint`)
  - Unit and integration tests (`jest`, ≥80% coverage on new code)
  - E2E tests for P1 user journeys (`playwright`)
  - At least one peer code review approval
- Merges to `main` trigger automatic deployment to staging
- Production deployment is a manual, intentional action
- `main` MUST always be in a deployable state

## Governance

This constitution supersedes all other documented practices. Amendments follow semantic
versioning:

- **MAJOR** (X.0.0): Removal or redefinition of a principle; breaking change to numbering or scope
- **MINOR** (2.X.0): New principle, new section, or materially expanded guidance
- **PATCH** (2.0.X): Clarifications, wording fixes, non-semantic refinements

Amendment procedure:
1. Open a PR with the proposed change and a one-paragraph rationale
2. Obtain sign-off from the project lead
3. Update `LAST_AMENDED_DATE` and increment the version number
4. Update all dependent templates and plans identified in the Sync Impact Report

All PRs and code reviews MUST verify compliance with Principles I–IX. Complexity justified by
the spec is acceptable; complexity with no spec basis is a constitution violation.

**Version**: 2.0.0 | **Ratified**: 2026-06-16 | **Last Amended**: 2026-06-16
