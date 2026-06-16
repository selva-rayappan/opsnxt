# TypeScript Type Contracts: Organizations and Users

**Feature**: `002-org-user-management`
**Canonical source**: `src/types/organizations.ts` (to be created before implementation)
**Date**: 2026-06-16

These types define the complete interface contract for the Organizations and Users feature. All API routes, service layer functions, and UI components MUST use these types. No `any` is permitted (TypeScript strict mode).

---

## Enumerations

```typescript
export type OrgRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'USER';

export type MemberStatus = 'ACTIVE' | 'INACTIVE';

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';

export type AuditAction =
  | 'ORG_CREATED'
  | 'MEMBER_INVITED'
  | 'MEMBER_JOINED'
  | 'INVITATION_DECLINED'
  | 'INVITATION_EXPIRED'
  | 'ROLE_CHANGED'
  | 'MEMBER_DEACTIVATED'
  | 'MEMBER_REACTIVATED'
  | 'OWNERSHIP_TRANSFERRED'
  | 'TEAM_CREATED'
  | 'TEAM_RENAMED'
  | 'TEAM_DELETED'
  | 'MEMBER_ADDED_TO_TEAM'
  | 'MEMBER_REMOVED_FROM_TEAM'
  | 'DEPT_CREATED'
  | 'DEPT_RENAMED'
  | 'DEPT_DELETED'
  | 'MEMBER_DEPT_ASSIGNED';

/** Numeric weight for role comparison (higher = broader permissions) */
export const ORG_ROLE_WEIGHT: Record<OrgRole, number> = {
  OWNER: 4,
  ADMIN: 3,
  MANAGER: 2,
  USER: 1,
};
```

---

## Core Domain Types

```typescript
export interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string; // ISO 8601
  updatedAt: string;
}

export interface OrganizationMember {
  id: string;
  organizationId: string;
  userId: string;
  role: OrgRole;
  status: MemberStatus;
  departmentId: string | null;
  joinedAt: string; // ISO 8601
  updatedAt: string;
  /** Populated in list responses */
  user?: {
    id: string;
    email: string;
    name: string | null;
    avatarUrl: string | null;
  };
  /** Populated in list responses */
  department?: Pick<Department, 'id' | 'name'> | null;
  /** Populated in list responses */
  teams?: Pick<Team, 'id' | 'name'>[];
}

export interface Invitation {
  id: string;
  organizationId: string;
  invitedByMemberId: string;
  email: string;
  role: Exclude<OrgRole, 'OWNER'>; // Cannot invite directly to OWNER
  status: InvitationStatus;
  expiresAt: string; // ISO 8601
  createdAt: string;
}

export interface Team {
  id: string;
  organizationId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** Populated in detail/list responses */
  memberCount?: number;
  members?: Pick<OrganizationMember, 'id' | 'userId' | 'role' | 'status'>[];
}

export interface Department {
  id: string;
  organizationId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** Populated in list responses */
  memberCount?: number;
}

export interface AuditLogEntry {
  id: string;
  organizationId: string;
  actorMemberId: string | null;
  actionType: AuditAction;
  targetType: string;
  targetId: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  createdAt: string; // ISO 8601; immutable
}
```

---

## API Request Bodies (Zod-validated at runtime)

```typescript
// POST /api/organizations
export interface CreateOrganizationBody {
  name: string; // 2–100 chars, trimmed
}

// POST /api/org/[orgId]/members (invite)
export interface InviteMemberBody {
  email: string;           // valid email
  role: Exclude<OrgRole, 'OWNER'>; // ADMIN | MANAGER | USER
}

// PATCH /api/org/[orgId]/members/[memberId]
export interface UpdateMemberBody {
  role?: Exclude<OrgRole, 'OWNER'>; // cannot set to OWNER
  status?: MemberStatus;
}

// PATCH /api/org/[orgId]/members/[memberId]/department
export interface AssignDepartmentBody {
  departmentId: string | null; // null = remove department assignment
}

// POST /api/org/[orgId]/transfer-ownership
export interface TransferOwnershipBody {
  newOwnerMemberId: string; // must be ACTIVE member
  confirm: true;            // explicit two-step confirmation flag
}

// POST /api/org/[orgId]/teams
export interface CreateTeamBody {
  name: string; // 2–80 chars, trimmed; unique within org
}

// PATCH /api/org/[orgId]/teams/[teamId]
export interface UpdateTeamBody {
  name: string; // 2–80 chars, trimmed
}

// POST /api/org/[orgId]/teams/[teamId]/members
export interface AddTeamMemberBody {
  memberId: string; // must be ACTIVE org member
}

// POST /api/org/[orgId]/departments
export interface CreateDepartmentBody {
  name: string; // 2–80 chars, trimmed; unique within org
}

// PATCH /api/org/[orgId]/departments/[deptId]
export interface UpdateDepartmentBody {
  name: string; // 2–80 chars, trimmed
}

// POST /api/invitations/[token]/accept (no body — token in URL)
// POST /api/invitations/[token]/decline (no body — token in URL)
```

---

## API Response Envelopes

```typescript
/** Standard success envelope (single resource) */
export interface ApiResponse<T> {
  data: T;
}

/** Standard success envelope (collection) */
export interface ApiListResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Standard error envelope */
export interface ApiError {
  error: {
    code: string;   // machine-readable, e.g. "MEMBER_NOT_FOUND", "SOLE_OWNER_GUARD"
    message: string; // human-readable
  };
}
```

---

## Permission Context (internal, not serialized)

```typescript
/** Resolved on every protected request; never persisted in JWT */
export interface OrgPermissionContext {
  userId: string;
  orgId: string;
  memberId: string;
  role: OrgRole;
  status: MemberStatus;
}
```

---

## Error Codes Reference

| Code | HTTP Status | Trigger |
|------|-------------|---------|
| `UNAUTHORIZED` | 401 | No active session |
| `FORBIDDEN` | 403 | Active session but insufficient role |
| `MEMBER_INACTIVE` | 403 | Caller's membership is INACTIVE |
| `MEMBER_NOT_FOUND` | 404 | memberId does not exist in org |
| `ORG_NOT_FOUND` | 404 | orgId does not exist |
| `TEAM_NOT_FOUND` | 404 | teamId does not exist in org |
| `DEPT_NOT_FOUND` | 404 | deptId does not exist in org |
| `INVITATION_NOT_FOUND` | 404 | token hash not found |
| `INVITATION_EXPIRED` | 410 | Invitation past expiry |
| `INVITATION_ALREADY_USED` | 409 | Invitation already ACCEPTED or DECLINED |
| `DUPLICATE_INVITATION` | 409 | Pending invitation for this email already exists |
| `ALREADY_MEMBER` | 409 | Invitee is already an active member |
| `SOLE_OWNER_GUARD` | 422 | Cannot deactivate/change role of sole active Owner |
| `CANNOT_INVITE_OWNER` | 422 | Attempted to invite with role=OWNER |
| `ORG_NAME_TAKEN` | 409 | Organization name already exists |
| `TEAM_NAME_TAKEN` | 409 | Team name already exists in this org |
| `DEPT_NAME_TAKEN` | 409 | Department name already exists in this org |
| `TRANSFER_INACTIVE_TARGET` | 422 | Ownership transfer target is not an ACTIVE member |
| `TRANSFER_CONFIRM_REQUIRED` | 422 | `confirm: true` missing from transfer body |
