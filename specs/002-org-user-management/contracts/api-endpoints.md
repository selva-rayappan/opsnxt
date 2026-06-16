# API Endpoint Contracts: Organizations and Users

**Feature**: `002-org-user-management`
**Phase**: Phase 1
**Date**: 2026-06-16

All endpoints:
- Require an active session (NextAuth.js v5) unless noted
- Enforce `organizationId` scoping on every DB query
- Return `ApiResponse<T>` on success, `ApiError` on failure (see [typescript-types.md](typescript-types.md))
- Validate request body with Zod before any DB operation

---

## Organizations

### POST `/api/organizations`
Create a new organization. Caller becomes the Owner.

**Auth**: Authenticated user (any)

**Request body**: `CreateOrganizationBody`
```json
{ "name": "Acme Corp" }
```

**Success** `201 Created`:
```json
{
  "data": {
    "id": "org_abc123",
    "name": "Acme Corp",
    "slug": "acme-corp",
    "createdAt": "2026-06-16T10:00:00Z",
    "updatedAt": "2026-06-16T10:00:00Z"
  }
}
```

**Side effects**:
1. Creates `Organization` record
2. Creates `OrganizationMember` for caller with `role=OWNER`, `status=ACTIVE`
3. Writes `AuditLogEntry` (`ORG_CREATED`)
4. Sets session `activeOrgId` to new org

**Errors**: `ORG_NAME_TAKEN (409)`

---

## Members

### GET `/api/org/[orgId]/members`
List all members of an organization.

**Auth**: `MANAGER` or above in `orgId`

**Query params**:
- `status` (optional): `ACTIVE` | `INACTIVE` — default: all
- `page` (optional): integer, default 1
- `pageSize` (optional): 1–100, default 50

**Success** `200 OK`: `ApiListResponse<OrganizationMember>` (with `user`, `department`, `teams` populated)

**Errors**: `FORBIDDEN (403)`, `ORG_NOT_FOUND (404)`

---

### POST `/api/org/[orgId]/members`
Invite an external user to the organization.

**Auth**: `ADMIN` or above in `orgId`

**Request body**: `InviteMemberBody`
```json
{ "email": "alice@example.com", "role": "MANAGER" }
```

**Success** `201 Created`: `ApiResponse<Invitation>`

**Side effects**:
1. Creates `Invitation` record (`status=PENDING`, token hashed)
2. Enqueues pg-boss job to dispatch notification (email + in-app)
3. Writes `AuditLogEntry` (`MEMBER_INVITED`)

**Errors**: `FORBIDDEN (403)`, `CANNOT_INVITE_OWNER (422)`, `DUPLICATE_INVITATION (409)`, `ALREADY_MEMBER (409)`

---

### GET `/api/org/[orgId]/members/[memberId]`
Get details of a specific member.

**Auth**: `MANAGER` or above in `orgId`

**Success** `200 OK`: `ApiResponse<OrganizationMember>` (with `user`, `department`, `teams`)

**Errors**: `FORBIDDEN (403)`, `MEMBER_NOT_FOUND (404)`

---

### PATCH `/api/org/[orgId]/members/[memberId]`
Update a member's role or status (activate/deactivate).

**Auth**:
- Role change to ADMIN: `OWNER` only
- Role change to MANAGER/USER: `ADMIN` or above
- Deactivate/Reactivate ADMIN: `OWNER` only
- Deactivate/Reactivate MANAGER/USER: `ADMIN` or above

**Request body**: `UpdateMemberBody`
```json
{ "status": "INACTIVE" }
```
or
```json
{ "role": "MANAGER" }
```

**Success** `200 OK`: `ApiResponse<OrganizationMember>`

**Side effects**:
- Writes `AuditLogEntry` (`ROLE_CHANGED` | `MEMBER_DEACTIVATED` | `MEMBER_REACTIVATED`)

**Errors**: `FORBIDDEN (403)`, `MEMBER_NOT_FOUND (404)`, `SOLE_OWNER_GUARD (422)`, `CANNOT_INVITE_OWNER (422)`

---

### PATCH `/api/org/[orgId]/members/[memberId]/department`
Assign or clear a member's department.

**Auth**: `ADMIN` or above in `orgId`

**Request body**: `AssignDepartmentBody`
```json
{ "departmentId": "dept_xyz789" }
```
or to clear:
```json
{ "departmentId": null }
```

**Success** `200 OK`: `ApiResponse<OrganizationMember>`

**Side effects**:
- Writes `AuditLogEntry` (`MEMBER_DEPT_ASSIGNED`)

**Errors**: `FORBIDDEN (403)`, `MEMBER_NOT_FOUND (404)`, `DEPT_NOT_FOUND (404)`

---

## Ownership Transfer

### POST `/api/org/[orgId]/transfer-ownership`
Atomically transfer Owner role to another active member.

**Auth**: `OWNER` in `orgId`

**Request body**: `TransferOwnershipBody`
```json
{ "newOwnerMemberId": "mem_def456", "confirm": true }
```

**Success** `200 OK`:
```json
{
  "data": {
    "newOwner": { "id": "mem_def456", "role": "OWNER" },
    "formerOwner": { "id": "mem_abc123", "role": "ADMIN" }
  }
}
```

**Side effects**:
1. Prisma transaction: set `newOwnerMemberId.role = OWNER`, `callerId.role = ADMIN`
2. Writes `AuditLogEntry` (`OWNERSHIP_TRANSFERRED`) with both before/after states

**Errors**: `FORBIDDEN (403)`, `MEMBER_NOT_FOUND (404)`, `TRANSFER_INACTIVE_TARGET (422)`, `TRANSFER_CONFIRM_REQUIRED (422)`

---

## Invitations

### POST `/api/invitations/[token]/accept`
Accept a pending invitation. Creates organization membership.

**Auth**: Authenticated user whose email matches the invitation

**No request body**

**Success** `200 OK`: `ApiResponse<OrganizationMember>`

**Side effects**:
1. Validates token hash, expiry, and status
2. Matches invitation email against caller's account email
3. Creates `OrganizationMember` with role from invitation
4. Sets invitation `status = ACCEPTED`
5. Sets session `activeOrgId` to new org
6. Writes `AuditLogEntry` (`MEMBER_JOINED`)

**Errors**: `UNAUTHORIZED (401)`, `INVITATION_NOT_FOUND (404)`, `INVITATION_EXPIRED (410)`, `INVITATION_ALREADY_USED (409)`, `ALREADY_MEMBER (409)`

---

### POST `/api/invitations/[token]/decline`
Decline a pending invitation.

**Auth**: Authenticated user whose email matches the invitation (or unauthenticated with valid token)

**No request body**

**Success** `200 OK`: `{ "data": { "status": "DECLINED" } }`

**Side effects**:
1. Sets invitation `status = DECLINED`
2. Writes `AuditLogEntry` (`INVITATION_DECLINED`)

**Errors**: `INVITATION_NOT_FOUND (404)`, `INVITATION_EXPIRED (410)`, `INVITATION_ALREADY_USED (409)`

---

## Teams

### GET `/api/org/[orgId]/teams`
List all teams in the organization.

**Auth**: `USER` or above (all members can view)

**Success** `200 OK`: `ApiListResponse<Team>` (with `memberCount`)

---

### POST `/api/org/[orgId]/teams`
Create a new team.

**Auth**: `ADMIN` or above

**Request body**: `CreateTeamBody`
```json
{ "name": "Sales West" }
```

**Success** `201 Created`: `ApiResponse<Team>`

**Side effects**: Writes `AuditLogEntry` (`TEAM_CREATED`)

**Errors**: `FORBIDDEN (403)`, `TEAM_NAME_TAKEN (409)`

---

### PATCH `/api/org/[orgId]/teams/[teamId]`
Rename a team.

**Auth**: `ADMIN` or above

**Request body**: `UpdateTeamBody`
```json
{ "name": "Sales East" }
```

**Success** `200 OK`: `ApiResponse<Team>`

**Side effects**: Writes `AuditLogEntry` (`TEAM_RENAMED`)

**Errors**: `FORBIDDEN (403)`, `TEAM_NOT_FOUND (404)`, `TEAM_NAME_TAKEN (409)`

---

### DELETE `/api/org/[orgId]/teams/[teamId]`
Delete a team.

**Auth**: `ADMIN` or above

**Query param**: `confirm=true` required if team has members (FR-014 warning requirement)

**Success** `204 No Content`

**Side effects**:
1. Removes all `TeamMember` records (CASCADE or explicit)
2. Writes `AuditLogEntry` (`TEAM_DELETED`)

**Errors**: `FORBIDDEN (403)`, `TEAM_NOT_FOUND (404)`, `422 Unprocessable` if team has members and `confirm` is missing

---

### POST `/api/org/[orgId]/teams/[teamId]/members`
Add a member to a team.

**Auth**: `ADMIN` or above

**Request body**: `AddTeamMemberBody`
```json
{ "memberId": "mem_abc123" }
```

**Success** `201 Created`: `ApiResponse<{ teamId: string; memberId: string; assignedAt: string }>`

**Side effects**: Writes `AuditLogEntry` (`MEMBER_ADDED_TO_TEAM`)

**Errors**: `FORBIDDEN (403)`, `TEAM_NOT_FOUND (404)`, `MEMBER_NOT_FOUND (404)`, `409` if already in team

---

### DELETE `/api/org/[orgId]/teams/[teamId]/members/[memberId]`
Remove a member from a team.

**Auth**: `ADMIN` or above

**Success** `204 No Content`

**Side effects**: Writes `AuditLogEntry` (`MEMBER_REMOVED_FROM_TEAM`)

**Errors**: `FORBIDDEN (403)`, `TEAM_NOT_FOUND (404)`, `MEMBER_NOT_FOUND (404)`

---

## Departments

### GET `/api/org/[orgId]/departments`
List all departments in the organization.

**Auth**: `USER` or above

**Success** `200 OK`: `ApiListResponse<Department>` (with `memberCount`)

---

### POST `/api/org/[orgId]/departments`
Create a new department.

**Auth**: `ADMIN` or above

**Request body**: `CreateDepartmentBody`
```json
{ "name": "Sales" }
```

**Success** `201 Created`: `ApiResponse<Department>`

**Side effects**: Writes `AuditLogEntry` (`DEPT_CREATED`)

**Errors**: `FORBIDDEN (403)`, `DEPT_NAME_TAKEN (409)`

---

### PATCH `/api/org/[orgId]/departments/[deptId]`
Rename a department.

**Auth**: `ADMIN` or above

**Request body**: `UpdateDepartmentBody`
```json
{ "name": "Customer Success" }
```

**Success** `200 OK`: `ApiResponse<Department>`

**Side effects**: Writes `AuditLogEntry` (`DEPT_RENAMED`)

**Errors**: `FORBIDDEN (403)`, `DEPT_NOT_FOUND (404)`, `DEPT_NAME_TAKEN (409)`

---

### DELETE `/api/org/[orgId]/departments/[deptId]`
Delete a department. Clears `departmentId` on all affected members.

**Auth**: `ADMIN` or above

**Query param**: `confirm=true` required if department has members

**Success** `204 No Content`

**Side effects**:
1. Sets `departmentId = null` on all members in this department
2. Writes `AuditLogEntry` (`DEPT_DELETED`)

**Errors**: `FORBIDDEN (403)`, `DEPT_NOT_FOUND (404)`, `422 Unprocessable` if department has members and `confirm` is missing

---

## Background Jobs (pg-boss)

### `send-invitation-notification`
Triggered by: `POST /api/org/[orgId]/members` (invite)

**Payload**:
```json
{
  "invitationId": "inv_abc123",
  "organizationId": "org_xyz",
  "email": "alice@example.com",
  "organizationName": "Acme Corp",
  "invitedByName": "Bob Smith",
  "role": "MANAGER",
  "invitationUrl": "https://app.opsnext.com/invitations/[raw-token]/accept"
}
```

**Behavior**: Sends email notification; logs to console in development. Retries up to 3 times on failure.

### `expire-pending-invitations`
Scheduled: Every hour via pg-boss cron

**Behavior**: Finds all `Invitation` records where `status=PENDING AND expiresAt < NOW()`, updates `status=EXPIRED`, writes `AuditLogEntry` (`INVITATION_EXPIRED`) for each.
