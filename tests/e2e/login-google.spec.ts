import { test, expect } from "@playwright/test";

/**
 * T039 — E2E test for Google OAuth login (stubbed)
 *
 * Full OAuth round-trips require a running Google server.
 * These tests validate the UI elements and redirect behaviour
 * using a mock/stub setup.
 */

test.describe("US3 — Google OAuth login", () => {
  test("login page shows a 'Continue with Google' button", async ({ page }) => {
    await page.goto("/login");
    const googleBtn = page.getByRole("button", { name: /continue with google/i });
    await expect(googleBtn).toBeVisible();
  });

  test("register page shows a 'Continue with Google' button", async ({ page }) => {
    await page.goto("/register");
    const googleBtn = page.getByRole("button", { name: /continue with google/i });
    await expect(googleBtn).toBeVisible();
  });

  test("clicking 'Continue with Google' redirects to Google OAuth endpoint", async ({ page }) => {
    await page.goto("/login");

    const [popup] = await Promise.all([
      // Google OAuth opens in the same window — monitor navigation
      page.waitForNavigation({ timeout: 5_000 }).catch(() => null),
      page.getByRole("button", { name: /continue with google/i }).click(),
    ]);

    // Should redirect to Google OAuth URL or NextAuth's Google provider route
    const url = page.url();
    const isGoogleOrAuth =
      url.includes("accounts.google.com") ||
      url.includes("/api/auth/signin/google") ||
      url.includes("google");

    // Accept any redirect towards Google — we can't complete the flow in CI without credentials
    void popup;
    expect(isGoogleOrAuth).toBe(true);
  });
});
