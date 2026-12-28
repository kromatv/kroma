import '@kromatv/ui/css';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { loadDesk, loadTabler } from './page/lib/studio-api';
import { StudioPage } from './page/studio-page.component';

const root = document.getElementById('root');
if (!root) {
  throw new Error('KROMA icon studio: #root element not found');
}

const desk = loadDesk();
const icons = loadTabler();

createRoot(root).render(
  <StrictMode>
    <KitProvider config={{ formFactor: 'browser', ground: 'dark' }}>
      <I18nProvider locale="en">
        <Suspense fallback={null}>
          <StudioPage desk={desk} icons={icons} />
        </Suspense>
      </I18nProvider>
    </KitProvider>
  </StrictMode>,
);
