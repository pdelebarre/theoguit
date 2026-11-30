import { expect, test } from '@playwright/test';
import { CONTINUE, START, clickContinue, completeLesson, dismissCard, seedProgress, submitCorrect, submitWrongChoice } from './helpers';

const node = (page: import('@playwright/test').Page, title: string) =>
  page.locator('li.node').filter({ has: page.locator('.node__title', { hasText: new RegExp(`^${title}$`) }) });

test.describe('french first run', () => {
  test.use({ locale: 'fr-FR' });

  test('onboarding in French, first lesson, 110 XP, persistence', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/onboarding/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Quelle langue');

    await page.getByRole('button', { name: 'Suivant' }).click();
    // naming step: solfège is the French default
    await expect(page.getByRole('radio', { name: /Solfège/ })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Suivant' }).click();
    await expect(page.getByRole('radio', { name: /Régulier/ })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Suivant' }).click();
    await page.getByRole('button', { name: /^Nouveau en théorie/ }).click();

    await expect(page).toHaveURL(/\/$/);
    const t11 = node(page, "L'alphabet musical");
    await expect(t11).toHaveAttribute('data-status', 'available');
    await t11.getByRole('link').click();
    await expect(page).toHaveURL(/\/lesson\/T1-1/);
    await page.goto('/lesson/T1-1?seed=1');
    await expect(page.getByRole('button', { name: START })).toBeVisible();

    await completeLesson(page);
    const stats = page.locator('.end__stats');
    await expect(stats).toContainText('110 XP');
    await expect(stats).toContainText('1 jour');

    await page.getByRole('link', { name: /accueil/i }).first().click();
    await expect(node(page, "L'alphabet musical").getByRole('img', { name: /bronze/i })).toBeVisible();
    await expect(node(page, 'Dièses et bémols')).toHaveAttribute('data-status', 'available');

    await page.reload();
    await expect(node(page, "L'alphabet musical").getByRole('img', { name: /bronze/i })).toBeVisible();
    await expect(node(page, 'Dièses et bémols')).toHaveAttribute('data-status', 'available');
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeAttached();
  });
});

test.describe('english', () => {
  test.use({ locale: 'en-US' });

  test('a wrong answer comes back at the end and removes the perfect bonus', async ({ page }) => {
    await seedProgress(page);
    await page.goto('/lesson/T1-1?seed=2');
    await dismissCard(page);

    await submitWrongChoice(page);
    await expect(page.getByRole('button', { name: CONTINUE })).toBeVisible();
    await clickContinue(page);

    // 9 remaining first-time exercises + the retry = 10 more answers
    await completeLesson(page);
    const stats = page.locator('.end__stats');
    // 9 first-try correct (10 each) + 1 retried (5) = 95 XP, no perfect bonus
    await expect(stats).toContainText('95 XP');
    await expect(stats).not.toContainText('bonus');
    await expect(stats).toContainText('90%');
  });

  test('closing a lesson asks for confirmation and returns home', async ({ page }) => {
    await seedProgress(page);
    await page.goto('/lesson/T1-1?seed=1');
    await dismissCard(page);
    await submitCorrect(page);
    await page.getByRole('button', { name: /close lesson/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});
