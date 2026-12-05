import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { progress, seedProgress } from './helpers';

test.use({ locale: 'en-US' });

const lvl = { level: 1, lastPracticed: '2026-12-01', intervalDays: 1, lowReviews: 0 };
const seeded = (page: Page) => seedProgress(page, progress({ skills: { 'G2-1': lvl, 'G2-2': lvl } }));

async function answerRight(page: Page) {
  await page.waitForFunction(() => typeof window.__theoguitAnswer === 'function' && window.__theoguitAnswer() !== null);
  await page.evaluate(() => window.__theoguitSubmit?.(window.__theoguitAnswer!()!));
  await page.clock.runFor(400);
}

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id);
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-12-05T12:00:00') });
});

test('from Home to the hub; Coaching: 15 right gives 15 / 15', async ({ page }) => {
  await seeded(page);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Guitar' }).click();
  await page.getByRole('link', { name: /Note games/ }).click();
  await expect(page).toHaveURL(/\/games$/);
  expect(await axe(page)).toEqual([]);
  await page.getByRole('link', { name: /Coaching/ }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('Question 1 of 15')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  for (let i = 0; i < 15; i++) await answerRight(page);
  await expect(page.getByRole('heading', { name: '15 / 15' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test('Race: 5 right in a minute is a new best, shown in the hub', async ({ page }) => {
  await seeded(page);
  await page.goto('/games/race?range=low');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('1:00')).toBeVisible();
  for (let i = 0; i < 5; i++) await answerRight(page);
  await page.clock.runFor(60_000);
  await expect(page.getByText('New best!')).toBeVisible();
  await expect(page.getByText('Your score: 5')).toBeVisible();
  await page.getByRole('link', { name: 'Games' }).click();
  await expect(page.getByRole('link', { name: /Race against the clock/ })).toContainText('Best: 5');
});

test('High score: three timeouts end the game', async ({ page }) => {
  await seeded(page);
  await page.goto('/games/score?range=low');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByLabel('3 lives left')).toBeVisible();
  for (let i = 0; i < 3; i++) await page.clock.runFor(7_000);
  await expect(page.getByRole('heading', { name: 'Game over' })).toBeVisible();
});

test('a locked range sends you back to the hub', async ({ page }) => {
  await seeded(page);
  await page.goto('/games/race?range=neck');
  await expect(page).toHaveURL(/\/games$/);
});
