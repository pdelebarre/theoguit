import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { CONTINUE, START, seedProgress } from './helpers';

test.use({ locale: 'en-US' });

async function expectNoSeriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

test('onboarding has no serious a11y violations', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('radiogroup')).toBeVisible();
  await expectNoSeriousViolations(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await expectNoSeriousViolations(page);
});

test('home, settings and a fretboard lesson have no serious a11y violations', async ({ page }) => {
  await seedProgress(page);
  await page.goto('/');
  await expect(page.getByRole('tablist')).toBeVisible();
  await expectNoSeriousViolations(page);
  await page.goto('/settings');
  await expect(page.getByRole('main')).toBeVisible();
  await expectNoSeriousViolations(page);
  await page.goto('/lesson/G2-1?seed=1');
  await page.getByRole('button', { name: START }).click();
  await expect(page.locator('.exercise')).toBeVisible();
  await expectNoSeriousViolations(page);
});

test('a lesson can be completed with the keyboard only', async ({ page }) => {
  await seedProgress(page);
  await page.goto('/lesson/T1-1?seed=1');
  await page.getByRole('button', { name: START }).focus();
  await page.keyboard.press('Enter');

  for (let i = 0; i < 10; i++) {
    const answer = await page.evaluate(() => window.__theoguitAnswer!());
    if (answer?.type !== 'choice') throw new Error('T1-1 is choice only');
    const options = page.locator('.options .option');
    await options.nth(answer.index).focus();
    await page.keyboard.press('Space');
    await expect(options.nth(answer.index)).toHaveAttribute('aria-pressed', 'true');
    const check = page.getByRole('button', { name: 'Check' });
    await check.focus();
    await page.keyboard.press('Enter');
    const cont = page.getByRole('button', { name: CONTINUE });
    await expect(cont).toBeVisible();
    await cont.focus();
    await page.keyboard.press('Enter');
  }
  await expect(page).toHaveURL(/\/done/);
  await expect(page.locator('.end__stats')).toContainText('110 XP');
});

test('wrong-answer feedback and the quit dialog have no serious a11y violations', async ({ page }) => {
  await seedProgress(page);
  await page.goto('/lesson/T1-1?seed=1');
  await page.getByRole('button', { name: START }).click();
  await page.evaluate(() => {
    const a = window.__theoguitAnswer!()!;
    if (a.type === 'choice') window.__theoguitSubmit?.({ type: 'choice', index: a.index === 0 ? 1 : 0 });
  });
  await expect(page.getByRole('button', { name: CONTINUE })).toBeVisible();
  await expectNoSeriousViolations(page);
  await page.getByRole('button', { name: /close lesson/i }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectNoSeriousViolations(page);
  // Focus stays inside the modal dialog while tabbing.
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: /close lesson/i })).toBeFocused();
});
