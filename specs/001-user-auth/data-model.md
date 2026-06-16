# Data Model: Authentication Module

**Feature**: 001-user-auth | **Date**: 2026-06-16

All entities live in the shared PostgreSQL database. Prisma schema fragments are shown for
precision; the canonical source is `src/lib/db/schema.prisma`.

---

## Entity: Organisation

Represents a tenant. Every user and all CRM data belongs to exactly one organisation.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| name | String | NOT NULL | Display name of the organisation |
| plan | String | NOT NULL, default "starter" | Subscription plan identifier |
| createdAt | DateTime | NOT NULL, default now() | |
| updatedAt | DateTime | NOT NULL, auto-updated | |

**Relationships**: has many `User`, `PasswordPolicy`, `Session` (via User), `AuditLogEntry`

---

## Entity: User

Represents an authenticated person within one organisation.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| email | String | UNIQUE per org | |
| name | String | NOT NULL | |
| role | Enum (Role) | NOT NULL | Owner / Admin / Manager / SalesRep |
| status | Enum (UserStatus) | NOT NULL, default INVITED | Active / Invited / Deactivated |
| hashedPassword | String | NULLABLE | Null for pure-OAuth users |
| emailVerifiedAt | DateTime | NULLABLE | Set when verification link is clicked |
| lastLoginAt | DateTime | NULLABLE | Updated on every successful login |
| createdAt | DateTime | NOT NULL, default now() | |
| updatedAt | DateTime | NOT NULL, auto-updated | |
| organisationId | String | FK → Organisation.id | |

**Unique constraint**: `(email, organisationId)`

**Enums**:
```
Role: OWNER | ADMIN | MANAGER | SALES_REP
UserStatus: ACTIVE | INVITED | DEACTIVATED
```

**State transitions**:
```
INVITED → ACTIVE     (invitation accepted, password set)
ACTIVE  → DEACTIVATED (admin deactivates account)
DEACTIVATED → ACTIVE  (admin reactivates — v1.1)
```

**Relationships**: has many `Session`, `Account` (OAuth), `AuditLogEntry`, `InvitationToken` (sent by)

---

## Entity: Account (NextAuth OAuth accounts)

Stores OAuth provider links for a user. Managed by `@auth/prisma-adapter`.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| userId | String | FK → User.id | |
| type | String | NOT NULL | "oauth" |
| provider | String | NOT NULL | "google" |
| providerAccountId | String | NOT NULL | Google sub claim |
| access_token | String | NULLABLE | Encrypted at rest |
| refresh_token | String | NULLABLE | Encrypted at rest |
| expires_at | Int | NULLABLE | Unix timestamp |
| token_type | String | NULLABLE | |
| scope | String | NULLABLE | |
| id_token | String | NULLABLE | |

**Unique constraint**: `(provider, providerAccountId)`

---

## Entity: Session

Server-side session record. One row per active login.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| sessionToken | String | UNIQUE | Opaque token stored in cookie |
| userId | String | FK → User.id | |
| deviceType | String | NULLABLE | e.g., "Desktop", "Mobile" |
| browser | String | NULLABLE | e.g., "Chrome 124" |
| os | String | NULLABLE | e.g., "macOS 14" |
| ipAddress | String | NULLABLE | IPv4 or IPv6 |
| approximateLocation | String | NULLABLE | City, Country (from IP) |
| createdAt | DateTime | NOT NULL, default now() | |
| lastActiveAt | DateTime | NOT NULL | Updated on each authenticated request |
| expiresAt | DateTime | NOT NULL | 30 days (remember me) or session end |
| revokedAt | DateTime | NULLABLE | Set when session is revoked |

**Index**: `userId` for listing sessions; `sessionToken` for lookup

---

## Entity: PasswordPolicy

Per-organisation password requirements. Created with defaults on org registration.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| organisationId | String | FK → Organisation.id, UNIQUE | One policy per org |
| minLength | Int | NOT NULL, default 8 | Range: 8–32 |
| requireUppercase | Boolean | NOT NULL, default false | |
| requireNumber | Boolean | NOT NULL, default false | |
| requireSpecial | Boolean | NOT NULL, default false | |
| updatedAt | DateTime | NOT NULL, auto-updated | |

---

## Entity: PasswordResetToken

Single-use token for password reset flow. Hash stored; plaintext only in email.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| userId | String | FK → User.id | |
| tokenHash | String | UNIQUE | SHA-256 of the plaintext token |
| expiresAt | DateTime | NOT NULL | 60 minutes from creation |
| usedAt | DateTime | NULLABLE | Set on redemption; prevents reuse |
| createdAt | DateTime | NOT NULL, default now() | |

**Validation rule**: On redemption, check `usedAt IS NULL AND expiresAt > NOW()`

---

## Entity: EmailVerificationToken

Single-use token for verifying a user's email address.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| userId | String | FK → User.id | |
| tokenHash | String | UNIQUE | SHA-256 of the plaintext token |
| expiresAt | DateTime | NOT NULL | 7 days from creation |
| usedAt | DateTime | NULLABLE | Set when email is verified |
| createdAt | DateTime | NOT NULL, default now() | |

---

## Entity: InvitationToken

Tracks pending user invitations sent by an admin.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| invitedEmail | String | NOT NULL | Email the invitation was sent to |
| role | Enum (Role) | NOT NULL | Role to assign on acceptance |
| invitedByUserId | String | FK → User.id | Admin who sent the invite |
| organisationId | String | FK → Organisation.id | |
| tokenHash | String | UNIQUE | SHA-256 of the plaintext token |
| expiresAt | DateTime | NOT NULL | 7 days from creation |
| acceptedAt | DateTime | NULLABLE | Set when invitation is accepted |
| revokedAt | DateTime | NULLABLE | Set when admin cancels |
| createdAt | DateTime | NOT NULL, default now() | |

**Unique constraint**: `(invitedEmail, organisationId)` where `acceptedAt IS NULL AND revokedAt IS NULL`
(only one pending invitation per email per org at a time)

---

## Entity: LoginAttempt

Rate-limiting table for failed login attempts. Cleaned up nightly via pg-boss.

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| email | String | NOT NULL | Normalised to lowercase |
| ipAddress | String | NOT NULL | |
| success | Boolean | NOT NULL | false = failed attempt |
| createdAt | DateTime | NOT NULL, default now() | |

**Query for rate limiting**: count rows where `email = ? AND success = false AND createdAt > NOW() - INTERVAL '15 minutes'`

**Index**: `(email, createdAt)` for fast rate-limit queries

---

## Entity: AuditLogEntry

Immutable append-only log of all authentication events (FR-015, Gate VI).

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | String (cuid) | PK | |
| organisationId | String | FK → Organisation.id | |
| actorUserId | String | NULLABLE | Null for anonymous events (failed login before lookup) |
| eventType | Enum (AuditEventType) | NOT NULL | See enum below |
| ipAddress | String | NULLABLE | |
| userAgent | String | NULLABLE | Raw User-Agent header |
| metadata | JSON | NULLABLE | Event-specific extra data |
| createdAt | DateTime | NOT NULL, default now() | |

**AuditEventType enum**:
```
LOGIN_SUCCESS | LOGIN_FAILURE | LOGOUT | LOGOUT_ALL_DEVICES |
PASSWORD_RESET_REQUESTED | PASSWORD_RESET_COMPLETED |
EMAIL_VERIFIED | EMAIL_VERIFICATION_SENT |
SESSION_REVOKED | ACCOUNT_LOCKED | ACCOUNT_UNLOCKED |
INVITATION_SENT | INVITATION_ACCEPTED | INVITATION_CANCELLED |
PASSWORD_POLICY_UPDATED | ROLE_CHANGED | ACCOUNT_DEACTIVATED
```

**Index**: `(organisationId, createdAt DESC)` for audit log queries
**Note**: This table is append-only. No UPDATE or DELETE operations are permitted on it.

---

## Entity Relationship Summary

```
Organisation ──< User ──< Session
             │       └──< Account (OAuth)
             │       └──< PasswordResetToken
             │       └──< EmailVerificationToken
             │
             ├──< InvitationToken (organisationId + invitedByUserId)
             ├── PasswordPolicy (1:1)
             └──< AuditLogEntry
                      └── actorUserId → User (nullable)
```
