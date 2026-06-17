---
description: "Task list for Authentication Module — 001-user-auth"
---

# Tasks: Authentication Module

**Input**: Design documents from `specs/001-user-auth/`

**Prerequisites**: plan.md ✅ spec.md ✅ research.md ✅ data-model.md ✅ contracts/ ✅ quickstart.md ✅

**Tests**: Tests are MANDATORY per Constitution Principle V (Test-Driven Development). Every
user story phase includes contract and integration tests that MUST be written first and MUST
fail before implementation begins.

**Organization**: Tasks grouped by user story for independent implementation and testing.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no shared dependency)
- **[Story]**: Which user story (US1–US7); omitted in Setup/Foundational/Polish phases
- Include exact file paths in every task description

---

## Phase 1: Setup

**Purpose**: Project scaffolding and tooling — no auth logic yet.

- [ ] T001 Initialize Next.js 14 project with TypeScript at repository root: `npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"`
- [ ] T002 Set `"strict": true` and `"noUncheckedIndexedAccess": true` in `tsconfig.json`
- [ ] T003 [P] Add `@typescript-eslint/no-explicit-any: "error"` rule to `.eslintrc.json`
- [ ] T004 [P] Install Prettier and add `.prettierrc` aligned with ESLint config
- [ ] T005 Install Prisma and initialize schema: `npm install prisma @prisma/client && npx prisma init`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure all user stories depend on. No story work begins until this phase is complete.

**⚠️ CRITICAL**: All Phase 3+ tasks depend on this phase completing first.

- [ ] T006 Write the full Prisma schema for all auth entities (Organisation, User, Account, Session, PasswordPolicy, PasswordResetToken, EmailVerificationToken, InvitationToken, LoginAttempt, AuditLogEntry) in `src/lib/db/schema.prisma` — see `data-model.md` for field definitions
- [ ] T007 Run `npx prisma migrate dev --name init-auth` to create all auth tables in the development database
- [ ] T008 [P] Create Prisma client singleton with query logging in development in `src/lib/db/client.ts`
- [ ] T009 Install NextAuth.js v5 and Prisma adapter: `npm install next-auth@5 @auth/prisma-adapter`
- [ ] T010 Create NextAuth v5 skeleton configuration (providers array empty, Prisma adapter wired, session strategy: "database") in `src/lib/auth/config.ts`
- [ ] T011 Create Next.js API route for NextAuth at `src/app/api/auth/[...nextauth]/route.ts` exporting GET and POST from `src/lib/auth/config.ts`
- [ ] T012 [P] Create TypeScript module augmentation for NextAuth Session type (add `organisationId: string`, `role: Role`) in `src/types/next-auth.d.ts`
- [ ] T013 [P] Create shared auth type definitions (RegisterInput, ForgotPasswordInput, ResetPasswordInput, PasswordPolicy, SessionSummary, AuditEventType enum) in `src/types/auth.ts` and `src/types/session.ts` — see `contracts/` for shapes
- [ ] T014 [P] Create Zod validation schemas matching all types in `src/types/` in `src/lib/validation/auth.ts`
- [ ] T015 [P] Implement `hashPassword(plain: string): Promise<string>` and `verifyPassword(plain, hash): Promise<boolean>` using bcryptjs (cost factor 12) in `src/lib/auth/password.ts`
- [ ] T016 [P] Implement `generateToken(): string` (32-byte crypto-random, URL-safe base64) and `hashToken(token: string): string` (SHA-256 hex) in `src/lib/auth/tokens.ts`
- [ ] T017 [P] Implement `validatePasswordAgainstPolicy(password: string, policy: PasswordPolicy): string[]` returning array of unmet rule names in `src/lib/auth/policy.ts`
- [ ] T018 [P] Install pg-boss and create singleton with error forwarding: `npm install pg-boss && create src/lib/queue/client.ts`
- [ ] T019 [P] Install Resend and create email client singleton: `npm install resend && create src/lib/email/client.ts`
- [ ] T020 Create structured JSON logging middleware `withLogging(handler)` that emits `{ requestId, userId, orgId, method, path, durationMs, statusCode }` to stdout in `src/lib/middleware/logging.ts`
- [ ] T021 Create `writeAuditLog(event: AuditEvent): Promise<void>` helper that writes to AuditLogEntry table in `src/lib/auth/audit.ts`
- [ ] T022 Create Next.js middleware (`src/middleware.ts`) that updates `Session.lastActiveAt` on every authenticated request and passes `organisationId` + `role` to the request context

**Checkpoint**: Foundation ready when `npx prisma migrate dev` succeeds, NextAuth route returns 200 on GET, and all utility functions have passing unit tests.

---

## Phase 3: User Story 1 — Organisation Owner Registers (Priority: P1) 🎯 MVP

**Goal**: A visitor can create a new organisation and owner account; lands in dashboard in < 2 min.

**Independent Test**: Register with a new email → arrive at `/dashboard` within 2 minutes; verification email queued; `User`, `Organisation`, and `PasswordPolicy` rows exist in DB.

### Tests for User Story 1 (TDD — write first, must FAIL before implementation)

- [ ] T023 [P] [US1] Write contract test for POST /api/auth/register: 201 with user+session cookie on valid input; 409 on duplicate email; 422 on policy violation — in `tests/contract/auth.register.test.ts`
- [ ] T024 [P] [US1] Write integration test: registration atomically creates Organisation, User (role=OWNER, status=ACTIVE), PasswordPolicy (defaults), and AuditLogEntry (EMAIL_VERIFICATION_SENT) — in `tests/integration/auth.register.test.ts`

### Implementation for User Story 1

- [ ] T025 [US1] Install react-email: `npm install @react-email/components` and create email verification template in `src/lib/email/templates/verification.tsx`
- [ ] T026 [US1] Create `send-verification-email` pg-boss job handler that calls Resend with the verification template in `src/lib/queue/jobs/send-verification-email.ts`
- [ ] T027 [US1] Implement POST /api/auth/register: validate RegisterInput (Zod), check email uniqueness, hash password, create Organisation + User + PasswordPolicy in DB transaction, enqueue verification email, return 201 with session — in `src/app/api/auth/register/route.ts`; wrap with `withLogging()`
- [ ] T028 [US1] Create Register page with controlled form (name, email, orgName, password, inline policy validation) in `src/app/(auth)/register/page.tsx`
- [ ] T029 [US1] Write E2E test: navigate to `/register`, fill form, submit, assert `/dashboard` loads within 120 s and `User` row exists in DB — in `tests/e2e/register.spec.ts`

**Checkpoint**: T023-T024 red → T025-T028 green → T029 passes end-to-end. User Story 1 independently complete.

---

## Phase 4: User Story 2 — Email/Password Login (Priority: P1)

**Goal**: Existing user logs in with email + password; dashboard in < 2 s; account locks after 5 failures.

**Independent Test**: Login with correct credentials → dashboard in < 2 s; wrong password 5× → lockout message and ACCOUNT_LOCKED audit event.

### Tests for User Story 2 (write first, must FAIL)

- [ ] T030 [P] [US2] Write contract test: credentials login returns session cookie in < 2 s; wrong password returns generic error; 6th attempt returns ACCOUNT_LOCKED — in `tests/contract/auth.login.test.ts`
- [ ] T031 [P] [US2] Write integration test: 5 LoginAttempt rows created on failures; `checkLoginAttempts` returns locked=true; `clearAttempts` resets counter — in `tests/integration/auth.rate-limit.test.ts`

### Implementation for User Story 2

- [ ] T032 [US2] Implement `checkLoginAttempts(email, ip)` and `recordAttempt(email, ip, success)` querying the `LoginAttempt` table with 15-minute rolling window in `src/lib/auth/rate-limit.ts`
- [ ] T033 [US2] Add credentials provider to NextAuth config in `src/lib/auth/config.ts`: call `checkLoginAttempts` → verify bcrypt hash → call `recordAttempt` → return user or null; add NextAuth `events.signIn` and `events.signOut` handlers to call `writeAuditLog`
- [ ] T034 [US2] Create Login page with email/password form and error display in `src/app/(auth)/login/page.tsx`
- [ ] T035 [US2] Write E2E test: fill login form → assert dashboard URL within 2 s; test failed login message; test lockout message on 6th attempt — in `tests/e2e/login-email.spec.ts`

**Checkpoint**: T030-T031 red → T032-T034 green → T035 E2E passes. Stories 1 and 2 independently testable.

---

## Phase 5: User Story 3 — Google OAuth Login (Priority: P1)

**Goal**: User clicks "Continue with Google", authorises, lands in dashboard in < 3 s; existing email/password account linked automatically.

**Independent Test**: Complete Google OAuth flow → dashboard within 3 s; `Account` row with `provider="google"` exists; if email already had password account, both providers linked.

### Tests for User Story 3 (write first, must FAIL)

- [ ] T036 [P] [US3] Write integration test: NextAuth Google callback with existing email links Account to User; `Account` table has 2 rows for the user; LOGIN_SUCCESS audit event written — in `tests/integration/auth.google.test.ts`

### Implementation for User Story 3

- [ ] T037 [US3] Add Google provider to NextAuth config in `src/lib/auth/config.ts` with `allowDangerousEmailAccountLinking: true`; add callback `signIn` to handle new-email-no-account case (redirect to org-create or invitation prompt)
- [ ] T038 [US3] Add "Continue with Google" button to Login page and Register page in `src/app/(auth)/login/page.tsx` and `src/app/(auth)/register/page.tsx`
- [ ] T039 [US3] Write E2E test (stubbed Google OAuth): assert Google callback redirects to dashboard; assert account linking banner shown on first Google login — in `tests/e2e/login-google.spec.ts`

**Checkpoint**: T036 red → T037-T038 green → T039 E2E passes. P1 stories (US1, US2, US3) all independently testable.

---

## Phase 6: User Story 4 — Password Reset (Priority: P2)

**Goal**: User requests reset email; link arrives within 60 s; sets new password; all sessions revoked; link single-use.

**Independent Test**: Submit forgot-password for registered email → email in inbox within 60 s → click link → set password → login with new password succeeds; old sessions rejected.

### Tests for User Story 4 (write first, must FAIL)

- [ ] T040 [P] [US4] Write contract test: POST /api/auth/forgot-password always returns 200 (no enumeration); POST /api/auth/reset-password returns 404 on expired/used token, 422 on policy violation, 200 on success — in `tests/contract/auth.password-reset.test.ts`
- [ ] T041 [P] [US4] Write integration test: `PasswordResetToken.tokenHash` is SHA-256 (not plaintext); second request invalidates first token; used token rejected on second use — in `tests/integration/auth.password-reset.test.ts`

### Implementation for User Story 4

- [ ] T042 [US4] Create password reset email template in `src/lib/email/templates/password-reset.tsx`
- [ ] T043 [US4] Create `send-password-reset-email` pg-boss job in `src/lib/queue/jobs/send-password-reset-email.ts`
- [ ] T044 [US4] Implement POST /api/auth/forgot-password: lookup user by email, generate+hash token, invalidate previous tokens, enqueue email job, always return 200 — in `src/app/api/auth/forgot-password/route.ts`
- [ ] T045 [US4] Implement POST /api/auth/reset-password: hash incoming token, lookup by hash, check expiry+usedAt, validate password policy, update User.hashedPassword, mark token used, revoke all sessions, create new session, write audit log — in `src/app/api/auth/reset-password/route.ts`
- [ ] T046 [US4] Create Forgot Password page in `src/app/(auth)/forgot-password/page.tsx`
- [ ] T047 [US4] Create Reset Password page (reads token from URL, shows policy-aware form) in `src/app/(auth)/reset-password/[token]/page.tsx`
- [ ] T048 [US4] Write E2E test: request reset → check DB for token → submit new password → verify old password fails and new password succeeds — in `tests/e2e/password-reset.spec.ts`

**Checkpoint**: T040-T041 red → T042-T047 green → T048 E2E passes. US4 independently testable.

---

## Phase 7: User Story 5 — Admin Invites Team Member (Priority: P2)

**Goal**: Admin invites new user by email; invitation email arrives within 60 s; invitee sets password and joins the org with the assigned role.

**Independent Test**: POST /api/admin/users/invite → invitation email queued → accept invitation → new user in DB with correct role and org; AuditLogEntry INVITATION_ACCEPTED written.

### Tests for User Story 5 (write first, must FAIL)

- [ ] T049 [P] [US5] Write contract test: invite returns 201; duplicate pending invite returns 409; cancel returns 200; resend creates new token — in `tests/contract/invitations.test.ts`
- [ ] T050 [P] [US5] Write integration test: InvitationToken stored as SHA-256 hash; expired token rejected on acceptance; accepted token marked with acceptedAt — in `tests/integration/auth.invitation.test.ts`

### Implementation for User Story 5

- [ ] T051 [US5] Create invitation email template in `src/lib/email/templates/invitation.tsx`
- [ ] T052 [US5] Create `send-invitation-email` pg-boss job in `src/lib/queue/jobs/send-invitation-email.ts`
- [ ] T053 [US5] Implement POST /api/admin/users/invite: verify caller is OWNER/ADMIN, check no existing user/pending invite, generate+hash token, enqueue email, write INVITATION_SENT audit log — in `src/app/api/admin/users/invite/route.ts`
- [ ] T054 [US5] Implement DELETE /api/admin/users/invite/[id]: verify ownership, set revokedAt, write INVITATION_CANCELLED audit log — in `src/app/api/admin/users/invite/[id]/route.ts`
- [ ] T055 [US5] Implement POST /api/admin/users/invite/[id]/resend: cancel old token, generate new one, enqueue new email — in `src/app/api/admin/users/invite/[id]/resend/route.ts`
- [ ] T056 [US5] Implement POST /api/auth/accept-invitation: hash incoming token, lookup + validate expiry/revoked, validate password policy, create User (status=ACTIVE), set acceptedAt, write INVITATION_ACCEPTED audit log, create session — in `src/app/api/auth/accept-invitation/route.ts`
- [ ] T057 [US5] Create Accept Invitation page (pre-fills email from invitation, shows name+password form) in `src/app/(auth)/invite/[token]/page.tsx`

**Checkpoint**: T049-T050 red → T051-T057 green → new invited user appears in Admin users list. US5 independently testable.

---

## Phase 8: User Story 6 — Session Management (Priority: P3)

**Goal**: Authenticated user views active sessions with device info; revokes any session or all others; revoked devices are immediately kicked out.

**Independent Test**: Login from 2 browsers → GET /api/sessions returns both with `isCurrent` flag → DELETE /api/sessions/[id] → second browser's next request returns 401.

### Tests for User Story 6 (write first, must FAIL)

- [ ] T058 [P] [US6] Write contract test: GET /api/sessions returns SessionSummary list with isCurrent; DELETE /api/sessions/[id] returns 403 for wrong user; POST /api/sessions/revoke-all returns revokedCount — in `tests/contract/sessions.test.ts`
- [ ] T059 [P] [US6] Write integration test: after revoke-all, only current session has revokedAt=null; SESSION_REVOKED and LOGOUT_ALL_DEVICES audit events written — in `tests/integration/auth.session-revocation.test.ts`

### Implementation for User Story 6

- [ ] T060 [US6] Implement GET /api/sessions: query Sessions where userId=current and revokedAt=null and expiresAt>now, map to SessionSummary (device, location, isCurrent) — in `src/app/api/sessions/route.ts`
- [ ] T061 [US6] Implement DELETE /api/sessions/[id]: verify session.userId=caller, set revokedAt=now, write SESSION_REVOKED audit log — in `src/app/api/sessions/[id]/route.ts`
- [ ] T062 [US6] Implement POST /api/sessions/revoke-all: set revokedAt=now on all sessions except current sessionToken, write LOGOUT_ALL_DEVICES audit log, return revokedCount — in `src/app/api/sessions/revoke-all/route.ts`
- [ ] T063 [US6] Create Security Settings page: list sessions (device, location, last active, Revoke button, current badge), "Log out from all devices" button — in `src/app/(dashboard)/settings/security/page.tsx`
- [ ] T064 [US6] Create `useSession` typed hook (wraps `next-auth/react useSession`, adds `organisationId` and `role`) in `src/hooks/useSession.ts`

**Checkpoint**: T058-T059 red → T060-T064 green → revoked session cannot access any API route. US6 independently testable.

---

## Phase 9: User Story 7 — Password Policy Admin (Priority: P3)

**Goal**: Admin sets org-level password requirements; new registrations and resets enforce the updated policy immediately; existing sessions not disrupted.

**Independent Test**: PUT /api/admin/settings/password-policy with minLength=12 → registration with 8-char password returns 422 with unmet=["minLength"]; SALES_REP caller returns 403.

### Tests for User Story 7 (write first, must FAIL)

- [ ] T065 [P] [US7] Write contract test: GET /api/admin/settings/password-policy returns PasswordPolicy; PUT returns 403 for non-admin; PUT with minLength=5 returns 400; valid PUT returns updated policy — in `tests/contract/password-policy.test.ts`
- [ ] T066 [P] [US7] Write integration test: after PUT minLength=12, registration with 8-char password returns 422; PASSWORD_POLICY_UPDATED audit entry contains before/after values — in `tests/integration/auth.password-policy.test.ts`

### Implementation for User Story 7

- [ ] T067 [US7] Implement GET /api/admin/settings/password-policy: any authenticated role; return org's PasswordPolicy — in `src/app/api/admin/settings/password-policy/route.ts`
- [ ] T068 [US7] Implement PUT /api/admin/settings/password-policy: verify OWNER/ADMIN role, validate input (minLength 8–32), update PasswordPolicy, write PASSWORD_POLICY_UPDATED audit log with before/after — in `src/app/api/admin/settings/password-policy/route.ts`
- [ ] T069 [US7] Create Password Policy admin UI section (minLength slider, checkboxes, save button, current-policy display) in `src/app/(dashboard)/admin/settings/page.tsx`

**Checkpoint**: T065-T066 red → T067-T069 green → updated policy enforced on next registration attempt. US7 independently testable.

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Security hardening, observability, email verification, and full test suite validation.

- [ ] T070 [P] Write cross-tenant isolation tests: create users in 2 orgs; assert that org-A session token returns 401/403 on org-B session/invite/policy endpoints — in `tests/integration/auth.cross-tenant.test.ts`
- [ ] T071 Implement POST /api/auth/verify-email: hash token, lookup + validate, set User.emailVerifiedAt, write EMAIL_VERIFIED audit log — in `src/app/api/auth/verify-email/route.ts`
- [ ] T072 Create Email Verification page that calls POST /api/auth/verify-email with token from URL — in `src/app/(auth)/verify-email/[token]/page.tsx`
- [ ] T073 [P] Implement GET /api/health returning `{ status: "ok", db: "ok"|"error", queue: "ok"|"error" }` in `src/app/api/health/route.ts`
- [ ] T074 [P] Add nightly pg-boss scheduled job to delete LoginAttempt rows older than 24 hours — register in `src/lib/queue/client.ts`
- [ ] T075 [P] Run full Playwright E2E suite (`npx playwright test`) and resolve any regressions across all 4 E2E specs
- [ ] T076 [P] Validate all 20 AuditEventType entries are emitted by running each quickstart.md scenario and querying AuditLogEntry

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 — BLOCKS all user stories
- **US1 (Phase 3)**: Depends on Phase 2 — no story dependencies
- **US2 (Phase 4)**: Depends on Phase 2 — no story dependencies
- **US3 (Phase 5)**: Depends on Phase 2 — no story dependencies
- **US4 (Phase 6)**: Depends on Phase 2 — no story dependencies
- **US5 (Phase 7)**: Depends on Phase 2 — no story dependencies
- **US6 (Phase 8)**: Depends on Phase 2 — no story dependencies
- **US7 (Phase 9)**: Depends on Phase 2 — no story dependencies (US1 provides PasswordPolicy table)
- **Polish (Phase 10)**: Depends on all user story phases

### Within Each Phase

1. **Tests first**: Write test tasks (T0XX marked [P]) → confirm they FAIL
2. **Service/helper layer**: Create pg-boss jobs, email templates, lib/ helpers
3. **API route**: Implement route handler using the helpers
4. **UI page**: Build the React page that calls the API
5. **E2E test**: Write and run end-to-end validation

### Parallel Opportunities

Within Phase 2 (Foundational), all [P] tasks (T008, T012-T016, T018-T020) can run simultaneously.

Within each User Story phase, contract test and integration test tasks [P] can run together.

---

## Parallel Example: Phase 2 Foundational

```
Parallel group A (different files, no dependency):
  T008 Prisma client singleton           → src/lib/db/client.ts
  T012 NextAuth type augmentation        → src/types/next-auth.d.ts
  T013 Auth TypeScript types             → src/types/auth.ts, session.ts
  T014 Zod validation schemas            → src/lib/validation/auth.ts
  T015 bcrypt password utilities         → src/lib/auth/password.ts
  T016 SHA-256 token utilities           → src/lib/auth/tokens.ts
  T017 Password policy validator         → src/lib/auth/policy.ts
  T018 pg-boss client singleton          → src/lib/queue/client.ts
  T019 Resend email client               → src/lib/email/client.ts
  T020 withLogging() middleware          → src/lib/middleware/logging.ts

Sequential (depends on T006/T007):
  T010 NextAuth config (needs Prisma adapter)
  T011 NextAuth API route (needs T010)
  T021 writeAuditLog helper (needs T006 schema)
  T022 Session lastActiveAt middleware (needs T010)
```

---

## Implementation Strategy

### MVP First (P1 User Stories Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: US1 — Registration → **STOP and validate independently**
4. Complete Phase 4: US2 — Email Login → **STOP and validate independently**
5. Complete Phase 5: US3 — Google Login → **STOP and validate independently**
6. Deploy / demo with 3 P1 stories — users can sign up and log in

### Incremental Delivery

- P1 complete → users can register, log in (email + Google) → deploy to staging
- P2 complete (US4 + US5) → teams can reset passwords and invite members → deploy
- P3 complete (US6 + US7) → users manage sessions; admins configure policy → deploy
- Polish → audit log verified, email verification live, cross-tenant tests green → production-ready

### Parallel Team Strategy

Once Phase 2 (Foundational) is complete:
- Developer A: US1 + US2 (registration and login — share session handling)
- Developer B: US3 (Google OAuth — isolated provider config change)
- Developer C: US4 (password reset — isolated token flow)

---

## Notes

- `[P]` = parallelizable with other `[P]` tasks in same phase (different files, no conflict)
- Story labels `[US1]`–`[US7]` map directly to user stories in `specs/001-user-auth/spec.md`
- All tests must be WRITTEN and FAILING before their corresponding implementation tasks start (Constitution Principle V)
- Every API route must call `withLogging()` from `src/lib/middleware/logging.ts` (Constitution Principle VI)
- Every write operation must call `writeAuditLog()` (Constitution Principle VI, FR-015)
- Every API route must validate `session.organisationId` matches the resource being accessed (Constitution Principle VII, FR-016)
- Refer to `specs/001-user-auth/quickstart.md` for manual validation scenarios for each story
