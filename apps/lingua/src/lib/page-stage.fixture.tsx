import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { type Served, serve } from '#site/lib/loaders.fixture';
import { routeTree } from '#site/routeTree.gen';

const DESKTOP = 1280;

export const PHONE = 390;

const host = createInputTestHost();

class StillObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

const windowOf = (width: number) =>
  function Shell({ children }: Readonly<{ children: ReactNode }>) {
    return (
      <html lang="en">
        <body>
          <KitProvider config={{ designWidth: width, formFactor: 'browser' }}>
            {children}
          </KitProvider>
        </body>
      </html>
    );
  };

/**
 * Opens `address` in Lingua's own pages, over a server that holds `served`, on
 * a window `width` pixels wide. Hands back the router, for where the page went.
 */
export async function openPage(address: string, served: Served, width = DESKTOP) {
  serve(served);
  vi.spyOn(window, 'scrollTo').mockReturnValue(undefined);
  vi.stubGlobal('ResizeObserver', StillObserver);
  Object.assign(routeTree.options, { shellComponent: windowOf(width) });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [address] }),
  });
  await router.load();
  await act(async () => {
    render(<RouterProvider router={router} />, { container: document, wrapper: host.Host });
    await Promise.resolve();
  });
  return router;
}

/** Presses the last control on screen named `name`, and lets what it began settle. */
export async function press(name: string | RegExp, role = 'button') {
  host.clearPressGuard();
  const control = screen.getAllByRole(role, { name }).at(-1);
  await act(async () => {
    fireEvent.click(control ?? document.body);
    await Promise.resolve();
  });
}

/** Types `value` over what the field named `label` holds. */
export function type(label: string, value: string) {
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
}

/** Puts the caret in the field named `label`, then leaves it. */
export async function leave(label: string) {
  const field = screen.getByLabelText(label);
  await act(async () => {
    field.focus();
    field.blur();
    await Promise.resolve();
  });
}

/** The address the link named `name` leads to. */
export const hrefOf = (name: string | RegExp) =>
  screen.getByRole('link', { name }).getAttribute('href');
