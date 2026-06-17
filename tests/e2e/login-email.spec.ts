import { test, expect } from "@playwright/test";

test.describe("US2 — Email/password login", () => {
  const testEmail = `e2e-login-${Date.now()}@example.com`;
  const testPassword = "StrongPass1!";

  test.beforeAll(async ({ request }) => {
    await request.post("/api/auth/register", {
      data: {
        name: "E2E Login User",
        email: testEmail,
        password: testPassword,
        organisationName: "E2E Login Org",
      },
    });
  });

  test("logs in with correct credentials and reaches dashboard in < 2 s", async ({ page }) => {
    await page.goto("/login");

    const start = Date.now();
    await page.fill("#email", testEmail);
    await page.fill("#password", testPassword);
    await page.click('button[type="submit"]');

    await page.waitForURL("/dashboard", { timeout: 5_000 });
    const elapsed = Date.now() - start;

    expect(elapsed).toBeLessThan(2_000);
  });

  test("shows error message on wrong password", async ({ page }) => {
    await page.goto("/login");

    await page.fill("#email", testEmail);
    await page.fill("#password", "WrongPassword!");
    await page.click('button[type="submit"]');

    await expect(page.getByText(/invalid email or password/i)).toBeVisible();
  });

  test("shows lockout message after 6 failed attempts", async ({ page }) => {
    const lockEmail = `e2e-lockout-${Date.now()}@example.com`;

    // Register the lockout user
    await page.request.post("/api/auth/register", {
      data: {
        name: "Lockout User",
        email: lockEmail,
        password: testPassword,
        organisationName: "Lockout Org",
      },
    });

    // 6 failed attempts
    for (let i = 0; i < 6; i++) {
      await page.goto("/login");
      await page.fill("#email", lockEmail);
      await page.fill("#password", "WrongPassword!");
      await page.click('button[type="submit"]');
      await page.waitForSelector('button[type="submit"]:not([disabled])', { timeout: 5_000 });
    }

    await expect(page.getByText(/locked|too many failed/i)).toBeVisible();
  });
});
