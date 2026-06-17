/**
 * T040 — Contract tests for password reset endpoints
 * TDD: these tests MUST FAIL before the routes are implemented.
 */

describe("Password Reset API", () => {
  const BASE_URL = process.env["BASE_URL"] ?? "http://localhost:3000";
  let testEmail: string;

  beforeAll(async () => {
    testEmail = `reset-${Date.now()}@example.com`;
    await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Reset Test User",
        email: testEmail,
        password: "StrongPass1!",
        organisationName: "Reset Test Org",
      }),
    });
  });

  describe("POST /api/auth/forgot-password", () => {
    it("always returns 200 regardless of whether email exists (prevents enumeration)", async () => {
      const knownEmail = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: testEmail }),
      });
      expect(knownEmail.status).toBe(200);

      const unknownEmail = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "doesnotexist@example.com" }),
      });
      expect(unknownEmail.status).toBe(200);
    });

    it("returns 400 on invalid email format", async () => {
      const res = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "not-an-email" }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/auth/reset-password", () => {
    it("returns 404 TOKEN_INVALID for an invalid token", async () => {
      const res = await fetch(`${BASE_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "invalid-token-xyz", newPassword: "NewPass1!" }),
      });
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("TOKEN_INVALID");
    });

    it("returns 422 POLICY_VIOLATION on short password", async () => {
      const res = await fetch(`${BASE_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "any-token", newPassword: "short" }),
      });
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.error).toBe("POLICY_VIOLATION");
    });
  });
});
