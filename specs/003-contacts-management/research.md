# Research: Contacts Management

**Feature**: `003-contacts-management` | **Date**: 2026-06-16

All technology choices in this feature are fully constrained by the OpsNext Constitution (v2.0.0). No NEEDS CLARIFICATION items were identified in the spec. This document records the key design decisions made during Phase 0 that influence the Phase 1 data model and contracts.

---

## Decision 1: Contact Enrichment Service

**Decision**: Ship with a typed `EnrichmentAdapter` interface (per Principle IX). Phase 1 implementation uses a no-op adapter that returns empty enrichment. Real vendor wiring is a follow-on decision and does not block core CRUD delivery.

**Rationale**: The spec requires auto-population from email (Principle I, FR-010) but does not mandate a specific vendor. Designing the interface first allows the UI, API, and tests to be built against a stable contract. The vendor decision (Apollo.io, Clearbit/Breeze, Hunter.io, or in-house) can be made independently once core contacts CRUD is working and the enrichment interface is stable.

**Interface shape**:

```typescript
interface EnrichmentResult {
  name?: string;
  phone?: string;
  designation?: string;
  company?: string;
  source: string;       // e.g., "apollo.io" or "manual"
  confidence: number;   // 0.0–1.0
  enrichedAt: Date;
}

interface EnrichmentAdapter {
  enrich(email: string): Promise<EnrichmentResult | null>;
}
```

**Alternatives considered**:
- Apollo.io API directly — good coverage for B2B, paid tier needed; defer until vendor budget approved
- Clearbit/Breeze — acquired by HubSpot; future availability uncertain
- Hunter.io — strong email verification, weaker profile enrichment

---

## Decision 2: Duplicate Detection Algorithm

**Decision**: Two-tier detection.

- **Tier 1 (synchronous, pre-save)**: Exact email match after normalisation (lowercase, trim). Fast, deterministic, and covers the majority of real duplicates. Runs on every create and import row.
- **Tier 2 (AI-assisted, background)**: Claude API (`claude-haiku-4-5-20251001`) compares two contact records (name, company, phone, designation) and returns a duplicate probability score (0–1) with a brief rationale. Used proactively to surface probable-but-not-certain duplicates to the user on the contact detail page (FR-010 / Principle IV).

**Rationale**: Tier 1 alone achieves > 90% duplicate reduction for the vast majority of cases (email is the canonical identifier in B2B CRM). Tier 2 handles name variations (e.g., "Jon Smith" vs "Jonathan Smith, TechCorp") without custom fuzzy-match library dependencies. Claude Haiku is fast enough for background scoring and is already in the stack for other AI features.

**Alternatives considered**:
- Jaro-Winkler or Levenshtein (via `natural` npm library) — effective but adds a dependency and requires threshold tuning; Claude Haiku provides comparable accuracy with built-in reasoning
- pg-trgm PostgreSQL extension — good for fuzzy search but no semantic understanding

---

## Decision 3: AI Contact Summaries

**Decision**: Claude API (`claude-haiku-4-5-20251001`). Input: contact fields + last 20 Activity records. Output: 2–3 sentence relationship summary + a short "next action" hint. Cache result per-contact in PostgreSQL (`contactSummaryCache` table: `contactId`, `summary`, `generatedAt`, `ttlSeconds`). Cache TTL: 1 hour. Regenerate on demand or when a new Activity record is linked.

**Rationale**: Haiku is fast enough for on-demand generation and inexpensive enough for per-contact caching. A 1-hour TTL balances freshness vs. cost without per-page-render API calls.

**Alternatives considered**:
- Opus — too expensive and slow for this use case
- Pre-computation on Activity write — too complex for Phase 1; background job approach sufficient
- No caching — unacceptable cost/latency at scale

---

## Decision 4: Full-Text Contact Search

**Decision**: PostgreSQL full-text search using `tsvector` generated column on a concatenated search field (`to_tsvector('english', coalesce(name,'') || ' ' || email || ' ' || coalesce(company,'') || ' ' || coalesce(phone,'') || ' ' || array_to_string(tags,' '))`). GIN index on the tsvector column. Prisma raw SQL for tsvector queries where Prisma's filter API is insufficient.

**Rationale**: Handles 50,000 contacts per org within the 2 s target. Native to PostgreSQL — no external search engine (Elasticsearch, Typesense) required. Simple to maintain and co-located with the primary datastore.

**Alternatives considered**:
- `ILIKE '%term%'` — no index support; too slow beyond 10,000 rows
- Typesense / Algolia — fast but adds external dependency and operational overhead; unjustified for Phase 1 scale
- pg_trgm with GIN — good for substring matching; slightly more complex ranking than tsvector; can be added later if needed

---

## Decision 5: CSV Import/Export Library

**Decision**: `csv-parse` (streaming, Battle-tested, handles encoding edge cases) for import; `csv-stringify` for export. Both are from the same maintainer (`csv` package family) and have zero transitive dependencies.

**Alternatives considered**:
- `fast-csv` — equivalent; no meaningful advantage
- Papa Parse — browser-focused; less ergonomic for Node.js streaming
- Hand-rolled — not worth the edge-case risk

---

## Decision 6: Bulk Import/Export Async Processing

**Decision**: pg-boss (already mandated by constitution). Import jobs > 10 rows submitted to a `contacts-import` queue. Export jobs > 100 rows submitted to a `contacts-export` queue. Progress stored in `ImportJob` table (polling or SSE from `/api/contacts/import/:jobId`). Completion triggers in-app notification (notification module assumed available or mocked for Phase 1).

**Alternatives considered**:
- Redis + BullMQ — adds Redis infrastructure; constitution explicitly says "no Redis required"
- Direct streaming import in request — times out for large files; unacceptable UX

---

## Decision 7: Contact Summary Cache Storage

**Decision**: Store generated AI summaries in a `ContactSummaryCache` table in PostgreSQL alongside the main Contact table. This keeps storage simple, avoids a separate cache layer (no Redis per constitution), and is queryable via Prisma.

**Schema**:

```
ContactSummaryCache:
  contactId     String  @id
  summary       String  @db.Text
  generatedAt   DateTime
  ttlSeconds    Int     @default(3600)
```

**Alternatives considered**:
- Redis — rejected per constitution
- In-memory application cache — lost on restart; not suitable for multi-instance deployment
- Column on Contact — pollutes the primary entity; summary cache has different lifecycle

---

## Summary: No NEEDS CLARIFICATION Items

All technical decisions are either fully determined by the constitution or have been resolved above. The implementation can begin immediately after Phase 1 contracts are signed off.
