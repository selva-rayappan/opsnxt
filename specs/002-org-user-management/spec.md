# Feature Specification: Organizations and Users

**Feature Branch**: `002-org-user-management`

**Created**: 2026-06-16

**Status**: Draft

**Input**: User description: "Module: Organizations and Users — multi-tenant CRM operation where each organization manages its own users, settings, and data."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create Organization and Establish Ownership (Priority: P1)

A founder or primary administrator creates a new organization in OpsNext. Upon creation, they are automatically designated as the Organization Owner and gain full administrative control. The organization becomes a fully isolated tenant with its own data namespace.

**Why this priority**: All other capabilities depend on an organization existing. This is the foundational act that enables every subsequent user management action.

**Independent Test**: Can be fully tested by creating a new organization through the setup flow, confirming the creator appears as Owner in the member list, and verifying no data is shared with any other organization.

**Acceptance Scenarios**:

1. **Given** a new user has no organization, **When** they complete the organization creation form with a unique name, **Then** a new organization is created, the user is recorded as Owner, and they are directed to the organization dashboard.
2. **Given** an organization name that already exists in the system, **When** a user attempts to create an organization with the same name, **Then** the system rejects the request with a clear error explaining the name must be unique.
3. **Given** the Owner views their organization settings, **When** they examine the member list, **Then** they see themselves listed as Owner with all permissions visible.

---

### User Story 2 - Invite and Onboard New Users (Priority: P1)

An Owner or Admin invites a new user to join their organization by providing the invitee's email address and assigning a role. The invitee receives a notification and can accept or decline. Upon acceptance, they become an active member of the organization with the assigned role.

**Why this priority**: User onboarding is the core daily workflow for any organization administrator. Without this, the system cannot grow its user base.

**Independent Test**: Can be fully tested by inviting a new email address, having the invitee accept the invitation, and confirming the user appears as an active member with the correct role.

**Acceptance Scenarios**:

1. **Given** an Owner or Admin is on the user management page, **When** they submit an invitation with a valid email and a chosen role, **Then** an invitation is recorded and a notification is dispatched to the invitee.
2. **Given** an invitation has been sent, **When** the invitee accepts within 7 days, **Then** they become an active member of the organization with the assigned role and can access organization resources.
3. **Given** an invitee ignores the invitation for more than 7 days, **When** they attempt to use the invitation link, **Then** the system informs them the invitation has expired and prompts them to request a new one.
4. **Given** an invitation is sent to an email that already has an active membership in the same organization, **When** the admin submits the invitation, **Then** the system rejects the request with a clear explanation.

---

### User Story 3 - Manage User Roles and Permissions (Priority: P2)

An Owner or Admin reviews and changes the roles of existing organization members to reflect their evolving responsibilities. Role changes take effect immediately so that access rights are always current.

**Why this priority**: Organizations change over time — people are promoted, change teams, or leave roles. Role management ensures access rights stay aligned with responsibilities.

**Independent Test**: Can be fully tested by changing a member's role from User to Manager, then confirming the member's permission set updates immediately without requiring a re-login.

**Acceptance Scenarios**:

1. **Given** an Admin views the member list, **When** they change a member's role from User to Manager, **Then** the change takes effect immediately and is recorded in the audit log.
2. **Given** an Admin views the member list, **When** they attempt to change the Owner's role, **Then** the system rejects the action with a message explaining only the Owner can transfer ownership.
3. **Given** a Manager views the member list, **When** they attempt to change any user's role, **Then** the action is unavailable — role changes are restricted to Owner and Admin.
4. **Given** a role change is made, **When** the affected user performs their next action, **Then** they immediately operate under the new permission set without needing to log out and back in.

---

### User Story 4 - Activate and Deactivate Users (Priority: P2)

An Owner or Admin deactivates a member who has left the organization or whose access needs to be suspended. Deactivated users lose access immediately while their historical data and activity records are preserved. Owners and Admins can also reactivate users when needed.

**Why this priority**: Timely deactivation is a security requirement. When someone leaves an organization, their access must be revocable without destroying audit history.

**Independent Test**: Can be fully tested by deactivating a member, confirming they cannot access the organization, then reactivating them and confirming access is restored.

**Acceptance Scenarios**:

1. **Given** an Admin selects an active member, **When** they deactivate the member, **Then** the member's status changes to Inactive, access is revoked immediately, and the action is logged.
2. **Given** a deactivated user attempts to access organization resources, **When** they try to authenticate or navigate, **Then** they are denied access and informed their account has been deactivated.
3. **Given** a deactivated member's history, **When** an Admin views past activities and records linked to that member, **Then** all historical records remain intact and attributable to the deactivated user.
4. **Given** a deactivated member, **When** an Admin reactivates them, **Then** access is restored immediately and the reactivation is recorded in the audit log.

---

### User Story 5 - Manage Teams (Priority: P2)

An Owner or Admin creates teams to group members who collaborate on shared work. Users can be assigned to multiple teams. Team membership is visible to all organization members and aids in routing assignments and filtered views.

**Why this priority**: Teams are the primary structural unit for collaboration in a CRM. They enable scoped views, assignments, and reporting.

**Independent Test**: Can be fully tested by creating a team, adding two members, and confirming those members appear as team members and the team appears in their profile.

**Acceptance Scenarios**:

1. **Given** an Admin is on the Teams management page, **When** they create a new team with a unique name, **Then** the team is created and appears in the organization's team directory.
2. **Given** an Admin selects a team, **When** they add an active organization member to the team, **Then** the member appears in the team's roster and the assignment is recorded.
3. **Given** a member belongs to Team A and Team B, **When** their membership is viewed, **Then** both team assignments are displayed.
4. **Given** an Admin selects a team with no members, **When** they delete the team, **Then** the team is removed. If the team has members, the system warns and requires confirmation before deletion.
5. **Given** a Manager or User views the Teams page, **When** they browse teams, **Then** they can view team membership but cannot create, edit, or delete teams.

---

### User Story 6 - Manage Departments (Priority: P3)

An Owner or Admin creates departments that represent functional units (e.g., Sales, Marketing, Support). Each active user is assigned to at most one department. Departments provide an organizational grouping layer above teams.

**Why this priority**: Departments enable reporting and filtering at a higher organizational level. Valuable once teams exist, but less urgent than core user onboarding.

**Independent Test**: Can be fully tested by creating a department, assigning a user to it, confirming the user's department is shown on their profile, and verifying a user cannot be in two departments simultaneously.

**Acceptance Scenarios**:

1. **Given** an Admin creates a new department, **When** the department name is unique within the organization, **Then** the department is created and appears in the department directory.
2. **Given** an Admin assigns a user to a department, **When** that user is already in another department, **Then** the system moves the user to the new department (replacing the old assignment) and records the change.
3. **Given** a user has no department assigned, **When** their profile is viewed, **Then** the department field is shown as unassigned.
4. **Given** an Admin attempts to delete a department with active members, **When** they confirm the deletion, **Then** the system removes the department and clears the department assignment for all affected members.

---

### User Story 7 - Transfer Organization Ownership (Priority: P3)

The current Owner transfers ownership of the organization to another active member. The new Owner gains full control, and the former Owner is automatically downgraded to Admin. This transfer requires explicit confirmation to prevent accidental execution.

**Why this priority**: Ownership transfer is an infrequent but critical operation (founding team changes, acquisitions). It must be correct and auditable, but is lower priority than daily administrative tasks.

**Independent Test**: Can be fully tested by an Owner initiating a transfer to an active Admin, completing the confirmation step, and verifying the new Owner appears as Owner while the former Owner is now shown as Admin.

**Acceptance Scenarios**:

1. **Given** the Owner selects an active member to receive ownership, **When** they confirm the transfer, **Then** the selected member becomes the Owner, the former Owner becomes Admin, and both changes are recorded in the audit log.
2. **Given** the Owner initiates a transfer, **When** they do not confirm the action, **Then** no change occurs and both parties retain their current roles.
3. **Given** the Owner attempts to transfer ownership to an inactive member, **When** they submit the request, **Then** the system rejects the transfer and explains that the recipient must be an active member.
4. **Given** an Admin or other role, **When** they attempt to access the ownership transfer feature, **Then** the feature is not accessible to them.

---

### Edge Cases

- What happens when the last active Owner is deactivated? The system MUST prevent deactivation of the sole Owner — at least one active Owner must exist at all times.
- What happens if an invited user's email domain is changed before they accept? The invitation is bound to the original email address; the invitee must use that address to accept.
- What happens when a team or department is deleted that has active members? The system warns the admin, requires explicit confirmation, and upon deletion removes all memberships without deleting the members themselves.
- What happens when a Manager is the only member of a team and is deactivated? The team remains but has zero active members; the Admin is notified to reassign.
- What if the same user is invited twice? The system rejects duplicate pending invitations to the same email address within the same organization.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow an authenticated user to create a new organization with a unique display name, automatically assigning them the Owner role.
- **FR-002**: Every data record (members, teams, departments, settings) MUST be scoped to a single organization and MUST NOT be accessible by members of any other organization.
- **FR-003**: Owner and Admin roles MUST be able to invite external users by email address, specifying the role to be assigned upon acceptance.
- **FR-004**: Invited users MUST receive a notification containing a time-limited acceptance link; the link MUST expire after 7 days if not used.
- **FR-005**: Accepting an invitation MUST create an active organization membership with the role specified at invitation time.
- **FR-006**: System MUST enforce a four-tier permission hierarchy: Owner > Admin > Manager > User, where higher-tier roles subsume lower-tier permissions.
- **FR-007**: Owner and Admin MUST be able to change the role of any member below Owner; no role MAY be elevated to Owner except through the ownership transfer process.
- **FR-008**: Owner and Admin MUST be able to deactivate any active member below their own tier; deactivation MUST revoke access immediately.
- **FR-009**: Deactivated members MUST retain all historical records (activities, audit logs, assignments) in a preserved, attributable state.
- **FR-010**: Owner and Admin MUST be able to reactivate any inactive member, restoring access immediately.
- **FR-011**: System MUST prevent the sole active Owner from being deactivated or having their role changed, ensuring at least one active Owner exists at all times.
- **FR-012**: Owner MUST be able to transfer ownership to any active organization member; the transfer MUST require explicit two-step confirmation.
- **FR-013**: Upon successful ownership transfer, the former Owner MUST be automatically assigned the Admin role.
- **FR-014**: Admin MUST be able to create, rename, and delete named teams within their organization.
- **FR-015**: Active members MUST be assignable to zero or more teams; a member MAY belong to multiple teams simultaneously.
- **FR-016**: Admin MUST be able to create, rename, and delete named departments within their organization.
- **FR-017**: Active members MUST be assignable to at most one department at a time; assigning a member to a new department MUST replace any prior department assignment.
- **FR-018**: Every administrative action (organization creation, invitation, role change, activation/deactivation, team/department changes, ownership transfer) MUST be recorded in an immutable audit log containing: actor identity, action type, affected record, timestamp, and before/after state.
- **FR-019**: System MUST display each member's current role and status (active/inactive) clearly in the user administration interface.
- **FR-020**: Manager and User roles MUST have read-only visibility of teams and departments; they MUST NOT be able to create, modify, or delete teams, departments, or memberships.

### Key Entities *(include if feature involves data)*

- **Organization**: A named tenant representing a company or team. Holds all member, team, department, and setting data. Uniquely identified; data never crosses organization boundaries.
- **OrganizationMember**: The relationship between a user and an organization, capturing their assigned role (Owner/Admin/Manager/User) and current status (active/inactive). A single user account may be a member of multiple organizations as separate records.
- **Invitation**: A pending request for an external user (identified by email) to join an organization at a specified role. Carries an expiry date and status (pending / accepted / declined / expired).
- **Team**: A named grouping of organization members used for collaboration and routing. Belongs to one organization. Members can belong to multiple teams.
- **Department**: A named functional unit within an organization. Belongs to one organization. Each member may belong to at most one department.
- **AuditLogEntry**: An immutable record of an administrative action. Contains: actor (member ID), action type, target record type and ID, timestamp, organization ID, and before/after field values. Append-only; never modified or deleted.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An administrator can complete the full user onboarding flow — invite, accept, role confirmed — in under 3 minutes from start to finish.
- **SC-002**: Role changes and deactivations take effect within 1 second of the administrator confirming the action; the affected user is denied access on their next request.
- **SC-003**: Every administrative action appears in the audit log within 5 seconds of occurrence, without requiring a page refresh.
- **SC-004**: The system supports organizations with up to 10,000 active members, with all user administration screens loading in under 2 seconds.
- **SC-005**: Cross-tenant isolation tests pass with zero data leakage — no query executed on behalf of one organization returns data belonging to another.
- **SC-006**: A new administrator with no prior training can locate any user management function (invite, deactivate, create team) within 5 minutes of first access.
- **SC-007**: 100% of administrative actions that modify organization membership or structure are traceable in the audit log by actor, action, and timestamp.

## Assumptions

- A single user account (identified by email) may be a member of multiple organizations simultaneously; membership context is resolved at login or via organization switcher.
- Invitation notifications are delivered in-app and optionally by email; the exact delivery mechanism is determined during planning.
- Invitation links expire after 7 days — this is the industry-standard default; it may be made configurable in a future iteration.
- Departments are flat with no parent-child hierarchy; hierarchical departments are out of scope for v1.
- Teams are flat with no parent-child hierarchy; nested teams are out of scope for v1.
- Bulk user import (CSV upload) is out of scope for v1; all user onboarding goes through the invitation flow.
- SSO / SAML organization-level configuration is out of scope for v1; authentication uses the platform's standard mechanism.
- Mobile-specific administration views are out of scope for v1; the administration interface is desktop-first.
- Manager and User roles have no user administration capabilities; only Owner and Admin can modify membership, roles, teams, or departments.
- The system relies on the existing platform authentication for identity; this feature does not define a new login mechanism.
