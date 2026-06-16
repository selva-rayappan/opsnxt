/**
 * Canonical Company entity types.
 * Canonical source: src/types/companies.ts (per Principle IX)
 * This contract file defines the public shape before implementation.
 */

// GICS sector labels (11 top-level sectors)
export type GicsSector =
  | "Communication Services"
  | "Consumer Discretionary"
  | "Consumer Staples"
  | "Energy"
  | "Financials"
  | "Health Care"
  | "Industrials"
  | "Information Technology"
  | "Materials"
  | "Real Estate"
  | "Utilities";

// Banded employee count ranges (matching Apollo.io output)
export type EmployeeRange =
  | "1-10"
  | "11-50"
  | "51-200"
  | "201-500"
  | "501-1000"
  | "1001-5000"
  | "5001-10000"
  | "10001+";

// Banded annual revenue ranges
export type RevenueRange =
  | "< $1M"
  | "$1M-$10M"
  | "$10M-$50M"
  | "$50M-$200M"
  | "$200M-$1B"
  | "> $1B";

export type EnrichmentStatus = "PENDING" | "RUNNING" | "COMPLETE" | "FAILED";

export interface CompanyAddress {
  street: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null; // ISO 3166-1 alpha-2
}

export interface CompanySocialLinks {
  linkedinUrl: string | null;
  twitterHandle: string | null;
  facebookUrl: string | null;
}

export interface EnrichmentMeta {
  source: string | null;         // e.g., "apollo.io"
  confidence: number | null;     // 0.0 – 1.0 (Claude classification confidence)
  lastEnrichedAt: string | null; // ISO 8601
  status: EnrichmentStatus | null;
}

export interface Company {
  id: string;
  organisationId: string;
  name: string;
  website: string | null;
  industrySector: GicsSector | null;
  industryGroup: string | null;
  employeeRange: EmployeeRange | null;
  revenueRange: RevenueRange | null;
  address: CompanyAddress;
  socialLinks: CompanySocialLinks;
  ownerId: string | null;
  ownerName: string | null;    // denormalised for display; resolved from User
  enrichment: EnrichmentMeta;
  hasConflicts: boolean;       // true when unresolved CompanyFieldOverride rows exist
  archivedAt: string | null;  // null = active; ISO 8601 = archived
  createdAt: string;           // ISO 8601
  updatedAt: string;           // ISO 8601
}

export interface CompanySummary {
  id: string;
  organisationId: string;
  name: string;
  website: string | null;
  industrySector: GicsSector | null;
  employeeRange: EmployeeRange | null;
  ownerId: string | null;
  ownerName: string | null;
  archivedAt: string | null;
  enrichment: Pick<EnrichmentMeta, "status" | "lastEnrichedAt">;
}

export interface LinkedContact {
  contactId: string;
  name: string;
  email: string | null;
  role: string | null;
  linkedAt: string; // ISO 8601
}

export interface AssociatedOpportunity {
  opportunityId: string;
  name: string;
  stage: string;
  value: number | null;
  currency: string;
  closeDate: string | null; // ISO 8601
}

export interface FieldConflict {
  fieldName: string;
  userValue: string;
  aiValue: string;
}

export interface IndustryClassificationCandidate {
  sector: GicsSector;
  industryGroup: string;
  confidence: number; // 0.0 – 1.0
}
