# Research: Organizations and Users

**Feature**: `002-org-user-management`
**Phase**: Phase 0
**Date**: 2026-06-16

## Design Decisions

### 1. Multi-Organization Session Context

**Decision**: Session contains only `userId`; active organization is tracked via `activeOrgId` stored in the server-side session. A user switches organizations via an org-switcher that updates `activeOrgId` in the session without requiring re-authentication.

**Rationale**: Standard SaaS multi-tenant pattern (Slack, Linear, Vercel). Keeps the JWT lean; role/status are always resolved from the database on each request — never from the token — ensuring immediate effect of role changes and deactivations.

**Alternatives considered**:
- Embed role+orgId in JWT claims: rejected because role changes would not take effect until the next token refresh cycle, violating SC-002 (within 1 second).
- Separate login per org: rejected as poor UX; users expect seamless context switching.

---

### 2. Invitation Token Security

**Decision**: Generate a 32-byte cryptographically random token (hex-encoded, 64 chars). Store the SHA-256 hash in the database; include the raw token in the invitation link. Tokens expire after 7 days.

**Rationale**: Same security pattern as password-reset tokens — prevents enumeration or brute-force via the DB even if the `invitations` table is exposed. Token uniqueness enforced via unique index on the hash column.

**Alternatives considered**:
- UUID v4 token stored in plaintext: simpler but exposes raw token in DB (lower security depth).
- Signed JWT as invitation token: adds complexity and JWT revocation problem; hash-based tokens are simpler and fully revocable (just expire the record).

---

### 3. Immediate Role Change / Deactivation Enforcement

**Decision**: Role and status are read from the database on every protected API request. The session carries only `userId`; role and `status=ACTIVE` are resolved by a `getOrgMembership(userId, orgId)` call inside the auth middleware. No role information is cached beyond the request lifecycle.

**Rationale**: Enforces SC-002 (< 1 second effect) without cache invalidation complexity. Given the read is a single indexed primary-key lookup, latency is negligible (<5ms). Principle VII also requires server-side enforcement.

**Alternatives considered**:
- Cache membership in Redis with short TTL (e.g., 10s): adds Redis dependency (constitution prohibits Redis; pg-boss with PostgreSQL is the job queue). Rejected.
- Embed role in session and update session on role change: NextAuth.js v5 sessions cannot be forcibly invalidated server-side per-user in stateless JWT mode. Requires database session strategy, which adds complexity. Rejected for v1; database sessions remain an option if session management grows complex.

---

### 4. Invitation Notification Delivery

**Decision**: Invitation notifications are dispatched asynchronously via a pg-boss job. The API route returns immediately after creating the invitation record and enqueuing the job. The job sends the notification (email in production, logs to console in development).

**Rationale**: Principle III requires the API to respond in < 2s. External email delivery can take 200–2000ms. Async dispatch satisfies the constraint while keeping the invitation creation response fast. pg-boss is the project's designated job queue (constitution).

**Alternatives considered**:
- Synchronous email send in route handler: violates Principle III under load.
- In-app notification only (no email): reduces complexity but makes invitation links non-discoverable for external users not yet in the system. Email is required for external invitees.

---

### 5. Organization Name Uniqueness

**Decision**: Organization names are unique case-insensitively. A unique index is placed on `lower(name)` (PostgreSQL functional index). Slugs are auto-generated from the name (lowercased, spaces→hyphens, alphanumeric+hyphens only) and are also unique.

**Rationale**: Prevents confusing near-duplicate organization names (e.g., "Acme Corp" vs "acme corp"). Slugs provide URL-safe identifiers for routing without exposing UUIDs in the UI.

**Alternatives considered**:
- Case-sensitive uniqueness: rejected — "Acme" and "acme" would be two different orgs, causing confusion.
- No slug (UUID in URL): workable but worse UX; slugs are user-readable and bookmarkable.

---

### 6. Ownership Transfer Atomicity

**Decision**: The ownership transfer operation wraps both role changes in a single Prisma transaction: (1) set former Owner's role to ADMIN, (2) set new Owner's role to OWNER. If either step fails, the transaction rolls back, leaving roles unchanged.

**Rationale**: Prevents a split state where two Owners exist simultaneously or no Owner exists. PostgreSQL serializable transactions guarantee atomicity. A single audit log entry captures both before/after states for both members.

**Alternatives considered**:
- Two sequential Prisma `update` calls outside a transaction: risks partial failure leaving the org ownerless or dual-owned. Rejected.

---

### 7. Audit Log Immutability

**Decision**: `AuditLogEntry` records are append-only at the application layer. No `update` or `delete` operations on audit records are permitted in the application code. Records include `createdAt` but no `updatedAt`. A Prisma middleware layer blocks update/delete on the `AuditLogEntry` model.

**Rationale**: Principle VI requires an immutable audit trail. Application-layer enforcement is simpler than DB triggers and sufficient for the threat model. Cross-tenant audit queries are prevented by always filtering on `organizationId`.

**Alternatives considered**:
- Database trigger to prevent updates/deletes: adds complexity and is harder to test. Application-layer guard is adequate for v1.
- Separate immutable log store (e.g., append-only log service): out of scope for v1; pg-based audit log is sufficient.

---

### 8. Permission Enforcement Layer

**Decision**: A `requireOrgPermission(userId, orgId, minimumRole)` helper is the single enforcement point. It resolves the caller's membership, checks `status === ACTIVE`, and verifies `role >= minimumRole` using a numeric role hierarchy map (`OWNER=4, ADMIN=3, MANAGER=2, USER=1`). All API route handlers call this before any data operation.

**Rationale**: Centralized enforcement prevents permission gaps as new routes are added. Numeric hierarchy makes "role ≥ N" comparisons trivial. Principle VII requires server-side enforcement on every request.

**Alternatives considered**:
- Per-route ad-hoc role checks: error-prone, easily missed on new routes. Rejected.
- Middleware-based (Next.js middleware): runs before the DB is available; cannot check live membership. Used only for unauthenticated redirect, not for role enforcement.

---

### 9. Department Assignment (Replace vs. Additive)

**Decision**: `departmentId` is a nullable foreign key on `OrganizationMember`. Assigning a department is a `PATCH /members/[memberId]/department` call that sets the field. Assigning a second department replaces the first (no join table needed).

**Rationale**: FR-017 specifies "at most one department at a time". A nullable FK is the simplest data model; no join table, no cascaded deletes. Clearing a department is a PATCH with `departmentId: null`.

**Alternatives considered**:
- Department as a join table: adds unnecessary complexity for a 1:1 relationship. Rejected.

---

### 10. Team Membership (Many-to-Many)

**Decision**: `TeamMember` is an explicit join table with `(teamId, memberId)` unique constraint. Members are added/removed via dedicated API endpoints. No soft-delete on team membership — removal is immediate and logged in audit.

**Rationale**: FR-015 specifies members can belong to multiple teams. A join table is the correct relational model. Explicit join table (vs. Prisma implicit M:N) gives a `assignedAt` timestamp for audit purposes.

**Alternatives considered**:
- Prisma implicit M:N (no join table in schema): cannot store `assignedAt`; harder to query membership history. Rejected.
