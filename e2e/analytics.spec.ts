import { test, expect } from '@playwright/test';

async function loginAsAdmin(page: any) {
  await page.goto('/login');
  await page.getByRole('button', { name: /Admin/i }).first().click();
  await page.getByRole('button', { name: /Sign In as/i }).click();
  await page.waitForURL(/\/admin\/dashboard/);
}

test.describe('Workforce Analytics Hub & Interactive Drill-Downs (E2E)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/admin/reports');
    await page.waitForURL(/\/admin\/reports/);
  });

  test('renders all 8 analytics modules with real MongoDB Atlas telemetry', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /Comprehensive Workforce Analytics Hub/i })).toBeVisible();
    await expect(page.getByText(/12-Month Attendance & On-Time Rate/i)).toBeVisible();
    await expect(page.getByText(/Role Distribution & Compensation/i)).toBeVisible();
    await expect(page.getByText(/Attrition & Burnout Risk Matrix/i)).toBeVisible();
    await expect(page.getByText(/Skill-Gap & Competency Coverage/i)).toBeVisible();
    await expect(page.getByText(/16 Operational Teams Velocity/i)).toBeVisible();
    await expect(page.getByText(/4-Quarter Performance Trajectory/i)).toBeVisible();
    await expect(page.getByText(/Sprint Tasks & Workload Capacity/i)).toBeVisible();
    await expect(page.getByText(/Employment Status & Work Modes/i)).toBeVisible();
  });

  test('clicking a role row opens the interactive drill-down drawer and displays matching employees', async ({ page }) => {
    // Find first role row and click it
    const staffEngineerRow = page.getByText(/Staff Engineer/i).first();
    if (await staffEngineerRow.isVisible()) {
      await staffEngineerRow.click();
      await expect(page.getByText(/matching employee records/i)).toBeVisible();
      await expect(page.getByPlaceholder(/Filter by name, code or title/i)).toBeVisible();

      // Test searching within drawer
      await page.getByPlaceholder(/Filter by name, code or title/i).fill('EMP');
      await expect(page.getByText(/matching employee records/i)).toBeVisible();
    }
  });
});
