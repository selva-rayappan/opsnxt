# Data Model: Companies Module

**Phase**: 1 — Design
**Date**: 2026-06-16
**Feature**: [spec.md](spec.md) | [plan.md](plan.md) | [research.md](research.md)

All models below are additions to `prisma/schema.prisma`. References to `Organisation`, `User`, `Contact`, and `AuditLog` models assume they are defined in earlier features (001-user-auth, 002-org-user-management, 003-contacts-management).

---

## Enumerations

```prisma
enum EnrichmentStatus {
  PENDING
  RUNNING
  COMPLETE
  FAILED
}
```

---

## Company

The central entity representing an organisation account.

```prisma
model Company {
  id                   String    @id @default(cuid())
  organisationId       String
  name                 String
  website              String?
  industrySector       String?                      // GICS sector (e.g., "Information Technology")
  industryGroup        String?                      // GICS industry group (e.g., "Software & Services")
  employeeRange        String?                      // e.g., "51-200", "1001-5000"
  revenueRange         String?                      // e.g., "$10M-$50M"
  street               String?
  city                 String?
  state                String?
  postalCode           String?
  country              String?
  linkedinUrl          String?
  twitterHandle        String?
  facebookUrl          String?
  ownerId              String?
  enrichmentSource     String?                      // "apollo.io", "manual", null
  enrichmentConfidence Float?                       // 0.0 – 1.0 for AI-classified fields
  lastEnrichedAt       DateTime?
  archivedAt           DateTime?                    // null = active; set = soft-deleted
  createdAt            DateTime  @default(now())
  updatedAt            DateTime  @updatedAt

  organisation         Organisation          @relation(fields: [organisationId], references: [id])
  owner                User?                 @relation("CompanyOwner", fields: [ownerId], references: [id])
  contactLinks         ContactCompany[]
  enrichmentJobs       EnrichmentJob[]
  fieldOverrides       CompanyFieldOverride[]

  @@index([organisationId])
  @@index([organisationId, name])
  @@index([organisationId, archivedAt])
  @@index([organisationId, ownerId])
}
```

**Notes**:
- `archivedAt` is null for active records; soft-delete sets it to the deletion timestamp. Hard-delete is blocked (Principle VIII).
- `employeeRange` and `revenueRange` are stored as strings to match Apollo.io's banded format; no numeric conversion in v1.
- `enrichmentConfidence` captures the Claude API's classification confidence for the GICS industry fields.
- The `search_vector` tsvector column and GIN indexes are added via raw SQL in the Prisma migration (PostgreSQL generated columns are not yet supported in Prisma schema DSL):

```sql
-- In migration file:
CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE "Company"
  ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector(
      'english',
      coalesce(name, '') || ' ' ||
      coalesce(website, '') || ' ' ||
      coalesce("industrySector", '') || ' ' ||
      coalesce("industryGroup", '')
    )
  ) STORED;

CREATE INDEX company_search_gin    ON "Company" USING GIN(search_vector);
CREATE INDEX company_name_trgm     ON "Company" USING GIN(name gin_trgm_ops);
```

---

## ContactCompany (Junction Table)

Many-to-many link between Contact and Company. A contact may belong to multiple companies.

```prisma
model ContactCompany {
  contactId   String
  companyId   String
  createdAt   DateTime @default(now())
  createdById String

  contact     Contact  @relation(fields: [contactId], references: [id])
  company     Company  @relation(fields: [companyId], references: [id])
  createdBy   User     @relation("ContactCompanyCreator", fields: [createdById], references: [id])

  @@id([contactId, companyId])
  @@index([companyId])
  @@index([contactId])
}
```

**Notes**:
- Composite primary key on `(contactId, companyId)` prevents duplicate links.
- Deleting a `ContactCompany` row is the "unlink" operation; neither the Contact nor the Company record is deleted.

---

## EnrichmentJob

Tracks the lifecycle of each enrichment attempt for a company.

```prisma
model EnrichmentJob {
  id              String           @id @default(cuid())
  companyId       String
  organisationId  String
  status          EnrichmentStatus @default(PENDING)
  dataSource      String?          // "apollo.io"
  fieldsPopulated String[]         // field names successfully populated
  requestedAt     DateTime         @default(now())
  completedAt     DateTime?
  errorMessage    String?          // last error for FAILED status

  company         Company          @relation(fields: [companyId], references: [id])

  @@index([companyId])
  @@index([organisationId])
  @@index([status])
}
```

**Notes**:
- `organisationId` is denormalised on EnrichmentJob so background workers can validate tenant scope independently (Principle VII).
- pg-boss uses its own `pgboss.*` tables; this model stores the enrichment result record, not the raw job queue entry.
- Multiple EnrichmentJob rows may exist per company (initial + re-enrichment requests). The latest `COMPLETE` row is the authoritative result.

---

## CompanyFieldOverride

Tracks user-entered values and detects conflicts with AI-enriched values.

```prisma
model CompanyFieldOverride {
  id          String    @id @default(cuid())
  companyId   String
  fieldName   String    // e.g., "industrySector", "employeeRange"
  userValue   String
  aiValue     String?   // populated by enrichment worker when a conflict is found
  resolvedAt  DateTime?
  resolvedBy  String?   // userId who resolved the conflict

  company     Company   @relation(fields: [companyId], references: [id])

  @@unique([companyId, fieldName])
  @@index([companyId])
}
```

**Notes**:
- One row per field per company; the `@@unique` constraint prevents duplicate override entries for the same field.
- When `aiValue` is set and `resolvedAt` is null, the UI presents a conflict resolution prompt.
- After resolution, `resolvedAt` and `resolvedBy` are set; the row may be retained for audit purposes.

---

## AuditLog (shared — reference only)

Defined in 002-org-user-management. Companies module writes to this table on every create, update, and archive action.

```prisma
// Defined in 002-org-user-management — shown here for reference only
model AuditLog {
  id         String   @id @default(cuid())
  actorId    String
  orgId      String
  action     String   // "CREATE" | "UPDATE" | "DELETE"
  recordType String   // "Company"
  recordId   String
  before     Json?
  after      Json?
  timestamp  DateTime @default(now())

  @@index([orgId, recordType, recordId])
  @@index([orgId, timestamp])
}
```

---

## Entity Relationship Summary

```
Organisation ──< Company >── Owner (User)
Company ──< ContactCompany >── Contact  (many-to-many)
Company ──< EnrichmentJob              (one-to-many, latest COMPLETE = current)
Company ──< CompanyFieldOverride       (one per editable field, cleared on resolution)
Company ──writes──> AuditLog           (shared table, recordType = "Company")
Opportunity.companyId ──> Company      (FK owned by Opportunities module, read here)
```

---

## Validation Rules

| Field | Rule |
|-------|------|
| `name` | Required; non-empty string; max 255 chars; duplicate-name check within tenant before create |
| `website` | Optional; valid URL format (validated by Zod `z.string().url()`) |
| `industrySector` | Optional; if provided, must be one of the 11 GICS sectors |
| `employeeRange` | Optional; if provided, must match enum values returned by Apollo.io |
| `country` | Optional; ISO 3166-1 alpha-2 code if provided |
| `linkedinUrl` | Optional; must match `https://linkedin.com/company/…` pattern |
| `ownerId` | Optional; must reference a User within the same `organisationId` |
