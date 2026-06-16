# Implementation Plan: Authentication Module

**Branch**: `001-user-auth` | **Date**: 2026-06-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-user-auth/spec.md`

## Summary

Secure, low-friction authentication for OpsNext's multi-tenant SaaS CRM. Four user roles
(Owner, Admin, Manager, Sales Rep) log in via email/password or Google OAuth. Server-side
database sessions enable instant revocation across all devices. Async email delivery (password
reset, verification, invitations) is handled via pg-boss. Per-organisation password policies
are enforced at all credential flows.

Technical approach: NextAuth.js v5 with a Prisma database adapter (PostgreSQL) for server-side
sessions. The credentials provider handles email/password; the Google provider handles OAuth.
All auth emails are sent asynchronously via pg-boss + Resend. Rate limiting uses a PostgreSQL
LoginAttempt table (no Redis). bcrypt handles password hashing.

## Technical Context

**Language/Version**: TypeScript 5.x (`"strict": true`, no `any`)

**Primary Dependencies**:
- `next-auth@5` â€” credentials + Google OAuth providers
- `@auth/prisma-adapter` â€” NextAuth â†” Prisma session storage
- `@prisma/client` / `prisma` â€” ORM and migrations
- `bcryptjs` + `@types/bcryptjs` â€” password hashing (no native module needed)
- `resend` â€” transactional email (reset, verification, invitation)
- `pg-boss` â€” async job queue for email dispatch
- `ua-parser-js` + `@types/ua-parser-js` â€” device detection for session display
- `zod` â€” runtime validation for all request bodies
- `jest` + `@testing-library/react` â€” unit and integration tests
- `playwright` â€” E2E tests

**Storage**: PostgreSQL 16 â€” all auth data co-located (users, sessions, tokens, audit log)

**Testing**: Jest + Supertest (contract/integration against test PostgreSQL), Playwright (E2E)

**Target Platform**: Next.js 14 App Router on Vercel; PostgreSQL on Supabase or Railway

**Project Type**: Authentication module within a multi-tenant SaaS web application

**Performance Goals**:
- Login response: â‰¤2 s p95 (SC-001, Principle III)
- Google OAuth callback to dashboard: â‰¤3 s (SC-003)
- Password reset email in inbox: â‰¤60 s (SC-004)
- Audit log write latency: â‰¤5 s after event (SC-005)

**Constraints**:
- Server-side sessions mandatory â€” stateless JWT cannot be revoked for FR-010
- Rate limiting via PostgreSQL LoginAttempt table (no Redis â€” consistent with YAGNI)
- bcrypt cost factor â‰¥ 12; recalibrate if login p95 approaches 1.5 s
- Google OAuth only for SSO in v1; Microsoft deferred to v1.1
- MFA / 2FA out of scope for v1
- All auth emails dispatched asynchronously via pg-boss; never block the HTTP response

**Scale/Scope**: 100â€“1,000 users per organisation; tens of organisations initially

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

### Gate I â€” Zero Manual Data Entry âœ…

Google OAuth pre-fills name and avatar on first login â€” user provides only their org name.
Invitation acceptance pre-fills email from the invitation token â€” user sets only their password.

### Gate II â€” Every Customer Interaction Becomes Structured Memory âœ…

Every authentication event (login success/failure, logout, password reset, session revocation,
invitation sent/accepted) is written to AuditLogEntry within 5 s (SC-005, FR-015). No auth
event may silently succeed or fail without an audit record.

### Gate III â€” Response Time Under 2 Seconds âœ…

Login route â‰¤2 s p95: bcrypt cost 12 â‰ˆ 250â€“350 ms; remaining budget covers DB read + session
write. Google OAuth callback â‰¤3 s. Email dispatch offloaded to pg-boss â€” HTTP response returns
before email is sent.

### Gate IV â€” AI-First, CRM-Second âœ… (not applicable)

No AI actions in the authentication module.

### Gate V â€” Test-Driven Development âœ…

Contract tests for every API route written first (must fail). Integration tests for session
creation, revocation, rate limiting, and password policy enforcement written before service
code. E2E tests for all P1 journeys written before UI implementation.

### Gate VI â€” Security and Auditability âœ…

- Passwords hashed with bcrypt cost 12; stored in `User.hashedPassword` â€” never logged
- OAuth tokens managed by NextAuth + @auth/prisma-adapter; never exposed to application code
- Reset/verify/invite tokens stored as SHA-256 hashes; plaintext only in email, never stored
- Email enumeration prevented on login and password reset (FR-007)
- Account lockout after 5 failed attempts; lockout events audited (FR-005, FR-015)
- Full audit trail: AuditLogEntry with actor, org, IP, device, event type, timestamp

### Gate VII â€” Multi-Tenant Architecture âœ…

Every user record carries `organisationId`. NextAuth session is augmented with `organisationId`
and `role`. All downstream API routes validate `session.organisationId` matches the requested
resource. Integration tests include explicit cross-tenant access assertions (FR-016).

### Gate VIII â€” Human Approval for Critical AI Actions âœ… (not applicable)

No AI-driven actions in the authentication module.

### Gate IX â€” API-First Design âœ…

All API contracts defined in `specs/001-user-auth/contracts/` and TypeScript interfaces in
`src/types/auth.ts` and `src/types/next-auth.d.ts` before any implementation begins.

**Post-Phase-1 re-check**: Gate IX confirmed â€” all contracts defined in `contracts/` âœ…

## Project Structure

### Documentation (this feature)

```text
specs/001-user-auth/
â”œâ”€â”€ plan.md
â”œâ”€â”€ research.md
â”œâ”€â”€ data-model.md
â”œâ”€â”€ quickstart.md
â”œâ”€â”€ contracts/
â”‚   â”œâ”€â”€ auth.md
â”‚   â”œâ”€â”€ sessions.md
â”‚   â”œâ”€â”€ invitations.md
â”‚   â””â”€â”€ password-policy.md
â”œâ”€â”€ checklists/
â”‚   â””â”€â”€ requirements.md
â””â”€â”€ tasks.md
```

### Source Code (additions to repository root)

```text
src/
â”œâ”€â”€ app/
â”‚   â”œâ”€â”€ (auth)/
â”‚   â”‚   â”œâ”€â”€ login/page.tsx
â”‚   â”‚   â”œâ”€â”€ register/page.tsx
â”‚   â”‚   â”œâ”€â”€ forgot-password/page.tsx
â”‚   â”‚   â”œâ”€â”€ reset-password/[token]/page.tsx
â”‚   â”‚   â”œâ”€â”€ verify-email/[token]/page.tsx
â”‚   â”‚   â””â”€â”€ invite/[token]/page.tsx
â”‚   â”œâ”€â”€ (dashboard)/
â”‚   â”‚   â””â”€â”€ settings/security/page.tsx
â”‚   â””â”€â”€ api/
â”‚       â”œâ”€â”€ auth/
â”‚       â”‚   â”œâ”€â”€ [...nextauth]/route.ts
â”‚       â”‚   â”œâ”€â”€ register/route.ts
â”‚       â”‚   â”œâ”€â”€ forgot-password/route.ts
â”‚       â”‚   â”œâ”€â”€ reset-password/route.ts
â”‚       â”‚   â””â”€â”€ verify-email/route.ts
â”‚       â”œâ”€â”€ sessions/
â”‚       â”‚   â”œâ”€â”€ route.ts
â”‚       â”‚   â”œâ”€â”€ [id]/route.ts
â”‚       â”‚   â””â”€â”€ revoke-all/route.ts
â”‚       â””â”€â”€ admin/
â”‚           â”œâ”€â”€ users/invite/route.ts
â”‚           â”œâ”€â”€ users/invite/[id]/route.ts
â”‚           â”œâ”€â”€ users/invite/[id]/resend/route.ts
â”‚           â””â”€â”€ settings/password-policy/route.ts
â”œâ”€â”€ lib/
â”‚   â”œâ”€â”€ auth/
â”‚   â”‚   â”œâ”€â”€ config.ts         # NextAuth v5 config: providers, callbacks, events
â”‚   â”‚   â”œâ”€â”€ session.ts        # getServerSession helper + typed session access
â”‚   â”‚   â”œâ”€â”€ password.ts       # hashPassword, verifyPassword (bcrypt wrappers)
â”‚   â”‚   â”œâ”€â”€ tokens.ts         # generateToken, hashToken (reset / verify / invite)
â”‚   â”‚   â”œâ”€â”€ rate-limit.ts     # checkLoginAttempts, recordAttempt, clearAttempts
â”‚   â”‚   â””â”€â”€ policy.ts         # validatePasswordAgainstPolicy(password, policy)
â”‚   â”œâ”€â”€ email/
â”‚   â”‚   â”œâ”€â”€ client.ts         # Resend client singleton
â”‚   â”‚   â””â”€â”€ templates/
â”‚   â”‚       â”œâ”€â”€ verification.tsx
â”‚   â”‚       â”œâ”€â”€ password-reset.tsx
â”‚   â”‚       â””â”€â”€ invitation.tsx
â”‚   â””â”€â”€ queue/jobs/
â”‚       â”œâ”€â”€ send-verification-email.ts
â”‚       â”œâ”€â”€ send-password-reset-email.ts
â”‚       â””â”€â”€ send-invitation-email.ts
â”œâ”€â”€ types/
â”‚   â”œâ”€â”€ auth.ts               # RegisterInput, ForgotPasswordInput, ResetPasswordInput, etc.
â”‚   â”œâ”€â”€ session.ts            # SessionWithDevice, AuditEventType
â”‚   â””â”€â”€ next-auth.d.ts        # Module augmentation: adds organisationId + role to Session
â””â”€â”€ hooks/
    â””â”€â”€ useSession.ts         # Typed wrapper around next-auth/react useSession

tests/
â”œâ”€â”€ contract/
â”‚   â”œâ”€â”€ auth.register.test.ts
â”‚   â”œâ”€â”€ auth.login.test.ts
â”‚   â”œâ”€â”€ auth.password-reset.test.ts
â”‚   â””â”€â”€ sessions.test.ts
â”œâ”€â”€ integration/
â”‚   â”œâ”€â”€ auth.rate-limit.test.ts
â”‚   â”œâ”€â”€ auth.session-revocation.test.ts
â”‚   â”œâ”€â”€ auth.password-policy.test.ts
â”‚   â””â”€â”€ auth.cross-tenant.test.ts
â””â”€â”€ e2e/
    â”œâ”€â”€ register.spec.ts
    â”œâ”€â”€ login-email.spec.ts
    â”œâ”€â”€ login-google.spec.ts
    â””â”€â”€ password-reset.spec.ts
```

**Structure Decision**: Authentication logic is isolated in `src/lib/auth/` (pure TypeScript,
no React). NextAuth configuration in `src/lib/auth/config.ts` is the single source of truth
for providers, callbacks, and session shape. UI pages live in `src/app/(auth)/`. The
`src/types/next-auth.d.ts` module augmentation adds `organisationId` and `role` to the
NextAuth Session type so every API route receives them type-safely without casting.

## Complexity Tracking

> No constitution violations. All additions justified by spec requirements.

| Addition | Why Needed | Simpler Alternative Rejected Because |
|----------|------------|--------------------------------------|
| Database sessions (not JWT) | FR-010: instant revocation of any/all sessions | Stateless JWT: cannot revoke without a server-side blocklist â€” same DB requirement, less explicit |
| pg-boss for email dispatch | Gate III: login â‰¤2 s; bcrypt + DB write use most of budget; adding email send would exceed limit | Synchronous send in route handler: adds 500ms+ latency; email provider downtime blocks login |
| LoginAttempt table | FR-005: lock after 5 fails; must survive restarts and be consistent across Vercel instances | In-memory counter: resets on redeploy; inconsistent across multiple function instances |
| SHA-256 token hashing | Gate VI: plaintext reset/invite tokens must never be stored | Storing plaintext: DB breach exposes all pending tokens â†’ account takeover |

