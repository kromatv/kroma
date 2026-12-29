import type { MediaItem } from '@kromatv/client/media';
import { useFocusEntry } from '@kromatv/ui/testing';
import { act, render, screen } from '@testing-library/react';
import { useEffect, useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  type TvChrome,
  type TvNav,
  TvNavProvider,
  TvOutlet,
  useNav,
} from '#tv/shared/navigation/router';
import { inFront, stubScreens } from '#tv/shared/navigation/router.fixtures';

let entry: ReturnType<typeof useFocusEntry>;
function Entry() {
  const current = useFocusEntry();
  useEffect(() => {
    entry = current;
  });
  return null;
}

function Bar() {
  const mounts = useRef(0);
  useEffect(() => {
    mounts.current += 1;
    MOUNTS.bar += 1;
  }, []);
  return <div>bar</div>;
}

function Movie() {
  useEffect(() => {
    MOUNTS.movie += 1;
  }, []);
  return (
    <>
      <Entry />
      <div>screen:movie</div>
    </>
  );
}

const film = (id: string) => ({ id, title: id }) as unknown as MediaItem;

const MOUNTS = { bar: 0, movie: 0 };

const CHROME: TvChrome = { routes: ['home', 'grid'], render: Bar };

let nav: TvNav;
function Capture() {
  const current = useNav();
  useEffect(() => {
    nav = current;
  });
  return null;
}

function mount(screens = stubScreens(), onExit?: () => void) {
  MOUNTS.bar = 0;
  return render(
    <TvNavProvider screens={screens} chrome={[CHROME]} onExit={onExit}>
      <Capture />
      <TvOutlet />
    </TvNavProvider>,
  );
}

const late = () => {
  mount();
  act(() => nav.reset('home'));
  act(() => nav.go('movie', { item: film('m1') }));
  return nav.goFromHere;
};

describe('a screen that opens another once it has an answer', () => {
  it('opens it while the viewer is still there', () => {
    const answer = late();

    act(() => answer('search'));

    expect(nav.route.name).toBe('search');
  });

  it('opens nothing once they have left', () => {
    const answer = late();
    act(() => nav.back());

    act(() => answer('search'));

    expect(nav.route.name).toBe('home');
  });
});

describe('browse chrome', () => {
  it('keeps its instance across a section change', () => {
    mount();
    act(() => nav.reset('home'));
    expect(screen.getByText('screen:home')).toBeTruthy();
    const mountsAfterHome = MOUNTS.bar;

    act(() => nav.reset('grid', { kind: 'films' }));
    expect(screen.getByText('screen:grid')).toBeTruthy();
    expect(MOUNTS.bar).toBe(mountsAfterHome);
  });

  it('takes the bar off a screen that does not wear it', () => {
    mount();
    act(() => nav.reset('home'));
    expect(inFront('bar')).toBeTruthy();

    act(() => nav.reset('search'));

    expect(inFront('bar')).toBeNull();
  });

  it('lets each arriving screen decide where focus opens', () => {
    mount(stubScreens({ home: Entry, grid: Entry }));
    act(() => nav.reset('home'));
    act(() => entry.markFocusSettled());
    expect(entry.focusSettled()).toBe(true);

    act(() => nav.reset('grid', { kind: 'films' }));

    expect(entry.focusSettled()).toBe(false);
  });
});

describe('Back on the root screen', () => {
  it('leaves the app where the shell can exit', () => {
    const onExit = vi.fn();
    mount(stubScreens(), onExit);

    act(() => nav.back());

    expect(onExit).toHaveBeenCalledOnce();
    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('goes back a screen before it ever leaves', () => {
    const onExit = vi.fn();
    mount(stubScreens(), onExit);

    act(() => nav.go('deviceSettings'));
    act(() => nav.back());

    expect(onExit).not.toHaveBeenCalled();
    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('stays put where the shell cannot exit', () => {
    mount();

    act(() => nav.back());

    expect(nav.canExit).toBe(false);
    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });
});

describe('a route that replaces its own subject', () => {
  it('remounts the screen when a film opens another film', () => {
    const screens = stubScreens();
    screens.movie = Movie;
    mount(screens);

    MOUNTS.movie = 0;
    act(() => nav.go('movie', { item: film('a') }));
    expect(MOUNTS.movie).toBe(1);

    act(() => entry.markFocusSettled());
    act(() => nav.go('movie', { item: film('b') }));

    expect(MOUNTS.movie).toBe(2);
    expect(entry.focusSettled()).toBe(false);
  });
});

describe('the dev navigation stack', () => {
  it('restores a stack the running build knows every screen of', () => {
    sessionStorage.setItem('kroma:dev-nav', JSON.stringify([{ name: 'home' }, { name: 'search' }]));
    mount();

    expect(screen.getByText('screen:search')).toBeTruthy();
    expect(nav.depth).toBe(2);
  });

  it('falls back to the profile picker on a stack it cannot render', () => {
    sessionStorage.setItem('kroma:dev-nav', JSON.stringify([{ name: 'home' }, 'search']));
    mount();

    expect(screen.getByText('screen:profiles')).toBeTruthy();
    expect(nav.depth).toBe(1);
  });

  it('falls back to the profile picker on a screen this build dropped', () => {
    sessionStorage.setItem('kroma:dev-nav', JSON.stringify([{ name: 'retired' }]));
    mount();

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('does not take a route name off the registry prototype', () => {
    sessionStorage.setItem('kroma:dev-nav', JSON.stringify([{ name: 'toString' }]));
    mount();

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });
});
