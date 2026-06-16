# Data Model: Organizations and Users

**Feature**: `002-org-user-management`
**Phase**: Phase 1
**Date**: 2026-06-16

## Entities Overview

| Entity | Purpose | Key Relationships |
|--------|---------|------------------|
| Organization | Isolated tenant; root of all data | 1:N Member, Team, Department, Invitation, AuditLogEntry |
| OrganizationMember | User's membership in one org with role + status | N:1 Organization, N:1 User, N:1 Department (nullable), N:M Team |
| Invitation | Pending request for an external user to join | N:1 Organization, N:1 OrganizationMember (invitedBy) |
| Team | Named group of members; flat, no hierarchy | N:1 Organization, N:M OrganizationMember (via TeamMember) |
| TeamMember | Explicit join table for Team ↔ OrganizationMember | N:1 Team, N:1 OrganizationMember |
| Department | Functional unit; each member has at most one | N:1 Organization, 1:N OrganizationMember |
| AuditLogEntry | Immutable record of every administrative action | N:1 Organization, N:1 OrganizationMember (actor) |

---

## Enumerations

### OrgRole
Defines the permission tier for an organization member. Higher numeric weight = broader permissions.

| Value | Weight | Description |
|-------|--------|-------------|
| `OWNER` | 4 | Full control; sole holder of ownership transfer; cannot be deactivated if sole owner |
| `ADMIN` | 3 | Manages all members, teams, departments; cannot change Owner's role |
| `MANAGER` | 2 | No user-administration capabilities; read-only view of teams/departments |
| `USER` | 1 | Standard CRM access; no administrative capabilities |

### MemberStatus
| Value | Description |
|-------|-------------|
| `ACTIVE` | Member can authenticate and access organization resources |
| `INACTIVE` | Access revoked; historical records preserved |

### InvitationStatus
| Value | Description |
|-------|-------------|
| `PENDING` | Invitation sent, awaiting response |
| `ACCEPTED` | Invitee accepted; OrganizationMember created |
| `DECLINED` | Invitee explicitly declined |
| `EXPIRED` | 7-day window elapsed without response |

### AuditAction
Categorizes every recordable administrative event:

| Value | Triggered By |
|-------|-------------|
| `ORG_CREATED` | Organization creation |
| `MEMBER_INVITED` | Invitation sent |
| `MEMBER_JOINED` | Invitation accepted; member created |
| `INVITATION_DECLINED` | Invitee declined |
| `INVITATION_EXPIRED` | Background job marks invitation expired |
| `ROLE_CHANGED` | Admin/Owner changes a member's role |
| `MEMBER_DEACTIVATED` | Admin/Owner deactivates a member |
| `MEMBER_REACTIVATED` | Admin/Owner reactivates a member |
| `OWNERSHIP_TRANSFERRED` | Owner transfers ownership |
| `TEAM_CREATED` | Admin creates a team |
| `TEAM_RENAMED` | Admin renames a team |
| `TEAM_DELETED` | Admin deletes a team |
| `MEMBER_ADDED_TO_TEAM` | Admin adds a member to a team |
| `MEMBER_REMOVED_FROM_TEAM` | Admin removes a member from a team |
| `DEPT_CREATED` | Admin creates a department |
| `DEPT_RENAMED` | Admin renames a department |
| `DEPT_DELETED` | Admin deletes a department |
| `MEMBER_DEPT_ASSIGNED` | Admin assigns/clears a member's department |

---

## Entity Definitions

### Organization

Represents a fully isolated CRM tenant.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | UUID | PK, generated | Unique identifier |
| `name` | String | NOT NULL, unique (case-insensitive via functional index on `lower(name)`) | Display name |
| `slug` | String | NOT NULL, unique | URL-safe identifier; auto-generated from name |
| `createdAt` | DateTime | NOT NULL, default now() | Creation timestamp |
| `updatedAt` | DateTime | NOT NULL, auto-updated | Last modification timestamp |

**Indexes**:
- `UNIQUE INDEX org_name_ci ON organizations (lower(name))` — case-insensitive uniqueness
- `UNIQUE INDEX org_slug ON organizations (slug)` — URL routing

**Validation Rules**:
- `name`: 2–100 characters after trimming
- `slug`: auto-generated; alphanumeric and hyphens only; 2–100 characters

---

### OrganizationMember

Represents a user's membership within one organization. A user may have multiple `OrganizationMember` records if they belong to multiple organizations.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | UUID | PK, generated | Unique membership identifier |
| `organizationId` | UUID | NOT NULL, FK → Organization | Owning organization |
| `userId` | UUID | NOT NULL, FK → User | The platform user account |
| `role` | OrgRole | NOT NULL | Permission tier (OWNER / ADMIN / MANAGER / USER) |
| `status` | MemberStatus | NOT NULL, default ACTIVE | Access state |
| `departmentId` | UUID | NULLABLE, FK → Department | Current department assignment (at most one) |
| `joinedAt` | DateTime | NOT NULL, default now() | When membership was created |
| `updatedAt` | DateTime | NOT NULL, auto-updated | Last role/status change |

**Indexes**:
- `UNIQUE INDEX org_member_unique ON organization_members (organizationId, userId)` — one membership per user per org
- `INDEX org_member_org ON organization_members (organizationId)` — tenant-scoped queries
- `INDEX org_member_dept ON organization_members (departmentId)` — department member lists

**Business Rules**:
- An organization MUST always have at least one member with `role = OWNER` and `status = ACTIVE`
- The last active Owner cannot be deactivated or have their role changed (FR-011)
- `role` cannot be set to `OWNER` directly; only through ownership transfer (FR-007)
- Admin cannot deactivate or change the role of another Admin or Owner (FR-008: "below their own tier")

---

### Invitation

A pending request to join an organization. The `token` is the raw secure random value sent in the invitation link; `tokenHash` is stored in the database.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | UUID | PK, generated | Unique identifier |
| `organizationId` | UUID | NOT NULL, FK → Organization | Target organization |
| `invitedByMemberId` | UUID | NOT NULL, FK → OrganizationMember | Who sent the invitation |
| `email` | String | NOT NULL | Invitee email address |
| `role` | OrgRole | NOT NULL | Role to assign on acceptance (never OWNER) |
| `status` | InvitationStatus | NOT NULL, default PENDING | Lifecycle state |
| `tokenHash` | String | NOT NULL, UNIQUE | SHA-256 hash of the raw token |
| `expiresAt` | DateTime | NOT NULL | 7 days after creation |
| `createdAt` | DateTime | NOT NULL, default now() | |
| `updatedAt` | DateTime | NOT NULL, auto-updated | |

**Indexes**:
- `UNIQUE INDEX inv_token ON invitations (tokenHash)`
- `INDEX inv_org_email_status ON invitations (organizationId, email, status)` — duplicate pending check
- `INDEX inv_org ON invitations (organizationId)` — tenant-scoped queries
- `INDEX inv_expires ON invitations (expiresAt) WHERE status = 'PENDING'` — expiry job

**Business Rules**:
- Only one `PENDING` invitation per email per organization at a time (FR-003)
- `role` may never be set to `OWNER` (ownership only via transfer)
- On acceptance: create `OrganizationMember`, set `status = ACCEPTED`
- A pg-boss scheduled job marks `PENDING` invitations as `EXPIRED` when `expiresAt < NOW()`

---

### Team

A named grouping of organization members. Flat structure (no hierarchy, no parent team).

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | UUID | PK, generated | |
| `organizationId` | UUID | NOT NULL, FK → Organization | Owning tenant |
| `name` | String | NOT NULL | Display name |
| `createdAt` | DateTime | NOT NULL, default now() | |
| `updatedAt` | DateTime | NOT NULL, auto-updated | |

**Indexes**:
- `UNIQUE INDEX team_name ON teams (organizationId, lower(name))` — name unique per org (case-insensitive)
- `INDEX team_org ON teams (organizationId)`

**Business Rules**:
- Team names are unique within an organization (case-insensitive)
- Deleting a team with members requires admin confirmation; on confirmed deletion, all `TeamMember` records are removed

---

### TeamMember

Explicit join table for the many-to-many relationship between Team and OrganizationMember. Records when a member was added to a team.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | UUID | PK, generated | |
| `teamId` | UUID | NOT NULL, FK → Team, ON DELETE CASCADE | |
| `memberId` | UUID | NOT NULL, FK → OrganizationMember, ON DELETE CASCADE | |
| `assignedAt` | DateTime | NOT NULL, default now() | When the member was added to the team |

**Indexes**:
- `UNIQUE INDEX team_member_unique ON team_members (teamId, memberId)`
- `INDEX team_member_team ON team_members (teamId)`
- `INDEX team_member_member ON team_members (memberId)`

---

### Department

A named functional unit within an organization. Each organization member is assigned to at most one department.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | UUID | PK, generated | |
| `organizationId` | UUID | NOT NULL, FK → Organization | Owning tenant |
| `name` | String | NOT NULL | Display name |
| `createdAt` | DateTime | NOT NULL, default now() | |
| `updatedAt` | DateTime | NOT NULL, auto-updated | |

**Indexes**:
- `UNIQUE INDEX dept_name ON departments (organizationId, lower(name))` — case-insensitive unique per org
- `INDEX dept_org ON departments (organizationId)`

**Business Rules**:
- Department names are unique within an organization (case-insensitive)
- Deleting a department clears `departmentId` on all affected `OrganizationMember` records
- Department assignment replacement: `PATCH /members/[id]/department` sets `departmentId`; assigning while already in a department replaces prior assignment

---

### AuditLogEntry

Immutable record of every administrative action. No `UPDATE` or `DELETE` is ever issued against this table from application code.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | UUID | PK, generated | |
| `organizationId` | UUID | NOT NULL, FK → Organization | Tenant scope |
| `actorMemberId` | UUID | NULLABLE, FK → OrganizationMember | Who performed the action (null for system actions like expiry) |
| `actionType` | AuditAction | NOT NULL | Categorized action (see enum above) |
| `targetType` | String | NOT NULL | Affected entity type (e.g., `"OrganizationMember"`, `"Team"`) |
| `targetId` | String | NOT NULL | UUID of the affected record |
| `beforeState` | JSON | NULLABLE | Snapshot of relevant fields before the change |
| `afterState` | JSON | NULLABLE | Snapshot of relevant fields after the change |
| `createdAt` | DateTime | NOT NULL, default now() | Immutable; no `updatedAt` |

**Indexes**:
- `INDEX audit_org ON audit_log_entries (organizationId, createdAt DESC)` — tenant-scoped audit feed
- `INDEX audit_actor ON audit_log_entries (actorMemberId)`
- `INDEX audit_target ON audit_log_entries (targetType, targetId)`

**Immutability Enforcement**:
- Prisma middleware blocks any `update` or `delete` operation on `AuditLogEntry`
- `beforeState`/`afterState` capture only the fields changed by the action, not full record snapshots

---

## State Transitions

### InvitationStatus Flow

```
                 ┌──────────────────────────────────┐
                 │                                  │
     create ───► PENDING ──── accept ──────────► ACCEPTED
                 │
                 ├──── decline ─────────────────► DECLINED
                 │
                 └──── expiry job (7 days) ──────► EXPIRED
```

- Once in a terminal state (ACCEPTED / DECLINED / EXPIRED), an invitation cannot be updated
- A new invitation must be issued to re-invite an expired or declined invitee

### MemberStatus Flow

```
    invite ──► ACTIVE ◄──── reactivate ────┐
                   │                        │
                   └──── deactivate ──► INACTIVE
```

- The last ACTIVE OWNER cannot transition to INACTIVE (FR-011 guard)

### OrgRole Flow (non-transfer)

```
    OWNER  ──[Admin/Owner action]──► (blocked — only via ownership transfer)
    ADMIN  ◄──────────────────────► MANAGER ◄───────────────────────► USER
```

- Admin can change roles between ADMIN / MANAGER / USER
- Only Owner can perform ownership transfer (OWNER ↔ ADMIN atomic swap)

### Ownership Transfer (atomic)

```
    [FormerOwner: OWNER] ──┐
                            ├── Prisma transaction ──► [FormerOwner: ADMIN]
    [NewOwner: any role] ──┘                           [NewOwner: OWNER]
```

- Transaction fails → both retain original roles
- Single AuditLogEntry of type `OWNERSHIP_TRANSFERRED` captures both changes

---

## Relationship Diagram

```
User (platform auth)
 └─── OrganizationMember (N per user)
         ├─── Organization (1 per membership)
         │       ├─── Team (N teams per org)
         │       │       └─── TeamMember (join: member ↔ team)
         │       ├─── Department (N depts per org)
         │       │       └─── OrganizationMember.departmentId (FK, nullable)
         │       ├─── Invitation (N per org)
         │       └─── AuditLogEntry (N per org)
         └─── TeamMember (N per member, references teams above)
```

---

## Key Validation Rules Summary

| Rule | Entity | Constraint |
|------|--------|-----------|
| Unique org name (case-insensitive) | Organization | Functional unique index on `lower(name)` |
| One membership per user per org | OrganizationMember | Unique on `(organizationId, userId)` |
| At least one active Owner per org | OrganizationMember | Application-layer guard in `requireOrgPermission` and deactivate/role-change paths |
| No pending duplicate invite | Invitation | Application-layer check before insert; unique on `(orgId, email)` where `status=PENDING` |
| Invitation role ≠ OWNER | Invitation | Zod validation on invitation POST body |
| One department per member | OrganizationMember | Nullable FK; assignment replaces rather than appends |
| Team names unique per org | Team | Unique index on `(organizationId, lower(name))` |
| Dept names unique per org | Department | Unique index on `(organizationId, lower(name))` |
| Audit log append-only | AuditLogEntry | Prisma middleware blocks update/delete |
