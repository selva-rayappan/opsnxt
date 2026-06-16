# Quickstart Validation Guide: Organizations and Users

**Feature**: `002-org-user-management`
**Phase**: Phase 1
**Date**: 2026-06-16

This guide describes runnable validation scenarios that prove the feature works end-to-end. It is not an implementation guide — no migration scripts or full service implementations are included here. Refer to [data-model.md](data-model.md) and [contracts/api-endpoints.md](contracts/api-endpoints.md) for detail.

---

## Prerequisites

1. A running OpsNext development server (`npm run dev`)
2. PostgreSQL 16 running with the migrations applied for this feature
3. At least two test user accounts (e.g., `owner@test.com`, `alice@test.com`)
4. An email delivery sink (e.g., Mailhog, MailPit, or console output) configured for development

---

## Scenario 1: Organization Creation (User Story 1 — P1)

**Goal**: Verify an authenticated user can create an organization and becomes its Owner.

**Steps**:

1. Sign in as `owner@test.com`
2. `POST /api/organizations` with body `{ "name": "Test Corp" }`
3. Assert response `201` with organization record including `slug: "test-corp"`
4. `GET /api/org/[orgId]/members`
5. Assert response contains one member: `owner@test.com` with `role: "OWNER"`, `status: "ACTIVE"`
6. `POST /api/organizations` with body `{ "name": "Test Corp" }` (duplicate)
7. Assert response `409` with `error.code: "ORG_NAME_TAKEN"`

**Expected audit log** (check via DB or future audit endpoint):
- `ORG_CREATED` entry with `actorMemberId` = Owner's memberId

**Validates**: FR-001, FR-002 (single org), SC-001 (< 3 min), User Story 1

---

## Scenario 2: Invite and Onboard a User (User Story 2 — P1)

**Goal**: Verify the full invitation → acceptance flow creates an active membership.

**Steps**:

1. (continuing from Scenario 1) Sign in as `owner@test.com`
2. `POST /api/org/[orgId]/members` with body `{ "email": "alice@test.com", "role": "ADMIN" }`
3. Assert response `201` with `Invitation` record (`status: "PENDING"`)
4. Capture the raw invitation token from the email sink (or from the pg-boss job payload in dev logs)
5. Sign in as `alice@test.com` in a separate browser session
6. `POST /api/invitations/[token]/accept`
7. Assert response `200` with `OrganizationMember` having `role: "ADMIN"`, `status: "ACTIVE"`
8. `GET /api/org/[orgId]/members` as `owner@test.com`
9. Assert `alice@test.com` appears with `role: "ADMIN"`

**Duplicate invite test**:
10. `POST /api/org/[orgId]/members` with `{ "email": "alice@test.com", "role": "ADMIN" }` again
11. Assert `409` with `error.code: "ALREADY_MEMBER"`

**Expired invite test**:
12. Create a new invitation for `bob@test.com`
13. Manually set `expiresAt` in DB to a past timestamp (or trigger the expiry job)
14. `POST /api/invitations/[bob-token]/accept`
15. Assert `410` with `error.code: "INVITATION_EXPIRED"`

**Validates**: FR-003, FR-004, FR-005, User Story 2

---

## Scenario 3: Role Management (User Story 3 — P2)

**Goal**: Verify role changes take immediate effect and respect the permission hierarchy.

**Steps**:

1. As `owner@test.com`, `PATCH /api/org/[orgId]/members/[alice-memberId]` with `{ "role": "MANAGER" }`
2. Assert `200` with `alice` now showing `role: "MANAGER"`
3. Without `alice` re-logging in, call a MANAGER-accessible endpoint as `alice` → should succeed
4. Call an ADMIN-only endpoint as `alice` → should fail with `403`
5. As `alice` (now MANAGER), attempt `PATCH /api/org/[orgId]/members/[any-memberId]` → assert `403`
6. Attempt to change the Owner's role: `PATCH /api/org/[orgId]/members/[owner-memberId]` with `{ "role": "ADMIN" }`
7. Assert `422` with `error.code: "SOLE_OWNER_GUARD"`

**Validates**: FR-006, FR-007, FR-011, SC-002, User Story 3

---

## Scenario 4: Activate / Deactivate Users (User Story 4 — P2)

**Goal**: Verify deactivation immediately revokes access and history is preserved.

**Steps**:

1. As `owner@test.com`, `PATCH /api/org/[orgId]/members/[alice-memberId]` with `{ "status": "INACTIVE" }`
2. Assert `200` with `alice` showing `status: "INACTIVE"`
3. Immediately (same session) call any org endpoint as `alice` → assert `403` with `error.code: "MEMBER_INACTIVE"`
4. `GET /api/org/[orgId]/members?status=INACTIVE` → assert `alice` appears
5. Check audit log → `MEMBER_DEACTIVATED` entry exists
6. `PATCH /api/org/[orgId]/members/[alice-memberId]` with `{ "status": "ACTIVE" }` → assert `200`
7. Endpoint access as `alice` → succeeds again

**Sole-owner guard test**:
8. Attempt `PATCH /api/org/[orgId]/members/[owner-memberId]` with `{ "status": "INACTIVE" }`
9. Assert `422` with `error.code: "SOLE_OWNER_GUARD"`

**Validates**: FR-008, FR-009, FR-010, FR-011, SC-002, User Story 4

---

## Scenario 5: Team Management (User Story 5 — P2)

**Goal**: Verify teams can be created, members added to multiple teams, and Manager/User cannot modify teams.

**Steps**:

1. As `owner@test.com`, `POST /api/org/[orgId]/teams` with `{ "name": "Sales West" }` → assert `201`
2. `POST /api/org/[orgId]/teams` with `{ "name": "Sales East" }` → assert `201`
3. Add `alice` to both teams:
   - `POST /api/org/[orgId]/teams/[team1Id]/members` with `{ "memberId": "[aliceMemberId]" }` → `201`
   - `POST /api/org/[orgId]/teams/[team2Id]/members` with `{ "memberId": "[aliceMemberId]" }` → `201`
4. `GET /api/org/[orgId]/members/[aliceMemberId]` → assert `teams` array contains both teams
5. As `alice` (MANAGER), attempt `POST /api/org/[orgId]/teams` → assert `403`
6. `DELETE /api/org/[orgId]/teams/[team1Id]/members/[aliceMemberId]` → `204`
7. `DELETE /api/org/[orgId]/teams/[team2Id]?confirm=true` → `204` (team with remaining members requires confirm)
8. Assert team no longer appears in team list

**Validates**: FR-014, FR-015, FR-020, User Story 5

---

## Scenario 6: Department Management (User Story 6 — P3)

**Goal**: Verify departments can be created, members assigned to one department at a time.

**Steps**:

1. `POST /api/org/[orgId]/departments` with `{ "name": "Sales" }` → `201`
2. `POST /api/org/[orgId]/departments` with `{ "name": "Marketing" }` → `201`
3. `PATCH /api/org/[orgId]/members/[aliceMemberId]/department` with `{ "departmentId": "[salesDeptId]" }` → `200`
4. `GET /api/org/[orgId]/members/[aliceMemberId]` → assert `department.name === "Sales"`
5. `PATCH /api/org/[orgId]/members/[aliceMemberId]/department` with `{ "departmentId": "[marketingDeptId]" }` → `200`
6. Re-fetch member → assert `department.name === "Marketing"` (Sales assignment replaced)
7. `DELETE /api/org/[orgId]/departments/[salesDeptId]?confirm=true` → `204`
8. Verify the affected members now have `departmentId: null`

**Validates**: FR-016, FR-017, FR-020, User Story 6

---

## Scenario 7: Ownership Transfer (User Story 7 — P3)

**Goal**: Verify atomic ownership transfer with confirmation requirement.

**Steps**:

1. As `owner@test.com`, attempt transfer without `confirm`:
   `POST /api/org/[orgId]/transfer-ownership` with `{ "newOwnerMemberId": "[aliceMemberId]" }`
   → assert `422` with `error.code: "TRANSFER_CONFIRM_REQUIRED"`
2. Attempt transfer to an INACTIVE member (deactivate alice first) → assert `422 TRANSFER_INACTIVE_TARGET`
3. Reactivate alice, then attempt from alice (ADMIN) → assert `403 FORBIDDEN`
4. As `owner@test.com`, `POST /api/org/[orgId]/transfer-ownership` with `{ "newOwnerMemberId": "[aliceMemberId]", "confirm": true }`
5. Assert `200`:
   - `newOwner.role === "OWNER"` (alice)
   - `formerOwner.role === "ADMIN"` (owner@test.com)
6. Verify audit log contains `OWNERSHIP_TRANSFERRED` entry

**Validates**: FR-012, FR-013, User Story 7

---

## Scenario 8: Tenant Isolation (FR-002, SC-005)

**Goal**: Verify zero cross-tenant data leakage.

**Steps**:

1. Create a second organization (`Org B`) with a different user as Owner
2. As `owner@test.com` (Org A owner), attempt:
   - `GET /api/org/[OrgB-Id]/members` → assert `403` (not a member of Org B)
   - `POST /api/org/[OrgB-Id]/teams` → assert `403`
3. Directly in the DB, confirm that Org A member queries never return Org B records
4. Run the integration test suite: `jest tests/integration/tenant-isolation.test.ts` → all pass

**Validates**: FR-002, SC-005, Constitution Principle VII

---

## Audit Log Spot-Check

After running scenarios 1–7, verify the audit log captures all expected events:

| Expected Entry | Triggered In |
|----------------|-------------|
| `ORG_CREATED` | Scenario 1 |
| `MEMBER_INVITED` | Scenario 2 |
| `MEMBER_JOINED` | Scenario 2 |
| `INVITATION_EXPIRED` | Scenario 2 |
| `INVITATION_DECLINED` | (test manually) |
| `ROLE_CHANGED` | Scenario 3 |
| `MEMBER_DEACTIVATED` | Scenario 4 |
| `MEMBER_REACTIVATED` | Scenario 4 |
| `TEAM_CREATED` | Scenario 5 |
| `MEMBER_ADDED_TO_TEAM` | Scenario 5 |
| `MEMBER_REMOVED_FROM_TEAM` | Scenario 5 |
| `TEAM_DELETED` | Scenario 5 |
| `DEPT_CREATED` | Scenario 6 |
| `MEMBER_DEPT_ASSIGNED` | Scenario 6 |
| `DEPT_DELETED` | Scenario 6 |
| `OWNERSHIP_TRANSFERRED` | Scenario 7 |

**Validates**: FR-018, SC-003, SC-007

---

## Performance Spot-Check

After scenarios 1–7 with an organization seeded to 500+ members:

| Endpoint | Target | How to Measure |
|----------|--------|----------------|
| `GET /api/org/[orgId]/members?pageSize=50` | < 2s p95 | Browser DevTools Network tab, or `curl -w "%{time_total}"` |
| `PATCH /api/org/[orgId]/members/[id]` (role change) | < 1s | Same |
| `POST /api/org/[orgId]/members` (invite) | < 2s (notification async) | Ensure job is enqueued, not blocking response |

**Validates**: SC-002, SC-004, Constitution Principle III
