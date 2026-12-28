import { createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { expect, it } from 'vitest';
import { useLinkedKey } from './use-linked-key.hook';

const Linked = () => useLinkedKey() ?? 'none';

it('names no message on the server, which is never sent the hash', () => {
  window.location.hash = '#nav.save';
  const page = (
    <RouterContextProvider router={createRouter({ routeTree: createRootRoute() })}>
      <Linked />
    </RouterContextProvider>
  );

  const served = renderToString(page);
  const { container } = render(page);
  window.location.hash = '';

  expect([served, container.textContent]).toEqual(['none', 'nav.save']);
});
