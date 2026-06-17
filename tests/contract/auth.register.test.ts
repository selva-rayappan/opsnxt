/**
 * T023 — Contract tests for POST /api/auth/register
 * TDD: these tests MUST FAIL before the route is implemented.
 *
 * Tests validate the API contract defined in specs/001-user-auth/contracts/auth.md
 */

describe("POST /api/auth/register", () => {
  const BASE_URL = process.env["BASE_URL"] ?? "http://localhost:3000";

  async function register(body: Record<string, unknown>) {
    return fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("returns 201 with user object and sets a session cookie on valid input", async () => {
    const res = await register({
      name: "Test Owner",
      email: `owner-${Date.now()}@example.com`,
      password: "StrongPass1!",
      organisationName: "Test Org",
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.user).toBeDefined();
    expect(body.user.email).toBeDefined();
    expect(body.user.role).toBe("OWNER");

    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toMatch(/authjs\.session-token|next-auth\.session-token/i);
  });

  it("returns 409 EMAIL_EXISTS when the same email registers twice in the same org context", async () => {
    const email = `dup-${Date.now()}@example.com`;

    const first = await register({
      name: "First",
      email,
      password: "StrongPass1!",
      organisationName: "Org A",
    });
    expect(first.status).toBe(201);

    const second = await register({
      name: "Second",
      email,
      password: "StrongPass1!",
      organisationName: "Org B",
    });
    expect(second.status).toBe(409);
    const body = await second.json();
    expect(body.error).toBe("EMAIL_EXISTS");
  });

  it("returns 422 POLICY_VIOLATION with unmet rules when password is too short", async () => {
    const res = await register({
      name: "Test",
      email: `policy-${Date.now()}@example.com`,
      password: "short",
      organisationName: "Org",
    });

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe("POLICY_VIOLATION");
    expect(Array.isArray(body.unmet)).toBe(true);
    expect(body.unmet).toContain("minLength");
  });

  it("returns 400 on missing required fields", async () => {
    const res = await register({ email: "incomplete@example.com" });
    expect(res.status).toBe(400);
  });
});
