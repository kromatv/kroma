// @vitest-environment jsdom
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSidebarOpen } from '#web/shared/lib/navigation/sidebar-open.hook';

const hold = vi.hoisted(() => ({ step: 'lg' }));
vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  useBreakpoint: () => hold.step,
}));

const probe: { state: ReturnType<typeof useSidebarOpen> | null } = { state: null };

function Probe() {
  const state = useSidebarOpen();
  useEffect(() => {
    probe.state = state;
  });
  return null;
}

function seen() {
  if (!probe.state) {
    throw new Error('the probe has not rendered');
  }
  return probe.state;
}

async function stage() {
  const root = createRootRoute({ component: Probe });
  const page = createRoute({ getParentRoute: () => root, path: '$' });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  hold.step = 'lg';
  probe.state = null;
  localStorage.clear();
});
afterEach(cleanup);

describe('the column beside the page', () => {
  it('stands open on a desktop until told otherwise', async () => {
    await stage();

    expect(seen().open).toBe(true);
  });

  it('stands folded on a tablet until told otherwise', async () => {
    hold.step = 'md';

    await stage();

    expect(seen().open).toBe(false);
  });

  it('remembers a fold on this device', async () => {
    await stage();

    act(() => seen().onOpenChange(false));
    cleanup();
    await stage();

    expect(seen().open).toBe(false);
    expect(localStorage.getItem('kroma:sidebar')).toBe('folded');
  });

  it('remembers an opening, even on a tablet', async () => {
    hold.step = 'md';
    localStorage.setItem('kroma:sidebar', 'open');

    await stage();

    expect(seen().open).toBe(true);
  });

  it('ignores a stored value it did not write', async () => {
    hold.step = 'md';
    localStorage.setItem('kroma:sidebar', 'sideways');

    await stage();

    expect(seen().open).toBe(false);
  });

  it('still folds where storage refuses to be read or written', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    await stage();

    act(() => seen().onOpenChange(false));

    expect(seen().open).toBe(false);
  });
});

describe('the sheet a phone opens', () => {
  it('opens on request', async () => {
    await stage();

    act(() => seen().onSheetOpenChange(true));

    expect(seen().sheetOpen).toBe(true);
  });

  it('closes on any change of page', async () => {
    const router = await stage();
    act(() => seen().onSheetOpenChange(true));

    await act(() => router.navigate({ to: '/movies' }));

    expect(seen().sheetOpen).toBe(false);
  });
});
