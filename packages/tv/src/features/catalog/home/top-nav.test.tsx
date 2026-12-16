// @vitest-environment jsdom
import { Focusable } from '@kromatv/ui/kit';
import { onScreen as baseOnScreen, wearsRing } from '@kromatv/ui/testing';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type TvNav, TvNavProvider, useNav } from '#tv/shared/navigation/router';

const onScreen = (ui: Parameters<typeof baseOnScreen>[0]) => baseOnScreen(ui, { remote: true });

vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: { id: 'u1', username: 'Max' } }),
}));
vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({ client: null, online: true }),
}));
// Late-mounting in its own right, and not what this file is about.
vi.mock('#tv/shared/cast/cast-remotes.component', () => ({ CastRemotes: () => null }));

const { TvTopNav } = await import('#tv/features/catalog/home/top-nav.component');

const NO_SCREENS = {} as never;

function gradientsDrawn(props: Readonly<{ scrim: boolean }>): number {
  const { container, unmount } = render(
    onScreen(
      <TvNavProvider screens={NO_SCREENS}>
        <TvTopNav {...props} />
      </TvNavProvider>,
    ),
  );
  const count = container.querySelectorAll('[style*="linear-gradient"]').length;
  unmount();
  return count;
}

afterEach(cleanup);

const LABELS = ['Back', 'Home', 'Max', 'Content'];

// A focused control paints itself: the amber ring is a box-shadow, and the ones
// that wear none over artwork answer with their focus scale.
const lit = (): string[] => LABELS.filter((label) => wearsRing(screen.queryByLabelText(label)));

async function press(key: string) {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

let nav: TvNav;
function Capture() {
  const current = useNav();
  useEffect(() => {
    nav = current;
  });
  return null;
}

describe('the browse top bar', () => {
  it('reaches Back before the pill, however late the button arrives', async () => {
    // The bar as the outlet mounts it: once, above whichever screen is current.
    render(
      onScreen(
        <TvNavProvider screens={NO_SCREENS}>
          <Capture />
          <TvTopNav />
          <Focusable label="Content" autoFocus />
        </TvNavProvider>,
      ),
    );
    expect(lit()).toEqual(['Content']);

    // Home first, then a title: the bar does not remount, so this is where the
    // Back button arrives.
    await act(async () => nav.go('movie', { item: { id: 'm1' } as never }));

    await press('ArrowUp');
    expect(lit()).toEqual(['Back']);
    await press('ArrowRight');
    expect(lit()).toEqual(['Home']);
    await press('ArrowLeft');
    expect(lit()).toEqual(['Back']);
  });

  it('darkens the art under it unless the screen draws that darkening itself', () => {
    expect(gradientsDrawn({ scrim: true })).toBe(1);
    expect(gradientsDrawn({ scrim: false })).toBe(0);
  });
});
