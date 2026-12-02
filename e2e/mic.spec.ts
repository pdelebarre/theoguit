import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { START, seedProgress, submitCorrect, clickContinue } from './helpers';

/**
 * Chromium's fake microphone loops a WAV file. Like a real player, it is quiet for a moment (mic
 * setup measures the room in the first second) and then strums C: 2.5 s of silence, then the C chord
 * fixture three times. Written to the gitignored e2e/.tmp/.
 */
function silenceThenChord(): string {
  const src = readFileSync(resolve('tests/fixtures/audio/chord-C.wav'));
  let off = 12;
  let rate = 0;
  let pcm: Buffer | null = null;
  while (off + 8 <= src.length) {
    const id = src.toString('ascii', off, off + 4);
    const size = src.readUInt32LE(off + 4);
    if (id === 'fmt ') rate = src.readUInt32LE(off + 12);
    if (id === 'data') pcm = src.subarray(off + 8, off + 8 + size);
    off += 8 + size + (size % 2);
  }
  if (!pcm || !rate) throw new Error('chord-C.wav: no PCM data');
  const data = Buffer.concat([Buffer.alloc(Math.round(rate * 2.5) * 2), pcm, pcm, pcm]); // 16-bit mono
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  const dir = resolve('e2e/.tmp');
  mkdirSync(dir, { recursive: true });
  const out = resolve(dir, 'silence-then-chord-C.wav');
  writeFileSync(out, Buffer.concat([header, data]));
  return out;
}
const FIXTURE = silenceThenChord();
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
  // The fixture starts quiet, so the room measurement passes honestly.
  await expect(page.getByRole('heading', { name: 'Play your open 6th string' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'Strum the E chord' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'All set!' })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('theoguit.mic')!) as { noiseRms: number });
  expect(saved.noiseRms).toBeLessThanOrEqual(0.03);
  await page.getByRole('button', { name: 'Done' }).click();

  // Back in the (restarted) lesson, now built with play-it exercises; mic mode shows on, nothing to tap.
  await expect(page).toHaveURL(/\/lesson\/G3-1/);
  await page.getByRole('button', { name: START }).click();
  await expect(page.getByRole('switch', { name: /guitar in hand/i })).toHaveAttribute('aria-checked', 'true');

  // First exercise is a normal one; the second is the play-it for C, which offers Start listening.
  await submitCorrect(page);
  await clickContinue(page);
  await page.getByRole('button', { name: 'Start listening' }).click();
  await expect(page.locator('.play__status p[aria-hidden]')).toHaveText('Listening… play it now');
  // The fake microphone strums C; the detector must hear it and mark the exercise correct.
  await expect(page.locator('.feedback[data-correct="true"]')).toBeVisible({ timeout: 15_000 });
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
