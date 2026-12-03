import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { completeLesson, seedProgress } from './helpers';
import { GOOD_CODE, createRemoteDb, mockSupabase } from './supabase-mock';

test.use({ locale: 'en-US', serviceWorkers: 'block' });
// The Pixel 7 project adds nothing for the account flows; they run once, in desktop chromium.
// eslint-disable-next-line no-empty-pattern -- Playwright requires a destructuring first argument
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'chromium', 'account flows run in chromium only');
});

const EMAIL = 'ada@example.com';
const t11 = (page: Page) => page.locator('li.node').filter({ has: page.locator('.node__title', { hasText: /^The musical alphabet$/ }) });
const status = (page: Page) => page.locator('.account__status');

async function signIn(page: Page, email = EMAIL) {
  await page.goto('/settings');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send me a code' }).click();
  await page.getByLabel('6-digit code').fill(GOOD_CODE);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
}

async function expectNoSeriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

test('a wrong code is rejected', async ({ page }) => {
  await seedProgress(page);
  await mockSupabase(page);
  await page.goto('/settings');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByRole('button', { name: 'Send me a code' }).click();
  await page.getByLabel('6-digit code').fill('000000');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('wrong or has expired');
});

test('guest progress is saved on sign-in, follows the account to another device, and survives account deletion', async ({ page, browser }) => {
  const mock = await mockSupabase(page);
  await seedProgress(page);
  await page.goto('/lesson/T1-1?seed=1');
  await completeLesson(page);
  await expect(page.locator('.end__stats')).toContainText('110 XP');

  await signIn(page);
  await expect(status(page)).toHaveText(/^Synced/);
  expect((mock.remoteRow()?.state as { xpTotal: number }).xpTotal).toBe(110);

  // Second device: fresh storage, same mocked project, same email.
  const second = await newDevice(browser, mock.db);
  await seedProgress(second);
  await signIn(second);
  await expect(status(second)).toHaveText(/^Synced/);
  await second.goto('/');
  await expect(t11(second)).toHaveAttribute('data-status', 'done');
  await second.context().close();

  // Delete the account from the first device.
  await page.goto('/settings');
  await expect(page.getByText(`Signed in as ${EMAIL}`)).toBeVisible();
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Yes, delete my account' }).click();
  await expect(page.getByRole('button', { name: 'Send me a code' })).toBeVisible();
  expect(mock.remoteRow()).toBeNull();
  expect(mock.db.deleted).toHaveLength(1);

  await page.goto('/');
  await expect(t11(page)).toHaveAttribute('data-status', 'done');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('theoguit.progress')!).xpTotal)).toBe(110);
});

test('offline: a lesson finished while signed in syncs when the connection returns', async ({ page, context }) => {
  const mock = await mockSupabase(page);
  await seedProgress(page);
  await signIn(page);
  await expect(status(page)).toHaveText(/^Synced/);
  expect((mock.remoteRow()?.state as { xpTotal: number }).xpTotal).toBe(0);

  // Client-side navigation keeps the page (and its sync service) alive while offline.
  await page.goto('/lesson/T1-1?seed=1');
  await expect(page.getByTestId('app-root')).toBeVisible();
  await context.setOffline(true);
  await completeLesson(page);
  await page.getByRole('link', { name: /home/i }).first().click();
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await expect(status(page)).toHaveText('Will sync when online');
  expect((mock.remoteRow()?.state as { xpTotal: number }).xpTotal).toBe(0);

  await context.setOffline(false);
  await expect(status(page)).toHaveText(/^Synced/, { timeout: 15_000 });
  expect((mock.remoteRow()?.state as { xpTotal: number }).xpTotal).toBe(110);
});

test('settings account section has no serious a11y violations (signed out and signed in)', async ({ page }) => {
  await mockSupabase(page);
  await seedProgress(page);
  await page.goto('/settings');
  await expect(page.getByLabel('Email')).toBeVisible();
  await expectNoSeriousViolations(page);
  await signIn(page);
  await expect(status(page)).toHaveText(/^Synced/);
  await expectNoSeriousViolations(page);
});

async function newDevice(browser: Browser, db: ReturnType<typeof createRemoteDb>): Promise<Page> {
  const ctx = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', baseURL: 'http://localhost:4173' });
  const page = await ctx.newPage();
  await mockSupabase(page, { db });
  return page;
}
