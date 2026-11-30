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
});
