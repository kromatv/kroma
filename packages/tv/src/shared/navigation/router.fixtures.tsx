import { screen } from '@testing-library/react';
import type { TvScreens } from '#tv/shared/navigation/router';

const stub = (name: string) => () => <div>{`screen:${name}`}</div>;

export function stubScreens(screens: Partial<TvScreens> = {}): TvScreens {
  return {
    connect: stub('connect'),
    profiles: stub('profiles'),
    addProfile: stub('addProfile'),
    addKids: stub('addKids'),
    quick: stub('quick'),
    unowned: stub('unowned'),
    deviceSettings: stub('deviceSettings'),
    pin: stub('pin'),
    profileMenu: stub('profileMenu'),
    home: stub('home'),
    grid: stub('grid'),
    genres: stub('genres'),
    genre: stub('genre'),
    search: stub('search'),
    person: stub('person'),
    movie: stub('movie'),
    show: stub('show'),
    discover: stub('discover'),
    player: stub('player'),
    trailer: stub('trailer'),
    report: stub('report'),
    releases: stub('releases'),
    reading: stub('reading'),
    ...screens,
  };
}

const HIDDEN = '[style*="display: none"]';

/** The element that draws `text` on the screen in front, or null while only a
 * screen kept behind it, or none, draws it. */
export function inFront(text: string): HTMLElement | null {
  return screen.queryAllByText(text).find((node) => !node.closest(HIDDEN)) ?? null;
}
