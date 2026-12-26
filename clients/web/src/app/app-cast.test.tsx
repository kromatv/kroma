import type { CastProviderProps } from '@kromatv/ui';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => {
  const given: { cast: Omit<CastProviderProps, 'children'> | null } = { cast: null };
  return { client: {}, bridge: {}, given, refresh: vi.fn(), toast: vi.fn() };
});

vi.mock('@kromatv/app', () => ({ usePositionsRefresh: () => page.refresh }));
vi.mock('@kromatv/ui', () => ({
  useT: () => (key: string) => key,
  CastProvider: ({ children, ...cast }: CastProviderProps) => {
    page.given.cast = cast;
    return children;
  },
}));
vi.mock('@kromatv/ui/kit', () => ({ toast: page.toast }));
vi.mock('#web/shared/lib/cast/google-cast/use-web-google-cast.hook', () => ({
  useWebGoogleCast: () => page.bridge,
}));
vi.mock('#web/shared/lib/cast/tv-reach', () => ({ tvReach: 'lan' }));
vi.mock('#web/shared/lib/providers/auth-context', () => ({ useViewerId: () => 'ana' }));
vi.mock('#web/shared/lib/providers/web-runtime', () => ({ useWebRuntime: () => page }));

const { AppCast } = await import('./app-cast.component');

beforeEach(() => {
  page.given.cast = null;
  page.toast.mockClear();
  render(<AppCast>page</AppCast>);
});

describe('casting from the web client', () => {
  it('casts as the person signed in, through the Google Cast of the browser', () => {
    expect(screen.getByText('page')).toBeTruthy();
    expect(page.given.cast).toMatchObject({
      client: page.client,
      userId: 'ana',
      googleCast: page.bridge,
    });
  });

  it('reads the positions again once a title on the TV rests', () => {
    page.given.cast?.onRest?.();

    expect(page.refresh).toHaveBeenCalledOnce();
  });

  it.each([
    ['Bedtime', 'Bedtime'],
    ['', 'player.stoppedDefault'],
  ])('says what the administrator who stopped it wrote, %j', (written, said) => {
    page.given.cast?.onStopped?.(written);

    expect(page.toast).toHaveBeenCalledExactlyOnceWith({ message: said });
  });
});
