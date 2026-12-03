import { StrictMode } from 'react';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-ext-400.css';
import '@fontsource/nunito/latin-ext-700.css';
import '@fontsource/nunito/latin-ext-800.css';
import './ui/theme.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { accountsConfigured } from './account/api';
import { startSync } from './account/sync';
import { boot } from './boot';
import { detectLocale, initI18n } from './i18n';
import { appStore } from './store/appStore';
import { registerSW } from 'virtual:pwa-register';

registerSW({ immediate: true });

const container = document.getElementById('root');
if (!container) throw new Error('Root element not found');
void boot(
  () => initI18n(detectLocale([appStore.getState().progress.settings.locale])),
  () => {
    createRoot(container).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  },
  () => (accountsConfigured() ? startSync() : undefined),
);
