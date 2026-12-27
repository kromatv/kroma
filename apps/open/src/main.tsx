import '#open/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '#open/app.component';

const leave = (page: string) => location.replace(page);

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App leave={leave} />
    </StrictMode>,
  );
}
