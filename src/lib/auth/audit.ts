import { AuditEventType } from "@prisma/client";
import { prisma } from "@/lib/db/client";

export interface AuditEvent {
  organisationId: string;
  actorUserId?: string | null;
  eventType: AuditEventType;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

export async function writeAuditLog(event: AuditEvent): Promise<void> {
  await prisma.auditLogEntry.create({
    data: {
      organisationId: event.organisationId,
      actorUserId: event.actorUserId ?? null,
      eventType: event.eventType,
      ipAddress: event.ipAddress ?? null,
      userAgent: event.userAgent ?? null,
      metadata: event.metadata ?? undefined,
    },
  });
}
