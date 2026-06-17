export interface SessionSummary {
  id: string;
  deviceType: string | null;
  browser: string | null;
  os: string | null;
  approximateLocation: string | null;
  createdAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface SessionListResponse {
  sessions: SessionSummary[];
  currentSessionId: string;
}

export interface RevokeSessionResponse {
  message: string;
  revokedSessionId: string;
}

export interface RevokeAllSessionsResponse {
  message: string;
  revokedCount: number;
}
