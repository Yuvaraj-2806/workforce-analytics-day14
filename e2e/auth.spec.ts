import { test, expect } from '@playwright/test';

async function loginAs(page: any, roleName: string) {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(roleName, 'i') }).first().click();
  await page.getByRole('button', { name: /Sign In as/i }).click();
}

test.describe('Authentication & Role-Based Navigation (E2E)', () => {
  test('renders login screen with quick role selector buttons', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Sign In/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Admin/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /HR/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Manager/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Lead/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Employee/i }).first()).toBeVisible();
  });

  test('login as Admin navigates to Admin Dashboard', async ({ page }) => {
    await loginAs(page, 'Admin');
    await page.waitForURL(/\/admin\/dashboard/);
    await expect(page.getByText(/Admin Portal Home Dashboard/i)).toBeVisible();
    await expect(page.getByText(/MongoDB Atlas Connected/i)).toBeVisible({ timeout: 10000 });
  });

  test('login as Team Lead navigates to Team Lead Workspace', async ({ page }) => {
    await loginAs(page, 'Lead');
    await page.waitForURL(/\/teamlead\/dashboard/);
    await expect(page.getByRole('heading', { name: /Team Lead Workspace/i })).toBeVisible();
    await expect(page.getByText(/Assigned Team Roster/i)).toBeVisible();
  });

  test('login as Employee navigates to Employee Self-Service Portal', async ({ page }) => {
    await loginAs(page, 'Employee');
    await page.waitForURL(/\/employee\/dashboard/);
    await expect(page.getByRole('heading', { name: /Employee Self-Service Portal/i })).toBeVisible();
    await expect(page.getByText(/Daily Attendance Telemetry/i)).toBeVisible();
  });

  test('enforces RBAC: Employee role cannot access Admin routes', async ({ page }) => {
    await loginAs(page, 'Employee');
    await page.waitForURL(/\/employee\/dashboard/);

    // Attempt restricted Admin navigation
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/unauthorized/);
  });
});
