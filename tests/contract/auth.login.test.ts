/**
 * T030 — Contract tests for credentials login
 * TDD: these tests MUST FAIL before the credentials provider is wired up.
 *
 * Tests the NextAuth credentials sign-in flow, which proxies through
 * POST /api/auth/callback/credentials
 */

describe("Credentials login", () => {
  const BASE_URL = process.env["BASE_URL"] ?? "http://localhost:3000";
  let testEmail: string;

  beforeAll(async () => {
    // Pre-register a test user
    testEmail = `login-${Date.now()}@example.com`;
    await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Login Test User",
        email: testEmail,
        password: "StrongPass1!",
        organisationName: "Login Test Org",
      }),
    });
  });

  async function signIn(email: string, password: string) {
    // NextAuth v5 credentials sign-in
    const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`);
    const csrfData = (await csrfRes.json()) as { csrfToken: string };

    return fetch(`${BASE_URL}/api/auth/callback/credentials`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        csrfToken: csrfData.csrfToken,
        email,
        password,
        redirect: "false",
        json: "true",
      }).toString(),
      redirect: "manual",
    });
  }

  it("returns a session cookie on correct credentials", async () => {
    const res = await signIn(testEmail, "StrongPass1!");
    // NextAuth redirects on success — check for session cookie in redirect response
    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toMatch(/authjs\.session-token|next-auth\.session-token/i);
  });

  it("returns an error on wrong password (no user enumeration)", async () => {
    const res = await signIn(testEmail, "WrongPassword!");
    // NextAuth v5 returns error redirect on bad credentials
    const location = res.headers.get("location");
    expect(location).toMatch(/error=/i);
  });

  it("locks account after 5 failed attempts", async () => {
    const lockEmail = `lockout-${Date.now()}@example.com`;
    // Register the lockout test user
    await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Lockout Test",
        email: lockEmail,
        password: "StrongPass1!",
        organisationName: "Lockout Org",
      }),
    });

    // 5 failed attempts
    for (let i = 0; i < 5; i++) {
      await signIn(lockEmail, "WrongPassword!");
    }

    // 6th attempt should indicate lockout
    const res = await signIn(lockEmail, "WrongPassword!");
    const location = res.headers.get("location");
    expect(location).toMatch(/ACCOUNT_LOCKED|locked/i);
  });
});
