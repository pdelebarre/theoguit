/** Initialise i18n, then render, rendering anyway if initialisation fails (keys beat a blank page). */
export function boot(init: () => Promise<void>, render: () => void): Promise<void> {
  return init()
    .catch((err: unknown) => {
      console.error('i18n init failed', err);
    })
    .then(render);
}
