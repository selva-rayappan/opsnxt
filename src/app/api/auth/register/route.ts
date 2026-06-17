import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { hashPassword } from "@/lib/auth/password";
import { validatePasswordAgainstPolicy } from "@/lib/auth/policy";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { registerSchema } from "@/lib/validation/auth";
import { writeAuditLog } from "@/lib/auth/audit";
import { getQueue } from "@/lib/queue/client";
import {
  SEND_VERIFICATION_EMAIL_JOB,
  type SendVerificationEmailPayload,
} from "@/lib/queue/jobs/send-verification-email";
import { withLogging } from "@/lib/middleware/logging";

const DEFAULT_POLICY = {
  minLength: 8,
  requireUppercase: false,
  requireNumber: false,
  requireSpecial: false,
};

const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SESSION_COOKIE =
  process.env.NODE_ENV === "production"
    ? "__Secure-authjs.session-token"
    : "authjs.session-token";

async function handler(req: NextRequest): Promise<NextResponse> {
  const body: unknown = await req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "BAD_REQUEST", issues: parsed.error.issues }, { status: 400 });
  }

  const { name, email, password, organisationName } = parsed.data;

  // Check global email uniqueness (required for OAuth account linking)
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return NextResponse.json({ error: "EMAIL_EXISTS" }, { status: 409 });
  }

  // Validate against default policy (org doesn't exist yet)
  const policyViolations = validatePasswordAgainstPolicy(password, DEFAULT_POLICY);
  if (policyViolations.length > 0) {
    return NextResponse.json(
      { error: "POLICY_VIOLATION", unmet: policyViolations },
      { status: 422 },
    );
  }

  const hashedPassword = await hashPassword(password);

  // Atomic transaction: org + user + policy
  const { user, organisation } = await prisma.$transaction(async (tx) => {
    const org = await tx.organisation.create({
      data: { name: organisationName },
    });

    const newUser = await tx.user.create({
      data: {
        name,
        email,
        hashedPassword,
        role: "OWNER",
        status: "ACTIVE",
        organisationId: org.id,
      },
    });

    await tx.passwordPolicy.create({
      data: {
        organisationId: org.id,
        ...DEFAULT_POLICY,
      },
    });

    return { user: newUser, organisation: org };
  });

  // Create email verification token
  const plainToken = generateToken();
  const tokenHash = hashToken(plainToken);
  const verifyExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await prisma.emailVerificationToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: verifyExpiry,
    },
  });

  // Write audit log
  await writeAuditLog({
    organisationId: organisation.id,
    actorUserId: user.id,
    eventType: "EMAIL_VERIFICATION_SENT",
    ipAddress: req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip"),
    userAgent: req.headers.get("user-agent"),
  });

  // Enqueue verification email asynchronously
  const appUrl = process.env["NEXTAUTH_URL"] ?? "http://localhost:3000";
  const verificationUrl = `${appUrl}/verify-email/${plainToken}`;

  try {
    const queue = await getQueue();
    await queue.send<SendVerificationEmailPayload>(SEND_VERIFICATION_EMAIL_JOB, {
      to: email,
      name,
      verificationUrl,
    });
  } catch (err) {
    // Email failure must not abort registration — log and continue
    console.error("[register] Failed to enqueue verification email:", err);
  }

  // Create session manually so the user is logged in immediately after registration
  const sessionToken = generateToken();
  const sessionExpires = new Date(Date.now() + SESSION_MAX_AGE_MS);
  const ipAddress = req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip");
  const userAgent = req.headers.get("user-agent");

  await prisma.session.create({
    data: {
      sessionToken,
      userId: user.id,
      expires: sessionExpires,
      ipAddress,
      userAgent: userAgent ? userAgent.substring(0, 500) : null,
      lastActiveAt: new Date(),
    },
  });

  const response = NextResponse.json(
    {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organisationId: user.organisationId,
      },
    },
    { status: 201 },
  );

  response.headers.set("x-user-id", user.id);
  response.headers.set("x-org-id", organisation.id);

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
