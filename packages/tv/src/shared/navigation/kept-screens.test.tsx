// @vitest-environment jsdom
import { Focusable, FocusRegion, Text, useFocusNav } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';
import {
  type TvChrome,
  type TvNav,
  TvNavProvider,
  TvOutlet,
  useNav,
  useParams,
} from '#tv/shared/navigation/router';
import { inFront, stubScreens } from '#tv/shared/navigation/router.fixtures';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  drawn.length = 0;
});

const film = (id: string) => mediaItem({ id, title: id });

const drawn: string[] = [];
const running = new Set<string>();

function useTrace(name: string) {
  drawn.push(name);
  useEffect(() => {
    running.add(name);
    return () => void running.delete(name);
  }, [name]);
}

function Tile({ name, first = false }: Readonly<{ name: string; first?: boolean }>) {
  return (
    <Focusable label={name} autoFocus={first} onPress={() => {}}>
      {({ focused }) => <Text>{focused ? `on ${name}` : name}</Text>}
    </Focusable>
  );
}

function Grid() {
  const { kind } = useParams('grid');
  const { back } = useNav();
  const [sort, setSort] = useState('added');
  useTrace(`grid ${kind}`);
  useFocusNav({ onBack: back });
  return (
    <>
      <Focusable label="sort" onPress={() => setSort('title')}>
        <Text>{`by ${sort}`}</Text>
      </Focusable>
      <FocusRegion>
        <Tile name="a0" first />
        <Tile name="a1" />
      </FocusRegion>
      <FocusRegion>
        <Tile name="b0" />
        <Tile name="b1" />
      </FocusRegion>
    </>
  );
}

function Movie() {
  const { item } = useParams('movie');
  const { back } = useNav();
  useTrace(`movie ${item.id}`);
  useFocusNav({ onBack: back });
  return <Tile name={`play ${item.id}`} first />;
}

function Bar() {
  const { route, canGoBack } = useNav();
  return (
    <>
      <Tile name="films" />
      <Text>{`${route.name} ${canGoBack ? 'under' : 'root'}`}</Text>
    </>
  );
}

const CHROME: readonly TvChrome[] = [
  { routes: ['home', 'grid', 'movie'], render: Bar },
  { routes: ['search'], under: true, render: () => <Text>backdrop</Text> },
];

let nav: TvNav;
function Capture() {
  const current = useNav();
  useEffect(() => {
    nav = current;
  });
  return null;
}

function mount() {
  inputHost.render(
    <TvNavProvider screens={stubScreens({ grid: Grid, movie: Movie })} chrome={CHROME}>
      <Capture />
      <TvOutlet />
    </TvNavProvider>,
  );
  act(() => nav.reset('grid', { kind: 'films' }));
  inputHost.clearPressGuard();
}

const press = (...keys: string[]) => {
  for (const key of keys) {
    fireEvent.keyDown(document, { key });
  }
};

const open = (id: string) => act(() => nav.go('movie', { item: film(id) }));

describe('Back from a title', () => {
  it('returns to the tile it was opened from', () => {
    mount();
    press('ArrowDown', 'ArrowRight');
    expect(inFront('on b1')).toBeTruthy();

    open('m');
    expect(inFront('on play m')).toBeTruthy();
    press('Escape');

    expect(nav.route.name).toBe('grid');
    expect(inFront('on b1')).toBeTruthy();
  });

  it('finds the screen as it was, without drawing it again', () => {
    mount();
    fireEvent.click(screen.getByText('by added'));
    open('m');
    drawn.length = 0;

    press('Escape');

    expect(inFront('by title')).toBeTruthy();
    expect(drawn).not.toContain('grid films');
  });

  it('walks on from there', () => {
    mount();
    press('ArrowDown', 'ArrowRight');
    open('m');
    press('Escape');

    press('ArrowUp', 'ArrowLeft');

    expect(inFront('on a0')).toBeTruthy();
  });

  it('returns through every title on the way', () => {
    mount();
    press('ArrowDown');
    open('m');
    open('n');

    press('Escape');
    expect(inFront('on play m')).toBeTruthy();
    press('Escape');

    expect(inFront('on b0')).toBeTruthy();
  });
});

describe('Back from a screen of its own', () => {
  it.each(['search', 'profileMenu'] as const)('finds the tile again behind %s', (name) => {
    mount();
    press('ArrowDown', 'ArrowRight');

    act(() => nav.go(name));
    expect(inFront('b0')).toBeNull();
    act(() => nav.back());

    expect(inFront('on b1')).toBeTruthy();
  });

  it('finds the tile again behind the player', () => {
    mount();
    open('m');

    act(() => nav.go('player', { item: film('m') }));
    expect(inFront('on play m')).toBeNull();
    act(() => nav.back());
    expect(inFront('on play m')).toBeTruthy();
    act(() => nav.back());

    expect(inFront('on a0')).toBeTruthy();
  });
});

describe('a screen behind another', () => {
  it('runs nothing', () => {
    mount();
    expect(running).toContain('grid films');

    open('m');

    expect([...running]).toEqual(['movie m']);
  });

  it('is not drawn again by a move that does not concern it', () => {
    mount();
    open('m');
    drawn.length = 0;

    open('n');
    act(() => nav.go('search'));

    expect(drawn).toEqual(['movie n']);
  });

  it('leaves the chrome on the screen it belongs to', () => {
    mount();

    act(() => nav.go('search'));

    expect(screen.getByText('grid under')).toBeTruthy();
    expect(inFront('grid under')).toBeNull();
  });

  it('draws a backdrop once, under the screens it belongs to alone', () => {
    mount();
    expect(screen.queryByText('backdrop')).toBeNull();

    act(() => nav.go('search'));

    expect(screen.getAllByText('backdrop')).toHaveLength(1);
    expect(screen.getAllByText('grid under')).toHaveLength(1);
  });
});

describe('a section opened again', () => {
  it('opens as new from the bar', () => {
    mount();
    press('ArrowDown', 'ArrowRight');
    act(() => nav.home());

    act(() => nav.reset('grid', { kind: 'films' }));

    expect(inFront('on a0')).toBeTruthy();
  });
});
