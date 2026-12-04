import { expect, test, type Locator, type Page } from '@playwright/test';
import { CONTINUE, clickContinue, dismissCard, seedProgress } from './helpers';

test.use({ locale: 'en-US' });

/** Open a seeded fretboard lesson and answer its first (fret-tap) question wrong via the e2e hook. */
async function answerWrong(page: Page) {
  await seedProgress(page);
  await page.goto('/lesson/G2-1?seed=1');
  await dismissCard(page);
  await page.waitForFunction(() => typeof window.__theoguitAnswer === 'function');
  const right = await page.evaluate(() => window.__theoguitAnswer!());
  if (right?.type !== 'fret-tap') throw new Error(`expected a fret-tap exercise, got ${right?.type}`);
  const { string, fret } = right.pos;
  await page.evaluate((pos) => window.__theoguitSubmit?.({ type: 'fret-tap', pos }), { string, fret: fret === 12 ? 11 : fret + 1 });
  await expect(page.locator('.feedback')).toHaveAttribute('data-correct', 'false');
  return right.pos;
}

async function openShowMe(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Show me', exact: true }).click();
  const player = page.getByRole('region', { name: 'Show me' });
  await expect(player).toBeVisible();
  await expect(player.getByRole('heading', { name: /Show me/ })).toBeFocused();
  return player;
}

/** Your turn: tap the answer on the player's board (the same note may sit 12 frets away). */
async function tapAnswer(player: Locator, pos: { string: number; fret: number }) {
  for (const fret of [pos.fret, pos.fret + 12, pos.fret - 12]) {
    const cell = player.getByRole('button', { name: `String ${pos.string}, fret ${fret}`, exact: true });
    if (await cell.count()) {
      await cell.click();
      return;
    }
  }
  throw new Error('answer not on the player board');
}

test('Show me replays the answer on the neck, then Your turn → Nailed it!', async ({ page }) => {
  const pos = await answerWrong(page);
  await expect(page.getByText('Why:')).toBeVisible();
  const player = await openShowMe(page);
  await expect(player.locator('.demo__caption')).not.toBeEmpty();
  await expect(player.locator('.fretboard')).toBeVisible();

  const next = player.getByRole('button', { name: 'Next step' });
  for (let i = 0; i < 30 && !(await next.isDisabled()); i++) await next.click({ timeout: 2000 }).catch(() => undefined);
  await expect(next).toBeDisabled();
  await expect(player.getByText('Your turn: tap it!')).toBeVisible();

  await tapAnswer(player, pos);
  await expect(player.getByText('Nailed it!')).toBeVisible();

  await clickContinue(page);
  await expect(page.getByRole('region', { name: 'Show me' })).toBeHidden();
  await expect(page.getByRole('button', { name: CONTINUE })).toBeHidden();
});

test('reduced motion: Show me opens on the final step and never auto-advances', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await answerWrong(page);
  const player = await openShowMe(page);
  const count = player.locator('.demo__count');
  const final = await count.textContent();
  const [, total] = (final ?? '').split('/');
  expect(final).toBe(`${total}/${total}`);
  await expect(player.getByRole('list', { name: 'All the steps' })).toBeVisible();
  await expect(player.getByText('Your turn: tap it!')).toBeVisible();
  await expect(player.locator('.demo__sparkle')).toHaveCount(0);
  // Back one step: it stays there (no auto-advance).
  await player.getByRole('button', { name: 'Previous step' }).click();
  await page.waitForTimeout(1600);
  await expect(count).not.toHaveText(final ?? '');
});

test('360px phone: the feedback panel and the player fit without horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await answerWrong(page);
  const showMe = page.getByRole('button', { name: 'Show me', exact: true });
  await expect(showMe).toBeVisible();
  const box = await showMe.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await openShowMe(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole('button', { name: CONTINUE })).toBeVisible();
});
