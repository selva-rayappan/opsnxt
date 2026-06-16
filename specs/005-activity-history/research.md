# Phase 0 Research: Activities Module

**Date**: 2026-06-16
**Feature**: `specs/005-activity-history/spec.md`

All technical decisions below are derived from the OpsNext Constitution (v2.0.0), existing project patterns, and established industry practices. No external sources required — the constitution is explicit on the tech stack.

---

## Decision 1: Email Event Consumption Pattern

**Decision**: Email events are consumed via pg-boss job queue. The Email Integration module publishes `email.received` jobs; the Activity module registers a pg-boss worker (`activity.from-email`) that processes these and creates Activity records.

**Rationale**: Decouples the Activity module from the Email Integration module. pg-boss provides at-least-once delivery with retry, which supports deduplication (duplicate jobs are handled by the unique `externalId` constraint). Aligns with the constitution's pg-boss-first job queue choice.

**Alternatives considered**:
- Direct function call from Email Integration → Activity service: Tight coupling; email integration must know about activity internals
- HTTP webhook between modules: Adds latency and HTTP failure handling complexity; unnecessary overhead for intra-process communication in a monorepo

---

## Decision 2: Deduplication Strategy

**Decision**: PostgreSQL unique constraint on `(organisationId, externalId)`. Email message-ID is stored as `externalId`. Activity creation uses Prisma `upsert` with a no-op on conflict (`update: {}`), so re-processing the same job is a silent no-op.

**Rationale**: Database-level enforcement is the most reliable deduplication mechanism — no race conditions possible. email message-IDs are guaranteed unique per RFC 5322.

**Alternatives considered**:
- Application-level check-before-insert: Race condition possible under concurrent job retries
- Redis bloom filter: Adds Redis dependency; constitution excludes Redis ("no Redis required")

---

## Decision 3: AI Summary and Action Item Extraction

**Decision**: Use Anthropic Claude API (claude-haiku-4-5 for cost efficiency, configurable via env var) via an async pg-boss job. Timeline:
1. User requests summary → `POST /api/activities/summarize` → enqueue `activity.summarize` job → return HTTP 202 `{ jobId, status: "pending" }`
2. Client polls `GET /api/activities/jobs/:jobId` every 2 seconds (or uses Next.js App Router SSE route)
3. Worker calls Claude API with last 30 days of activities as context
4. Result stored in `ActivityAiSummary` table
5. Client receives completed summary

**Action item extraction**: Triggered automatically when an activity is created or updated with notes. Enqueue `activity.extract-action-items` job. The worker calls Claude API to identify commitment language and creates `ActivityActionItem` records.

**Rationale**: Async processing respects the 2-second response time constraint (Principle III). Storing results in `ActivityAiSummary` avoids re-generation on every request. Using Claude API is consistent with the project's AI-first mandate (Principle IV).

**Prompt strategy**:
- Summary prompt: Pass activity list as structured JSON; request 3–5 sentence narrative
- Action item prompt: Pass notes/transcript text; request JSON array of `{ description, confidence }` items; filter to confidence > 0.7

**Alternatives considered**:
- Synchronous AI call with streaming: Cannot guarantee <2s; streaming complicates the route handler
- OpenAI GPT: Constitution does not specify a provider; Claude is Anthropic's product and native to this toolchain
- On-device summarization: Not available in Next.js server context; requires additional infra

---

## Decision 4: Full-Text Search Implementation

**Decision**: PostgreSQL full-text search using a generated `tsvector` stored column on `Activity`, with a GIN index. Queries use `to_tsquery('english', ...)` with `@@` operator.

```sql
-- Migration addition
ALTER TABLE "Activity" ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english',
      coalesce(subject, '') || ' ' || coalesce(notes, ''))
  ) STORED;

CREATE INDEX activity_search_vector_idx ON "Activity" USING GIN(search_vector);
```

Prisma exposes this as `Unsupported("tsvector")` for read-only access; Prisma raw queries handle search.

**Rationale**: GIN-indexed tsvector supports sub-100ms search even at 10M rows. `ILIKE '%term%'` cannot use any index. Generated stored column keeps the index automatically in sync with data changes.

**Alternatives considered**:
- `ILIKE '%term%'`: Simple but O(n) sequential scan; violates Principle III at scale
- Elasticsearch / OpenSearch: External dependency; over-engineered for a single-tenant-scoped search; not in the constitution's tech stack
- Typesense: Same over-engineering concern; adds operational complexity

---

## Decision 5: Timeline Pagination

**Decision**: Cursor-based pagination using a compound cursor encoding `(dateTime DESC, id ASC)`. Default page size: 25 (configurable via `limit` parameter, max 100).

```
cursor = base64(JSON.stringify({ dateTime: "2026-06-15T10:00:00Z", id: "cuid123" }))
```

Query pattern:
```sql
WHERE organisationId = $org
  AND (dateTime, id) < (cursor_dateTime, cursor_id)  -- for "older than" pagination
ORDER BY dateTime DESC, id ASC
LIMIT 25
```

**Rationale**: Cursor-based pagination is stable when new activities are inserted between page fetches (common for a live CRM). Compound cursor on `(dateTime, id)` breaks ties deterministically. Offset-based pagination would cause items to shift positions as new activities arrive.

**Alternatives considered**:
- Offset-based (`OFFSET n LIMIT 25`): Unstable; items shift when new activities are inserted; poor performance at high offsets
- Keyset pagination on `id` alone: Doesn't honour sort order (newest-first by dateTime)

---

## Decision 6: File Attachment Storage

**Decision**: The Activity module stores only metadata (`fileName`, `fileSize`, `storageKey`) in `ActivityAttachment`. Actual file upload/download is delegated to a shared `FileStorageService` interface (to be defined in a separate module). The upload flow:
1. Client uploads file to a presigned URL obtained from `POST /api/files/presign`
2. `storageKey` returned by the presign endpoint is saved on the `ActivityAttachment` record
3. Downloads use a presigned download URL generated on demand by `FileStorageService.getDownloadUrl(storageKey)`

For v1 with no actual file storage service implemented: store files in local filesystem under `uploads/` with `storageKey = filename`. Migration to cloud storage (S3-compatible) requires only replacing `FileStorageService` implementation.

**Rationale**: Keeps the Activity module's contract stable regardless of the underlying storage technology. Consistent with Principle IX (typed service interface, never call storage directly from route handlers).

**Alternatives considered**:
- Direct S3 SDK calls in the activity route handler: Violates Principle IX; couples route to specific storage tech
- Base64-encoding files in the database: Performance and storage size is prohibitive

---

## Decision 7: Unlinked Activity Queue

**Decision**: Use a boolean flag `isUnlinked: Boolean @default(false)` on the `Activity` model. When an email sync event arrives for an unknown email address, create an Activity with `isUnlinked = true`, `linkedContactId = null`, `linkedCompanyId = null`. A dedicated `GET /api/activities/unlinked` endpoint surfaces these for review. User links them via `PUT /api/activities/:id/link`.

**Rationale**: Simpler than a separate `UnlinkedActivity` table; preserves all activity metadata; allows the same UI components to render unlinked activities. The flag is indexed for efficient queue queries.

**Alternatives considered**:
- Separate `UnlinkedActivity` table: Requires data migration when user links the activity; more complex than needed
- Silently discard unlinked emails: Violates FR-016 and Principle II (no interaction silently discarded)
- Email to discard queue only: Loses the structured activity data before any enrichment can happen

---

## Summary of All Resolved Decisions

| # | Topic | Decision |
|---|-------|----------|
| 1 | Email event consumption | pg-boss job queue (`activity.from-email` worker) |
| 2 | Deduplication | PostgreSQL unique constraint on `(organisationId, externalId)` + Prisma upsert no-op |
| 3 | AI integration | Anthropic Claude API via async pg-boss jobs; results cached in `ActivityAiSummary` |
| 4 | Full-text search | PostgreSQL tsvector generated column + GIN index + `to_tsquery` |
| 5 | Pagination | Cursor-based on `(dateTime DESC, id ASC)`; 25 items/page default |
| 6 | File storage | `FileStorageService` abstraction; Activity stores only metadata + storageKey |
| 7 | Unlinked activities | `isUnlinked` flag on Activity; surfaced via dedicated review queue endpoint |
