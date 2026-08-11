import { test, expect } from '@playwright/test';

async function loginAsEmployee(page: any) {
  await page.goto('/login');
  await page.getByRole('button', { name: /Employee/i }).first().click();
  await page.getByRole('button', { name: /Sign In as/i }).click();
  await page.waitForURL(/\/employee\/dashboard/);
}

test.describe('Smart Attendance State Machine & Employee Flow (E2E)', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({ latitude: 17.3850, longitude: 78.4867 });
    await loginAsEmployee(page);
  });

  test('displays live MongoDB status and check-in options', async ({ page }) => {
    await expect(page.getByText(/MongoDB Atlas Connected/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Daily Attendance Telemetry/i)).toBeVisible();
    await expect(page.getByText(/Policy: Office \(Geofenced: 300m\)/i)).toBeVisible();
  });

  test('allows employee to open attendance correction modal and submit', async ({ page }) => {
    await page.getByRole('button', { name: /Request Correction/i }).click();
    await expect(page.getByRole('heading', { name: /Request Attendance Correction/i })).toBeVisible();

    await page.getByPlaceholder(/Card reader was offline/i).fill('Testing attendance correction E2E flow');
    await page.getByRole('button', { name: /Submit Request/i }).click();

    await expect(page.getByText(/Correction request submitted/i)).toBeVisible();
  });

  test('allows toggling personal sprint deliverables', async ({ page }) => {
    const taskItem = page.getByText(/Implement React Query Cache Invalidation/i);
    await expect(taskItem).toBeVisible();
    await taskItem.click();
    await expect(page.getByText(/Assigned Sprint Deliverables/i)).toBeVisible();
  });
});
