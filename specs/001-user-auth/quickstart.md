# Quickstart Validation Guide: Authentication Module

**Feature**: 001-user-auth | **Date**: 2026-06-16

This guide validates that the authentication module works end-to-end. It covers the minimum
setup needed to run tests and manually verify each P1 user journey. Do not duplicate contract
or data model details — refer to the relevant files in this spec directory.

---

## Prerequisites

1. **PostgreSQL 16** running locally or accessible via `DATABASE_URL`
2. **Google OAuth credentials** — create a project at console.cloud.google.com:
   - Authorised redirect URI: `http://localhost:3000/api/auth/callback/google`
   - Note the Client ID and Client Secret
3. **Resend API key** — free tier at resend.com (used for reset/verification/invitation emails)
4. **Node.js 20 LTS** and `npm`

---

## Environment Setup

Create `.env.local` at the project root:

```
DATABASE_URL=postgresql://user:password@localhost:5432/opsnext_dev
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=<generate with: openssl rand -base64 32>
GOOGLE_CLIENT_ID=<from Google Console>
GOOGLE_CLIENT_SECRET=<from Google Console>
RESEND_API_KEY=re_<your key>
```

For tests, create `.env.test`:

```
DATABASE_URL=postgresql://user:password@localhost:5432/opsnext_test
NEXTAUTH_SECRET=test-secret-not-for-production
```

---

## Setup Commands

```bash
# Install dependencies
npm ci

# Run database migrations
npx prisma migrate dev

# Seed default password policy for test org (test helper)
npx prisma db seed
```

---

## Running Tests

### Contract tests (API shape validation)

```bash
npx jest tests/contract/auth.register.test.ts
npx jest tests/contract/auth.login.test.ts
npx jest tests/contract/auth.password-reset.test.ts
npx jest tests/contract/sessions.test.ts
```

**Expected**: All tests fail before implementation. Each test file should describe expected
request/response shapes from the contracts in `contracts/`.

### Integration tests

```bash
npx jest tests/integration/auth.rate-limit.test.ts
npx jest tests/integration/auth.session-revocation.test.ts
npx jest tests/integration/auth.password-policy.test.ts
npx jest tests/integration/auth.cross-tenant.test.ts
```

**Critical**: `auth.cross-tenant.test.ts` must verify that Session A from Org A cannot
access any resource belonging to Org B. This test must be written first and must fail until
the organisationId filter is in place on all API routes.

### E2E tests (requires running app)

```bash
# Start the dev server first
npm run dev

# Run E2E tests
npx playwright test tests/e2e/register.spec.ts
npx playwright test tests/e2e/login-email.spec.ts
npx playwright test tests/e2e/login-google.spec.ts
npx playwright test tests/e2e/password-reset.spec.ts
```

---

## Manual Validation Scenarios

### Scenario 1 — New Organisation Registration (US1, P1)

1. Open `http://localhost:3000/register`
2. Fill in: Name, Work Email, Organisation Name, Password (meets default policy)
3. Click Register
4. **Expected**: Dashboard loads within 2 seconds. User is logged in as Owner.
5. Check inbox — verification email arrives within 60 seconds
6. Check PostgreSQL: `SELECT * FROM "User" WHERE email = '<your email>';`
   — `status = 'ACTIVE'`, `emailVerifiedAt = NULL` (not yet verified)
7. Check AuditLogEntry: `SELECT * FROM "AuditLogEntry" ORDER BY "createdAt" DESC LIMIT 5;`
   — should see `EMAIL_VERIFICATION_SENT`

**Failure indicators**: Registration takes > 2 s; no verification email; user not in DB.

---

### Scenario 2 — Email/Password Login (US2, P1)

1. Log out from any active session
2. Go to `http://localhost:3000/login`
3. Enter registered email and password → Submit
4. **Expected**: Dashboard loads within 2 seconds
5. Check AuditLogEntry: `LOGIN_SUCCESS` event with correct IP and user agent

**Rate-limit sub-scenario**:
1. Enter correct email + wrong password 5 times
2. **Expected**: 6th attempt returns "Account locked" message
3. Check PostgreSQL: `SELECT COUNT(*) FROM "LoginAttempt" WHERE email = '<email>' AND success = false;`
   — should show 5 rows within the last 15 minutes
4. Check AuditLogEntry: `ACCOUNT_LOCKED` event

---

### Scenario 3 — Google OAuth Login (US3, P1)

1. Go to `http://localhost:3000/login` → click "Continue with Google"
2. Select a Google account
3. **Expected**: Dashboard loads within 3 seconds after Google callback
4. Check DB: `SELECT * FROM "Account" WHERE provider = 'google';`
   — row with the Google sub claim appears
5. If same email already had email/password account: check `Account` table has two rows for the user
   (provider = 'credentials' and provider = 'google')

---

### Scenario 4 — Password Reset (US4, P2)

1. Go to `http://localhost:3000/forgot-password`
2. Enter registered email → Submit
3. **Expected**: "If that email exists, a reset link has been sent" message shown
4. Check inbox — email arrives within 60 seconds with a reset link
5. Click the link → set new password → Submit
6. **Expected**: Logged in with new session; all previous sessions revoked
7. Try the old password: **Expected**: Login fails
8. Check AuditLogEntry: `PASSWORD_RESET_REQUESTED`, `PASSWORD_RESET_COMPLETED`, `LOGOUT_ALL_DEVICES`

**Edge case — expired token**:
1. Request reset, wait 61 minutes (or manually set `expiresAt` to past in DB)
2. Click the link → **Expected**: "Link expired or already used" error

**Edge case — unknown email**:
1. Submit reset for `nonexistent@example.com`
2. **Expected**: Same "If that email exists…" message; no email sent; no audit event

---

### Scenario 5 — Admin Invites a Team Member (US5, P2)

1. Log in as Owner or Admin
2. Go to Admin → Users → Invite
3. Enter a new email + select role SALES_REP → Send
4. **Expected**: "Invitation sent" confirmation; invitation appears in pending list
5. Check inbox — invitation email arrives within 60 seconds
6. Click invitation link → set name + password → Activate
7. **Expected**: Logged in as Sales Rep in the same organisation
8. Log in as Admin → verify new user appears in Users list with correct role
9. Check AuditLogEntry: `INVITATION_SENT`, `INVITATION_ACCEPTED`

---

### Scenario 6 — Session Management (US6, P3)

1. Log in from Browser A (Chrome) and Browser B (Firefox)
2. In Browser A → Settings → Security
3. **Expected**: Two sessions listed; Browser A is marked as current
4. Click Revoke on Browser B's session
5. Reload Browser B → **Expected**: Redirected to login
6. Check AuditLogEntry: `SESSION_REVOKED`

**Logout from all devices**:
1. Log in from 3 browsers
2. In Browser A → "Log out from all devices"
3. **Expected**: Browsers B and C are kicked out; Browser A remains logged in
4. `revokedCount` in response = 2

---

### Scenario 7 — Password Policy Enforcement (US7, P3)

1. Log in as Admin → Settings → Security → Password Policy
2. Set minLength = 12, requireSpecial = true → Save
3. Log out → Forgot Password → request reset for any user
4. On reset page, enter an 8-character password without special character
5. **Expected**: Inline validation error listing unmet requirements before submit
6. Enter a 13-character password with a special character → Submit
7. **Expected**: Success; logged in with new session

---

## Audit Log Verification (Gate VI)

After each scenario, verify the audit log is complete:

```sql
SELECT "eventType", "actorUserId", "ipAddress", "createdAt"
FROM "AuditLogEntry"
WHERE "organisationId" = '<your org id>'
ORDER BY "createdAt" DESC
LIMIT 20;
```

Every authentication event from the scenarios above must appear within 5 seconds (SC-005).

---

## Cross-Tenant Isolation Check (Gate VII)

1. Register two separate organisations: Org A and Org B
2. Log in as Org A user; note the session cookie value
3. Manually craft a request to `GET /api/sessions` with Org A's session cookie
4. **Expected**: Only Org A's sessions returned — Org B sessions never appear
5. Run: `npx jest tests/integration/auth.cross-tenant.test.ts`
6. **Expected**: All cross-tenant access assertions pass
