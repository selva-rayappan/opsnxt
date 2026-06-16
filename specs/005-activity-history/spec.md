# Feature Specification: Activities Module — Customer Interaction History

**Feature Branch**: `005-activity-history`

**Created**: 2026-06-16

**Status**: Draft

**Input**: User description: "Module: Activities — Maintain complete customer interaction history with types: Call, Email, Meeting, WhatsApp Message, Note, Task Completion. Capabilities: log activity, timeline view, search, filter, attach files. AI Features: automatic activity creation, summaries, action item extraction. Activities linked to contacts and companies."

## User Scenarios & Testing *(mandatory)*

### User Story 1 — View Unified Contact Timeline (Priority: P1)

A sales representative opens a contact record and sees every interaction — calls, emails, meetings, notes, and WhatsApp messages — presented as a single chronological timeline. No switching between tabs or systems; the full relationship history is visible at a glance.

**Why this priority**: Without a unified timeline, the Activities module delivers no user value. This is the foundational view everything else builds on. Directly fulfils Principle II (Every Customer Interaction Becomes Structured Memory).

**Independent Test**: Open any contact that has at least one activity of each type. The timeline renders all activity types in reverse-chronological order, each showing type icon, subject, date/time, and source. Delivers immediate value as a read-only history view.

**Acceptance Scenarios**:

1. **Given** a contact with activities of mixed types, **When** a user opens the contact's activity timeline, **Then** all activities appear sorted newest-first, grouped by date, each displaying type, subject, timestamp, and source label
2. **Given** a contact with more than 50 activities, **When** the user scrolls to the bottom of the timeline, **Then** older activities load progressively without a full page reload
3. **Given** a contact with no activities, **When** the user views the timeline, **Then** an empty-state prompt appears inviting the user to log the first activity

---

### User Story 2 — Manually Log an Activity (Priority: P2)

A sales representative finishes a phone call and wants to record it immediately. They open the log form, select "Call", fill in the subject and notes, select the linked contact, and save. The new entry appears at the top of the timeline instantly.

**Why this priority**: Manual logging is the fallback when automation cannot capture an interaction. Ensures no customer touchpoint is ever lost, supporting Principle II.

**Independent Test**: Use the log-activity form to create one activity of each supported type (Call, Email, Meeting, WhatsApp Message, Note, Task Completion). Each created activity appears on the timeline linked to the correct contact/company.

**Acceptance Scenarios**:

1. **Given** a user is on any contact record, **When** they click "Log Activity", select type "Call", enter a subject and notes, and save, **Then** the activity appears at the top of the timeline with correct type, subject, timestamp, and "Manual" source label
2. **Given** a user is logging an activity, **When** they attach a file (e.g., call recording or document), **Then** the file is stored and a download link appears on the saved activity
3. **Given** a user submits the log form without a subject, **When** the form validates, **Then** an error message highlights the missing subject field and submission is blocked
4. **Given** an activity is linked to a contact that also belongs to a company, **When** the activity is saved, **Then** it appears on both the contact's timeline and the company's timeline

---

### User Story 3 — Automatic Activity Capture from Email (Priority: P2)

When the email integration syncs a new inbound or outbound email for a known contact, an Activity record of type "Email" is created automatically — no manual entry required. The sales rep sees the email thread on the timeline without doing anything.

**Why this priority**: Auto-capture is the primary mechanism for Principle I (Zero Manual Data Entry) and Principle II. Without it, users must manually log every email, defeating the purpose of the module.

**Independent Test**: Trigger an email sync event for a contact. Verify an "Email" activity is created with the correct subject, direction (inbound/outbound), timestamp, and "Email Sync" source label. Verify that syncing the same email a second time does not create a duplicate.

**Acceptance Scenarios**:

1. **Given** the email integration delivers a new email for contact Alice, **When** the sync runs, **Then** an Email activity is created with subject, date, direction, and source "Email Sync" — without any user action
2. **Given** the same email message is delivered by the sync a second time (e.g., retry), **When** the system processes it, **Then** no duplicate activity is created (deduplication by external message ID)
3. **Given** an inbound email arrives from an address not yet in the system, **When** the sync runs, **Then** the email is flagged for review rather than silently dropped, and the user is notified of an unlinked activity

---

### User Story 4 — Search and Filter Activities (Priority: P3)

A sales manager wants to review all calls with a specific company over the last quarter. They search by keyword, filter by type "Call" and a date range, and see a narrowed list of matching activities across all contacts at that company.

**Why this priority**: Search and filtering become essential once a contact accumulates more than a handful of interactions. They transform the timeline from an audit log into an actionable tool.

**Independent Test**: With 20+ activities of mixed types and dates, apply a type filter and date range. Only matching activities appear. Keyword search returns only activities whose subject or notes contain the search term.

**Acceptance Scenarios**:

1. **Given** a company with 30 activities of mixed types, **When** the user filters by type "Call", **Then** only Call activities appear in the timeline
2. **Given** a filtered timeline, **When** the user adds a date range of "last 30 days", **Then** the results further narrow to calls within that period
3. **Given** a user types "product demo" in the search box, **When** results load, **Then** only activities whose subject or notes contain "product demo" are shown (case-insensitive)
4. **Given** no activities match the active filters, **When** results load, **Then** a clear message explains that no results were found and suggests clearing filters

---

### User Story 5 — AI Activity Summary and Action Item Extraction (Priority: P3)

Before a sales call, a representative asks for a summary of recent interactions with a contact. The system generates a brief narrative of the last month's activity and lists any open action items extracted from past meeting notes or call summaries.

**Why this priority**: AI summaries are the payoff of having structured activity history. They reduce prep time before calls and ensure no follow-up falls through the cracks, directly supporting Principle IV (AI-First).

**Independent Test**: For a contact with at least 5 recent activities including meeting notes containing action items, request an AI summary. The summary accurately reflects the activities and at least one extracted action item matches a commitment mentioned in the notes.

**Acceptance Scenarios**:

1. **Given** a contact has 5+ activities in the past 30 days, **When** the user requests an AI summary, **Then** a concise narrative (3–5 sentences) covering recent topics and tone appears, sourced from those activities
2. **Given** meeting notes contain phrases like "follow up by Friday" or "send proposal", **When** the AI processes them, **Then** those items appear as extracted action items with the originating activity linked
3. **Given** a contact has no activities in the past 30 days, **When** the user requests a summary, **Then** the system clearly states there is no recent interaction history and shows the date of the last activity
4. **Given** an AI summary request takes longer than 2 seconds, **When** the user waits, **Then** a progress indicator is shown and the summary appears when ready (async with real-time update)

---

### Edge Cases

- What happens when the same email is received twice by the sync system? → Deduplicated by external message ID; second inbound is silently ignored
- What if a WhatsApp message or call arrives with no matching contact in the system? → Activity is created in an "Unlinked" state, surfaced in a review queue for the user to associate manually
- What happens when a contact is archived or deleted? → All linked activities are preserved in an archived state; they remain searchable and visible but marked as belonging to an archived contact
- Can a single activity be linked to both a contact and a company? → Yes; logging from a company record links to the company, and optionally to one or more of its contacts
- What if a file attachment upload fails mid-save? → The activity is saved without the attachment; the user is notified of the upload failure and offered a retry
- What if an AI summary or action-item extraction fails? → The system surfaces a user-friendly error and offers a retry; the timeline and manual logging remain fully functional

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST support exactly six activity types: Call, Email, Meeting, WhatsApp Message, Note, and Task Completion
- **FR-002**: Users MUST be able to manually log an activity with required fields (type, subject, date/time) and optional fields (notes, linked contact, linked company, attachments)
- **FR-003**: System MUST display all activities for a contact or company in a single unified chronological timeline, sorted newest-first
- **FR-004**: System MUST automatically create an "Email" activity record when the email integration delivers a new email for a known contact, without requiring user action
- **FR-005**: System MUST deduplicate automatically created activities using an external ID (e.g., email message-ID) so that re-processing the same event never creates a duplicate record
- **FR-006**: Users MUST be able to filter the activity timeline by activity type, date range, source (manual / auto-captured / AI-inferred), and linked record
- **FR-007**: Users MUST be able to search activities across subject and notes fields by keyword (case-insensitive, partial match)
- **FR-008**: System MUST allow file attachments on any activity; each activity may have zero or more attachments
- **FR-009**: System MUST generate an AI summary of a contact's or company's recent interactions on demand, delivered asynchronously with real-time progress feedback if it exceeds 2 seconds
- **FR-010**: System MUST extract action items from activity notes and transcripts using AI, linking each action item to its originating activity
- **FR-011**: Every activity MUST be linked to at least one Contact or Company record at the time of creation
- **FR-012**: Activities belonging to an archived or deleted contact MUST be preserved and remain accessible in an archived state; no activity data may be silently destroyed
- **FR-013**: Every activity MUST record its source: Manual, Email Sync, WhatsApp Sync, or AI Inference
- **FR-014**: Deleting any activity MUST require explicit user confirmation before execution (in line with Principle VIII — Human Approval for Critical AI Actions)
- **FR-015**: All activity data MUST be strictly scoped to the authenticated organisation; no cross-tenant activity access is permitted
- **FR-016**: Activities that arrive from an integration but cannot be matched to a known contact MUST be placed in an "Unlinked" review queue rather than silently discarded
- **FR-017**: The activity timeline MUST load and display within 2 seconds (p95) for contacts with up to 500 activities under normal load; larger histories MUST use progressive loading

### Key Entities *(include if feature involves data)*

- **Activity**: The central record. Attributes: id, organisationId, type (enum), subject, notes/body, dateTime, direction (inbound/outbound/n-a), source (Manual/EmailSync/WhatsAppSync/AIInference), externalId (for deduplication), linkedContactId (optional), linkedCompanyId (optional), isArchived, createdAt, updatedAt
- **ActivityAttachment**: File associated with an activity. Attributes: id, activityId, organisationId, fileName, fileSize, storageKey, uploadedAt
- **ActivityActionItem**: An action item extracted by AI from activity content. Attributes: id, activityId, description, extractedAt, isResolved
- **Contact** *(existing)*: Activities reference contacts; contact archival cascades to activity archive state
- **Company** *(existing)*: Activities may also be linked to companies independently of contacts

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The complete activity timeline for any contact loads within 2 seconds (p95) under normal load conditions
- **SC-002**: At least 80% of recorded activities are captured automatically (via email sync or AI inference) with no manual logging required, measured after email integration is active for 30 days
- **SC-003**: Users can locate any past interaction within 30 seconds using search and filter, measured by task-completion time in usability testing
- **SC-004**: AI summaries covering a contact's last 30 days of interactions are available within 5 seconds of being requested (p95 async completion time)
- **SC-005**: AI action-item extraction identifies at least one action item from 90% of activities whose notes contain explicit commitment language (e.g., "will send", "follow up by", "schedule")
- **SC-006**: Zero activity records are lost when a contact is archived or deleted; all history remains accessible in archived state
- **SC-007**: Duplicate activity creation rate from automated syncs is below 0.1% (deduplication effectiveness)

## Assumptions

- Email sync is provided by a separate Email Integration module; the Activities module consumes already-parsed email events via an internal event or job queue — it does not connect directly to email providers
- WhatsApp integration is out of scope for v1; WhatsApp Message activities can be logged manually but no automatic WhatsApp capture is implemented in this phase
- File storage for attachments (upload, download, lifecycle) is managed by an existing shared file-storage service; this module stores only the reference (storage key) and metadata
- Users are authenticated and their session includes organisationId; all queries are automatically tenant-scoped at the service layer
- AI summary and action-item extraction may take longer than 2 seconds and will be executed asynchronously; the UI will display progress feedback and update when complete (SSE or polling)
- Mobile/native app support is out of scope for v1; the Activities module is accessed via the web interface only
- Call recording capture and transcription are out of scope for v1; users may manually attach recordings as files
- Activity timeline pagination defaults to 25 items per page with infinite-scroll loading of older records
