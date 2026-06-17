import { prisma } from "@/lib/db/client";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export interface RateLimitResult {
  locked: boolean;
  attemptCount: number;
}

export async function checkLoginAttempts(email: string, ip: string): Promise<RateLimitResult> {
  const windowStart = new Date(Date.now() - WINDOW_MS);

  const attemptCount = await prisma.loginAttempt.count({
    where: {
      email: email.toLowerCase(),
      success: false,
      createdAt: { gte: windowStart },
    },
  });

  return { locked: attemptCount >= MAX_ATTEMPTS, attemptCount };
}

export async function recordAttempt(email: string, ip: string, success: boolean): Promise<void> {
  await prisma.loginAttempt.create({
    data: {
      email: email.toLowerCase(),
      ipAddress: ip,
      success,
    },
  });
}

export async function clearAttempts(email: string): Promise<void> {
  await prisma.loginAttempt.deleteMany({
    where: { email: email.toLowerCase() },
  });
}
