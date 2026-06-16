# Data Model: Contacts Management

**Feature**: `003-contacts-management` | **Date**: 2026-06-16

This document defines all database entities introduced by this feature. It is technology-agnostic at the field level but references Prisma schema syntax for precision. All entities include `organisationId` (Principle VII). All timestamps are UTC.

---

## Entity: Contact

**Purpose**: Represents a customer or prospect in the CRM.

| Field | Type | Required | Constraints | Notes |
|-------|------|----------|-------------|-------|
| `id` | `String` | Yes | CUID, primary key | |
| `organisationId` | `String` | Yes | FK → Organisation | Tenant partition key — on every query |
| `email` | `String` | Yes | Unique within org | Normalised to lowercase before storage |
| `name` | `String?` | No | max 255 chars | Auto-populated by enrichment |
| `phone` | `String?` | No | max 50 chars | E.164 format preferred; not enforced |
| `designation` | `String?` | No | max 255 chars | Job title |
| `company` | `String?` | No | max 255 chars | Free-text v1; no FK to Company entity |
| `notes` | `String?` | No | Text (unlimited) | User-entered; not included in search vector |
| `tags` | `String[]` | No | Array; each tag max 100 chars | Stored as PostgreSQL text array |
| `ownerId` | `String?` | No | FK → User | Must be active user in same org |
| `enrichmentSource` | `String?` | No | e.g., "apollo.io" | Populated on enrichment |
| `enrichmentConfidence` | `Float?` | No | 0.0–1.0 | Set by enrichment adapter |
| `enrichedAt` | `DateTime?` | No | | Timestamp of last enrichment run |
| `archivedAt` | `DateTime?` | No | null = active | Soft-delete; set on DELETE or merged-away |
| `createdAt` | `DateTime` | Yes | Server-set, immutable | |
| `updatedAt` | `DateTime` | Yes | Auto-updated on write | |
| `searchVector` | generated | — | `tsvector` generated column | Not a Prisma-managed field; via raw migration |

**Constraints**:
- `@@unique([organisationId, email])` — prevents duplicate emails within an org
- `@@index([organisationId, archivedAt])` — efficient active-contact list queries
- GIN index on `searchVector` — full-text search within 2 s at 50k rows (Principle III)

**Validation rules**:
- `email`: required; must match RFC 5322 pattern; normalised to lowercase before unique check and storage
- `tags`: each tag must be non-empty and ≤ 100 characters; max 50 tags per contact
- `enrichmentConfidence`: must be in range [0.0, 1.0] if present

**State transitions**:

```
ACTIVE (archivedAt = null)
  │
  ├── soft-delete → ARCHIVED (archivedAt = timestamp)
  │     └── (irreversible in v1; RTBF workflow wipes PII fields but keeps row)
  │
  └── merge (merged-away side) → ARCHIVED (archivedAt = timestamp, mergedIntoId set)
```

---

## Entity: ImportJob

**Purpose**: Tracks the progress of an asynchronous bulk CSV import. Written by the import service; read by the progress API route.

| Field | Type | Required | Constraints | Notes |
|-------|------|----------|-------------|-------|
| `id` | `String` | Yes | CUID | Also the pg-boss job reference returned to the client |
| `organisationId` | `String` | Yes | FK → Organisation | |
| `status` | `Enum` | Yes | PENDING, PROCESSING, COMPLETE, FAILED | |
| `totalRows` | `Int` | Yes | ≥ 0 | Set after CSV header parsing |
| `importedCount` | `Int` | Yes | ≥ 0 | Incremented per successful row |
| `duplicateCount` | `Int` | Yes | ≥ 0 | Rows skipped as duplicates |
| `errorCount` | `Int` | Yes | ≥ 0 | Rows that failed validation |
| `errorDetails` | `Json?` | No | Array of `{row: number, email: string, error: string}` | Capped at 500 entries to bound payload size |
| `createdAt` | `DateTime` | Yes | Server-set | |
| `completedAt` | `DateTime?` | No | | Set when status reaches COMPLETE or FAILED |

**Constraints**:
- `@@index([organisationId, status])` — list active jobs for an org
- Records older than 30 days are eligible for deletion by a cleanup job

---

## Entity: ContactAuditLog

**Purpose**: Immutable append-only record of every contact data-change event (Principle VI). Never updated or deleted.

| Field | Type | Required | Constraints | Notes |
|-------|------|----------|-------------|-------|
| `id` | `String` | Yes | CUID | |
| `organisationId` | `String` | Yes | FK → Organisation | Required for tenant-scoped audit queries |
| `actorId` | `String` | Yes | FK → User | The authenticated user who triggered the action |
| `contactId` | `String` | Yes | — | Preserved even after contact is archived/deleted |
| `action` | `Enum` | Yes | CREATE, UPDATE, DELETE, MERGE, OWNER_CHANGE, ARCHIVE, UNARCHIVE | |
| `before` | `Json?` | No | Snapshot of affected fields before change | Null on CREATE |
| `after` | `Json?` | No | Snapshot of affected fields after change | Null on DELETE/ARCHIVE |
| `timestamp` | `DateTime` | Yes | Server-set, immutable | |

**Constraints**:
- `@@index([organisationId, contactId])` — fetch full history for one contact
- `@@index([organisationId, timestamp])` — time-range audit queries
- No UPDATE or DELETE operations permitted on this table (enforced at application layer; verify in integration tests)

---

## Entity: ContactSummaryCache

**Purpose**: Stores AI-generated contact summaries to avoid per-render API calls (Research Decision 3 / 7).

| Field | Type | Required | Constraints | Notes |
|-------|------|----------|-------------|-------|
| `contactId` | `String` | Yes | PK; FK → Contact | One row per contact |
| `summary` | `String` | Yes | Text | 2–3 sentences from Claude Haiku |
| `generatedAt` | `DateTime` | Yes | | |
| `ttlSeconds` | `Int` | Yes | default 3600 | Clients check `generatedAt + ttlSeconds > now()` |

**Constraints**: No index needed beyond primary key — lookups are always by `contactId`.

---

## Entity relationships

```
Organisation ──< Contact >── User (as owner)
Contact ──< ContactAuditLog
Contact ──< ContactSummaryCache (0..1)
Contact ──< Activity (owned by Activity module — not defined here)
Organisation ──< ImportJob
```

---

## Search Index Design

The full-text search vector is maintained as a PostgreSQL generated column (not managed by Prisma — created via raw SQL migration):

```sql
ALTER TABLE "Contact"
  ADD COLUMN "searchVector" tsvector
  GENERATED ALWAYS AS (
    to_tsvector(
      'english',
      coalesce("name", '')    || ' ' ||
      "email"                 || ' ' ||
      coalesce("company", '') || ' ' ||
      coalesce("phone", '')   || ' ' ||
      array_to_string("tags", ' ')
    )
  ) STORED;

CREATE INDEX "Contact_searchVector_gin_idx"
  ON "Contact" USING GIN ("searchVector");
```

Search queries use:

```sql
WHERE "organisationId" = $orgId
  AND "archivedAt" IS NULL
  AND "searchVector" @@ plainto_tsquery('english', $query)
ORDER BY ts_rank("searchVector", plainto_tsquery('english', $query)) DESC
LIMIT $pageSize OFFSET $offset;
```

Tag-only search (e.g., tag filter from ContactList) uses a separate array containment check:

```sql
WHERE "organisationId" = $orgId
  AND "archivedAt" IS NULL
  AND "tags" @> ARRAY[$tag]::text[]
```

---

## Migration Strategy

1. Create `Contact` table with all scalar fields + `@@unique([organisationId, email])` index — Prisma migration
2. Create `ImportJob` table — Prisma migration
3. Create `ContactAuditLog` table — Prisma migration
4. Create `ContactSummaryCache` table — Prisma migration
5. Add `searchVector` generated column and GIN index — raw SQL migration (runs after step 1)
6. (No foreign key to Activity table — Activity module owns that relationship)
