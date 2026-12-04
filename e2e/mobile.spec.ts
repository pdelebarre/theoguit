import { expect, test } from '@playwright/test';
import { dismissCard, seedProgress } from './helpers';

test.use({ locale: 'en-US', viewport: { width: 360, height: 740 } });

const noHorizontalScroll = (page: import('@playwright/test').Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('360x740: no horizontal scroll on main screens, Check visible on a fretboard exercise', async ({ page }) => {
  await seedProgress(page);
  for (const path of ['/', '/settings', '/achievements', '/about']) {
    await page.goto(path);
    await expect(page.getByRole('main')).toBeVisible();
    expect(await noHorizontalScroll(page), `${path} scrolls horizontally`).toBe(true);
  }

  await page.goto('/lesson/G2-1?seed=1');
  await dismissCard(page);
  const check = page.getByRole('button', { name: 'Check' });
  await expect(check).toBeVisible();
  await expect(check).toBeInViewport();
  expect(await noHorizontalScroll(page)).toBe(true);
});

test('360x740: after a wrong tap the answer board scrolls the correct fret into view', async ({ page }) => {
  await seedProgress(page);
  await page.goto('/lesson/G2-1?seed=1');
  await dismissCard(page);
  await page.waitForFunction(() => typeof window.__theoguitAnswer === 'function');
  const right = await page.evaluate(() => window.__theoguitAnswer!());
  if (right?.type !== 'fret-tap') throw new Error(`expected a fret-tap exercise, got ${right?.type}`);
  const { string, fret } = right.pos;
  await page.evaluate((pos) => window.__theoguitSubmit?.({ type: 'fret-tap', pos }), { string, fret: fret === 12 ? 11 : fret + 1 });
  await expect(page.locator('.feedback')).toHaveAttribute('data-correct', 'false');
  const correct = page.locator('.fretboard').first().locator('[data-mark="correct"]').first();
  await expect(correct).toBeInViewport({ ratio: 1 });
  expect(await noHorizontalScroll(page)).toBe(true);
});

test('360x740: onboarding fits', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/onboarding/);
  expect(await noHorizontalScroll(page)).toBe(true);
});
