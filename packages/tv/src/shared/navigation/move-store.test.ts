// @vitest-environment jsdom
import type { AnchorRect } from '@kromatv/ui/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';
import {
  COVER_MS,
  GROW_MS,
  REVEAL_MS,
  type Scene,
  settled,
  SHRINK_MS,
} from '#tv/shared/navigation/move-stages';
import { createMoveStore } from '#tv/shared/navigation/move-store';
import { madeAhead, type NavStack, popped, pushed, stackOf } from '#tv/shared/navigation/nav-stack';
import type { TvRoute } from '#tv/shared/navigation/router';

const HOME: TvRoute = { name: 'home', params: undefined };
const SEARCH: TvRoute = { name: 'search', params: undefined };
const TILE: AnchorRect = { left: 400, top: 600, width: 260, height: 390 };
const BUTTON: AnchorRect = { left: 400, top: 600, width: 260, height: 72 };
const FRAMES = 40;

const movie = (id: string): TvRoute => ({
  name: 'movie',
  params: { item: mediaItem({ id, title: id }) },
});
const to = (route: TvRoute) => (stack: NavStack) => pushed(stack, route);
const making = (route: TvRoute) => (stack: NavStack) => madeAhead(stack, route);
const ready = ({ stack }: Scene) => stack.ahead.map((entry) => entry.route.name);

/** A television that draws each scene as soon as it is given it. */
function television(box: AnchorRect | null) {
  const store = createMoveStore(stackOf([HOME]));
  const scenes: Scene[] = [];
  const draw = (scene: Scene) => {
    scenes.push(scene);
    store.drew(scene);
  };
  if (box) {
    store.carry((into) => into(box));
  }
  const seen = () => scenes.map(({ front, left }) => [front.route.name, left?.route.name]);
  return { store, draw, seen, scenes };
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('a title opened from its picture', () => {
  it('is made ready unseen, then shown once the picture fills the television', () => {
    const { store, draw, seen } = television(TILE);

    store.take(to(movie('a')), draw);
    vi.advanceTimersByTime(FRAMES + 80);
    const growing = seen();
    vi.advanceTimersByTime(GROW_MS);
    const landed = seen().slice(growing.length);
    vi.advanceTimersByTime(REVEAL_MS);

    expect(growing).toEqual([['home', undefined]]);
    expect(landed).toEqual([['movie', 'home']]);
    expect(seen().at(-1)).toEqual(['movie', undefined]);
  });

  it('goes back into that picture once it has covered the page', () => {
    const { store, draw, seen, scenes } = television(TILE);
    store.take(to(movie('a')), draw);
    vi.advanceTimersByTime(GROW_MS + REVEAL_MS + FRAMES + 80);
    scenes.length = 0;

    store.take(popped, draw);
    vi.advanceTimersByTime(COVER_MS - 10);
    const covering = seen();
    vi.advanceTimersByTime(FRAMES + 20);
    const shrinking = seen();
    vi.advanceTimersByTime(SHRINK_MS);

    expect(store.now()).toMatchObject({ course: 'back', box: TILE });
    expect(covering).toEqual([]);
    expect(shrinking).toEqual([['home', 'movie']]);
    expect(seen().at(-1)).toEqual(['home', undefined]);
  });

  it('gives way to what is asked for next, wherever it was', () => {
    const { store, draw, seen } = television(TILE);

    store.take(to(movie('a')), draw);
    vi.advanceTimersByTime(FRAMES + 80);
    store.take(popped, draw);
    vi.advanceTimersByTime(GROW_MS + REVEAL_MS);

    expect(store.now()).toBeNull();
    expect(seen().at(-1)).toEqual(['home', undefined]);
    expect(seen().flat()).not.toContain('movie');
  });
});

describe('a screen with no picture to carry it', () => {
  it.each([
    ['opened from a button', BUTTON, movie('a')],
    ['that is not a title', TILE, SEARCH],
    ['on a television that carries none', null, movie('a')],
  ])('is drawn at once, %s', (_name, box, route) => {
    const { store, draw, scenes } = television(box);

    store.take(to(route), draw);

    expect(scenes).toHaveLength(1);
    expect(scenes[0]).toEqual(settled(pushed(stackOf([HOME]), route)));
    expect(store.now()).toMatchObject({ course: 'deeper', box: null });
  });

  it('is told to who listens, until they stop', () => {
    const { store, draw } = television(null);
    const heard = vi.fn();
    const drop = store.subscribe(heard);

    store.take(to(SEARCH), draw);
    drop();
    store.take(popped, draw);

    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('a screen made before it is opened', () => {
  it('is put beside the one in front, which stays', () => {
    const { store, draw, seen, scenes } = television(TILE);

    store.beside(making(movie('a')), draw);

    expect(scenes.map(ready)).toEqual([['movie']]);
    expect(seen()).toEqual([['home', undefined]]);
    expect(store.now()).toBeNull();
  });

  it('waits until the move between two screens is over', () => {
    const { store, draw, scenes } = television(TILE);
    store.take(to(movie('a')), draw);
    vi.advanceTimersByTime(FRAMES + 80);

    store.beside(making(SEARCH), draw);
    const growing = scenes.flatMap(ready);
    vi.advanceTimersByTime(GROW_MS);
    const landed = scenes.flatMap(ready);
    vi.advanceTimersByTime(REVEAL_MS);

    expect([growing, landed]).toEqual([[], []]);
    expect(scenes.at(-1)?.front.route.name).toBe('movie');
    expect(scenes.at(-1)?.stack.ahead.map((entry) => entry.route.name)).toEqual(['search']);
  });

  it('is not drawn again when it is there already', () => {
    const { store, draw, scenes } = television(null);

    store.beside(making(SEARCH), draw);
    store.beside(making(SEARCH), draw);

    expect(scenes).toHaveLength(1);
  });

  it('opens as it is, under the picture that grows', () => {
    const { store, draw, scenes } = television(TILE);
    store.beside(making(movie('a')), draw);
    const made = scenes[0]?.stack.ahead[0];

    store.take(to(movie('a')), draw);
    vi.advanceTimersByTime(FRAMES + 80 + GROW_MS + REVEAL_MS);

    expect(scenes.at(-1)?.front.key).toBe(made?.key);
    expect(scenes.at(-1)?.stack.ahead).toEqual([]);
  });
});
