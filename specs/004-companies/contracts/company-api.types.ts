/**
 * API request/response contracts for all Companies endpoints.
 * Canonical source: src/types/companies.ts (per Principle IX)
 *
 * Base URL: /api/companies
 */

import type {
  Company,
  CompanySummary,
  CompanyAddress,
  CompanySocialLinks,
  GicsSector,
  EmployeeRange,
  RevenueRange,
  LinkedContact,
  AssociatedOpportunity,
  FieldConflict,
  IndustryClassificationCandidate,
} from "./company.types";

// ---------------------------------------------------------------------------
// GET /api/companies
// List + search companies within the authenticated organisation
// ---------------------------------------------------------------------------

export interface ListCompaniesQuery {
  q?: string;              // Full-text / trigram search term
  ownerId?: string;        // Filter by owner
  industrySector?: string; // Filter by GICS sector
  archived?: "true" | "false"; // Default: "false" (active only)
  page?: number;           // 1-based; default 1
  pageSize?: number;       // Default 25; max 100
}

export interface ListCompaniesResponse {
  data: CompanySummary[];
  total: number;
  page: number;
  pageSize: number;
}

// ---------------------------------------------------------------------------
// POST /api/companies
// Create a new company
// ---------------------------------------------------------------------------

export interface CreateCompanyRequest {
  name: string;            // Required; min 1 char, max 255 chars
  website?: string;        // Optional; valid URL; used as enrichment input
  ownerId?: string;        // Optional; defaults to authenticated user
}

export interface CreateCompanyResponse {
  company: Company;
  enrichmentJobId: string; // pg-boss job ID; UI uses this to poll status
}

// ---------------------------------------------------------------------------
// GET /api/companies/:id
// Get full company detail
// ---------------------------------------------------------------------------

export interface GetCompanyResponse {
  company: Company;
  contacts: LinkedContact[];
  opportunities: AssociatedOpportunity[];
  conflicts: FieldConflict[]; // empty when hasConflicts = false
}

// ---------------------------------------------------------------------------
// PATCH /api/companies/:id
// Update company fields (partial update)
// ---------------------------------------------------------------------------

export interface UpdateCompanyRequest {
  name?: string;
  website?: string;
  industrySector?: GicsSector;
  industryGroup?: string;
  employeeRange?: EmployeeRange;
  revenueRange?: RevenueRange;
  address?: Partial<CompanyAddress>;
  socialLinks?: Partial<CompanySocialLinks>;
  ownerId?: string | null; // null clears ownership
}

export interface UpdateCompanyResponse {
  company: Company;
  conflicts: FieldConflict[];
}

// ---------------------------------------------------------------------------
// DELETE /api/companies/:id
// Archive (soft-delete) a company — requires confirmation token
// ---------------------------------------------------------------------------

export interface ArchiveCompanyRequest {
  confirmationToken: "CONFIRM_ARCHIVE"; // Literal token required (Principle VIII)
}

export interface ArchiveCompanyResponse {
  company: Pick<Company, "id" | "archivedAt">;
}

// ---------------------------------------------------------------------------
// GET /api/companies/:id/contacts
// List contacts linked to this company
// ---------------------------------------------------------------------------

export interface ListLinkedContactsResponse {
  contacts: LinkedContact[];
  total: number;
}

// ---------------------------------------------------------------------------
// POST /api/companies/:id/contacts
// Link an existing contact to this company
// ---------------------------------------------------------------------------

export interface LinkContactRequest {
  contactId: string;
}

export interface LinkContactResponse {
  contact: LinkedContact;
}

// ---------------------------------------------------------------------------
// DELETE /api/companies/:id/contacts/:contactId
// Unlink a contact from this company (does NOT delete the contact)
// ---------------------------------------------------------------------------

export interface UnlinkContactResponse {
  success: true;
}

// ---------------------------------------------------------------------------
// GET /api/companies/:id/opportunities
// Read-only aggregation of opportunities linked to this company
// ---------------------------------------------------------------------------

export interface ListOpportunitiesResponse {
  opportunities: AssociatedOpportunity[];
  total: number;
}

// ---------------------------------------------------------------------------
// POST /api/companies/:id/enrich
// Trigger (or re-trigger) enrichment for a company
// ---------------------------------------------------------------------------

export interface TriggerEnrichmentResponse {
  enrichmentJobId: string;
  status: "PENDING";
}

// ---------------------------------------------------------------------------
// GET /api/companies/:id/enrich-status
// Poll enrichment job status (UI polls at 2s intervals)
// ---------------------------------------------------------------------------

export interface EnrichmentStatusResponse {
  status: "PENDING" | "RUNNING" | "COMPLETE" | "FAILED";
  fieldsPopulated: string[];    // Field names successfully enriched
  completedAt: string | null;  // ISO 8601; null if not yet complete
  errorMessage: string | null; // null unless FAILED
  conflicts: FieldConflict[];  // Populated when enrichment found conflicts with user data
}

// ---------------------------------------------------------------------------
// POST /api/companies/:id/summary
// Generate an AI account summary (streaming response)
// Returns: text/event-stream (Server-Sent Events) or application/json when not streaming
// ---------------------------------------------------------------------------

export interface SummaryRequest {
  stream?: boolean; // Default true; set false to get full JSON response
}

// Streaming: chunks of text streamed via SSE (text/event-stream)
// Non-streaming: returns SummaryResponse
export interface SummaryResponse {
  summary: string;          // Generated Markdown narrative
  dataSources: string[];    // e.g., ["company profile", "3 contacts", "2 opportunities"]
  generatedAt: string;      // ISO 8601
}

// ---------------------------------------------------------------------------
// POST /api/companies/:id/resolve-conflict
// Resolve a user-vs-AI field conflict
// ---------------------------------------------------------------------------

export interface ResolveConflictRequest {
  fieldName: string;
  resolution: "keep_user" | "use_ai" | "custom";
  customValue?: string; // Required when resolution = "custom"
}

export interface ResolveConflictResponse {
  company: Company;
  remainingConflicts: FieldConflict[];
}

// ---------------------------------------------------------------------------
// POST /api/companies/:id/classify-industry
// Confirm or override AI industry classification (shown when confidence < 0.8)
// ---------------------------------------------------------------------------

export interface ClassifyIndustryRequest {
  selectedSector: GicsSector;
  selectedIndustryGroup: string;
}

export interface ClassifyIndustryResponse {
  company: Pick<Company, "id" | "industrySector" | "industryGroup" | "enrichment">;
}

// ---------------------------------------------------------------------------
// Shared error shape
// ---------------------------------------------------------------------------

export interface ApiError {
  error: string;   // Human-readable message
  code: string;    // Machine-readable code (e.g., "COMPANY_NOT_FOUND", "DUPLICATE_NAME")
  details?: Record<string, string[]>; // Zod validation errors keyed by field
}
