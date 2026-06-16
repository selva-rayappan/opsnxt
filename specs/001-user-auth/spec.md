# Feature Specification: Authentication Module

**Feature Branch**: `001-user-auth`

**Created**: 2026-06-16

**Status**: Draft

**Input**: Authentication module for OpsNext CRM â€” secure, low-friction access for four user
roles across multi-tenant organisations. Capabilities: registration, email/password login,
Google SSO, password reset, session management, logout from all devices.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Organisation Owner Registers a New Account (Priority: P1)

An organisation owner visits OpsNext for the first time and signs up. They provide their
name, work email, organisation name, and a password. Within 2 minutes they are logged in,
inside their new workspace, and ready to invite team members. A verification email is sent
in the background but does not block access.

**Why this priority**: This is the onboarding entry point. If registration is slow or
confusing, no other feature is ever used.

**Independent Test**: Can be fully tested by completing registration and verifying the user
lands in an empty workspace dashboard within 2 minutes, with a verification email in their
inbox.

**Acceptance Scenarios**:

1. **Given** a visitor submits the registration form with name, email, organisation name, and
   a policy-compliant password, **When** the form is confirmed, **Then** the user is logged
   in and arrives at their workspace dashboard within 2 seconds of submission.
2. **Given** the submitted email already belongs to an existing account, **When** the form is
   submitted, **Then** the system displays a clear error ("An account with this email already
   exists") without revealing whether a password or Google login was used.
3. **Given** registration completes, **When** the user checks their inbox, **Then** a
   verification email arrives within 60 seconds with a link valid for 7 days.

---

### User Story 2 - User Logs In with Email and Password (Priority: P1)

An existing user enters their email and password on the login page. The system authenticates
them and redirects them to their workspace dashboard within 2 seconds.

**Why this priority**: The daily entry point for every user. Failures here block all other
value delivery.

**Independent Test**: Can be fully tested by logging in as an existing user and verifying
arrival at the dashboard within 2 seconds.

**Acceptance Scenarios**:

1. **Given** a user enters a correct email and password, **When** they submit, **Then** they
   are redirected to their workspace dashboard within 2 seconds.
2. **Given** a user enters an incorrect password, **When** they submit, **Then** a generic
   error is shown ("Incorrect email or password") without indicating which field was wrong.
3. **Given** a user has failed login 5 consecutive times, **When** they attempt a 6th login,
   **Then** the account is locked for 15 minutes and the user receives a lockout email with
   an unlock link.

---

### User Story 3 - User Logs In via Google (Priority: P1)

A user clicks "Continue with Google", selects their Google account, and is redirected back
into OpsNext. If the Google email matches an existing account, they are logged in. If not,
the system prompts them to either create a new organisation or request an invitation link.

**Why this priority**: Google SSO dramatically reduces onboarding friction and is the primary
SSO path for startups and agencies (the target audience).

**Independent Test**: Can be fully tested by completing a Google OAuth flow and verifying the
user is landed in their workspace within 3 seconds of Google callback.

**Acceptance Scenarios**:

1. **Given** a user clicks "Continue with Google" and authorises the request, **When** Google
   redirects back to OpsNext, **Then** the user is logged in and redirected to their dashboard
   within 3 seconds.
2. **Given** the Google email matches an existing email/password account, **When** the OAuth
   flow completes, **Then** both login methods are linked and the user sees a one-time notice
   that their Google account has been connected.
3. **Given** the Google email has no matching OpsNext account, **When** the OAuth flow
   completes, **Then** the system offers the user the option to create a new organisation or
   enter an invitation code.

---

### User Story 4 - User Resets a Forgotten Password (Priority: P2)

A user who has forgotten their password requests a reset email. They click the link, enter
a new password, and are logged in. The reset link expires after 60 minutes and is single-use.

**Why this priority**: A broken password reset flow permanently locks out users and generates
support tickets.

**Independent Test**: Can be fully tested end-to-end: request reset, receive email within
60 seconds, click link, set new password, confirm login works.

**Acceptance Scenarios**:

1. **Given** a user submits a password reset request for a valid email, **When** confirmed,
   **Then** a reset email arrives within 60 seconds with a link valid for 60 minutes.
2. **Given** a user submits a reset request for a non-existent email, **When** confirmed,
   **Then** the same success message is shown (no email enumeration), and no email is sent.
3. **Given** a user sets a new password via the reset link, **When** submitted, **Then** all
   existing sessions are revoked, the user is logged in with a new session, and the reset
   link cannot be used again.

---

### User Story 5 - Admin Invites a Team Member (Priority: P2)

An admin enters a new user's email address and selects a role. The system sends an invitation
email. The invitee clicks the link, sets their password (or uses Google), and joins the
organisation workspace. The invitation expires after 7 days.

**Why this priority**: Team growth requires a frictionless invite flow. Without it, admins
must manually create accounts, defeating the low-friction onboarding goal.

**Independent Test**: Can be fully tested by inviting a new email, accepting the invitation,
and verifying the new user appears in the Admin user list with the correct role.

**Acceptance Scenarios**:

1. **Given** an admin invites a new user by email with a selected role, **When** confirmed,
   **Then** the invitee receives an email within 60 seconds with a link valid for 7 days.
2. **Given** the invitee clicks the invitation link within 7 days, **When** they set a
   password (or use Google with the same email), **Then** their account is activated and they
   are logged into the organisation workspace.
3. **Given** an invitation link has expired, **When** the invitee clicks it, **Then** the
   system displays an expiry message and allows the admin to resend the invitation.

---

### User Story 6 - User Manages Active Sessions and Logs Out Everywhere (Priority: P3)

An authenticated user visits their security settings and sees a list of their active sessions
(device type, approximate location, last active). They can revoke any individual session or
log out from all devices simultaneously.

**Why this priority**: Session visibility is a standard security expectation for SaaS tools
and is required by Principle VI (Security and Auditability).

**Independent Test**: Can be fully tested by logging in from two different browsers, viewing
both sessions in settings, revoking one, and verifying the revoked session can no longer
access the app.

**Acceptance Scenarios**:

1. **Given** a user has active sessions on multiple devices, **When** they view their security
   settings, **Then** each session is listed with its device type and last-active timestamp.
2. **Given** a user clicks "Revoke" on a specific session, **When** confirmed, **Then** that
   session token becomes invalid immediately and the user on that device is redirected to login.
3. **Given** a user clicks "Log out from all devices", **When** confirmed, **Then** all
   sessions except the current one are revoked within 5 seconds, and the user remains logged
   in on the current device.

---

### User Story 7 - Admin Configures Organisation Password Policy (Priority: P3)

An admin sets the organisation's password requirements: minimum length, and whether uppercase
letters, numbers, and special characters are required. The policy is applied immediately to
all future password creations and changes; existing passwords are not invalidated.

**Why this priority**: Password policy is a compliance and trust signal for the buying
organisation's IT teams.

**Independent Test**: Can be fully tested by setting a policy requiring 12+ characters,
attempting to register with a 9-character password, and verifying rejection.

**Acceptance Scenarios**:

1. **Given** an admin sets a minimum password length of 12, **When** they save the policy,
   **Then** all subsequent password creations and resets in that organisation enforce the
   12-character minimum.
2. **Given** an admin enables "require special character", **When** a user tries to reset
   their password with a policy-non-compliant password, **Then** they receive an inline
   validation error specifying the unmet requirements.
3. **Given** a policy change is saved, **When** a user with an old (pre-policy) password
   next logs in, **Then** their existing session is unaffected and they are not forced to
   change their password immediately.

---

### Edge Cases

- What if a user's account is deactivated while they are logged in? All active sessions are revoked immediately; next request returns a "Your account has been deactivated" message.
- What if a user attempts to register with an email domain that matches an existing organisation? No restriction in v1 â€” they create a separate organisation.
- What if a Google OAuth callback fails or times out? The user sees a friendly error and is returned to the login page with their email pre-filled.
- What if a user uses "log out from all devices" and is the only admin in the org? The action succeeds; they remain logged in on the current device.
- What if two password reset links are requested in quick succession? The first link is invalidated when the second is requested; only the latest link is valid.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow any visitor to register a new organisation account by providing full name, work email, organisation name, and a password that meets the default policy.
- **FR-002**: System MUST log the user in immediately upon registration; email verification MUST be required within 7 days but MUST NOT block initial access.
- **FR-003**: System MUST allow registered users to log in with email and password and receive an authenticated session within 2 seconds.
- **FR-004**: System MUST allow users to log in via Google OAuth; on first Google login, the Google account MUST be linked to the matching OpsNext email account if one exists.
- **FR-005**: System MUST lock an account for 15 minutes after 5 consecutive failed login attempts and notify the user by email.
- **FR-006**: System MUST allow users to request a password reset email that contains a single-use link valid for 60 minutes.
- **FR-007**: System MUST never reveal whether a given email address exists in the system in response to a login or password reset request (prevent email enumeration).
- **FR-008**: System MUST maintain server-side sessions; sessions MUST persist for 30 days if "remember me" is selected, or until the browser session ends otherwise.
- **FR-009**: System MUST allow users to view all active sessions with device type and last-active timestamp in their security settings.
- **FR-010**: System MUST allow users to revoke any individual session or all sessions except the current one.
- **FR-011**: System MUST allow Admins to invite new users by email with a specified role; invitation links MUST be valid for 7 days and single-use.
- **FR-012**: System MUST allow Admins to resend or cancel a pending invitation.
- **FR-013**: System MUST allow Admins to configure the organisation's password policy: minimum length (8â€“32 characters), require uppercase letter, require number, require special character.
- **FR-014**: System MUST enforce the active password policy on all password creation and reset flows; inline validation MUST display unmet requirements before form submission.
- **FR-015**: System MUST record every authentication event in the audit log: login (success/failure), logout, session revocation, password reset request, password change, invitation sent/accepted.
- **FR-016**: System MUST enforce multi-tenant isolation: a session scoped to Organisation A MUST never be able to access data belonging to Organisation B.

### Key Entities

- **User**: id, full name, email (unique per org), role (Owner / Admin / Manager / Sales Rep), status (active / invited / deactivated), email verified flag, last login timestamp, organisation id.
- **Organisation**: id, name, plan, default password policy settings, creation date.
- **PasswordPolicy**: linked to Organisation; minimum length, require uppercase, require number, require special character.
- **Session**: id, user id, device info (type, browser, OS), approximate location, created at, last active at, expires at, revoked at.
- **PasswordResetToken**: id, user id, token (hashed), expires at, used at.
- **EmailVerificationToken**: id, user id, token (hashed), expires at, used at.
- **InvitationToken**: id, invited email, role, invited-by user id, organisation id, expires at, accepted at, revoked at.
- **AuditLogEntry**: id, actor user id, organisation id, event type, metadata (IP, device, before/after values), timestamp.

## Success Criteria *(mandatory)*

- **SC-001**: A new organisation owner completes registration and arrives in a usable workspace dashboard in under 2 minutes from first page visit.
- **SC-002**: Email/password login completes and lands the user in their dashboard in under 2 seconds.
- **SC-003**: Google SSO login completes and lands the user in their dashboard in under 3 seconds from OAuth callback.
- **SC-004**: Password reset emails arrive in the user's inbox within 60 seconds of the request.
- **SC-005**: 100% of authentication events (login, logout, failed attempt, password reset, session revocation) appear in the audit log within 5 seconds of occurrence.
- **SC-006**: Zero cross-organisation data access vulnerabilities detected in functional and security testing.
- **SC-007**: At least one social SSO provider (Google) is fully operational; the architecture allows additional providers to be added without schema changes.

## Assumptions

- Google is the only SSO provider in v1; Microsoft (Outlook/Azure AD) and other OAuth providers are scoped for a future minor release.
- Multi-factor authentication (MFA / 2FA) is out of scope for v1; it is a candidate for v1.1.
- Sessions are stored server-side (not stateless JWT-only); this is required to support immediate session revocation (FR-010).
- The Organisation Owner role is assigned to the user who performs initial registration; it cannot be reassigned in v1 (candidate for v1.1).
- Email verification uses a 7-day grace period to avoid blocking onboarding; unverified accounts after 7 days are prompted to verify but not locked out in v1.
- There is no self-serve account deletion in v1; organisations contact support to have accounts removed.
- "Advanced enterprise identity federation" (SAML, LDAP, SCIM) is explicitly out of scope per the feature brief.

