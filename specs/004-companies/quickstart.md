# Quickstart & Validation Guide: Companies Module

**Phase**: 1 — Design
**Date**: 2026-06-16
**Feature**: [spec.md](spec.md) | [plan.md](plan.md) | [data-model.md](data-model.md)

This guide describes how to validate that the Companies module works end-to-end. It is a run guide, not an implementation guide — it describes what to do and what to expect, not how to build it.

---

## Prerequisites

- OpsNext development server running (`npm run dev`)
- PostgreSQL 16 running with migrations applied (`npx prisma migrate dev`)
- `APOLLO_API_KEY` env var set to a valid Apollo.io API key
- `ANTHROPIC_API_KEY` env var set
- `NEXTAUTH_SECRET` and OAuth credentials configured (from 001-user-auth)
- pg-boss worker process running (`npm run workers`)
- At least one `Organisation` and one authenticated `User` exist (from 002-org-user-management)
- At least two `Contact` records exist in the same organisation (from 003-contacts-management)

---

## Scenario 1 — Create and Auto-Enrich a Company (US1 — P1)

**Validates**: FR-001, FR-002, FR-003, SC-001

**Steps**:
1. Sign in as an authenticated user.
2. Navigate to **Companies** in the dashboard sidebar.
3. Click **New Company**.
4. Enter only the name: `Stripe`.
5. Enter the website: `stripe.com`.
6. Click **Create**.

**Expected**:
- A new company record appears immediately on the list with an **Enriching…** badge.
- Within ~10 seconds, the badge changes to **Enriched** and the company profile shows:
  - Industry sector: `Financials` (or `Information Technology`)
  - Employee range: populated (e.g., `1001-5000`)
  - Revenue range: populated (e.g., `> $1B`)
  - Address: San Francisco, CA, US
  - LinkedIn URL: populated
  - Each field shows a `Source: apollo.io · Confidence: 92%` indicator

**Failure indicators**: Badge stays on **Enriching…** for more than 30 seconds → check pg-boss worker logs and `APOLLO_API_KEY` env var.

---

## Scenario 2 — Create Company Without Website (Graceful Degradation)

**Validates**: FR-001, FR-002 (graceful degradation), SC-001

**Steps**:
1. Click **New Company**.
2. Enter name: `Acme Corp` (no website).
3. Click **Create**.

**Expected**:
- Company created immediately.
- Enrichment runs but returns no data (domain unknown).
- Profile shows empty enriched fields with a notice: `Could not enrich — no website provided. Add a website to retry.`
- A **Re-enrich** button is available.

---

## Scenario 3 — Search Companies (US2)

**Validates**: FR-005, SC-002

**Steps**:
1. Ensure at least 3 company records exist.
2. In the Companies list, type `str` in the search box.
3. Observe results.

**Expected**:
- Results appear within 2 seconds.
- "Stripe" appears in results (partial-match via trigram index).
- Results are ranked by relevance (name match ranks highest).

---

## Scenario 4 — Edit a Company and Trigger Conflict Resolution (US2)

**Validates**: FR-004, US2 acceptance scenario 4

**Steps**:
1. Open the **Stripe** company profile.
2. Edit the **Industry Sector** field: change to `Consumer Discretionary`.
3. Save.
4. Click **Re-enrich**.
5. Wait for enrichment to complete.

**Expected**:
- A **Conflict** banner appears: `AI suggests "Financials" for Industry Sector. You entered "Consumer Discretionary".`
- Three options are shown: **Keep mine** / **Use AI value** / **Edit manually**.
- Selecting **Keep mine** dismisses the banner; the field remains `Consumer Discretionary`.
- Selecting **Use AI value** updates the field to `Financials` and dismisses the banner.

---

## Scenario 5 — Assign Ownership (US2)

**Validates**: FR-006

**Steps**:
1. Open any company record.
2. Click the **Owner** field.
3. Select a different user from the dropdown.
4. Save.

**Expected**:
- Owner field updates.
- Audit log entry created (visible in admin audit trail, or verifiable in DB: `SELECT * FROM "AuditLog" WHERE "recordType" = 'Company' ORDER BY timestamp DESC LIMIT 5`).

---

## Scenario 6 — Link and Unlink Contacts (US3)

**Validates**: FR-007, FR-008

**Steps**:
1. Open the **Stripe** company profile.
2. In the **Contacts** tab, click **Link Contact**.
3. Search for and select Contact A.
4. Repeat for Contact B.

**Expected**:
- Both contacts appear in the Contacts tab.
- Contact A's profile also shows Stripe in its **Companies** list (cross-reference).

**Unlink**:
1. Click **Remove** next to Contact A.
2. Confirm.

**Expected**:
- Contact A disappears from the Stripe contacts list.
- Contact A still exists in the Contacts module (not deleted).

---

## Scenario 7 — View Associated Opportunities (US4)

**Validates**: FR-009, SC-004

**Prerequisites**: At least one Opportunity linked to the Stripe company exists (created via the Opportunities module).

**Steps**:
1. Open the Stripe company profile.
2. Click the **Opportunities** tab.

**Expected**:
- Opportunity(ies) listed with stage, value, and close date.
- No create/edit controls visible (read-only aggregation).

---

## Scenario 8 — AI Account Summary (US5)

**Validates**: FR-010, SC-005

**Prerequisites**: Stripe has enriched data, at least 1 linked contact, and at least 1 associated opportunity.

**Steps**:
1. Open the Stripe company profile.
2. Click **Generate Summary**.

**Expected**:
- A loading indicator appears.
- Text streams in progressively (streaming response).
- Within 10 seconds, a 3–5 sentence narrative is displayed covering: company overview, contact relationship count, pipeline status.
- A `Data sources: company profile, 2 contacts, 1 opportunity` footnote is shown.

---

## Scenario 9 — Industry Classification Confirmation (Low Confidence)

**Validates**: FR-011

**Steps**:
1. Create a new company: name `Acme AI Solutions`, website `acmeaisolutions.example.com`.
2. Wait for enrichment.

**Expected** (if Apollo.io returns an ambiguous industry string):
- A **Confirm Industry** prompt appears showing top-3 candidates:
  - `Information Technology / Software & Services — 72%`
  - `Communication Services / Interactive Media — 18%`
  - `Industrials / Professional Services — 10%`
- User selects the best match.
- Field is saved with the user's selection and confidence indicator updates.

---

## Scenario 10 — Duplicate Company Detection (Edge Case)

**Validates**: FR-014

**Steps**:
1. Attempt to create a second company also named `Stripe`.

**Expected**:
- Before creation completes, a warning appears: `A company named "Stripe" already exists in your organisation.`
- Two options: **View existing** / **Create anyway (keep both)**.
- If user clicks **Create anyway**, a second record is created (for legitimate duplicate situations like regional entities).

---

## Scenario 11 — Archive a Company (Soft-Delete)

**Validates**: FR-015, Principle VIII

**Steps**:
1. Open a company record.
2. Click **Archive Company**.
3. A confirmation dialog appears: `This will archive Stripe. Linked contacts and opportunities will be preserved. Type CONFIRM to proceed.`
4. Type `CONFIRM` and click **Archive**.

**Expected**:
- Company disappears from the default Companies list (which filters `archivedAt IS NULL`).
- Company still visible when the **Show archived** toggle is enabled.
- Linked contacts still exist and their profiles are unchanged.
- Associated opportunities still exist.

---

## Scenario 12 — Tenant Isolation (Security Verification)

**Validates**: FR-013, SC-006, Principle VII

**Steps** (requires two test tenant accounts):
1. Sign in as User A (Organisation A). Create company `Acme` under Org A.
2. Sign in as User B (Organisation B).
3. Attempt to access `GET /api/companies?q=Acme` as User B.

**Expected**:
- User B sees zero results — `Acme` from Org A is not returned.

**Direct API test**:
```
GET /api/companies/{acme-company-id-from-org-a}
Authorization: Bearer <User B token>
```
Expected response: `404 Not Found` (not 403 — tenant isolation should not reveal the existence of records in other tenants).

---

## Audit Log Verification

After running scenarios 1, 4, 5, and 11, verify the audit trail:

```sql
SELECT
  action,
  "recordType",
  "recordId",
  before,
  after,
  timestamp
FROM "AuditLog"
WHERE "recordType" = 'Company'
ORDER BY timestamp DESC
LIMIT 20;
```

**Expected**: One row per create/update/archive action; `before` is null for CREATE; `after` is null is never expected (after must always capture the new state).
