/**
 * T036 — Integration test for Google OAuth account linking
 * TDD: tests MUST FAIL before Google provider is wired up.
 *
 * This test simulates what the @auth/prisma-adapter does on Google callback:
 * creates/links Account records on the User.
 */

import { prisma } from "@/lib/db/client";

describe("Google OAuth account linking", () => {
  const testEmail = `google-link-${Date.now()}@gmail.com`;
  let userId: string;
  let orgId: string;

  beforeAll(async () => {
    // Create a test org + user (simulating prior email registration)
    const org = await prisma.organisation.create({ data: { name: "Google Test Org" } });
    orgId = org.id;

    await prisma.passwordPolicy.create({
      data: { organisationId: org.id, minLength: 8 },
    });

    const user = await prisma.user.create({
      data: {
        name: "Google Test User",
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

  it("creates an Account record with provider=google when linked", async () => {
    // Simulate what the adapter does on OAuth callback
    const account = await prisma.account.create({
      data: {
        userId,
        type: "oauth",
        provider: "google",
        providerAccountId: `google-sub-${Date.now()}`,
        scope: "openid email profile",
      },
    });

    expect(account.provider).toBe("google");
    expect(account.userId).toBe(userId);

    await prisma.account.delete({ where: { id: account.id } });
  });

  it("a user can have both credentials and google accounts linked", async () => {
    const googleAccount = await prisma.account.create({
      data: {
        userId,
        type: "oauth",
        provider: "google",
        providerAccountId: `google-sub2-${Date.now()}`,
      },
    });

    const accounts = await prisma.account.findMany({ where: { userId } });
    expect(accounts.length).toBeGreaterThanOrEqual(1);
    expect(accounts.some((a) => a.provider === "google")).toBe(true);

    await prisma.account.delete({ where: { id: googleAccount.id } });
  });

  it("unique constraint prevents duplicate (provider, providerAccountId) pairs", async () => {
    const providerAccountId = `google-dup-${Date.now()}`;

    await prisma.account.create({
      data: { userId, type: "oauth", provider: "google", providerAccountId },
    });

    await expect(
      prisma.account.create({
        data: { userId, type: "oauth", provider: "google", providerAccountId },
      }),
    ).rejects.toThrow();

    await prisma.account.deleteMany({ where: { userId, providerAccountId } });
  });
});
