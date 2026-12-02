import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { START, seedProgress, submitCorrect, clickContinue } from './helpers';

// Chromium's fake microphone plays this file in a loop.
const FIXTURE = resolve('tests/fixtures/audio/chord-C.wav');
const executablePath = process.env.PW_CHROMIUM_PATH;

test.use({
  locale: 'en-US',
  serviceWorkers: 'block',
  permissions: ['microphone'],
  launchOptions: {
    ...(executablePath ? { executablePath } : {}),
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${FIXTURE}`],
  },
});
// eslint-disable-next-line no-empty-pattern -- Playwright requires a destructuring first argument
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'chromium', 'mic mode runs in desktop chromium only');
});

// Seed 9 of G3-1 (mic mode on): the exercise queue is [choice, play C, ...] and C is what the fixture plays.
const LESSON = '/lesson/G3-1?seed=9';

test('guitar in hand: calibrate, then the played C chord is recognised', async ({ page }) => {
  await seedProgress(page);
  await page.goto(LESSON);
  await page.getByRole('button', { name: START }).click();

  // No calibration yet: the toggle sends us to mic setup and back.
  await page.getByRole('switch', { name: /guitar in hand/i }).click();
  await expect(page).toHaveURL(/\/mic-setup/);
  await page.getByRole('button', { name: 'Allow microphone' }).click();
  await expect(page.getByRole('heading', { name: 'Play your open 6th string' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'Strum an E chord' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'All set!' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  // The fake microphone loops the chord even during the "stay quiet" step, so the measured room noise is the
  // chord itself (~0.1 RMS). Replace it with a quiet-room reading, as a real player's calibration would be.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('theoguit.mic')!) as { noiseRms: number });
  expect(saved.noiseRms).toBeGreaterThan(0);
  await page.evaluate(() => localStorage.setItem('theoguit.mic', JSON.stringify({ noiseRms: 0.002, at: new Date().toISOString() })));

  // Back in the (restarted) lesson, now built with play-it exercises.
  await expect(page).toHaveURL(/\/lesson\/G3-1/);
  await page.getByRole('button', { name: START }).click();
  const toggle = page.getByRole('switch', { name: /guitar in hand/i });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');

  // First exercise is a normal one; the second is the play-it for C.
  await submitCorrect(page);
  await clickContinue(page);
  await expect(page.locator('.play')).toBeVisible();
  await expect(page.locator('.play__status p[aria-hidden]')).toHaveText('Listening… play it now');
  // The fake microphone loops the C chord; the detector must hear it and mark the exercise correct.
  await expect(page.locator('.feedback[data-correct="true"]')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.feedback__mic')).toContainText('mic bonus');
});

test('tuner screen has no serious a11y violations', async ({ page }) => {
  await seedProgress(page);
  await page.goto('/tuner');
  await expect(page.getByRole('heading', { name: 'Tuner' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
});
