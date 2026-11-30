import { expect, test } from '@playwright/test';
import { UNITS } from '../src/content/curriculum';
import { MAX_QUESTIONS, placementNext, startPlacement } from '../src/game/placement';
import type { PlacementState } from '../src/game/placement';
import { submitCorrect } from './helpers';

const UNIT4_FIRST = 'Counting half steps';

test.use({ locale: 'en-US' });

test('placement: knows three theory units, none of the guitar units', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/onboarding/);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'I know some stuff' }).click();
  await expect(page).toHaveURL(/\/placement\/theory/);

  // Mirror the binary search to know which unit the next question probes.
  const theory = UNITS.filter((u) => u.track === 'theory').map((u) => u.id);
  let state: PlacementState = startPlacement(theory);
  for (let guard = 0; guard < MAX_QUESTIONS + 2; guard++) {
    const knows = state.probe < 3;
    if (knows) await submitCorrect(page);
    else await page.getByRole('button', { name: "I'm not sure" }).click();
    const next = placementNext(state, knows);
    if ('done' in next) break;
    state = next;
  }
  await expect(page.getByRole('heading', { name: /Your Theory result/ })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page).toHaveURL(/\/placement\/guitar/);
  for (let i = 0; i < MAX_QUESTIONS; i++) {
    const done = page.getByRole('heading', { name: /Your Guitar result/ });
    if (await done.isVisible()) break;
    await page.getByRole('button', { name: "I'm not sure" }).click();
  }
  await expect(page.getByRole('heading', { name: /Your Guitar result/ })).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();

  await expect(page).toHaveURL(/\/$/);
  const status = (title: string) => page.locator('li.node', { hasText: title });
  for (const t of ['The musical alphabet', 'Moving by steps', 'How long is a note?']) {
    await expect(status(t)).toHaveAttribute('data-status', 'done');
  }
  await expect(page.locator('li.node[data-status="done"]')).toHaveCount(9);
  await expect(page.locator('li.node', { hasText: UNIT4_FIRST })).toHaveAttribute('data-status', 'available');
  await page.reload();
  await expect(page.locator('li.node[data-status="done"]')).toHaveCount(9);
});
