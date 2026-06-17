# API Contract: User Invitations

**Feature**: 001-user-auth | Types in `src/types/auth.ts`

---

## POST /api/admin/users/invite

Sends an invitation email to a new team member. Only Admins and Owners may call this endpoint.

**Auth**: Required — OWNER or ADMIN role

**Request body**:
```typescript
interface InviteUserInput {
  email: string;              // Must not already have an active account in this org
  role: "ADMIN" | "MANAGER" | "SALES_REP"; // Owners cannot be invited; only one Owner per org
}
```

**Response 201**:
```typescript
interface InviteUserResponse {
  invitation: {
    id: string;
    invitedEmail: string;
    role: string;
    expiresAt: string;   // ISO 8601 — 7 days from now
    createdAt: string;
  };
}
```

**Error responses**:
- `400` — missing or invalid fields
- `401` — not authenticated
- `403` — caller does not have ADMIN or OWNER role
- `409` — user with this email already has an active account in the organisation
            (`{ error: "USER_EXISTS" }`)
- `409` — a pending invitation for this email already exists
            (`{ error: "INVITATION_PENDING" }`)

**Side effect** (async via pg-boss): enqueue `send-invitation-email` job

**Audit event**: `INVITATION_SENT`

---

## DELETE /api/admin/users/invite/[id]

Cancels a pending (unaccepted, unexpired) invitation. The invitation link in the email
becomes immediately invalid.

**Auth**: Required — OWNER or ADMIN role

**Path params**: `id` — invitation ID

**Response 200**:
```typescript
interface CancelInvitationResponse {
  message: "Invitation cancelled.";
}
```

**Error responses**:
- `401` — not authenticated
- `403` — caller does not have ADMIN or OWNER role; or invitation belongs to a different org
- `404` — invitation not found, already accepted, or already cancelled

**Audit event**: `INVITATION_CANCELLED`

---

## POST /api/admin/users/invite/[id]/resend

Cancels the existing invitation and creates a new one (resetting the 7-day expiry),
then sends a new invitation email.

**Auth**: Required — OWNER or ADMIN role

**Path params**: `id` — invitation ID to resend

**Response 200**:
```typescript
interface ResendInvitationResponse {
  invitation: {
    id: string;           // New invitation ID
    invitedEmail: string;
    role: string;
    expiresAt: string;    // ISO 8601 — 7 days from now (new expiry)
  };
}
```

**Error responses**:
- `401` — not authenticated
- `403` — caller does not have ADMIN or OWNER role
- `404` — original invitation not found or already accepted

**Audit event**: `INVITATION_SENT`

---

## POST /api/auth/accept-invitation

Called when an invited user clicks the link in their invitation email. Sets their password
and activates their account. Can also be completed via Google OAuth (handled by NextAuth
callback matching the invitation email).

**Auth**: Not required (public endpoint — token carries auth context)

**Request body**:
```typescript
interface AcceptInvitationInput {
  token: string;       // Plaintext invitation token from email URL
  name: string;        // Full name, 1–100 chars
  password: string;    // Must meet organisation's PasswordPolicy
}
```

**Response 201**:
```typescript
interface AcceptInvitationResponse {
  message: "Account activated. You are now logged in.";
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    organisationId: string;
  };
}
// Also sets HttpOnly session cookie
```

**Error responses**:
- `400` — missing or invalid fields
- `404` — token not found, already used, or expired (`{ error: "TOKEN_INVALID" }`)
- `422` — password policy violation (`{ error: "POLICY_VIOLATION", unmet: string[] }`)

**Audit event**: `INVITATION_ACCEPTED`
