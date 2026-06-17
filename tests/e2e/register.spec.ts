import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

test.describe("US1 — Organisation owner registration", () => {
  const testEmail = `e2e-owner-${Date.now()}@example.com`;
  const testOrgName = `E2E Org ${Date.now()}`;

  test.afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: { contains: "@example.com" } } });
  });

  test.afterAll(async () => {
    await prisma.$disconnect();
  });

  test("registers a new owner and lands on dashboard within 120 seconds", async ({ page }) => {
    await page.goto("/register");

    await page.fill('[name="name"]', "E2E Test Owner");
    await page.fill('[name="organisationName"]', testOrgName);
    await page.fill('[name="email"]', testEmail);
    await page.fill('[name="password"]', "StrongPass1!");

    const start = Date.now();
    await page.click('button[type="submit"]');

    await page.waitForURL("/dashboard", { timeout: 120_000 });
    const elapsed = Date.now() - start;

    expect(elapsed).toBeLessThan(120_000);

    // Verify DB record
    const user = await prisma.user.findUnique({ where: { email: testEmail } });
    expect(user).not.toBeNull();
    expect(user!.role).toBe("OWNER");
    expect(user!.status).toBe("ACTIVE");
  });

  test("shows inline validation error for password too short", async ({ page }) => {
    await page.goto("/register");

    await page.fill('[name="name"]', "Test");
    await page.fill('[name="organisationName"]', "Test Org");
    await page.fill('[name="email"]', "valid@example.com");
    await page.fill('[name="password"]', "short");

    // Error should appear without submitting (live validation)
    await expect(page.getByText(/at least 8 characters/i)).toBeVisible();

    // Submit button should be disabled
    await expect(page.locator('button[type="submit"]')).toBeDisabled();
  });

  test("shows error message when email already exists", async ({ page }) => {
    await page.goto("/register");

    // Register first time
    await page.fill('[name="name"]', "First");
    await page.fill('[name="organisationName"]', "Org One");
    await page.fill('[name="email"]', `dup-${Date.now()}@example.com`);
    await page.fill('[name="password"]', "StrongPass1!");
    await page.click('button[type="submit"]');
    await page.waitForURL("/dashboard");

    // Go back and try again with same email
    await page.goto("/register");
    await page.fill('[name="name"]', "Second");
    await page.fill('[name="organisationName"]', "Org Two");
    await page.fill('[name="email"]', `dup-${Date.now()}@example.com`);
    await page.fill('[name="password"]', "StrongPass1!");
    await page.click('button[type="submit"]');

    await expect(page.getByText(/already exists/i)).toBeVisible();
  });
});
