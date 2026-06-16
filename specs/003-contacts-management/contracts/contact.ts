/**
 * Contacts Management — Core Contact API Contracts
 * Canonical source: specs/003-contacts-management/contracts/contact.ts
 * Production copy:  src/types/contacts.ts
 *
 * All types are technology-agnostic at the domain level.
 * Zod schemas for runtime validation are derived from these interfaces during implementation.
 */

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

export type ContactId = string;
export type OrganisationId = string;
export type UserId = string;

export type ContactStatus = "active" | "archived";

// ---------------------------------------------------------------------------
// Contact entity (read model)
// ---------------------------------------------------------------------------

export interface Contact {
  id: ContactId;
  organisationId: OrganisationId;

  // Core fields — all optional except email
  email: string;
  name: string | null;
  phone: string | null;
  designation: string | null;
  company: string | null;
  notes: string | null;
  tags: string[];

  // Ownership
  ownerId: UserId | null;
  owner: ContactOwnerSummary | null;

  // Enrichment metadata
  enrichmentSource: string | null;
  enrichmentConfidence: number | null; // 0.0–1.0
  enrichedAt: string | null;           // ISO 8601

  // Status
  archivedAt: string | null;           // null = active

  // Timestamps
  createdAt: string;                   // ISO 8601
  updatedAt: string;                   // ISO 8601
}

export interface ContactOwnerSummary {
  id: UserId;
  name: string;
  email: string;
}

// ---------------------------------------------------------------------------
// Contact list / search
// ---------------------------------------------------------------------------

export interface ContactListQuery {
  /** Full-text search across name, email, company, phone, tags */
  q?: string;
  /** Filter by exact tag */
  tag?: string;
  /** Filter by owner */
  ownerId?: UserId;
  /** Include archived contacts (default: false) */
  includeArchived?: boolean;
  page?: number;       // 1-based, default 1
  pageSize?: number;   // default 25, max 100
}

export interface ContactListResponse {
  contacts: Contact[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ---------------------------------------------------------------------------
// Create contact
// ---------------------------------------------------------------------------

export interface CreateContactRequest {
  email: string;           // required
  name?: string;
  phone?: string;
  designation?: string;
  company?: string;
  notes?: string;
  tags?: string[];
  ownerId?: UserId;
  /** If true, skip duplicate check and force creation (user confirmed) */
  forceCreate?: boolean;
}

export interface CreateContactResponse {
  contact: Contact;
  /** Present when duplicate was detected and forceCreate was not set */
  duplicateWarning?: DuplicateWarning;
}

// ---------------------------------------------------------------------------
// Update contact
// ---------------------------------------------------------------------------

export interface UpdateContactRequest {
  name?: string;
  phone?: string;
  designation?: string;
  company?: string;
  notes?: string;
  tags?: string[];
  ownerId?: UserId | null;
}

export interface UpdateContactResponse {
  contact: Contact;
  /** Present when the email change triggered a duplicate detection */
  duplicateWarning?: DuplicateWarning;
}

// ---------------------------------------------------------------------------
// Duplicate detection
// ---------------------------------------------------------------------------

export interface DuplicateWarning {
  /** Contacts that are probable duplicates of the record being created/updated */
  matches: DuplicateMatch[];
}

export interface DuplicateMatch {
  contact: Contact;
  /** How the match was determined */
  matchType: "exact-email" | "ai-fuzzy";
  /** 0.0–1.0; 1.0 = certain duplicate */
  confidence: number;
  /** Human-readable explanation from AI (only present for ai-fuzzy matches) */
  rationale?: string;
}

// ---------------------------------------------------------------------------
// Delete (soft-archive) contact
// ---------------------------------------------------------------------------

export interface DeleteContactResponse {
  contactId: ContactId;
  archivedAt: string; // ISO 8601
}

// ---------------------------------------------------------------------------
// Tag operations
// ---------------------------------------------------------------------------

/** Lists all distinct tags used across active contacts in the organisation */
export interface TagListResponse {
  tags: string[];
}
