// @vitest-environment jsdom

import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useKidsRoutes } from './use-kids-routes.hook';

const app = vi.hoisted(() => ({ kids: true, pathname: '/', navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => app.navigate,
  useRouterState: ({ select }: { select: (state: object) => string }) =>
    select({ location: { pathname: app.pathname } }),
}));
vi.mock('#web/shared/lib/providers/use-kids-session.hook', () => ({
  useKidsSession: () => app.kids,
}));

function visit(pathname: string, { kids }: { kids: boolean }) {
  app.pathname = pathname;
  app.kids = kids;
  return renderHook(() => useKidsRoutes());
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('a Kids session on a page it never opens', () => {
  it('goes home, leaving no way back to it', () => {
    visit('/account', { kids: true });

    expect(app.navigate).toHaveBeenCalledExactlyOnceWith({ to: '/', replace: true });
  });

  it('goes home from a link it followed there', () => {
    const { rerender } = visit('/movies', { kids: true });
    expect(app.navigate).not.toHaveBeenCalled();

    app.pathname = '/account';
    rerender();

    expect(app.navigate).toHaveBeenCalledOnce();
  });

  it('leaves every other session where it is', () => {
    visit('/account', { kids: false });

    expect(app.navigate).not.toHaveBeenCalled();
  });
});
