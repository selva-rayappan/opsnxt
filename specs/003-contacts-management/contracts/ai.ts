/**
 * Contacts Management — AI Feature API Contracts
 * Canonical source: specs/003-contacts-management/contracts/ai.ts
 * Production copy:  src/types/contacts.ts
 *
 * All AI routes are read-only (GET) or advisory (POST enrich).
 * AI outputs MUST NOT overwrite user data without explicit confirmation (Principle IV).
 * AI actions that affect data (enrichment acceptance, summary generation) emit audit log entries.
 */

import type { ContactId } from "./contact";

// ---------------------------------------------------------------------------
// AI Contact Summary
// ---------------------------------------------------------------------------

/**
 * GET /api/contacts/:id/summary
 *
 * Returns a cached or freshly generated 2–3 sentence relationship summary
 * based on contact fields + last 20 Activity records.
 * Cache TTL: 1 hour. Regenerated on-demand if stale.
 */
export interface ContactSummaryResponse {
  contactId: ContactId;
  summary: string;
  /** Whether this was served from cache */
  cached: boolean;
  generatedAt: string;   // ISO 8601
  /** true when the cache was stale and a fresh summary was generated */
  refreshed: boolean;
}

// ---------------------------------------------------------------------------
// Missing-field Suggestions
// ---------------------------------------------------------------------------

/**
 * GET /api/contacts/:id/suggestions
 *
 * Returns AI-generated suggestions for missing or potentially stale fields.
 * Each suggestion is labelled with its source and confidence.
 * Suggestions are purely advisory — they do not modify the contact record.
 */
export interface ContactSuggestionsResponse {
  contactId: ContactId;
  suggestions: FieldSuggestion[];
}

export interface FieldSuggestion {
  field: string;          // e.g., "name", "company", "designation"
  suggestedValue: string;
  source: string;         // e.g., "ai-inference", "enrichment-cache", "linkedin-public"
  confidence: number;     // 0.0–1.0
  rationale: string;      // brief explanation shown to the user
}

// ---------------------------------------------------------------------------
// Contact Enrichment (on-demand)
// ---------------------------------------------------------------------------

/**
 * POST /api/contacts/:id/enrich
 *
 * Triggers an on-demand enrichment run for the contact.
 * Returns suggested field values (not applied automatically — Principle IV).
 * User must review and accept changes via a PUT /api/contacts/:id call.
 */
export interface EnrichContactRequest {
  /** Set true to accept all enriched fields without a separate PUT call */
  applyImmediately?: boolean;
}

export interface EnrichContactResponse {
  contactId: ContactId;
  enrichmentSource: string;
  enrichmentConfidence: number;    // overall confidence from the adapter
  suggestions: FieldSuggestion[];  // field-level suggestions
  /** Present only when applyImmediately=true */
  appliedFields?: string[];        // names of fields that were updated
  enrichedAt: string;              // ISO 8601
}

// ---------------------------------------------------------------------------
// AI Duplicate Scoring (background / proactive)
// ---------------------------------------------------------------------------

/**
 * GET /api/contacts/:id/duplicate-candidates
 *
 * Returns AI-scored probable duplicates for a given contact.
 * Used to surface proactive suggestions on the contact detail page (FR-010).
 * This is a read-only advisory endpoint; it does not initiate a merge.
 */
export interface DuplicateCandidatesResponse {
  contactId: ContactId;
  candidates: AIDuplicateCandidate[];
}

export interface AIDuplicateCandidate {
  candidateId: ContactId;
  candidateName: string | null;
  candidateEmail: string;
  matchType: "exact-email" | "ai-fuzzy";
  confidence: number;       // 0.0–1.0
  rationale: string;        // AI explanation
  mergePreviewUrl: string;  // link to the merge preview for this pair
}
