import { test, expect } from '@playwright/test';

test.use({
  viewport: { width: 393, height: 851 },
  isMobile: true,
  hasTouch: true,
});

async function loginAsOnMobile(page: any, roleName: string) {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(roleName, 'i') }).first().click();
  await page.getByRole('button', { name: /Sign In as/i }).click();
}

test.describe('Mobile Viewport & Responsive Layout (E2E)', () => {
  test('renders responsive login screen on mobile viewport', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Sign In/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Employee/i }).first()).toBeVisible();
  });

  test('renders employee dashboard cleanly on mobile viewport', async ({ page }) => {
    await loginAsOnMobile(page, 'Employee');
    await page.waitForURL(/\/employee\/dashboard/);

    await expect(page.getByRole('heading', { name: /Employee Self-Service Portal/i })).toBeVisible();
    await expect(page.getByText(/Daily Attendance Telemetry/i)).toBeVisible();
  });

  test('renders team lead workspace cleanly on mobile viewport', async ({ page }) => {
    await loginAsOnMobile(page, 'Lead');
    await page.waitForURL(/\/teamlead\/dashboard/);

    await expect(page.getByRole('heading', { name: /Team Lead Workspace/i })).toBeVisible();
    await expect(page.getByText(/Assigned Team Roster/i)).toBeVisible();
  });
});
