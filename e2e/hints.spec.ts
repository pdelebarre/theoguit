import { expect, test } from '@playwright/test';
import { CONTINUE, clickContinue, dismissCard, seedProgress, submitWrongChoice } from './helpers';

test.use({ locale: 'en-US' });

test('hint, wrong answer explanation and lesson card review', async ({ page }) => {
  await seedProgress(page);
  await page.goto('/lesson/T4-2?seed=1');
  await dismissCard(page);

  await expect(page.locator('.hint[aria-live="polite"]')).toBeEmpty();
  await page.getByRole('button', { name: 'Hint', exact: true }).click();
  await expect(page.locator('.hint .hint__text')).toBeVisible();
  await expect(page.getByRole('button', { name: /Hint used/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: /Hint used/ })).toBeFocused();

  await submitWrongChoice(page);
  await expect(page.getByText('Why:')).toBeVisible();
  await expect(page.locator('.hint .hint__text')).toBeVisible();

  const review = page.getByRole('button', { name: 'Review the lesson card' });
  await review.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(review).toBeFocused();

  await clickContinue(page);
  await expect(page.getByRole('button', { name: CONTINUE })).toBeHidden();
});

test('placement has no hint button', async ({ page }) => {
  await page.goto('/placement/theory');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /Hint/ })).toHaveCount(0);
});
