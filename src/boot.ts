/**
 * Initialise i18n, then render, rendering anyway if initialisation fails (keys beat a blank page).
 * `afterRender` (e.g. starting cloud sync) runs after the first render without blocking it;
 * its failures are logged, never thrown into the app.
 */
export function boot(
  init: () => Promise<void>,
  render: () => void,
  afterRender?: () => Promise<void> | void,
): Promise<void> {
  return init()
    .catch((err: unknown) => {
      console.error('i18n init failed', err);
    })
    .then(render)
    .then(() => {
      if (!afterRender) return;
      setTimeout(() => {
        Promise.resolve()
          .then(afterRender)
          .catch((err: unknown) => console.warn('after-render task failed', err));
      }, 0);
    });
}
