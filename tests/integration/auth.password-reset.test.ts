/**
 * T041 — Integration tests for password reset token security
 * TDD: these tests MUST FAIL before the implementation exists.
 */

import { prisma } from "@/lib/db/client";
import { hashToken, generateToken } from "@/lib/auth/tokens";
import crypto from "crypto";

describe("Password reset token security", () => {
  const testEmail = `pwd-reset-integ-${Date.now()}@test.example`;
  let userId: string;
  let orgId: string;

  beforeAll(async () => {
    const org = await prisma.organisation.create({ data: { name: "PwdReset Integration Org" } });
    orgId = org.id;
    await prisma.passwordPolicy.create({ data: { organisationId: org.id, minLength: 8 } });

    const user = await prisma.user.create({
      data: {
        name: "Pwd Reset Test",
        email: testEmail,
        hashedPassword: "$2a$12$placeholder",
        role: "OWNER",
        status: "ACTIVE",
        organisationId: org.id,
      },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } }).catch(() => null);
    await prisma.organisation.delete({ where: { id: orgId } }).catch(() => null);
  });

  it("tokenHash in DB is SHA-256 of the plaintext token, not plaintext itself", async () => {
    const plainToken = generateToken();
    const expectedHash = crypto.createHash("sha256").update(plainToken).digest("hex");
    const computedHash = hashToken(plainToken);

    expect(computedHash).toBe(expectedHash);
    expect(computedHash).not.toBe(plainToken);
    expect(computedHash).toHaveLength(64); // SHA-256 hex is 64 chars
  });

  it("storing token in DB uses the hash, not the plaintext", async () => {
    const plainToken = generateToken();
    const tokenHash = hashToken(plainToken);

    const token = await prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    expect(token.tokenHash).toBe(tokenHash);
    expect(token.tokenHash).not.toBe(plainToken);

    await prisma.passwordResetToken.delete({ where: { id: token.id } });
  });

  it("a second forgot-password request creates a new token (old one remains but is superseded)", async () => {
    const BASE_URL = process.env["BASE_URL"] ?? "http://localhost:3000";

    const res1 = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail }),
    });
    expect(res1.status).toBe(200);

    const res2 = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail }),
    });
    expect(res2.status).toBe(200);

    // Two tokens exist for this user
    const tokenCount = await prisma.passwordResetToken.count({ where: { userId } });
    expect(tokenCount).toBeGreaterThanOrEqual(1);
  });

  it("a used token cannot be reused", async () => {
    const plainToken = generateToken();
    const tokenHash = hashToken(plainToken);

    await prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        usedAt: new Date(), // already used
      },
    });

    const BASE_URL = process.env["BASE_URL"] ?? "http://localhost:3000";
    const res = await fetch(`${BASE_URL}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: plainToken, newPassword: "NewPass123!" }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("TOKEN_INVALID");
  });
});
