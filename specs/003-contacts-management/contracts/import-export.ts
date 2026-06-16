/**
 * Contacts Management — Import / Export API Contracts
 * Canonical source: specs/003-contacts-management/contracts/import-export.ts
 * Production copy:  src/types/contacts.ts
 */

import type { ContactId, OrganisationId } from "./contact";

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export type ImportJobStatus = "pending" | "processing" | "complete" | "failed";

export interface ImportJob {
  id: string;
  organisationId: OrganisationId;
  status: ImportJobStatus;
  totalRows: number;
  importedCount: number;
  duplicateCount: number;
  errorCount: number;
  errorDetails: ImportRowError[];
  createdAt: string;       // ISO 8601
  completedAt: string | null;
}

export interface ImportRowError {
  row: number;             // 1-based CSV row number (excluding header)
  email: string | null;   // null if email column missing/unparseable
  error: string;           // human-readable error message
}

/**
 * POST /api/contacts/import
 * Body: multipart/form-data with a single `file` field (CSV)
 *
 * Expected CSV columns (case-insensitive, order-independent):
 *   email* (required), name, phone, designation, company, notes, tags (semicolon-separated)
 *
 * Response: job started for > 10 rows; synchronous result for ≤ 10 rows
 */
export interface ImportContactsResponse {
  job: ImportJob;
  /** true when the import completed synchronously (≤ 10 rows) */
  synchronous: boolean;
}

/**
 * GET /api/contacts/import/:jobId
 */
export interface ImportJobProgressResponse {
  job: ImportJob;
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export type ExportJobStatus = "pending" | "processing" | "ready" | "failed";

export interface ExportJob {
  id: string;
  organisationId: OrganisationId;
  status: ExportJobStatus;
  totalRows: number;
  /** Pre-signed download URL (available when status = "ready") */
  downloadUrl: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface ExportContactsRequest {
  /** Optional filter — if omitted, exports all active contacts */
  filter?: {
    q?: string;
    tag?: string;
    ownerId?: string;
  };
}

/**
 * POST /api/contacts/export
 * Synchronous CSV stream for ≤ 100 contacts; async job for > 100.
 *
 * Synchronous response: Content-Type: text/csv; Content-Disposition: attachment; filename="contacts.csv"
 * Async response (> 100 rows): JSON body { job: ExportJob }
 */
export type ExportContactsResponse =
  | { synchronous: true }          // body is raw CSV stream
  | { synchronous: false; job: ExportJob };

/**
 * GET /api/contacts/export/:jobId
 */
export interface ExportJobProgressResponse {
  job: ExportJob;
}
