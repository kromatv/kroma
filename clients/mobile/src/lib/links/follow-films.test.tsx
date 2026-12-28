import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Kept {
  itemId: string;
  fileUri: string;
}

interface Phone {
  entries: Kept[];
  everyone: Kept[];
  loaded: boolean;
}

const router = vi.hoisted(() => ({ navigate: vi.fn() }));
const phone = vi.hoisted((): Phone => ({ entries: [], everyone: [], loaded: true }));

vi.mock('expo-router', () => ({ useRouter: () => router }));
vi.mock('#mobile/lib/downloads', () => ({ useDownloads: () => phone }));

const { FollowFilms } = await import('./follow-films.component');
const { holdFilm } = await import('./held-film');

const HEAT = { itemId: 'heat', fileUri: 'file:///home/Documents/Heat%20(1995).kmov' };
const AMELIE = { itemId: 'amelie', fileUri: 'file:///home/Documents/Am%C3%A9lie.kmov' };

const opened = (name: string) => act(() => holdFilm(name));

beforeEach(() => {
  router.navigate.mockReset();
  Object.assign(phone, { entries: [HEAT], everyone: [AMELIE, HEAT], loaded: true });
  act(() => holdFilm(null));
});

describe('a download opened in Files', () => {
  it('is played', () => {
    render(<FollowFilms />);

    opened('Heat (1995).kmov');

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith('/player/heat');
  });

  it('opens its page when only another profile downloaded it', () => {
    render(<FollowFilms />);

    opened('Amélie.kmov');

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith('/item/amelie');
  });

  it('waits for the downloads to be read', () => {
    phone.loaded = false;
    const { rerender } = render(<FollowFilms />);
    opened('Heat (1995).kmov');
    const early = router.navigate.mock.calls.length;

    phone.loaded = true;
    rerender(<FollowFilms />);

    expect(early).toBe(0);
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith('/player/heat');
  });

  it('is played once, however often the app draws', () => {
    const { rerender } = render(<FollowFilms />);
    opened('Heat (1995).kmov');

    phone.entries = [HEAT, AMELIE];
    rerender(<FollowFilms />);

    expect(router.navigate).toHaveBeenCalledOnce();
  });

  it('goes nowhere for a film the phone does not know', () => {
    render(<FollowFilms />);

    opened('Ronin (1998).kmov');

    expect(router.navigate).not.toHaveBeenCalled();
  });
});
