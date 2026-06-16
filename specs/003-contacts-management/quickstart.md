# Quickstart Validation Guide: Contacts Management

**Feature**: `003-contacts-management` | **Date**: 2026-06-16

This guide describes how to validate that the Contacts Management feature works end-to-end once implementation is complete. Each scenario corresponds to a user story from the spec. This is a run guide — not a test file.

---

## Prerequisites

- OpsNext development server running at `http://localhost:3000`
- A seeded organisation and at least one active user (run `npm run db:seed`)
- Logged in as the test user (OAuth flow or dev bypass)
- A sample CSV file: `tests/fixtures/contacts-sample.csv` (provided in the repository)

---

## Scenario 1 — Create a Contact (US-1, P1)

**What to validate**: A contact can be created with only an email address in under 10 seconds.

1. Navigate to `/contacts/new`
2. Enter `alice@example.com` in the Email field; leave all other fields blank
3. Click **Save**

**Expected outcome**:
- Contact record appears in the `/contacts` list within 10 seconds
- Contact detail shows email; name, company, phone, designation are blank or show enrichment suggestions if enrichment adapter is active
- No duplicate warning (this is a fresh email)

**Verify duplicate detection**:

1. Return to `/contacts/new`
2. Enter `alice@example.com` again and click **Save**
3. A duplicate warning appears showing the existing Alice record
4. Click **Cancel** — no second record is created
5. Click **Save Anyway** (if testing force-create path) — a second record is created

---

## Scenario 2 — Search and View Contacts (US-2, P1)

**What to validate**: Search returns results within 2 seconds; contact detail shows interaction history.

1. Seed at least 10 contacts (run `npm run db:seed:contacts`)
2. Navigate to `/contacts`
3. Type `alice` in the search bar

**Expected outcome**:
- Search results appear within 2 seconds
- Alice's contact card is shown
- Click Alice's card → contact detail page loads with all fields and the interaction history timeline

**Verify empty state**:

1. Search for `zzznomatch99`
2. Empty state message is shown with a "Create Contact" link

---

## Scenario 3 — Edit Contact (US-3, P2)

**What to validate**: Field changes persist and appear in the audit log.

1. Open Alice's contact detail page
2. Click **Edit** (or inline edit if UI supports it)
3. Change the Phone field to `+1-800-555-0100`
4. Click **Save**

**Expected outcome**:
- Phone field shows `+1-800-555-0100` on the detail page
- Audit log entry visible in the activity timeline (or a separate audit panel) showing: actor, timestamp, field changed (phone), before value (null or previous), after value (`+1-800-555-0100`)

---

## Scenario 4 — Import Contacts from CSV (US-4, P2)

**What to validate**: CSV import creates contacts, flags duplicates, reports per-row errors.

1. Navigate to `/contacts` → click **Import**
2. Upload `tests/fixtures/contacts-sample.csv` (contains 12 rows: 10 valid, 1 duplicate email, 1 invalid email)
3. Observe the import progress dialog

**Expected outcome**:
- Import runs asynchronously (progress bar visible, job ID returned)
- On completion: 10 contacts created, 1 duplicate flagged, 1 error reported
- Error report lists the invalid email row number and error message
- Newly imported contacts visible in the `/contacts` list

**Verify synchronous path** (≤ 10 rows):

1. Upload `tests/fixtures/contacts-small.csv` (5 rows, all valid)
2. Import completes synchronously (no progress bar) and contacts appear immediately

---

## Scenario 5 — Merge Duplicate Contacts (US-5, P3)

**What to validate**: Merge preview shows field comparison; merge requires confirmation; history is preserved.

1. Ensure two contacts exist with different emails but clearly the same person (e.g., `bob@old.com` and `bob@new.com`, both with name "Bob Smith")
2. Open `bob@old.com`'s detail page
3. Click the **Merge** suggestion (if AI has flagged it) or use **Actions → Merge with…**
4. Select `bob@new.com` as the duplicate

**Expected outcome**:
- Merge preview shows a side-by-side field comparison
- Conflicting fields are highlighted with a choice of which value to keep
- Click **Confirm Merge**
- One contact remains (the survivor)
- Activity history from both records is visible on the surviving contact
- The merged-away record is archived (not deleted) — verify via API: `GET /api/contacts/bob-old-id` returns `archivedAt` set

---

## Scenario 6 — Export Contacts (US-6, P3)

**What to validate**: Filtered contacts can be exported to CSV.

1. Filter contacts by tag `vip` (assuming some contacts are tagged)
2. Click **Export**

**Expected outcome** (≤ 100 contacts — synchronous):
- A CSV file downloads immediately containing only VIP-tagged contacts
- Columns: email, name, phone, designation, company, notes, tags, owner

**Expected outcome** (> 100 contacts — asynchronous):
- A job starts and progress is visible
- On completion, a download link is provided

---

## Scenario 7 — Tag and Assign Owner (US-7, P4)

**What to validate**: Tags and owner assignment persist and are searchable/filterable.

1. Open a contact detail page
2. Add tag `partner` and click **Save**
3. Search for tag `partner` in the contacts list — contact appears
4. Assign the contact to a different team member and save

**Expected outcome**:
- Tag appears on the contact card in the list
- Tag is searchable: searching `partner` returns this contact
- Owner name appears on the contact detail and list card
- Audit log shows the owner change with before/after values

---

## Scenario 8 — Tenant Isolation (Principle VII)

**What to validate**: Contacts from Organisation A are not visible to Organisation B.

1. Log in as a user from Organisation A; create contact `isolate-test@org-a.com`
2. Log out; log in as a user from Organisation B
3. Search for `isolate-test@org-a.com`

**Expected outcome**:
- No results found — Org B cannot see Org A's contacts
- `GET /api/contacts?q=isolate-test@org-a.com` (authenticated as Org B user) returns `{ contacts: [], total: 0 }`

---

## Scenario 9 — AI Contact Summary (FR-011)

**What to validate**: An AI summary is generated and displayed on the contact detail page.

1. Open a contact that has at least 3 activity records
2. Observe the "Relationship Summary" panel on the detail page

**Expected outcome**:
- A 2–3 sentence summary is shown (e.g., "Alice Smith is a senior buyer at Acme Corp. She has engaged via email 5 times in the last 30 days. Her most recent interaction was a product demo request.")
- A "Generated at" timestamp is shown
- Clicking **Refresh** triggers a new generation

---

## API Smoke Tests

For developers validating via the API directly:

```
# Create contact
POST /api/contacts   { "email": "smoke@test.com" }
→ 201 { contact: { id, email, ... } }

# List contacts
GET /api/contacts?q=smoke
→ 200 { contacts: [...], total: 1, ... }

# Get contact
GET /api/contacts/:id
→ 200 { id, email, ... }

# Update contact
PUT /api/contacts/:id   { "name": "Smoke Test" }
→ 200 { contact: { name: "Smoke Test", ... } }

# Get AI summary
GET /api/contacts/:id/summary
→ 200 { summary: "...", generatedAt: "...", cached: false }

# Delete (soft)
DELETE /api/contacts/:id
→ 200 { contactId: "...", archivedAt: "..." }

# Verify archived
GET /api/contacts/:id
→ 200 { archivedAt: "<non-null>" }
```

See [contracts/contact.ts](contracts/contact.ts), [contracts/import-export.ts](contracts/import-export.ts), [contracts/merge.ts](contracts/merge.ts), and [contracts/ai.ts](contracts/ai.ts) for full type definitions.
