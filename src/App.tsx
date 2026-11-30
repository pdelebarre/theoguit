import { BrowserRouter } from 'react-router-dom';
import { AudioProvider, createToneEngine } from './audio/engine';
import { AppRoutes } from './routes';

const engine = createToneEngine();

export function App() {
  return (
    <AudioProvider engine={engine}>
      <BrowserRouter>
        <div data-testid="app-root">
          <AppRoutes />
        </div>
      </BrowserRouter>
    </AudioProvider>
  );
}
