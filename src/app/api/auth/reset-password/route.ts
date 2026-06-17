import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { hashPassword } from "@/lib/auth/password";
import { hashToken, generateToken } from "@/lib/auth/tokens";
import { validatePasswordAgainstPolicy } from "@/lib/auth/policy";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { writeAuditLog } from "@/lib/auth/audit";
import { withLogging } from "@/lib/middleware/logging";

const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE =
  process.env.NODE_ENV === "production"
    ? "__Secure-authjs.session-token"
    : "authjs.session-token";

async function handler(req: NextRequest): Promise<NextResponse> {
  const body: unknown = await req.json().catch(() => null);
  const parsed = resetPasswordSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }

  const { token: plainToken, newPassword } = parsed.data;
  const tokenHash = hashToken(plainToken);
  const now = new Date();

  const resetToken = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: { organisation: { include: { passwordPolicy: true } } },
      },
    },
  });

  if (!resetToken || resetToken.usedAt || resetToken.expiresAt < now) {
    return NextResponse.json({ error: "TOKEN_INVALID" }, { status: 404 });
  }

  const user = resetToken.user;
  const policy = user.organisation.passwordPolicy ?? {
    minLength: 8,
    requireUppercase: false,
    requireNumber: false,
    requireSpecial: false,
  };

  const violations = validatePasswordAgainstPolicy(newPassword, policy);
  if (violations.length > 0) {
    return NextResponse.json({ error: "POLICY_VIOLATION", unmet: violations }, { status: 422 });
  }

  const hashedPassword = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { hashedPassword },
    });

    await tx.passwordResetToken.update({
      where: { id: resetToken.id },
      data: { usedAt: now },
    });

    // Revoke all existing sessions
    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    });
  });

  await writeAuditLog({
    organisationId: user.organisationId,
    actorUserId: user.id,
    eventType: "PASSWORD_RESET_COMPLETED",
    ipAddress: req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip"),
    userAgent: req.headers.get("user-agent"),
    metadata: { sessionsRevoked: true },
  });

  // Create new session
  const sessionToken = generateToken();
  const sessionExpires = new Date(Date.now() + SESSION_MAX_AGE_MS);

  await prisma.session.create({
    data: {
      sessionToken,
      userId: user.id,
      expires: sessionExpires,
      lastActiveAt: now,
      ipAddress: req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip"),
    },
  });

  const response = NextResponse.json({ message: "Password reset successful." });
  response.headers.set("x-user-id", user.id);
  response.headers.set("x-org-id", user.organisationId);

  response.cookies.set({
    name: SESSION_COOKIE,
    value: sessionToken,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: sessionExpires,
    path: "/",
  });

  return response;
}

export const POST = withLogging(handler as Parameters<typeof withLogging>[0]);
