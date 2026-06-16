# Quickstart Validation Guide: Activities Module

**Date**: 2026-06-16
**Contracts**: [contracts/activities.ts](contracts/activities.ts)
**Data Model**: [data-model.md](data-model.md)

This guide documents end-to-end validation scenarios that prove the Activities module works correctly. It is a run guide — not a test suite. Full implementation (migrations, services, route handlers, tests) is defined in `tasks.md`.

---

## Prerequisites

```bash
# 1. Database running with migrations applied (including Activity tables + tsvector migration)
npm run db:migrate

# 2. Seed with test organisation, contact, and company
npm run db:seed

# 3. Dev server running
npm run dev

# 4. Environment variables set:
#    DATABASE_URL=postgresql://...
#    NEXTAUTH_SECRET=...
#    ANTHROPIC_API_KEY=...       (for AI summary scenarios)
```

Seeded data to expect:
- Organisation: `org-test-001`
- Contact: `Alice Johnson` (contactId: `contact-alice`)
- Company: `Acme Corp` (companyId: `company-acme`)
- User with valid session (email: `test@example.com`)

---

## Scenario 1 — Manual Activity Logging (US2, FR-002)

**Validates**: FR-001, FR-002, FR-011, SC-001

### Step 1: Create a Call activity

```http
POST /api/activities
Authorization: Bearer <session-token>
Content-Type: application/json

{
  "type": "CALL",
  "subject": "Discovery call — pricing discussion",
  "notes": "Alice mentioned they need 10 seats. Will send proposal by Friday.",
  "dateTime": "2026-06-16T09:00:00Z",
  "direction": "OUTBOUND",
  "linkedContactId": "contact-alice"
}
```

**Expected**: HTTP 201, response body matches `Activity` interface; `source: "MANUAL"`, `isArchived: false`, `isUnlinked: false`

### Step 2: Verify it appears on the contact timeline

```http
GET /api/contacts/contact-alice/activities
```

**Expected**: HTTP 200, `activities[0].subject = "Discovery call — pricing discussion"`, `activities[0].type = "CALL"`

### Step 3: Create activities of each remaining type

Repeat Step 1 with `type` = EMAIL, MEETING, WHATSAPP_MESSAGE, NOTE, TASK_COMPLETION.

**Expected**: All 6 activities appear on timeline sorted newest-first.

---

## Scenario 2 — Timeline View and Pagination (US1, FR-003, FR-017)

**Validates**: FR-003, FR-017, SC-001

### Step 1: Seed 30 activities for contact-alice

Use seed script or loop over Step 1 from Scenario 1.

### Step 2: Fetch first page

```http
GET /api/contacts/contact-alice/activities?limit=25
```

**Expected**: `activities.length = 25`, `nextCursor` is present (non-null string)

### Step 3: Fetch second page using cursor

```http
GET /api/contacts/contact-alice/activities?limit=25&cursor=<nextCursor from step 2>
```

**Expected**: `activities.length = 5`, `nextCursor = null` (no more pages)

### Step 4: Verify response time

Load time for 25 activities MUST be under 2 seconds (measure with browser DevTools or `curl -w "%{time_total}"`).

---

## Scenario 3 — Automatic Email Capture and Deduplication (US3, FR-004, FR-005)

**Validates**: FR-004, FR-005, SC-007

### Step 1: Simulate email sync event

Trigger a pg-boss job directly (or via test utility):

```typescript
await pgBoss.send('activity.from-email', {
  organisationId: 'org-test-001',
  messageId: '<test-msg-001@mail.example.com>',
  subject: 'Re: Pricing proposal',
  body: 'Looks good. Can we schedule a demo?',
  from: 'alice@acmecorp.com',
  to: ['sales@ourcompany.com'],
  dateTime: '2026-06-16T10:30:00Z',
  direction: 'INBOUND'
})
```

Wait for worker to process (poll until activity appears, or check pg-boss job status).

**Expected**: `GET /api/contacts/contact-alice/activities` returns an Email activity with `source: "EMAIL_SYNC"` and `externalId: "<test-msg-001@mail.example.com>"`

### Step 2: Send the same job again (deduplication test)

Re-send the identical job payload.

**Expected**: No new activity created. Activity count unchanged. No error — silent no-op.

### Step 3: Simulate email from unknown address

```typescript
await pgBoss.send('activity.from-email', {
  organisationId: 'org-test-001',
  messageId: '<unknown-001@mail.example.com>',
  from: 'unknown@stranger.com',
  subject: 'Cold outreach',
  dateTime: '2026-06-16T11:00:00Z',
  direction: 'INBOUND'
})
```

**Expected**: Activity created with `isUnlinked: true`. `GET /api/activities/unlinked` returns this activity.

---

## Scenario 4 — Search and Filter (US4, FR-006, FR-007)

**Validates**: FR-006, FR-007, SC-003

### Step 1: Filter by type

```http
GET /api/contacts/contact-alice/activities?types=CALL
```

**Expected**: Only activities with `type = "CALL"` returned.

### Step 2: Filter by date range

```http
GET /api/contacts/contact-alice/activities?dateFrom=2026-06-16T00:00:00Z&dateTo=2026-06-16T23:59:59Z
```

**Expected**: Only activities with `dateTime` within June 16, 2026 returned.

### Step 3: Keyword search

```http
GET /api/activities?contactId=contact-alice&search=pricing
```

**Expected**: Only activities whose `subject` or `notes` contain "pricing" (case-insensitive).

### Step 4: No results

```http
GET /api/activities?contactId=contact-alice&search=zzznonexistent
```

**Expected**: `{ activities: [], nextCursor: null }`

---

## Scenario 5 — File Attachments (FR-008)

**Validates**: FR-008

### Step 1: Attach a file to an activity

```http
POST /api/activities/<activityId>/attachments
Authorization: Bearer <session-token>
Content-Type: multipart/form-data

file=@/path/to/call-recording.mp3
```

**Expected**: HTTP 201, `ActivityAttachment` response with `fileName`, `fileSize`, `storageKey`, and `downloadUrl`

### Step 2: Verify attachment on activity

```http
GET /api/activities/<activityId>?include=attachments
```

**Expected**: `activity.attachments` contains the uploaded file entry.

### Step 3: Delete attachment

```http
DELETE /api/activities/<activityId>/attachments/<attachmentId>
```

**Expected**: HTTP 200 `{ success: true }`. File removed from storage and no longer returned in GET.

---

## Scenario 6 — AI Summary (US5, FR-009, SC-004)

**Validates**: FR-009, SC-004 (async with progress)

### Step 1: Request summary

```http
POST /api/activities/summarize
Authorization: Bearer <session-token>
Content-Type: application/json

{
  "contactId": "contact-alice",
  "periodDays": 30
}
```

**Expected**: HTTP 202 `{ jobId: "<uuid>", status: "pending" }`

### Step 2: Poll for completion

```http
GET /api/activities/jobs/<jobId>
```

Poll every 2 seconds until `status = "completed"` or `status = "failed"`.

**Expected**: Completion within 5 seconds (SC-004). Response body includes `result.summary` — a 3–5 sentence narrative of Alice's recent interactions.

### Step 3: Verify no AI summary when no recent activities

```http
POST /api/activities/summarize
{ "contactId": "contact-new-with-no-activities", "periodDays": 30 }
```

Poll until complete.

**Expected**: Summary text indicates no recent interaction history and shows the date of the last activity (or states none exist).

---

## Scenario 7 — Action Item Extraction (FR-010, SC-005)

**Validates**: FR-010, SC-005

### Step 1: Create activity with commitment language

```http
POST /api/activities
{
  "type": "MEETING",
  "subject": "Q3 planning session",
  "notes": "We will send the proposal by Friday. Alice will follow up with budget approval. Schedule demo for next week.",
  "dateTime": "2026-06-16T14:00:00Z",
  "linkedContactId": "contact-alice"
}
```

### Step 2: Wait for action item extraction job to complete

Poll `GET /api/activities/<activityId>?include=actionItems` until `actionItems.length > 0` (or check pg-boss job status).

**Expected**: At least one action item appears (e.g., "Send the proposal by Friday"). Action items link back to the originating activity via `activityId`.

---

## Scenario 8 — Archival Preservation (FR-012, SC-006)

**Validates**: FR-012, SC-006

### Step 1: Archive the linked contact

```http
DELETE /api/contacts/contact-alice      # or PATCH to archived state
```

### Step 2: Verify activities are preserved

```http
GET /api/contacts/contact-alice/activities
```

**Expected**: All activities still returned; each has `isArchived: true`. Activity count unchanged — zero activities lost.

---

## Scenario 9 — Tenant Isolation (FR-015, Principle VII)

**Validates**: FR-015, Principle VII

### Step 1: Authenticate as org-test-002 user

### Step 2: Attempt to read org-test-001 activities

```http
GET /api/activities/<activityId-from-org-001>
Authorization: Bearer <org-002-session-token>
```

**Expected**: HTTP 404 (not HTTP 403, to avoid leaking existence). No cross-tenant data returned.

---

## Pass Criteria Summary

| Scenario | Key Metric | Pass Condition |
|----------|-----------|----------------|
| 1 — Manual Logging | All 6 types loggable | 201 returned for each; all appear on timeline |
| 2 — Timeline Pagination | Load time, cursor stability | ≤2s p95; cursor returns correct next page |
| 3 — Email Auto-Capture | Deduplication rate | Duplicate job produces 0 new records |
| 4 — Search & Filter | Search accuracy | Only matching activities returned |
| 5 — Attachments | Upload/download/delete | File accessible via downloadUrl; removed after delete |
| 6 — AI Summary | Async completion time | Summary available within 5s (SC-004) |
| 7 — Action Items | Extraction accuracy | ≥1 action item per activity with commitment language |
| 8 — Archival | Zero data loss | All activities preserved with isArchived=true |
| 9 — Tenant Isolation | Cross-tenant access | 404 for all cross-org requests |
