# Feature Specification: Contacts Management

**Feature Branch**: `003-contacts-management`

**Created**: 2026-06-16

**Status**: Draft

**Input**: User description: "Module: Contacts — Maintain customer and prospect contact information with create, edit, import, export, search, tag, merge duplicates, assign owner capabilities; AI features for duplicate detection, missing information suggestions, and contact summaries."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create a Contact (Priority: P1)

A sales rep opens the Contacts module and adds a new prospect. They provide at minimum the prospect's email address. The system auto-populates what it can from enrichment sources and immediately flags any potential duplicates before saving.

**Why this priority**: Contact creation is the gateway to all other CRM value. Without a reliable, fast creation flow, no other feature delivers value.

**Independent Test**: A tester can open the Contacts module, enter an email address, and confirm a saved contact record appears in the list — this constitutes a fully functional MVP slice.

**Acceptance Scenarios**:

1. **Given** the user is on the New Contact form, **When** they enter only an email address and submit, **Then** a contact record is created within 10 seconds and appears in the contact list.
2. **Given** the user enters an email that matches an existing contact, **When** they attempt to save, **Then** the system surfaces the duplicate match and asks the user to confirm or cancel before proceeding.
3. **Given** an email address is submitted, **When** the system can enrich the contact from external data, **Then** the name, company, phone, and designation fields are auto-populated and marked with their data source and confidence level.
4. **Given** enrichment is unavailable, **When** the contact is saved with only an email, **Then** the system saves the record and surfaces a suggestion to fill in the missing fields later.

---

### User Story 2 - Search and View Contacts (Priority: P1)

A sales rep needs to find a specific customer quickly. They type into the search bar and see matching contacts by name, email, phone, company, or tag. Clicking a contact shows the full record with all details and complete interaction history.

**Why this priority**: If users cannot find contacts quickly, the CRM fails as a tool. Search and view are foundational to every downstream workflow.

**Independent Test**: A tester can enter a search term and verify matching contacts appear within 2 seconds, and clicking one shows the contact detail page with interaction history.

**Acceptance Scenarios**:

1. **Given** contacts exist in the system, **When** the user types a search term matching a contact's name, email, company, phone, or tag, **Then** matching contacts appear in results within 2 seconds.
2. **Given** the user clicks a contact record, **When** the contact detail page loads, **Then** all contact fields and the complete chronological interaction history are visible.
3. **Given** no contacts match the search term, **When** the search is submitted, **Then** an empty state is shown with an option to create a new contact.

---

### User Story 3 - Edit Contact Details (Priority: P2)

A sales rep needs to update a contact's phone number or add notes after a call. They open the contact, edit the relevant fields, and save. The system logs the change in the audit trail.

**Why this priority**: Contacts change over time; edits are frequent and must be reliable, but the core value of creation and search must be solid first.

**Independent Test**: A tester can open an existing contact, change a field, save, and confirm the updated value persists and appears in the audit log.

**Acceptance Scenarios**:

1. **Given** the user is on a contact detail page, **When** they edit any field and save, **Then** the updated value is persisted and the contact list reflects the change.
2. **Given** a contact is edited, **When** the save is confirmed, **Then** the audit log records the actor, timestamp, field changed, and before/after values.
3. **Given** the AI suggests a missing field value, **When** the user accepts the suggestion, **Then** the field is populated with the suggested value and the source is recorded.

---

### User Story 4 - Import Contacts from CSV (Priority: P2)

A new user wants to migrate contacts from a spreadsheet. They upload a CSV file and the system maps columns, validates data, checks for duplicates, and imports the valid records.

**Why this priority**: Bulk import enables customer onboarding and is critical for users migrating from another CRM, but individual creation must work first.

**Independent Test**: A tester can upload a CSV with 5 contacts and confirm all are imported, deduplicated, and visible in the contact list.

**Acceptance Scenarios**:

1. **Given** the user uploads a valid CSV file, **When** the import is processed, **Then** valid rows are created as contacts, duplicate rows are flagged for review, and a summary report is shown.
2. **Given** the CSV contains more than 10 contacts, **When** the import is initiated, **Then** it is processed asynchronously and the user is notified when complete.
3. **Given** a CSV row contains an invalid email address, **When** the import is processed, **Then** that row is skipped and listed in an error report; other valid rows are still imported.
4. **Given** a CSV row matches an existing contact by email, **When** the import is processed, **Then** the row is flagged as a duplicate and excluded from the import unless the user explicitly chooses to overwrite.

---

### User Story 5 - Merge Duplicate Contacts (Priority: P3)

A sales manager finds two contact records for the same person and wants to merge them into a single authoritative record. The system shows a side-by-side comparison, lets the manager choose which field values to keep, and requires explicit confirmation before merging.

**Why this priority**: Duplicate cleanup is important for data quality but depends on contacts existing first; it is a periodic task rather than a daily workflow.

**Independent Test**: A tester can select two contacts, review the merge preview, confirm the merge, and verify one merged record exists with the combined interaction history.

**Acceptance Scenarios**:

1. **Given** the user selects two contacts and chooses to merge, **When** the merge review screen appears, **Then** a side-by-side comparison of all field values is shown with the ability to choose the winning value per field.
2. **Given** the user confirms the merge, **When** the merge is executed, **Then** one contact record remains, interaction history from both records is preserved, and the merged-away record is archived rather than deleted.
3. **Given** the AI detects a probable duplicate, **When** the user views a contact, **Then** a proactive suggestion to review the duplicate is surfaced with a link to begin the merge workflow.
4. **Given** the merge is in progress, **When** the user attempts to leave without confirming, **Then** the system warns that no changes have been made.

---

### User Story 6 - Export Contacts (Priority: P3)

A sales rep needs a list of contacts with specific tags for an external campaign. They filter contacts, select all matching records, and export to a CSV file.

**Why this priority**: Export is a data portability feature important for integrations and reporting, but less frequent than core CRUD operations.

**Independent Test**: A tester can filter contacts by tag, export to CSV, and confirm the downloaded file contains only the filtered contacts with all standard fields.

**Acceptance Scenarios**:

1. **Given** the user selects contacts (all or filtered subset) and chooses export, **When** the export is confirmed, **Then** a CSV file containing all visible contact fields is downloaded.
2. **Given** the export contains more than 100 contacts, **When** the export is initiated, **Then** it is processed asynchronously and the user is notified when the download is ready.

---

### User Story 7 - Tag and Assign Contacts (Priority: P4)

A sales manager wants to categorise contacts as "VIP" or "Partner" and assign them to specific team members. They can add free-form tags and assign an owner from their organisation.

**Why this priority**: Tagging and ownership improve organisation and accountability but are enhancements on top of the core contact record.

**Independent Test**: A tester can add a tag to a contact, assign it to a team member, and confirm both changes are reflected in the contact list and detail view.

**Acceptance Scenarios**:

1. **Given** the user is on a contact detail page, **When** they add a free-form tag and save, **Then** the tag appears on the contact and is searchable.
2. **Given** the user assigns an owner, **When** the owner is selected from the organisation's user list and saved, **Then** the contact displays the owner's name and the change is logged.
3. **Given** a tag is removed from a contact, **When** saved, **Then** the tag no longer appears on the contact or in search results for that tag.

---

### Edge Cases

- What happens when a CSV import contains 10,000 rows? The job is processed asynchronously and progress is shown in real time; the user is notified on completion.
- What happens when two users attempt to edit the same contact simultaneously? The second save results in a conflict warning showing the concurrent change, requiring the user to review before overwriting.
- What happens when a contact's email is changed to one that matches another existing contact? The system detects the new duplicate and prompts the user before saving.
- What happens when a merged contact's records are referenced by open opportunities or activities? All linked records are re-associated to the surviving contact; no orphaned activity records are created.
- What happens if AI enrichment returns low-confidence data? The field is populated with the suggestion clearly marked as unverified, and the user is prompted to confirm or correct it.
- What happens when a user without owner-assignment permission tries to change the owner? The field is read-only; the request is surfaced as a suggestion to an admin.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow contact creation with only an email address as the required field; all other fields are populated by enrichment or left for the user to complete.
- **FR-002**: System MUST automatically check for duplicate contacts by email before saving a new contact or import row, and surface matches to the user before proceeding.
- **FR-003**: System MUST allow users to search contacts by name, email, phone, company, and tags, returning results within 2 seconds under normal load.
- **FR-004**: System MUST display the complete interaction history for each contact, sourced from all linked Activity records, in chronological order on the contact detail page.
- **FR-005**: System MUST accept CSV file uploads for bulk contact import, validate each row, report errors per row, and import valid rows as contact records.
- **FR-006**: System MUST allow users to export selected or filtered contacts to a CSV file containing all standard contact fields.
- **FR-007**: System MUST allow users to add and remove free-form text tags on individual contacts; tags MUST be searchable.
- **FR-008**: System MUST allow authorised users to assign a contact to any active user within the same organisation.
- **FR-009**: System MUST require explicit human confirmation before merging any two contact records, displaying a field-by-field comparison and the outcome before execution (Principle VIII).
- **FR-010**: System MUST surface AI-generated suggestions for missing or potentially outdated contact fields, with each suggestion labelled by data source and confidence level.
- **FR-011**: System MUST generate an AI contact summary on the contact detail page, presenting relationship context and recent interaction highlights without requiring the user to read the full history.
- **FR-012**: System MUST scope all contact queries and mutations to the authenticated user's organisation; cross-tenant access is a blocking defect (Principle VII).
- **FR-013**: System MUST record an immutable audit log entry for every contact create, edit, merge, owner change, and delete action, including: actor ID, timestamp, action type, contact ID, and before/after field values (Principle VI).
- **FR-014**: System MUST support PII export per contact on request and a Right-to-Be-Forgotten deletion workflow that cascades to all linked records while preserving anonymised activity counts for reporting (Principle VI).
- **FR-015**: Bulk imports and exports affecting more than 10 contacts MUST be processed asynchronously; the system MUST return a job reference immediately and provide real-time progress feedback (Principle III).
- **FR-016**: When AI suggestions conflict with user-entered data, the system MUST surface the conflict and ask the user to resolve it; AI data MUST NOT silently overwrite user-entered values (Principle IV).

### Key Entities

- **Contact**: Represents a customer or prospect. Key attributes: unique identifier, organisation (tenant) ID, name, email (required, unique within org), phone, designation, company name, notes, tags (list of strings), owner (user reference), enrichment metadata (source, confidence, last enriched date), created/updated timestamps, archived flag.
- **Tag**: A free-form text label associated with one or more contacts within an organisation. Tags are searchable and user-defined.
- **ContactActivity**: An Activity record linked to a Contact, representing any interaction (email, call, note, deal change). Key attributes: type, subject, date/time, direction, linked contact, and the source that captured it. Governed by Principle II — no interaction is discarded.
- **ImportJob**: A record tracking the progress of a bulk contact import. Key attributes: job ID, organisation, status (pending / processing / complete / failed), total rows, imported count, error count, per-row error details, and start/completion times.
- **AuditLogEntry**: An immutable record of a contact data-change event. Key attributes: entry ID, actor, organisation, timestamp, action type, affected entity, and field values before and after the change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can create a new contact from first keystroke to saved record in under 10 seconds when providing only an email address.
- **SC-002**: AI-assisted duplicate detection reduces duplicate contact records by more than 90% compared to a baseline period without detection.
- **SC-003**: Contact search results appear within 2 seconds (p95) for any text query across a dataset of up to 50,000 contacts per organisation.
- **SC-004**: 95% of CSV import rows that contain a valid email address are successfully processed and appear as contact records without manual intervention.
- **SC-005**: AI contact summaries are rated as useful or very useful by at least 80% of users in feedback collected within the first 30 days of launch.
- **SC-006**: Zero cross-tenant data leaks occur in any contact read or write operation, as verified by automated tenant-isolation tests on every deployment.

## Assumptions

- Contact import and export use CSV format; other formats (vCard, Excel) are out of scope for v1.
- "Company" is a free-text field on the Contact record in v1; a separate Company entity with its own detail page and linked contacts is out of scope for this module.
- Tags are free-form text strings chosen by the user; predefined tag categories or a taxonomy are out of scope for v1.
- "Assign owner" allows any member of the organisation to be set as owner; only users with admin or manager roles can reassign contacts owned by another user.
- Contact enrichment (auto-populating fields from an email address) relies on a third-party data enrichment service; if unavailable, the contact is saved with only the provided data and a suggestion to enrich later.
- Interaction history displayed on the contact detail page is sourced from the existing Activity record system; this module does not create a new activity-logging mechanism.
- Bulk imports of more than 10 contacts are asynchronous; the user receives an in-app notification and/or email when the job completes.
- Right-to-Be-Forgotten deletion removes PII from the contact record but preserves anonymised activity counts for aggregate reporting (e.g., "3 emails sent"); full deletion of linked Activity records follows the Activity module's own retention policy.
- The owner-assignment list is limited to active users in the same organisation at the time of assignment; deactivated users are not shown.
