# Research: Authentication Module

**Feature**: 001-user-auth | **Date**: 2026-06-16

## Decision 1: Session Strategy

**Decision**: Database sessions via `@auth/prisma-adapter` (not stateless JWT)

**Rationale**: FR-010 requires instant revocation of any specific session or all sessions.
Stateless JWT tokens cannot be invalidated without a server-side blocklist — which adds the
same database dependency anyway. Database sessions via Prisma give us revocation, device
metadata storage, and the ability to list active sessions (FR-009) with no added complexity.

**Alternatives considered**:
- Stateless JWT: faster reads (no DB lookup per request) but revocation requires a blocklist
  table — effectively the same as database sessions but with worse semantics
- Redis-backed sessions: fast, but violates the no-Redis YAGNI principle; our PostgreSQL
  instance is sufficient for auth session loads at initial scale

---

## Decision 2: Password Hashing Algorithm

**Decision**: `bcryptjs` at cost factor 12

**Rationale**: bcrypt is the NextAuth.js v5 default for the credentials provider, well-audited,
and the pure-JS `bcryptjs` package requires no native module — critical for Vercel deployment.
Cost factor 12 gives ~250–350 ms hash time on modern hardware, staying under the 2 s login
budget while providing strong resistance to offline brute-force attacks.

**Alternatives considered**:
- Argon2 (via `@node-rs/argon2`): superior algorithm but requires native bindings that can
  fail during Vercel cold starts; defer to v1.1 if bcrypt security posture is questioned
- PBKDF2 (Node built-in): supported natively but slower to reconfigure and less standard in
  the Next.js ecosystem

---

## Decision 3: Transactional Email Provider

**Decision**: Resend (`resend` npm package)

**Rationale**: Resend is TypeScript-first, has a simple REST API with an official SDK, and
offers a generous free tier (100 emails/day) sufficient for initial launch. It supports React
email templates (react-email) which aligns with the TypeScript stack. Deliverability is
competitive with SendGrid for transactional email.

**Alternatives considered**:
- SendGrid: widely used but more complex API surface; pricing less favourable at low volumes
- Postmark: excellent deliverability but no native TypeScript SDK; REST-only
- Nodemailer + SMTP: free but requires self-managed SMTP relay; deliverability issues without
  additional configuration; adds operational burden

---

## Decision 4: Rate Limiting for Login Attempts

**Decision**: PostgreSQL `LoginAttempt` table with a count query per email + IP

**Rationale**: Consistent across all Vercel function instances (stateless deployment), survives
server restarts, zero additional infrastructure. A simple table of `(email, ipAddress, createdAt,
success)` allows querying failed attempts in the last 15 minutes. This is sufficient for FR-005
(lock after 5 failures). Cleanup via pg-boss scheduled job nightly.

**Alternatives considered**:
- In-memory counter: resets on every deployment/cold start; inconsistent across instances
- Redis rate limiter (ioredis / upstash): would solve the problem but violates YAGNI — adds
  Redis infrastructure cost and operational complexity for a simple counter

---

## Decision 5: Token Strategy for Reset / Verification / Invitation Links

**Decision**: Cryptographically random 32-byte URL-safe token; stored as SHA-256 hash in DB

**Rationale**: The plaintext token is sent only in the email URL. Only the SHA-256 hash is
stored in the database. If the database is compromised, stored hashes cannot be used to
generate valid links. Tokens are single-use and time-limited (60 min for reset, 7 days for
invite/verify) enforced at lookup time.

**Alternatives considered**:
- Storing plaintext tokens: simpler but DB breach exposes all pending tokens → account takeover
- Signed JWT as token: heavier, no benefit over random token for single-use links

---

## Decision 6: Google OAuth Integration Approach

**Decision**: NextAuth.js v5 Google provider with `allowDangerousEmailAccountLinking: true`

**Rationale**: When a user has an existing email/password account and signs in with Google
using the same email, NextAuth must link the OAuth account to the existing user. The
`allowDangerousEmailAccountLinking` option enables this. Despite the name, it is safe when
we verify that the Google token is valid (which NextAuth does automatically) and when email
verification is enforced by Google (Google accounts always have verified emails).

**Alternatives considered**:
- Disable account linking (separate accounts per provider): breaks the UX — users who sign up
  via email and later try Google would see "account not found" errors
- Custom OAuth callback with manual linking logic: more control but duplicates NextAuth's
  built-in linking; unnecessary complexity

---

## Decision 7: Email Template Rendering

**Decision**: `@react-email/components` for HTML email templates

**Rationale**: React Email provides a small set of cross-client HTML email primitives (Html,
Body, Button, Link, Text) that render reliably in Gmail, Outlook, and Apple Mail. Templates
are TypeScript React components, consistent with the stack. Resend renders them server-side.

**Alternatives considered**:
- Plain HTML strings: error-prone, no type safety, difficult to maintain
- MJML: powerful but requires a compile step and adds a non-TypeScript tool to the chain
