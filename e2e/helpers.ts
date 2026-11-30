import { expect, type Page } from '@playwright/test';

export const progress = (over: Record<string, unknown> = {}, settings: Record<string, unknown> = {}) => ({
  version: 1,
  settings: { locale: 'en', naming: 'letter', dailyGoalXp: 50, theme: 'system', onboarded: true, soundOn: true, ...settings },
  xpTotal: 0,
  xpByDay: {},
  streak: { current: 0, best: 0, freezes: 0, daysSinceFreezeEarned: 0 },
  skills: {},
  items: {},
  achievements: {},
  placement: {},
  ...over,
});

/** Seed a version-1 save before the app boots (only when nothing is stored yet). */
export async function seedProgress(page: Page, p: object = progress()) {
  await page.addInitScript((value) => {
    if (!localStorage.getItem('theoguit.progress')) localStorage.setItem('theoguit.progress', JSON.stringify(value));
  }, p);
}

export const CONTINUE = /^(continue|continuer)$/i;
export const START = /^(start|commencer)$/i;

/** Wait for the e2e hooks of the exercise currently on screen. */
async function ready(page: Page) {
  await page.waitForFunction(() => typeof window.__theoguitAnswer === 'function');
}

/** Submit the correct answer for the exercise on screen (placement: advances immediately). */
export async function submitCorrect(page: Page) {
  await ready(page);
  await page.evaluate(() => window.__theoguitSubmit?.(window.__theoguitAnswer!()!));
}

/** Submit a deliberately wrong answer (choice exercises only). */
export async function submitWrongChoice(page: Page) {
  await ready(page);
  await page.evaluate(() => {
    const a = window.__theoguitAnswer!()!;
    if (a.type !== 'choice') throw new Error('wrong-answer helper supports choice exercises only');
    window.__theoguitSubmit?.({ type: 'choice', index: a.index === 0 ? 1 : 0 });
  });
}

export async function clickContinue(page: Page) {
  await page.getByRole('button', { name: CONTINUE }).click();
}

/** Answer exercises correctly (submit + feedback + Continue) until the end screen. */
export async function completeLesson(page: Page) {
  await dismissCard(page);
  for (let i = 0; i < 60 && !page.url().includes('/done'); i++) {
    await submitCorrect(page);
    await clickContinue(page);
    await Promise.race([
      page.waitForURL(/\/done/, { timeout: 2000 }).catch(() => undefined),
      page.waitForFunction(() => typeof window.__theoguitAnswer === 'function', null, { timeout: 2000 }).catch(() => undefined),
    ]);
  }
  await expect(page).toHaveURL(/\/done/);
}

export async function dismissCard(page: Page) {
  const start = page.getByRole('button', { name: START });
  if (await start.isVisible().catch(() => false)) await start.click();
}
