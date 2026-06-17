# API Contract: Password Policy

**Feature**: 001-user-auth | Types in `src/types/auth.ts`

---

## GET /api/admin/settings/password-policy

Returns the current password policy for the authenticated user's organisation.

**Auth**: Required — any role (all users need to know policy when changing password)

**Response 200**:
```typescript
interface PasswordPolicyResponse {
  policy: PasswordPolicy;
}

interface PasswordPolicy {
  minLength: number;          // 8–32
  requireUppercase: boolean;
  requireNumber: boolean;
  requireSpecial: boolean;
  updatedAt: string;          // ISO 8601
}
```

**Error responses**:
- `401` — not authenticated

---

## PUT /api/admin/settings/password-policy

Updates the organisation's password policy. Only Admins and Owners may call this endpoint.
Changes apply immediately to all future password creations and resets; existing passwords
are not invalidated.

**Auth**: Required — OWNER or ADMIN role

**Request body**:
```typescript
interface UpdatePasswordPolicyInput {
  minLength: number;          // Integer, 8–32 inclusive
  requireUppercase: boolean;
  requireNumber: boolean;
  requireSpecial: boolean;
}
```

**Response 200**:
```typescript
interface UpdatePasswordPolicyResponse {
  policy: PasswordPolicy;     // Updated policy
  message: "Password policy updated.";
}
```

**Error responses**:
- `400` — validation failure (e.g., minLength out of 8–32 range)
- `401` — not authenticated
- `403` — caller does not have ADMIN or OWNER role

**Audit event**: `PASSWORD_POLICY_UPDATED` with metadata `{ before: PasswordPolicy, after: PasswordPolicy }`

---

## Password Validation Reference

Used internally by registration, password reset, invitation acceptance, and future
change-password endpoints. Documented here for contract completeness.

A password is valid when **all** of the following pass:

| Rule | Check |
|------|-------|
| Minimum length | `password.length >= policy.minLength` |
| Uppercase (if required) | `password.match(/[A-Z]/)` |
| Number (if required) | `password.match(/[0-9]/)` |
| Special character (if required) | `password.match(/[^A-Za-z0-9]/)` |

When validation fails, the API returns:
```typescript
{
  error: "POLICY_VIOLATION",
  unmet: string[]   // e.g., ["minLength", "requireUppercase"]
}
```
