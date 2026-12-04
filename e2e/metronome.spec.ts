import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seedProgress } from './helpers';

test.use({ locale: 'en-US' });

const activeIndex = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('.metro__dot')].findIndex((d) => d.getAttribute('data-active') === 'true'));

test('open from Tools, start: beat dots light up and advance, stop', async ({ page }) => {
  await seedProgress(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('dialog', { name: 'Tools' }).getByRole('link', { name: /Metronome/ }).click();
  await expect(page).toHaveURL(/\/metronome$/);
  await expect(page.getByRole('heading', { name: 'Metronome' })).toBeVisible();
  await expect(page.locator('.metro__dot')).toHaveCount(4);

  await page.getByRole('button', { name: 'Faster' }).click(); // 97 BPM, ~620 ms a beat
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Metronome on, 97 BPM' })).toBeAttached();
  await expect(page.locator('.metro__dot[data-active="true"]')).toHaveCount(1);
  const first = await activeIndex(page);
  await expect.poll(() => activeIndex(page), { timeout: 3000 }).not.toBe(first);

  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.locator('.metro__dot[data-active="true"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();

  // Remembered on this device.
  await page.reload();
  await expect(page.getByTestId('metro-bpm')).toHaveText('♩ = 97');
});

test('metronome has no serious a11y violations', async ({ page }) => {
  await seedProgress(page);
  await page.goto('/metronome');
  await expect(page.getByRole('heading', { name: 'Metronome' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad, JSON.stringify(bad.map((v) => [v.id, v.nodes.map((n) => n.target)]), null, 1)).toEqual([]);
});

test.describe('360x740', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('no horizontal scroll, in 4/4 and 6/8', async ({ page }) => {
    await seedProgress(page);
    await page.goto('/metronome');
    await expect(page.getByRole('heading', { name: 'Metronome' })).toBeVisible();
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await fits()).toBe(true);
    await page.getByRole('button', { name: '6/8 time' }).click();
    await expect(page.locator('.metro__dot')).toHaveCount(6);
    expect(await fits()).toBe(true);
  });
});

test('Tools sheet: no serious a11y violations; the tuner opens from it and Back returns Home', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // scan the sheet at rest, not mid slide-in
  await seedProgress(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Tools' }).click();
  await expect(page.getByRole('dialog', { name: 'Tools' })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.getByRole('dialog', { name: 'Tools' }).getByRole('link', { name: /Tuner/ }).click();
  await expect(page.getByRole('heading', { name: 'Tuner' })).toBeVisible();
  await page.getByRole('link', { name: /Back/ }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('backing track: pick Jazz swing, the chords follow the bars; the sound sheet is accessible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // scan the sheet at rest, not mid slide-in
  await seedProgress(page);
  await page.goto('/metronome');
  await page.getByRole('button', { name: /^Sound/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Choose a sound' });
  await expect(sheet).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await sheet.getByRole('button', { name: /^Jazz swing/ }).click();
  await expect(page.getByTestId('metro-bpm')).toHaveText('♩ = 140');
  await expect(page.getByTestId('metro-chords')).toContainText('Dm7');
  await page.getByRole('button', { name: 'Faster' }).click(); // 141 BPM: a bar is ~1.7 s
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByTestId('metro-chords')).toContainText(/Now\s*G7/, { timeout: 5000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Stop' }).click();
});
