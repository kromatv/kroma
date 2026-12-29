import { describe, expect, it } from 'vitest';
import {
  filledAhead,
  madeAhead,
  mounted,
  type NavStack,
  popped,
  pushed,
  replaced,
  reseated,
  routesOf,
  stackOf,
  swapped,
} from '#tv/shared/navigation/nav-stack';
import { mediaItem, show as tvShow } from '#tv/shared/media.fixtures';
import type { TvRoute } from '#tv/shared/navigation/router';

const HOME: TvRoute = { name: 'home', params: undefined };
const SEARCH: TvRoute = { name: 'search', params: undefined };
const PROFILES: TvRoute = { name: 'profiles', params: undefined };
const REPORT: TvRoute = { name: 'report', params: { kind: 'movie', id: 'a', title: 'a' } };

const grid = (kind: 'films' | 'series'): TvRoute => ({ name: 'grid', params: { kind } });
const item = (id: string) => mediaItem({ id, title: id });
const movie = (id: string): TvRoute => ({ name: 'movie', params: { item: item(id) } });
const show = (id: string): TvRoute => ({ name: 'show', params: { show: tvShow({ id }) } });
const player = (id: string): TvRoute => ({ name: 'player', params: { item: item(id) } });

const names = (stack: NavStack) => routesOf(stack).map((route) => route.name);
const mountedNames = (stack: NavStack) => mounted(stack).map((entry) => entry.route.name);
const depths = ({ behind, top }: NavStack) => [...behind, top].map((entry) => entry.depth);
const through = (...routes: TvRoute[]) => routes.reduce(pushed, stackOf([HOME]));

describe('the history', () => {
  it('goes back to the very entry it left', () => {
    const films = reseated(stackOf([HOME]), grid('films'));

    const back = popped(pushed(films, movie('a')));

    expect(back.top).toBe(films.top);
    expect(back.behind).toEqual(films.behind);
  });

  it('opens on Home when it is given no screen', () => {
    expect(names(stackOf([]))).toEqual(['home']);
  });

  it('counts how deep each screen is', () => {
    const restored = stackOf([HOME, grid('films'), movie('a')]);

    expect(depths(restored)).toEqual([1, 2, 3]);
    expect(depths(pushed(restored, movie('b')))).toEqual([1, 2, 3, 4]);
    expect(depths(swapped(restored, movie('a')))).toEqual([1, 2, 3]);
    expect(depths(reseated(stackOf([PROFILES]), grid('films')))).toEqual([1, 2]);
  });

  it('stays on its first screen', () => {
    const first = stackOf([PROFILES]);

    expect(popped(first)).toBe(first);
  });

  it('opens a new screen each time, the same title included', () => {
    const once = through(movie('a'));

    const twice = pushed(once, movie('a'));

    expect(twice.top.key).not.toBe(once.top.key);
  });

  it('never gives two of its screens the same key', () => {
    const restored = stackOf([movie('a'), movie('b')]);

    const { behind, top } = pushed(restored, movie('a'));

    expect(behind.map((entry) => entry.key)).not.toContain(top.key);
  });

  it('opens on the last route of a restored one', () => {
    const restored = stackOf([HOME, grid('films'), movie('a')]);

    expect(names(restored)).toEqual(['home', 'grid', 'movie']);
    expect(new Set([...restored.behind, restored.top].map((entry) => entry.key)).size).toBe(3);
  });
});

describe('a section opened from the bar', () => {
  it('has only Home behind it, the one already drawn', () => {
    const deep = through(movie('a'), movie('b'));

    const films = reseated(deep, grid('films'));

    expect(names(films)).toEqual(['home', 'grid']);
    expect(films.behind[0]).toBe(deep.behind[0]);
  });

  it('keeps the grid on screen when it turns from films to series', () => {
    const films = reseated(stackOf([HOME]), grid('films'));

    const series = reseated(films, grid('series'));

    expect(series.top.key).toBe(films.top.key);
    expect(series.top.route).toEqual(grid('series'));
  });

  it('puts a Home behind it when there was none', () => {
    const cast = reseated(stackOf([PROFILES]), player('a'));

    expect(names(cast)).toEqual(['home', 'player']);
    expect(mountedNames(cast)).toEqual(['player']);
    expect(mountedNames(popped(cast))).toEqual(['home']);
  });

  it('starts Home over, and leaves it alone when it is on screen', () => {
    const home = stackOf([HOME]);

    const again = replaced(reseated(home, SEARCH), HOME);

    expect(names(again)).toEqual(['home']);
    expect(again.top.key).not.toBe(home.top.key);
    expect(replaced(again, HOME).top.key).toBe(again.top.key);
  });

  it('is only Home when Home is asked for', () => {
    expect(names(reseated(through(movie('a')), HOME))).toEqual(['home']);
  });
});

describe('a screen that takes the place of another', () => {
  it('leaves what is behind it', () => {
    const next = swapped(through(movie('a'), player('a')), player('b'));

    expect(names(next)).toEqual(['home', 'movie', 'player']);
    expect(next.top.route).toEqual(player('b'));
  });

  it('is the same instance when it draws the same title', () => {
    const playing = through(movie('a'), player('a'));

    expect(swapped(playing, player('a')).top.key).toBe(playing.top.key);
  });
});

describe('what stays mounted', () => {
  it('keeps the sections behind a title', () => {
    const film = pushed(reseated(stackOf([HOME]), grid('films')), movie('a'));

    expect(mountedNames(film)).toEqual(['home', 'grid', 'movie']);
  });

  it('keeps the last three titles behind the one on screen', () => {
    const deep = through(movie('a'), movie('b'), movie('c'), movie('d'), movie('e'));

    const kept = mounted(deep).map((entry) => entry.route);

    expect(kept).toEqual([HOME, movie('b'), movie('c'), movie('d'), movie('e')]);
  });

  it('does not count a section against the titles', () => {
    const deep = through(movie('a'), SEARCH, movie('b'), movie('c'), movie('d'));

    expect(mountedNames(deep)).toEqual(['home', 'movie', 'search', 'movie', 'movie', 'movie']);
  });

  it('drops a form and a player as soon as something covers them', () => {
    expect(mountedNames(pushed(through(REPORT), SEARCH))).toEqual(['home', 'search']);
    expect(mountedNames(pushed(through(player('a')), movie('b')))).toEqual(['home', 'movie']);
  });

  it('draws a restored screen only once Back reaches it', () => {
    const restored = stackOf([HOME, grid('films'), movie('a')]);

    const back = popped(restored);

    expect(mountedNames(restored)).toEqual(['movie']);
    expect(mountedNames(back)).toEqual(['grid']);
    expect(mountedNames(pushed(back, movie('b')))).toEqual(['grid', 'movie']);
  });
});

describe('a screen made before it is opened', () => {
  it('is mounted under the one on screen, which stays in front', () => {
    const ready = madeAhead(stackOf([HOME]), grid('films'));

    expect(mountedNames(ready)).toEqual(['grid', 'home']);
    expect(names(ready)).toEqual(['home']);
  });

  it('is the very entry that opens, from the bar and from a tile', () => {
    const films = madeAhead(stackOf([HOME]), grid('films'));
    const both = madeAhead(films, movie('a'));

    expect(reseated(both, grid('films')).top).toBe(films.ahead[0]);
    expect(pushed(both, movie('a')).top).toBe(both.ahead[1]);
  });

  it('is there once: a second visit makes another', () => {
    const opened = pushed(madeAhead(stackOf([HOME]), movie('a')), movie('a'));

    expect(opened.ahead).toEqual([]);
    expect(pushed(popped(opened), movie('a')).top.key).not.toBe(opened.top.key);
  });

  it('goes back from as deep as it was opened', () => {
    const ready = madeAhead(through(movie('a'), player('a')), movie('b'));

    const next = reseated(ready, movie('b'));

    expect(next.top.key).toBe(ready.ahead[0]?.key);
    expect(depths(next)).toEqual([1, 2]);
  });

  it('takes the place of the one of its sort only', () => {
    const wanted = [grid('films'), movie('a'), grid('series'), movie('b')];

    const ready = wanted.reduce(madeAhead, stackOf([HOME]));

    expect(ready.ahead.map((entry) => entry.route)).toEqual([grid('series'), movie('b')]);
  });

  it('is not made again while it is ready or on screen', () => {
    const ready = madeAhead(stackOf([HOME]), show('a'));
    const opened = pushed(ready, show('a'));

    expect(madeAhead(ready, show('a'))).toBe(ready);
    expect(madeAhead(opened, show('a'))).toBe(opened);
    expect(madeAhead(ready, show('b'))).not.toBe(ready);
  });

  it('takes what the server said of its title, as the same screen', () => {
    const ready = [grid('films'), movie('a')].reduce(madeAhead, stackOf([HOME]));
    const whole: TvRoute = { name: 'movie', params: { item: { ...item('a'), title: 'whole' } } };

    const filled = filledAhead(ready, whole);

    expect(filled.ahead).toEqual([ready.ahead[0], { ...ready.ahead[1], route: whole }]);
    expect(pushed(filled, movie('a')).top.route).toBe(whole);
  });

  it('leaves the screens already opened as they are', () => {
    const opened = pushed(madeAhead(stackOf([HOME]), movie('a')), movie('a'));

    const filled = filledAhead(opened, movie('a'));

    expect(filled).toEqual(opened);
    expect(filled.top).toBe(opened.top);
  });

  it('opens in the place of the section on screen', () => {
    const films = reseated(stackOf([HOME]), grid('films'));
    const ready = madeAhead(films, grid('series'));

    const series = reseated(ready, grid('series'));

    expect(series.top.key).toBe(ready.ahead[0]?.key);
    expect(names(series)).toEqual(['home', 'grid']);
  });

  it('is never a player nor a form', () => {
    const home = stackOf([HOME]);

    expect(madeAhead(home, player('a'))).toBe(home);
    expect(madeAhead(home, REPORT)).toBe(home);
  });

  it('is gone with the viewer it was made for', () => {
    const ready = madeAhead(stackOf([HOME]), grid('films'));

    expect(mountedNames(replaced(ready, PROFILES))).toEqual(['profiles']);
  });
});
