import { expect, test } from '@playwright/test';

const progress = {
  version: 1,
  settings: { locale: 'en', naming: 'letter', dailyGoalXp: 50, theme: 'system', onboarded: true, soundOn: true },
  xpTotal: 0,
  xpByDay: {},
  streak: { current: 0, best: 0, freezes: 0, daysSinceFreezeEarned: 0 },
  skills: {},
  items: {},
  achievements: {},
  placement: {},
};

test('app shell and a lesson work offline after the first visit', async ({ page, context, browserName }, info) => {
  // Service workers are exercised in the desktop chromium project only; the Pixel 7 emulation adds nothing here.
  test.skip(info.project.name !== 'chromium' || browserName !== 'chromium', 'service worker check runs in chromium only');

  await page.addInitScript((p) => {
    if (!localStorage.getItem('theoguit.progress')) localStorage.setItem('theoguit.progress', JSON.stringify(p));
  }, progress);

  await page.goto('/');
  await expect(page.getByTestId('app-root')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Wait until the worker controls the page, so precaching is complete.
  // clients.claim() makes the first-visit page controlled; reload covers the case where it was not.
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('app-root')).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();

  await page.goto('/lesson/T1-1?seed=1');
  await expect(page.locator('.lesson')).toBeVisible();
  const start = page.getByRole('button', { name: /start|let's go/i });
  if (await start.isVisible().catch(() => false)) await start.click();
  await expect(page.getByRole('progressbar').first()).toBeVisible();
});
