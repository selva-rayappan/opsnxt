# API Contract: Session Management

**Feature**: 001-user-auth | Types in `src/types/session.ts`

---

## GET /api/sessions

Returns all active (non-revoked, non-expired) sessions for the authenticated user.

**Auth**: Required — any role

**Response 200**:
```typescript
interface SessionListResponse {
  sessions: SessionSummary[];
  currentSessionId: string; // ID of the caller's own session
}

interface SessionSummary {
  id: string;
  deviceType: string | null;    // "Desktop" | "Mobile" | "Tablet" | null
  browser: string | null;       // e.g., "Chrome 124"
  os: string | null;            // e.g., "macOS 14"
  approximateLocation: string | null; // e.g., "London, UK"
  createdAt: string;            // ISO 8601
  lastActiveAt: string;         // ISO 8601
  isCurrent: boolean;
}
```

**Error responses**:
- `401` — not authenticated

---

## DELETE /api/sessions/[id]

Revokes a specific session by ID. The caller may revoke any of their own sessions,
including the current one (which logs them out).

**Auth**: Required — any role

**Path params**: `id` — session ID

**Response 200**:
```typescript
interface RevokeSessionResponse {
  message: "Session revoked.";
  revokedSessionId: string;
}
```

**Error responses**:
- `401` — not authenticated
- `403` — session belongs to a different user
- `404` — session not found or already revoked

**Audit event**: `SESSION_REVOKED`

---

## POST /api/sessions/revoke-all

Revokes all sessions for the authenticated user **except** the current one.
The caller remains logged in on the current device.

**Auth**: Required — any role

**Request body**: (empty)

**Response 200**:
```typescript
interface RevokeAllSessionsResponse {
  message: "All other sessions have been revoked.";
  revokedCount: number;
}
```

**Error responses**:
- `401` — not authenticated

**Audit event**: `LOGOUT_ALL_DEVICES`
