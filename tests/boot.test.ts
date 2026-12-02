import { describe, expect, it, vi } from 'vitest';
import { boot } from '../src/boot';

describe('boot', () => {
  it('renders after i18n init', async () => {
    const render = vi.fn();
    await boot(() => Promise.resolve(), render);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('still renders when i18n init fails', async () => {
    const render = vi.fn();
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await boot(() => Promise.reject(new Error('locale chunk failed')), render);
    expect(render).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it('runs the after-render hook after rendering, non-blocking, swallowing its failure', async () => {
    const order: string[] = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await boot(
      () => Promise.resolve(),
      () => order.push('render'),
      () => {
        order.push('after');
        return Promise.reject(new Error('sync failed'));
      },
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(order).toEqual(['render', 'after']);
    warn.mockRestore();
  });

  it('skips the after-render hook when render throws', async () => {
    const after = vi.fn();
    await expect(
      boot(() => Promise.resolve(), () => { throw new Error('render'); }, after),
    ).rejects.toThrow('render');
    expect(after).not.toHaveBeenCalled();
  });
});
