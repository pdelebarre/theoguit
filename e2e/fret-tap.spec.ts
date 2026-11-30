import { expect, test } from '@playwright/test';
import { dismissCard, seedProgress } from './helpers';

test.use({ locale: 'en-US' });

test('a fret-tap exercise with a fretboard prompt shows one board and accepts a real cell click', async ({ page }) => {
  await seedProgress(page);
  await page.goto('/lesson/G6-1?seed=3');
  await dismissCard(page);
  await page.waitForFunction(() => typeof window.__theoguitAnswer === 'function');

  // The prompt's root mark is drawn on the answer board: one fretboard, with its root mark.
  await expect(page.locator('.fretboard')).toHaveCount(1);
  await expect(page.locator('.fretboard [data-mark="root"]')).toHaveCount(1);

  const answer = await page.evaluate(() => window.__theoguitAnswer!());
  if (answer?.type !== 'fret-tap') throw new Error(`expected a fret-tap exercise, got ${answer?.type}`);
  await page.getByRole('button', { name: `String ${answer.pos.string}, fret ${answer.pos.fret}` }).click();
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.locator('.feedback')).toHaveAttribute('data-correct', 'true');
});
