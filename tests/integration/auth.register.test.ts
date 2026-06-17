/**
 * T024 — Integration tests for registration flow
 * TDD: these tests MUST FAIL before the route is implemented.
 *
 * Verifies that registration atomically creates:
 *   - Organisation
 *   - User (role=OWNER, status=ACTIVE)
 *   - PasswordPolicy (with defaults)
 *   - AuditLogEntry (EMAIL_VERIFICATION_SENT)
 */

import { prisma } from "@/lib/db/client";

const BASE_URL = process.env["BASE_URL"] ?? "http://localhost:3000";

async function registerUser(email: string, orgName: string) {
  return fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Integration Test Owner",
      email,
      password: "StrongPass1!",
      organisationName: orgName,
    }),
  });
}

describe("Registration integration", () => {
  afterEach(async () => {
    // Clean up test data — cascade deletes handle related records
    await prisma.user.deleteMany({ where: { email: { contains: "@integration-test.example" } } });
    await prisma.organisation.deleteMany({ where: { name: { startsWith: "IntTest-" } } });
  });

  it("atomically creates Organisation, User, PasswordPolicy in one transaction", async () => {
    const email = `owner-${Date.now()}@integration-test.example`;
    const orgName = `IntTest-${Date.now()}`;

    const res = await registerUser(email, orgName);
    expect(res.status).toBe(201);

    const user = await prisma.user.findUnique({ where: { email } });
    expect(user).not.toBeNull();
    expect(user!.role).toBe("OWNER");
    expect(user!.status).toBe("ACTIVE");

    const org = await prisma.organisation.findUnique({ where: { id: user!.organisationId } });
    expect(org).not.toBeNull();
    expect(org!.name).toBe(orgName);

    const policy = await prisma.passwordPolicy.findUnique({ where: { organisationId: org!.id } });
    expect(policy).not.toBeNull();
    expect(policy!.minLength).toBe(8);
    expect(policy!.requireUppercase).toBe(false);
    expect(policy!.requireNumber).toBe(false);
    expect(policy!.requireSpecial).toBe(false);
  });

  it("creates an EMAIL_VERIFICATION_SENT audit log entry", async () => {
    const email = `audit-${Date.now()}@integration-test.example`;
    const orgName = `IntTest-audit-${Date.now()}`;

    const res = await registerUser(email, orgName);
    expect(res.status).toBe(201);

    const user = await prisma.user.findUnique({ where: { email } });
    expect(user).not.toBeNull();

    const auditEntry = await prisma.auditLogEntry.findFirst({
      where: {
        organisationId: user!.organisationId,
        eventType: "EMAIL_VERIFICATION_SENT",
      },
    });
    expect(auditEntry).not.toBeNull();
  });

  it("does NOT store plaintext password — hashedPassword starts with bcrypt prefix", async () => {
    const email = `hash-${Date.now()}@integration-test.example`;

    const res = await registerUser(email, `IntTest-hash-${Date.now()}`);
    expect(res.status).toBe(201);

    const user = await prisma.user.findUnique({ where: { email } });
    expect(user!.hashedPassword).toMatch(/^\$2[aby]\$/);
  });
});
