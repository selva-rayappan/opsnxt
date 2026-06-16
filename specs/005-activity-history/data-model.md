# Data Model: Activities Module

**Date**: 2026-06-16
**Feature**: `specs/005-activity-history/spec.md`
**Research**: [research.md](research.md)

---

## Entities

### Activity

The central record. One row per customer interaction.

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `id` | `String` (cuid) | ✅ | Primary key |
| `organisationId` | `String` | ✅ | Tenant isolation — every query MUST filter on this |
| `type` | `ActivityType` (enum) | ✅ | CALL, EMAIL, MEETING, WHATSAPP_MESSAGE, NOTE, TASK_COMPLETION |
| `subject` | `String` | ✅ | Max 500 chars; used in search vector |
| `notes` | `String?` | — | Free-form body/transcript; used in search vector |
| `dateTime` | `DateTime` | ✅ | When the interaction occurred (user-provided, not createdAt) |
| `direction` | `ActivityDirection` (enum) | ✅ | INBOUND, OUTBOUND, NA |
| `source` | `ActivitySource` (enum) | ✅ | MANUAL, EMAIL_SYNC, WHATSAPP_SYNC, AI_INFERENCE |
| `externalId` | `String?` | — | External identifier for deduplication (e.g., email message-ID) |
| `linkedContactId` | `String?` | — | FK → Contact.id; required unless `isUnlinked = true` |
| `linkedCompanyId` | `String?` | — | FK → Company.id |
| `isArchived` | `Boolean` | ✅ | Set to true when linked contact is archived; never hard-deleted |
| `isUnlinked` | `Boolean` | ✅ | True when auto-created but no contact match found (review queue) |
| `searchVector` | `tsvector` (generated) | — | Generated column: `to_tsvector('english', subject \|\| ' ' \|\| notes)` |
| `createdAt` | `DateTime` | ✅ | Auto-set on insert |
| `updatedAt` | `DateTime` | ✅ | Auto-updated on change |

**Validation rules**:
- `subject` is required and non-empty
- `dateTime` must not be in the future by more than 1 hour (allow small clock skew from integrations)
- At least one of `linkedContactId` or `linkedCompanyId` MUST be set, OR `isUnlinked` MUST be true
- `externalId` is unique per `(organisationId, externalId)` pair

**Indexes**:
- `UNIQUE (organisationId, externalId) WHERE externalId IS NOT NULL` — deduplication
- `INDEX (organisationId, dateTime DESC, id ASC)` — timeline queries
- `INDEX (organisationId, linkedContactId, dateTime DESC)` — contact timeline
- `INDEX (organisationId, linkedCompanyId, dateTime DESC)` — company timeline
- `INDEX (organisationId, isUnlinked) WHERE isUnlinked = true` — review queue
- `GIN INDEX ON searchVector` — full-text search

---

### ActivityAttachment

A file attached to an Activity.

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `id` | `String` (cuid) | ✅ | Primary key |
| `activityId` | `String` | ✅ | FK → Activity.id (CASCADE DELETE) |
| `organisationId` | `String` | ✅ | Redundant denormalisation for query scoping without joins |
| `fileName` | `String` | ✅ | Original filename as uploaded |
| `fileSize` | `Int` | ✅ | Size in bytes |
| `storageKey` | `String` | ✅ | Opaque key used by FileStorageService to locate the file |
| `uploadedAt` | `DateTime` | ✅ | Auto-set on insert |

**Validation rules**:
- `fileSize` must be > 0 and ≤ 50 MB (configurable)
- `storageKey` is immutable after creation

**Indexes**:
- `INDEX (activityId)` — fetch attachments for an activity
- `INDEX (organisationId)` — tenant-scoped queries

---

### ActivityActionItem

An action item extracted by AI from activity notes/transcript.

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `id` | `String` (cuid) | ✅ | Primary key |
| `activityId` | `String` | ✅ | FK → Activity.id (CASCADE DELETE) |
| `organisationId` | `String` | ✅ | Tenant scoping |
| `description` | `String` | ✅ | The extracted action item text |
| `extractedAt` | `DateTime` | ✅ | When AI extracted this item |
| `isResolved` | `Boolean` | ✅ | Default false |
| `resolvedAt` | `DateTime?` | — | Set when user marks resolved |

**Indexes**:
- `INDEX (activityId)` — fetch action items for an activity
- `INDEX (organisationId, isResolved) WHERE isResolved = false` — open action items

---

### ActivityAiSummary

A cached AI-generated summary for a contact or company's recent activities.

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `id` | `String` (cuid) | ✅ | Primary key |
| `organisationId` | `String` | ✅ | Tenant scoping |
| `contactId` | `String?` | — | FK → Contact.id; set for contact-level summaries |
| `companyId` | `String?` | — | FK → Company.id; set for company-level summaries |
| `summary` | `String` | ✅ | AI-generated narrative text (3–5 sentences) |
| `periodStart` | `DateTime` | ✅ | Start of the summarised period |
| `periodEnd` | `DateTime` | ✅ | End of the summarised period (usually now) |
| `generatedAt` | `DateTime` | ✅ | When this summary was generated |

**Notes**: At most one of `contactId` or `companyId` is set. Summaries are cached and considered stale after 1 hour; a new job will be enqueued on the next request.

**Indexes**:
- `INDEX (organisationId, contactId, generatedAt DESC)` — latest summary for a contact
- `INDEX (organisationId, companyId, generatedAt DESC)` — latest summary for a company

---

## Enums

### ActivityType

```
CALL              — Phone call
EMAIL             — Email message
MEETING           — In-person or video meeting
WHATSAPP_MESSAGE  — WhatsApp message (manual v1)
NOTE              — Free-form note
TASK_COMPLETION   — Record that a task was completed
```

### ActivityDirection

```
INBOUND   — Interaction initiated by the contact
OUTBOUND  — Interaction initiated by the user/org
NA        — Direction not applicable (e.g., Note, Task Completion)
```

### ActivitySource

```
MANUAL          — Logged manually by a user
EMAIL_SYNC      — Created automatically from email integration
WHATSAPP_SYNC   — Created automatically from WhatsApp integration (future)
AI_INFERENCE    — Created or enriched by AI
```

---

## Relationships

```
Organisation ─── (1:many) ──→ Activity
Contact      ─── (1:many) ──→ Activity  (via linkedContactId, nullable)
Company      ─── (1:many) ──→ Activity  (via linkedCompanyId, nullable)
Activity     ─── (1:many) ──→ ActivityAttachment  (CASCADE DELETE)
Activity     ─── (1:many) ──→ ActivityActionItem  (CASCADE DELETE)
Contact      ─── (1:many) ──→ ActivityAiSummary   (via contactId)
Company      ─── (1:many) ──→ ActivityAiSummary   (via companyId)
```

---

## State Transitions

### Activity lifecycle

```
Created (isArchived=false, isUnlinked=false)
  │
  ├─→ [contact archived]  →  isArchived=true   (never transitions back)
  │
  └─→ [contact deleted]   →  isArchived=true   (preserved, never hard-deleted)

Unlinked Activity lifecycle:
Created (isUnlinked=true, linkedContactId=null)
  │
  └─→ [user links]  →  isUnlinked=false, linkedContactId/companyId set
```

### AI Summary job lifecycle

```
Enqueued (pending) → Processing → Completed → stored in ActivityAiSummary
                               └→ Failed → surfaced as error; user can retry
```

---

## Prisma Schema Excerpt

```prisma
enum ActivityType {
  CALL
  EMAIL
  MEETING
  WHATSAPP_MESSAGE
  NOTE
  TASK_COMPLETION
}

enum ActivityDirection {
  INBOUND
  OUTBOUND
  NA
}

enum ActivitySource {
  MANUAL
  EMAIL_SYNC
  WHATSAPP_SYNC
  AI_INFERENCE
}

model Activity {
  id              String            @id @default(cuid())
  organisationId  String
  type            ActivityType
  subject         String
  notes           String?
  dateTime        DateTime
  direction       ActivityDirection @default(NA)
  source          ActivitySource
  externalId      String?
  linkedContactId String?
  linkedCompanyId String?
  isArchived      Boolean           @default(false)
  isUnlinked      Boolean           @default(false)
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  organisation    Organisation      @relation(fields: [organisationId], references: [id])
  linkedContact   Contact?          @relation(fields: [linkedContactId], references: [id])
  linkedCompany   Company?          @relation(fields: [linkedCompanyId], references: [id])
  attachments     ActivityAttachment[]
  actionItems     ActivityActionItem[]

  @@unique([organisationId, externalId])
  @@index([organisationId, dateTime(sort: Desc), id])
  @@index([organisationId, linkedContactId, dateTime(sort: Desc)])
  @@index([organisationId, linkedCompanyId, dateTime(sort: Desc)])
  @@index([organisationId, isUnlinked])
}

model ActivityAttachment {
  id             String   @id @default(cuid())
  activityId     String
  organisationId String
  fileName       String
  fileSize       Int
  storageKey     String
  uploadedAt     DateTime @default(now())

  activity       Activity @relation(fields: [activityId], references: [id], onDelete: Cascade)

  @@index([activityId])
  @@index([organisationId])
}

model ActivityActionItem {
  id             String    @id @default(cuid())
  activityId     String
  organisationId String
  description    String
  extractedAt    DateTime  @default(now())
  isResolved     Boolean   @default(false)
  resolvedAt     DateTime?

  activity       Activity  @relation(fields: [activityId], references: [id], onDelete: Cascade)

  @@index([activityId])
  @@index([organisationId, isResolved])
}

model ActivityAiSummary {
  id             String   @id @default(cuid())
  organisationId String
  contactId      String?
  companyId      String?
  summary        String
  periodStart    DateTime
  periodEnd      DateTime
  generatedAt    DateTime @default(now())

  @@index([organisationId, contactId, generatedAt(sort: Desc)])
  @@index([organisationId, companyId, generatedAt(sort: Desc)])
}
```

> The `searchVector` tsvector column is added via a raw SQL migration (not representable in Prisma schema). See [research.md](research.md) Decision 4.
