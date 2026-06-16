# Research: Companies Module

**Phase**: 0 — Pre-design research
**Date**: 2026-06-16
**Feature**: [spec.md](spec.md) | [plan.md](plan.md)

---

## R-001: Company Enrichment Provider

**Decision**: Apollo.io REST API (`/api/v1/organizations/enrich`)

**Rationale**: Apollo.io is the leading independent B2B data provider for CRM enrichment. The `organizations/enrich` endpoint accepts a company domain and returns structured firmographics (name, industry, employee range, estimated ARR, HQ address, LinkedIn URL, Twitter handle). It has a clean REST API, JSON responses that map directly to our Company schema, and generous rate limits compatible with per-creation enrichment. The service is widely used in CRM products and has good uptime SLAs.

**Alternatives considered**:
- **Clearbit** (now part of HubSpot): API access has become restricted for non-HubSpot customers; licensing risk.
- **Crunchbase API**: Strong for startups and funding data; weaker for SMB firmographics. Expensive for high-volume.
- **Hunter.io**: Primarily email-finding; company data is shallow (no revenue, limited address fields).
- **Diffbot**: AI web-scraping approach; structured output is less consistent and latency is higher.

**Integration pattern**: Enrichment is accessed only through `EnrichmentService` (a typed adapter in `src/lib/services/enrichment-service.ts`). The API key is stored as `APOLLO_API_KEY` env var. This satisfies Principle IX (typed service interface) and Principle VI (secrets in env vars). The raw Apollo.io response is validated with Zod before updating the Company record.

**Env vars required**: `APOLLO_API_KEY`

---

## R-002: Industry Taxonomy

**Decision**: GICS (Global Industry Classification Standard) — 11 sectors, 24 industry groups

**Rationale**: GICS is the most widely understood industry taxonomy in B2B sales contexts. Its 11 top-level sectors (Technology, Healthcare, Financial Services, Industrials, etc.) are immediately legible to sales reps without training. The two-tier hierarchy (sector → industry group) provides enough granularity to support filtering without overwhelming users with hundreds of codes. Apollo.io returns industry names that map cleanly onto GICS sector/industry group labels.

**Alternatives considered**:
- **NAICS**: ~1,000 codes; designed for US government statistical reporting; too granular and unfamiliar in a B2B sales context.
- **SIC**: Deprecated; being phased out by NAICS in government use; not suitable for new systems.
- **Custom taxonomy**: Full flexibility but requires ongoing maintenance and user education; rejected because GICS is sufficient and well-known.

**Storage**: Two fields on Company: `industrySector` (GICS sector label, e.g., "Information Technology") and `industryGroup` (GICS industry group label, e.g., "Software & Services"). Both stored as human-readable strings; no numeric codes stored in v1.

**Classification flow**: Apollo.io returns a raw industry string → Claude API (`company-ai-service.ts`) maps it to the correct GICS sector and industry group, returning top-3 candidates with confidence scores → if top candidate confidence < 0.8, surface the list to the user for confirmation. When confidence ≥ 0.8, auto-apply and record confidence in `enrichmentConfidence`.

---

## R-003: Search Implementation

**Decision**: PostgreSQL full-text search (tsvector + GIN index) + `pg_trgm` extension for partial-match

**Rationale**: At ≤10,000 company records per tenant, PostgreSQL 16 native FTS delivers sub-2-second search without any external search service. A GIN index on a `tsvector` column covering `name || website || industrySector` gives fast full-word matches. Enabling the `pg_trgm` extension adds trigram-based partial matching (typing "Appl" finds "Apple Inc"), covering a key UX requirement. This avoids Elasticsearch/Algolia operational overhead and keeps the stack simple.

**Alternatives considered**:
- **Elasticsearch**: Powerful but adds operational complexity (separate cluster, index sync, drift risk). Disproportionate to the scale.
- **Algolia**: Excellent UX, but external SaaS dependency and per-record pricing add cost and coupling.
- **Prisma `contains` filter**: Simple substring match; does not support ranking or relevance scoring. Replaced by FTS for better UX.

**Implementation**:
- Enable `pg_trgm` via `CREATE EXTENSION IF NOT EXISTS pg_trgm` in a Prisma migration
- Add a generated `tsvector` column on `Company`: `ALTER TABLE "Company" ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(name,'') || ' ' || coalesce(website,'') || ' ' || coalesce("industrySector",''))) STORED`
- GIN index: `CREATE INDEX company_search_gin ON "Company" USING GIN(search_vector)`
- GIN trigram index on `name`: `CREATE INDEX company_name_trgm ON "Company" USING GIN(name gin_trgm_ops)`
- Query: `WHERE search_vector @@ plainto_tsquery('english', $1) AND "organisationId" = $2 ORDER BY ts_rank(search_vector, plainto_tsquery('english', $1)) DESC`
- All raw SQL executed via Prisma `$queryRaw` with parameterisation (no string interpolation)

**Tenant scope**: Every search query MUST include `"organisationId" = $orgId` in the WHERE clause (Principle VII).

---

## R-004: AI Account Summary & Industry Classification (Claude API)

**Decision**: `claude-sonnet-4-6` via Anthropic SDK; streaming for account summaries, non-streaming for classification

**Rationale**: OpsNext uses Claude as its AI provider (constitution / technology standards). `claude-sonnet-4-6` balances capability and cost for both tasks. Account summaries are generative narratives that benefit from streaming to give the user immediate feedback. Industry classification is a structured extraction task that returns quickly as a JSON response (no streaming needed).

**Account summary pattern**:
- Input: company profile JSON + linked contact names/roles + opportunity list (stage, value)
- System prompt: instructs Claude to produce a concise meeting-prep narrative (3–5 sentences) covering account facts, relationship depth, pipeline status; cite the data sources used
- Output: streamed Markdown text via Next.js `StreamingTextResponse`
- Route: `POST /api/companies/{id}/summary` returns a streaming response consumed by `AccountSummary.tsx`

**Industry classification pattern**:
- Input: raw industry string from Apollo.io + company name + description (if available)
- System prompt: instructs Claude to return a JSON array of `{ sector: string, industryGroup: string, confidence: number }` (top 3, confidence 0–1)
- Output: parsed JSON; if top-1 confidence < 0.8, surface all 3 to user (Principle VIII: human approval for low-confidence AI action)
- Route: internal call within `company-ai-service.ts`, not a public route

**Env vars required**: `ANTHROPIC_API_KEY`

---

## R-005: Async Enrichment Pattern (pg-boss)

**Decision**: pg-boss queue named `companies-enrich`; UI polls `/api/companies/{id}/enrich-status`

**Rationale**: Company creation must return in < 2 s (Principle III). Apollo.io enrichment calls (external HTTP) and Claude classification can collectively take 3–8 s. Offloading to pg-boss (already in the stack) keeps the creation route fast and gives reliable retry semantics. pg-boss stores jobs in PostgreSQL, so no additional infrastructure is needed.

**Job payload**: `{ companyId: string, organisationId: string, domain: string | null }`

**Worker flow** (`src/jobs/enrichment-job.ts`):
1. Receive job from `companies-enrich` queue
2. Update `EnrichmentJob.status` → `RUNNING`
3. Call `EnrichmentService.enrich(domain)` → Apollo.io API
4. Validate response with Zod
5. Call `CompanyAiService.classifyIndustry(rawIndustry)` → Claude API
6. Update `Company` record with enriched fields (only fields not already user-overridden)
7. Merge with any existing `CompanyFieldOverride` records to detect conflicts
8. Update `EnrichmentJob.status` → `COMPLETE`, set `fieldsPopulated` and `completedAt`
9. On any failure: retry up to 3 times with exponential backoff; after max retries set status → `FAILED`

**UI polling**: `EnrichmentStatusBadge.tsx` calls `GET /api/companies/{id}/enrich-status` every 2 seconds while status is `PENDING` or `RUNNING`; stops polling on `COMPLETE` or `FAILED`. Status response includes `{ status, fieldsPopulated, completedAt, errorMessage }`.

**Conflict detection**: After enrichment, for each field populated by Apollo.io, if `CompanyFieldOverride` has a user-entered value for that field, the job records the AI value in `CompanyFieldOverride.aiValue` without overwriting the user value. The UI then shows `FieldConflictResolver.tsx` prompting the user to resolve.

---

## R-006: User vs AI Data Conflict Resolution

**Decision**: `CompanyFieldOverride` table tracks user-entered values; conflicts surfaced in UI for explicit resolution

**Rationale**: Principle IV prohibits silently overwriting user-entered data with AI data. We need a mechanism to know which fields were user-entered (not AI-populated) so enrichment updates only untouched fields. The `CompanyFieldOverride` table records per-field user edits, allowing the enrichment worker to detect conflicts and surface them.

**Flow**:
1. User edits a Company field → `CompanyFieldOverride` row created: `{ companyId, fieldName, userValue, aiValue: null, resolvedAt: null }`
2. Enrichment runs and has a value for that field → job sets `aiValue` on existing override row
3. API returns `hasConflicts: true` alongside company data when unresolved overrides exist
4. UI renders `FieldConflictResolver.tsx` listing each conflict with "Keep mine" / "Use AI value" / "Edit manually" options
5. User resolves → `CompanyFieldOverride.resolvedAt` and `resolvedBy` set; Company record updated with chosen value; override row can be deleted

**Scope**: Only fields that the user explicitly edited after initial creation are tracked this way. Fields left blank by the user are freely populated by enrichment without requiring a conflict resolution step.
