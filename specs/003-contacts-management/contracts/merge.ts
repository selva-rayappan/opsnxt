/**
 * Contacts Management — Merge API Contracts
 * Canonical source: specs/003-contacts-management/contracts/merge.ts
 * Production copy:  src/types/contacts.ts
 *
 * Merge requires explicit human confirmation (Principle VIII).
 * The workflow is two-step:
 *   1. GET /api/contacts/merge/preview?survivorId=&mergedId=  → MergePreviewResponse
 *   2. POST /api/contacts/merge                               → MergeResult
 *
 * The POST requires fieldSelections from step 1 to be sent back,
 * ensuring the user has reviewed the comparison before committing.
 */

import type { Contact, ContactId } from "./contact";

// ---------------------------------------------------------------------------
// Step 1: Preview (read-only, no state change)
// ---------------------------------------------------------------------------

/**
 * GET /api/contacts/merge/preview?survivorId=&mergedId=
 */
export interface MergePreviewResponse {
  survivor: Contact;
  merged: Contact;
  /** Field-by-field comparison for the UI to render */
  fieldComparison: FieldComparison[];
  /** Suggested winning value per field (AI or heuristic) */
  suggestedSelections: FieldSelections;
  /** Activities that will be re-associated to the survivor */
  activityCount: {
    fromSurvivor: number;
    fromMerged: number;
    totalAfterMerge: number;
  };
}

export interface FieldComparison {
  field: keyof Contact;
  survivorValue: unknown;
  mergedValue: unknown;
  /** true when the values differ and the user must choose */
  conflict: boolean;
}

/** Keys are Contact field names; values are "survivor" | "merged" | literal value for merge-specific logic */
export type FieldSelections = Partial<Record<keyof Contact, "survivor" | "merged">>;

// ---------------------------------------------------------------------------
// Step 2: Execute merge
// ---------------------------------------------------------------------------

/**
 * POST /api/contacts/merge
 * Body must include survivorId, mergedId, and the user's field selections.
 * The server validates that the preview was fetched before accepting the merge.
 */
export interface MergeContactsRequest {
  survivorId: ContactId;
  mergedId: ContactId;
  /** User's choices from the preview screen */
  fieldSelections: FieldSelections;
}

export interface MergeResult {
  /** The surviving, merged contact record */
  contact: Contact;
  /** The ID of the record that was archived */
  archivedContactId: ContactId;
  /** Number of Activity records re-associated to the survivor */
  activitiesRelinked: number;
  /** Number of audit log entries created (one per record side) */
  auditEntriesCreated: number;
}
