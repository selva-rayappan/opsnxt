import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { forgotPasswordSchema } from "@/lib/validation/auth";
import { writeAuditLog } from "@/lib/auth/audit";
import { getQueue } from "@/lib/queue/client";
import {
  SEND_PASSWORD_RESET_EMAIL_JOB,
  type SendPasswordResetEmailPayload,
} from "@/lib/queue/jobs/send-password-reset-email";
import { withLogging } from "@/lib/middleware/logging";

const TOKEN_TTL_MS = 60 * 60 * 1000; // 60 minutes

async function handler(req: NextRequest): Promise<NextResponse> {
  const body: unknown = await req.json().catch(() => null);
  const parsed = forgotPasswordSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }

  const { email } = parsed.data;

  // Always return 200 — never reveal whether email exists
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

  if (user) {
    const plainToken = generateToken();
    const tokenHash = hashToken(plainToken);
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });

    const appUrl = process.env["NEXTAUTH_URL"] ?? "http://localhost:3000";
    const resetUrl = `${appUrl}/reset-password/${plainToken}`;

    try {
      const queue = await getQueue();
      await queue.send<SendPasswordResetEmailPayload>(SEND_PASSWORD_RESET_EMAIL_JOB, {
        to: email,
        name: user.name,
        resetUrl,
      });
    } catch (err) {
      console.error("[forgot-password] Failed to enqueue reset email:", err);
    }

    await writeAuditLog({
      organisationId: user.organisationId,
      actorUserId: user.id,
      eventType: "PASSWORD_RESET_REQUESTED",
      ipAddress: req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip"),
      userAgent: req.headers.get("user-agent"),
    });
  }

  return NextResponse.json({ message: "If that email exists, a reset link has been sent." });
}

export const POST = withLogging(handler as Parameters<typeof withLogging>[0]);
