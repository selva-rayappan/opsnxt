/**
 * Activities Module — API Contract
 *
 * Canonical TypeScript interfaces for the Activities feature.
 * This file is the source of truth during planning; copy to src/types/activities.ts
 * before implementation begins (Principle IX: API-First Design).
 *
 * All route handlers MUST accept and return these types.
 * All Zod schemas MUST be derived from these interfaces.
 */

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export type ActivityType =
  | 'CALL'
  | 'EMAIL'
  | 'MEETING'
  | 'WHATSAPP_MESSAGE'
  | 'NOTE'
  | 'TASK_COMPLETION'

export type ActivityDirection = 'INBOUND' | 'OUTBOUND' | 'NA'

export type ActivitySource = 'MANUAL' | 'EMAIL_SYNC' | 'WHATSAPP_SYNC' | 'AI_INFERENCE'

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed'

// ---------------------------------------------------------------------------
// Core Entities
// ---------------------------------------------------------------------------

export interface Activity {
  id: string
  organisationId: string
  type: ActivityType
  subject: string
  notes?: string
  dateTime: string            // ISO 8601 — when the interaction occurred
  direction: ActivityDirection
  source: ActivitySource
  externalId?: string         // for deduplication (e.g., email message-ID)
  linkedContactId?: string
  linkedCompanyId?: string
  isArchived: boolean
  isUnlinked: boolean         // true = pending review queue linkage
  createdAt: string           // ISO 8601
  updatedAt: string           // ISO 8601
  // Optionally included via ?include=attachments,actionItems
  attachments?: ActivityAttachment[]
  actionItems?: ActivityActionItem[]
}

export interface ActivityAttachment {
  id: string
  activityId: string
  organisationId: string
  fileName: string
  fileSize: number            // bytes
  storageKey: string          // opaque key for FileStorageService
  uploadedAt: string          // ISO 8601
  downloadUrl?: string        // presigned URL, short-lived (generated on GET)
}

export interface ActivityActionItem {
  id: string
  activityId: string
  organisationId: string
  description: string
  extractedAt: string         // ISO 8601
  isResolved: boolean
  resolvedAt?: string         // ISO 8601
}

export interface ActivityAiSummary {
  id: string
  organisationId: string
  contactId?: string
  companyId?: string
  summary: string             // 3–5 sentence AI-generated narrative
  periodStart: string         // ISO 8601
  periodEnd: string           // ISO 8601
  generatedAt: string         // ISO 8601
}

// ---------------------------------------------------------------------------
// Request Types
// ---------------------------------------------------------------------------

export interface CreateActivityRequest {
  type: ActivityType
  subject: string             // required, non-empty
  notes?: string
  dateTime: string            // ISO 8601
  direction?: ActivityDirection  // defaults to NA
  linkedContactId?: string
  linkedCompanyId?: string
  // At least one of linkedContactId or linkedCompanyId must be provided
  // (unless creating an unlinked activity via internal automation)
}

export interface UpdateActivityRequest {
  subject?: string
  notes?: string
  dateTime?: string           // ISO 8601
  direction?: ActivityDirection
  linkedContactId?: string
  linkedCompanyId?: string
}

export interface LinkActivityRequest {
  linkedContactId?: string
  linkedCompanyId?: string
  // At least one must be provided
}

export interface ListActivitiesRequest {
  contactId?: string
  companyId?: string
  types?: ActivityType[]       // filter by one or more types
  sources?: ActivitySource[]   // filter by source
  dateFrom?: string            // ISO 8601, inclusive
  dateTo?: string              // ISO 8601, inclusive
  search?: string              // full-text search on subject + notes
  isUnlinked?: boolean         // true = review queue only
  cursor?: string              // opaque pagination cursor (base64 encoded)
  limit?: number               // default 25, max 100
}

export interface SummarizeActivitiesRequest {
  contactId?: string
  companyId?: string           // exactly one of contactId or companyId
  periodDays?: number          // default 30; how far back to summarise
}

export interface UpdateActionItemRequest {
  isResolved: boolean
}

// ---------------------------------------------------------------------------
// Response Types
// ---------------------------------------------------------------------------

export interface ListActivitiesResponse {
  activities: Activity[]
  nextCursor: string | null    // null when no more pages
}

export interface SummarizeActivitiesResponse {
  jobId: string
  status: JobStatus
  summary?: ActivityAiSummary  // populated when status = 'completed'
}

export interface JobStatusResponse {
  jobId: string
  status: JobStatus
  result?: ActivityAiSummary
  error?: string
}

export interface DeleteResponse {
  success: boolean
}

// ---------------------------------------------------------------------------
// API Route Map
// ---------------------------------------------------------------------------
//
// All routes are under /api/ and require authentication (NextAuth.js v5 session).
// All routes enforce organisationId scoping at the service layer.
//
// Activity CRUD:
//   GET    /api/activities                          → ListActivitiesResponse
//   POST   /api/activities                          → Activity (HTTP 201)
//   GET    /api/activities/:id                      → Activity
//   PUT    /api/activities/:id                      → Activity
//   DELETE /api/activities/:id                      → DeleteResponse
//
// Contact/Company-scoped shortcuts:
//   GET    /api/contacts/:contactId/activities      → ListActivitiesResponse
//   GET    /api/companies/:companyId/activities     → ListActivitiesResponse
//
// Unlinked review queue:
//   GET    /api/activities/unlinked                 → ListActivitiesResponse
//   PUT    /api/activities/:id/link                 → Activity
//
// Attachments:
//   POST   /api/activities/:id/attachments          → ActivityAttachment (HTTP 201)
//   DELETE /api/activities/:id/attachments/:attId   → DeleteResponse
//
// AI features (async):
//   POST   /api/activities/summarize                → SummarizeActivitiesResponse (HTTP 202)
//   GET    /api/activities/jobs/:jobId              → JobStatusResponse
//
// Action items:
//   GET    /api/activities/:id/action-items         → ActivityActionItem[]
//   PATCH  /api/activities/:id/action-items/:itemId → ActivityActionItem
//
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Internal Job Payloads (pg-boss)
// ---------------------------------------------------------------------------

export interface EmailSyncJobPayload {
  organisationId: string
  messageId: string            // email message-ID for deduplication
  subject: string
  body?: string
  from: string                 // email address
  to: string[]
  dateTime: string             // ISO 8601
  direction: 'INBOUND' | 'OUTBOUND'
}

export interface SummarizeJobPayload {
  organisationId: string
  contactId?: string
  companyId?: string
  periodDays: number
  jobId: string                // pg-boss job ID for status tracking
}

export interface ExtractActionItemsJobPayload {
  organisationId: string
  activityId: string
  notes: string
}
