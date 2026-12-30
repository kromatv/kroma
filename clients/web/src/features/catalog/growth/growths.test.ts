// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGrowths, type Place } from './growths';
import { POSTER, tile } from './tiles.fixture';

const FRAME = { left: 256, top: 0, width: 1024, height: 700 };
const HEAT = '/movies/heat';

const at = (pathname: string, index: number): Place => ({
  pathname,
  state: { __TSR_key: `visit ${index}`, __TSR_index: index },
});

const HOME = at('/', 0);
const FILM = at(HEAT, 1);

function onAPage() {
  const growths = createGrowths(() => FRAME);
  const pressPoster = () =>
    growths.press(tile({ path: HEAT, pictures: { '/heat.jpg': POSTER } }).firstElementChild);
  return { growths, pressPoster };
}

function onTheFilm() {
  const { growths, pressPoster } = onAPage();
  pressPoster();
  growths.leave({ fromLocation: HOME, toLocation: FILM });
  const goBack = () => growths.leave({ fromLocation: FILM, toLocation: HOME });
  return { growths, goBack };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('a picture that goes in', () => {
  it('follows the poster that was pressed to the page of its title', () => {
    const { growths, pressPoster } = onAPage();
    pressPoster();

    const growth = growths.leave({ fromLocation: HOME, toLocation: FILM });

    expect(growth).toMatchObject({
      way: 'in',
      title: { path: HEAT, kind: 'movie', id: 'heat' },
      tile: { box: POSTER },
      frame: FRAME,
      landed: false,
    });
  });

  it('knows the page of a series', () => {
    const { growths, pressPoster } = onAPage();
    pressPoster();

    const growth = growths.leave({ fromLocation: HOME, toLocation: at('/shows/dark', 1) });

    expect(growth?.title).toEqual({ path: '/shows/dark', kind: 'show', id: 'dark' });
  });

  it('knows a visit the router gave no key by the address of its page', () => {
    const { growths, pressPoster } = onAPage();
    pressPoster();

    const film = { pathname: HEAT, state: { __TSR_index: 1 } };

    expect(growths.leave({ fromLocation: HOME, toLocation: film })?.visit).toBe(HEAT);
  });

  it('goes to no other page, and from none that was not left', () => {
    const { growths, pressPoster } = onAPage();
    pressPoster();

    expect(growths.leave({ fromLocation: HOME, toLocation: at('/movies', 1) })).toBeNull();
    expect(growths.leave({ toLocation: FILM })).toBeNull();
  });

  it('needs a press that has just been made', () => {
    vi.useFakeTimers();
    const { growths, pressPoster } = onAPage();
    pressPoster();
    vi.advanceTimersByTime(2000);

    expect(growths.leave({ fromLocation: HOME, toLocation: FILM })).toBeNull();
  });
});

describe('a picture that goes back', () => {
  it('goes to the tile it came from', () => {
    const { growths, goBack } = onTheFilm();

    const growth = goBack();

    expect(growth).toMatchObject({ way: 'back', visit: 'visit 1', tile: { box: POSTER } });
    expect(growth && growths.land(growth)).toMatchObject({ home: true, landed: true });
  });

  it('has no home once the page shows its tile no more', () => {
    const { growths, goBack } = onTheFilm();
    document.body.replaceChildren();
    tile({ path: HEAT, pictures: { '/heat.jpg': { ...POSTER, top: 5000 } } });

    const growth = goBack();

    expect(growth && growths.land(growth)).toMatchObject({ home: false, tile: { box: POSTER } });
  });

  it('comes from no page that was opened without one', () => {
    const { growths } = onTheFilm();

    const next = at('/movies/ali', 2);

    expect(growths.leave({ fromLocation: next, toLocation: FILM })).toBeNull();
  });

  it('stays out of the way of a browser that draws the move itself', () => {
    const { growths, goBack } = onTheFilm();

    growths.travel({ hasUAVisualTransition: true });

    expect(goBack()).toBeNull();
  });

  it('does not come from a page read further down than its picture', () => {
    const { goBack } = onTheFilm();
    vi.stubGlobal('scrollY', 900);

    expect(goBack()).toBeNull();
  });
});
