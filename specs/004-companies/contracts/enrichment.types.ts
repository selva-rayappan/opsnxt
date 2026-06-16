/**
 * Enrichment service adapter contracts.
 * Defines the typed interface that all enrichment providers must implement.
 * Canonical source: src/types/companies.ts (per Principle IX)
 */

// ---------------------------------------------------------------------------
// EnrichmentService interface (typed provider adapter — Principle IX)
// Implemented by: src/lib/services/enrichment-service.ts (Apollo.io adapter)
// ---------------------------------------------------------------------------

export interface EnrichmentInput {
  domain: string; // Company website domain (e.g., "stripe.com")
  companyName?: string; // Optional hint for disambiguation
}

export interface EnrichmentOutput {
  name: string | null;
  industrySector: string | null;   // Raw industry string from provider; classified by AI
  industryGroup: string | null;    // Derived from AI classification
  employeeRange: string | null;
  revenueRange: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  linkedinUrl: string | null;
  twitterHandle: string | null;
  facebookUrl: string | null;
  confidence: number | null;       // Provider-reported confidence (0.0 – 1.0)
  dataSource: string;              // "apollo.io"
}

export interface EnrichmentService {
  /**
   * Enrich company data from a domain name.
   * Returns null if the domain is not found or the provider returns no data.
   * Throws EnrichmentError on API errors or rate-limit exhaustion.
   */
  enrich(input: EnrichmentInput): Promise<EnrichmentOutput | null>;
}

// ---------------------------------------------------------------------------
// Apollo.io API response shape (after Zod validation)
// Internal to enrichment-service.ts — not exposed to consumers
// ---------------------------------------------------------------------------

export interface ApolloOrganizationEnrichResponse {
  organization: {
    name: string | null;
    industry: string | null;
    estimated_num_employees: number | null;
    annual_revenue: number | null;
    city: string | null;
    state: string | null;
    country: string | null;
    linkedin_url: string | null;
    twitter_url: string | null;
    facebook_url: string | null;
  } | null;
}

// ---------------------------------------------------------------------------
// pg-boss job payload
// ---------------------------------------------------------------------------

export interface EnrichmentJobPayload {
  companyId: string;
  organisationId: string;
  domain: string | null; // null when no website provided; job still runs (returns no-op)
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class EnrichmentError extends Error {
  constructor(
    message: string,
    public readonly code: "NOT_FOUND" | "RATE_LIMITED" | "PROVIDER_ERROR" | "INVALID_DOMAIN"
  ) {
    super(message);
    this.name = "EnrichmentError";
  }
}
