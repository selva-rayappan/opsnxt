# Feature Specification: Companies Module

**Feature Branch**: `004-companies`

**Created**: 2026-06-16

**Status**: Draft

**Input**: User description: "Module: Companies — Manage organizations associated with contacts and opportunities."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create and Enrich a Company (Priority: P1)

A sales rep creates a new company record by entering a name (and optionally a website). The system automatically enriches the record — populating industry, employee count, revenue, address, and social links from public data sources — so the rep has a complete account profile without manual data entry.

**Why this priority**: Core account management capability; all other workflows (linking contacts, associating opportunities) depend on company records existing. AI enrichment directly supports Principle I (Zero Manual Data Entry).

**Independent Test**: Create a company with only a name and verify the enriched fields are populated and the record is fully viewable.

**Acceptance Scenarios**:

1. **Given** a user is on the Companies list, **When** they provide a company name (and optional website) and submit, **Then** a new company record is created and enrichment is triggered automatically with a visible progress indicator.
2. **Given** enrichment completes successfully, **When** the user views the company profile, **Then** industry, employee count, revenue, address, and social links are pre-populated with source and confidence indicators displayed.
3. **Given** enrichment fails or returns partial data, **When** the user views the company profile, **Then** the system shows only the fields it could populate, surfaces which fields are missing, and offers the user single-field correction — no empty form is presented.

---

### User Story 2 - Search and Manage Companies (Priority: P2)

A sales rep searches for an existing company to update its details or assign a new owner. They can edit all company fields and re-assign ownership to another team member.

**Why this priority**: Without search and edit, teams cannot maintain accurate account data. Ownership assignment is required for pipeline accountability.

**Independent Test**: Search for a company by name, update a field, re-assign ownership, and confirm changes persist.

**Acceptance Scenarios**:

1. **Given** companies exist in the system, **When** a user enters a search term, **Then** matching companies appear within 2 seconds ranked by relevance (name, website, industry match).
2. **Given** a user opens a company record, **When** they edit a field and save, **Then** the change is persisted and an audit log entry is created recording the actor, timestamp, field changed, and before/after values.
3. **Given** a user selects a new owner for a company, **When** they confirm the assignment, **Then** ownership transfers and the previous owner receives no implicit access loss unless their permissions dictate otherwise.
4. **Given** a user has entered data that conflicts with AI-enriched data, **When** they save, **Then** the system surfaces the conflict and asks the user to confirm their intent — it does not silently overwrite user data with AI data.

---

### User Story 3 - Link Contacts to a Company (Priority: P2)

A sales rep links one or more existing contacts to a company, establishing the organizational relationship so that all team members can see which contacts belong to which account.

**Why this priority**: The contact–company relationship is foundational to a unified account view. Without it, contacts float without organizational context.

**Independent Test**: Link two contacts to a company and verify both appear on the company's contact list.

**Acceptance Scenarios**:

1. **Given** a company record is open, **When** a user searches for and selects existing contacts, **Then** those contacts are linked to the company and appear in the company's Contacts section.
2. **Given** a contact is already linked to another company, **When** a user links that contact to a new company, **Then** the contact can belong to both (multiple companies per contact is permitted) and both company records reflect the relationship.
3. **Given** a company profile shows linked contacts, **When** a user removes a contact link, **Then** the contact record is not deleted — only the association is removed.

---

### User Story 4 - View Associated Opportunities (Priority: P3)

A sales rep opens a company profile and sees all open and closed opportunities associated with that account, giving a complete revenue picture without navigating away.

**Why this priority**: Unified account view is a key success criterion; opportunity visibility is a read-only aggregation that depends on the Opportunities module being available.

**Independent Test**: Associate an opportunity with a company and confirm it appears in the company's Opportunities section.

**Acceptance Scenarios**:

1. **Given** opportunities are linked to a company, **When** a user opens the company profile, **Then** all associated opportunities are listed with stage, value, and close date visible.
2. **Given** a company has no associated opportunities, **When** a user views the Opportunities section, **Then** a clear empty state is shown with a prompt to create the first opportunity.

---

### User Story 5 - AI Account Summary (Priority: P3)

A sales manager requests an AI-generated summary of a company account — consolidating enriched profile data, linked contacts, and opportunity history into a brief narrative — to prepare for a meeting without reading every record individually.

**Why this priority**: AI summaries deliver high value for meeting prep but are additive; core CRUD must work first.

**Independent Test**: Request an account summary for a company with at least one contact and one opportunity; verify a coherent narrative is returned.

**Acceptance Scenarios**:

1. **Given** a company has enriched data, linked contacts, and associated opportunities, **When** a user requests an AI summary, **Then** a summary is generated within 10 seconds showing key account facts, relationship depth, and pipeline status in plain language.
2. **Given** a company has minimal data (only a name), **When** an AI summary is requested, **Then** the system acknowledges limited data and returns what it can rather than failing silently.
3. **Given** an AI summary is generated, **When** the user views it, **Then** the data sources used are indicated so the user can trust the output (Principle IV).

---

### Edge Cases

- What happens when a company name already exists in the organisation's tenant? (Duplicate detection must surface the existing record and require confirmation before creating a new one.)
- How does the system handle enrichment when the company website is invalid or returns no results? (Graceful degradation: save the record with available data and flag enrichment as incomplete.)
- What happens when a contact is unlinked from the only company it belongs to? (Contact remains in the system without a company association; no data loss.)
- How does industry classification behave when the AI cannot confidently categorise the company? (Present top-3 candidates with confidence scores and ask the user to confirm.)
- What happens if two users simultaneously edit the same company record? (Last-write-wins with a visible conflict warning; neither change is silently lost without user awareness.)

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow users to create a company record by providing at minimum the company name; all other fields are optional at creation time.
- **FR-002**: System MUST automatically trigger enrichment on company creation (and on-demand re-enrichment) to populate: industry, employee count, revenue, address, and social links from public data sources.
- **FR-003**: System MUST display enrichment source and confidence level for every AI-populated field so users can evaluate data quality.
- **FR-004**: System MUST allow users to edit any company field; user-entered values MUST NOT be silently overwritten by AI enrichment — conflicts MUST be surfaced for user resolution.
- **FR-005**: System MUST allow users to search companies by name, website, and industry; results MUST appear within 2 seconds.
- **FR-006**: System MUST allow users to assign or reassign an owner to any company record.
- **FR-007**: System MUST allow one or more contacts to be linked to a company; a contact MAY belong to multiple companies.
- **FR-008**: System MUST allow contacts to be unlinked from a company without deleting the contact record.
- **FR-009**: System MUST display all opportunities associated with a company on the company profile (read-only aggregation from the Opportunities module).
- **FR-010**: System MUST generate an AI account summary on demand, covering enriched profile, linked contacts, and associated opportunities.
- **FR-011**: System MUST classify a company's industry using AI; when confidence is low, the system MUST present the top candidates and require user confirmation.
- **FR-012**: System MUST log every create, update, and delete action on a company record in an immutable audit trail (actor ID, timestamp, action type, record ID, before/after values) in compliance with Principle VI.
- **FR-013**: System MUST enforce tenant isolation: all company data MUST be scoped to the authenticated user's `organisationId`; cross-tenant access is a blocking defect (Principle VII).
- **FR-014**: System MUST detect duplicate company names within a tenant and surface a confirmation prompt before creating a second record with the same name.
- **FR-015**: System MUST support soft-delete (archive) for company records; archived companies MUST retain all linked contacts, opportunities, and activity history.

### Key Entities *(include if feature involves data)*

- **Company**: The central entity representing an organisation. Key attributes: name, website, industry, employee count, revenue range, address (street, city, state, postal code, country), social links (LinkedIn, Twitter, Facebook), owner (linked user), enrichment metadata (source, confidence, last enriched timestamp), organisation ID (tenant scope), archived status.
- **Contact–Company Association**: A many-to-many link between contacts and companies. Attributes: contact ID, company ID, created timestamp, created-by user ID.
- **Enrichment Job**: A background task record tracking enrichment status for a company. Attributes: company ID, status (pending/running/complete/failed), requested timestamp, completed timestamp, data source used, fields populated.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can create a fully enriched company record with a name only, completing the flow in under 60 seconds end-to-end (including enrichment feedback).
- **SC-002**: Company search returns results in under 2 seconds (p95) for datasets of up to 10,000 company records per tenant.
- **SC-003**: AI enrichment successfully populates at least 3 of 5 target fields (industry, employee count, revenue, address, social links) for 80% of companies with a valid website.
- **SC-004**: Users can view a unified company profile — enriched data, linked contacts, and associated opportunities — from a single screen without navigating away.
- **SC-005**: AI account summaries are generated and displayed within 10 seconds for 95% of requests.
- **SC-006**: No user can view, edit, or delete company records belonging to another organisation under any access pattern.
- **SC-007**: Every create, update, and delete action on a company record is captured in the audit log with no gaps detected in automated audit-log integrity checks.

## Assumptions

- The Contacts module exists and provides a searchable contact list that this feature can query to link contacts to companies.
- The Opportunities module exists and stores a `companyId` reference; this feature reads (but does not write) that data for the associated-opportunities view.
- Enrichment is powered by a third-party data provider accessed through a typed service interface (Principle IX); the specific provider is determined during planning.
- Industry classification uses a standard taxonomy (e.g., GICS or NAICS); the exact taxonomy is confirmed during planning.
- Company records are scoped to a single tenant (`organisationId`); there is no cross-tenant company sharing.
- Mobile responsiveness is in scope (the app uses responsive layouts by default); a dedicated mobile-native app is out of scope for this feature.
- Bulk import (CSV) of companies is out of scope for this feature; it may be addressed in a separate module.
- Real-time collaborative editing (multiple users editing simultaneously) is out of scope; last-write-wins with a conflict warning is the supported resolution model.
