/**
 * T031 — Integration tests for login rate limiting
 * TDD: these tests MUST FAIL before rate-limit.ts is implemented.
 */

import { prisma } from "@/lib/db/client";
import {
  checkLoginAttempts,
  recordAttempt,
  clearAttempts,
} from "@/lib/auth/rate-limit";

describe("Login rate limiting (LoginAttempt table)", () => {
  const testEmail = `rate-limit-${Date.now()}@test.example`;
  const testIp = "127.0.0.1";

  afterEach(async () => {
    await prisma.loginAttempt.deleteMany({ where: { email: testEmail } });
  });

  it("returns locked=false when there are no attempts", async () => {
    const result = await checkLoginAttempts(testEmail, testIp);
    expect(result.locked).toBe(false);
    expect(result.attemptCount).toBe(0);
  });

  it("returns locked=false after 4 failed attempts", async () => {
    for (let i = 0; i < 4; i++) {
      await recordAttempt(testEmail, testIp, false);
    }
    const result = await checkLoginAttempts(testEmail, testIp);
    expect(result.locked).toBe(false);
    expect(result.attemptCount).toBe(4);
  });

  it("returns locked=true after 5 failed attempts within 15 minutes", async () => {
    for (let i = 0; i < 5; i++) {
      await recordAttempt(testEmail, testIp, false);
    }
    const result = await checkLoginAttempts(testEmail, testIp);
    expect(result.locked).toBe(true);
    expect(result.attemptCount).toBe(5);
  });

  it("creates a LoginAttempt row on each call to recordAttempt", async () => {
    await recordAttempt(testEmail, testIp, false);
    const count = await prisma.loginAttempt.count({ where: { email: testEmail } });
    expect(count).toBe(1);
  });

  it("clearAttempts removes all rows for the email", async () => {
    await recordAttempt(testEmail, testIp, false);
    await recordAttempt(testEmail, testIp, false);
    await clearAttempts(testEmail);

    const count = await prisma.loginAttempt.count({ where: { email: testEmail } });
    expect(count).toBe(0);
  });

  it("does not count attempts older than 15 minutes", async () => {
    // Directly insert a stale attempt
    await prisma.loginAttempt.create({
      data: {
        email: testEmail,
        ipAddress: testIp,
        success: false,
        createdAt: new Date(Date.now() - 16 * 60 * 1000), // 16 minutes ago
      },
    });

    const result = await checkLoginAttempts(testEmail, testIp);
    expect(result.locked).toBe(false);
    expect(result.attemptCount).toBe(0);
  });
});
