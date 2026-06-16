# API Contract: Core Authentication

**Feature**: 002-user-auth | All types live in `src/types/auth.ts`

---

## POST /api/auth/register

Creates a new organisation and its owner account. Returns a session cookie on success.

**Request body**:
```typescript
interface RegisterInput {
  name: string;           // Full name, 1–100 chars
  email: string;          // Valid email, normalised to lowercase
  password: string;       // Must meet default PasswordPolicy
  organisationName: string; // 1–100 chars
}
```

**Response 201**:
```typescript
interface RegisterResponse {
  user: {
    id: string;
    name: string;
    email: string;
    role: "OWNER";
    organisationId: string;
    organisationName: string;
  };
}
// Also sets HttpOnly session cookie
```

**Error responses**:
- `400` — validation failure (field errors map)
- `409` — email already registered (`{ error: "EMAIL_EXISTS" }`)
- `422` — password does not meet policy (`{ error: "POLICY_VIOLATION", unmet: string[] }`)

**Audit event**: `EMAIL_VERIFICATION_SENT` (async, via pg-boss)

---

## POST /api/auth/[...nextauth]

Handled by NextAuth.js v5. Supports:

- **Credentials sign-in** (`action: "signIn"`, `provider: "credentials"`):
  - Body: `{ email, password }`
  - Success: sets session cookie, redirects to dashboard
  - Failure: `{ error: "CredentialsSignin" }` (generic — no enumeration)
  - Rate limit: 5 failed attempts per email within 15 minutes → `{ error: "ACCOUNT_LOCKED" }`

- **Google OAuth sign-in** (`action: "signIn"`, `provider: "google"`):
  - Initiates OAuth redirect to Google
  - Callback: NextAuth links Google account to existing email account if match found

- **Sign-out** (`action: "signOut"`):
  - Revokes current session token from DB
  - Clears session cookie

**Audit events**: `LOGIN_SUCCESS`, `LOGIN_FAILURE`, `LOGOUT`, `ACCOUNT_LOCKED`

---

## POST /api/auth/forgot-password

Requests a password reset email. Always returns 200 to prevent email enumeration.

**Request body**:
```typescript
interface ForgotPasswordInput {
  email: string;
}
```

**Response 200**:
```typescript
interface ForgotPasswordResponse {
  message: "If that email exists, a reset link has been sent.";
}
```

**Side effect** (async via pg-boss): If email matches an active user, enqueue
`send-password-reset-email` job. Existing unused reset tokens for the user are invalidated.

**Audit event**: `PASSWORD_RESET_REQUESTED` (only if user found; no event if email unknown)

---

## POST /api/auth/reset-password

Validates reset token and sets a new password. Revokes all existing sessions.

**Request body**:
```typescript
interface ResetPasswordInput {
  token: string;          // Plaintext token from email URL
  newPassword: string;    // Must meet organisation's PasswordPolicy
}
```

**Response 200**:
```typescript
interface ResetPasswordResponse {
  message: "Password updated. You have been logged in.";
}
// Sets new session cookie; all other sessions revoked
```

**Error responses**:
- `400` — missing fields
- `404` — token not found, already used, or expired (`{ error: "TOKEN_INVALID" }`)
- `422` — password policy violation (`{ error: "POLICY_VIOLATION", unmet: string[] }`)

**Audit event**: `PASSWORD_RESET_COMPLETED`, `LOGOUT_ALL_DEVICES`

---

## POST /api/auth/verify-email

Validates email verification token and marks the user's email as verified.

**Request body**:
```typescript
interface VerifyEmailInput {
  token: string;  // Plaintext token from email URL
}
```

**Response 200**:
```typescript
interface VerifyEmailResponse {
  message: "Email verified.";
  emailVerifiedAt: string; // ISO 8601
}
```

**Error responses**:
- `404` — token not found, already used, or expired (`{ error: "TOKEN_INVALID" }`)

**Audit event**: `EMAIL_VERIFIED`
