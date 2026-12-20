import { describe, expect, it, vi } from 'vitest';
import {
  type PressRoutes,
  type PressTab,
  type PushPress,
  pressButton,
  pressFromHash,
  pressHash,
  pressOpening,
} from './push-press';

describe('the address a press rides on', () => {
  it('reads back the row and the button it was written with', () => {
    expect(pressFromHash(pressHash('n1', 'approve'))).toEqual({ id: 'n1', action: 'approve' });
  });

  it('survives ids that need escaping', () => {
    const hash = pressHash('a/b c', 'x#y');

    expect(hash).toBe('#press=a%2Fb%20c/x%23y');
    expect(pressFromHash(hash)).toEqual({ id: 'a/b c', action: 'x#y' });
  });

  it.each(['', '#top', '#press=', '#press=n1', '#press=n1/', '#press=/approve', '#press=n1/a/b'])(
    'carries nothing in %j',
    (hash) => {
      expect(pressFromHash(hash)).toBeUndefined();
    },
  );

  it('carries nothing when the escaping is broken', () => {
    expect(pressFromHash('#press=%E0%A4%A/approve')).toBeUndefined();
  });
});

const ORIGIN = 'https://kroma.test';

describe('where a press opens the app', () => {
  it('follows a link button to its own destination', () => {
    const press: PushPress = {
      button: { id: 'watch', kind: 'link', href: '/movies/ab12' },
      row: { id: 'n1', link: '/inbox' },
    };

    expect(pressOpening(press, ORIGIN)).toBe('https://kroma.test/movies/ab12#press=n1/watch');
  });

  it('opens the row for a button that calls the server', () => {
    const press: PushPress = {
      button: { id: 'approve', kind: 'api' },
      row: { id: 'n1', link: '/requests' },
    };

    expect(pressOpening(press, ORIGIN)).toBe('https://kroma.test/requests#press=n1/approve');
  });

  it('opens the home page when neither names a place', () => {
    expect(pressOpening({ button: { id: 'approve' }, row: { id: 'n1' } }, ORIGIN)).toBe(
      'https://kroma.test/#press=n1/approve',
    );
  });

  it.each(['https://elsewhere.test/steal', 'http://[::1'])(
    'stays on this origin for %j',
    (href) => {
      const press: PushPress = { button: { id: 'watch', kind: 'link', href }, row: { id: 'n1' } };

      expect(pressOpening(press, ORIGIN)).toBe('https://kroma.test/#press=n1/watch');
    },
  );

  it('carries no press when the push named no row', () => {
    const press: PushPress = {
      button: { id: 'watch', kind: 'link', href: '/movies/ab12' },
      row: {},
    };

    expect(pressOpening(press, ORIGIN)).toBe('https://kroma.test/movies/ab12');
  });
});

function routesWith(tab: PressTab | undefined, answer: 'takes' | 'silent') {
  const handOver = vi.fn(async () => answer === 'takes');
  const openApp = vi.fn(async () => undefined);
  const routes: PressRoutes = { origin: ORIGIN, ownTab: async () => tab, handOver, openApp };
  return { routes, handOver, openApp };
}

function aTab(): PressTab & { focus: ReturnType<typeof vi.fn> } {
  return {
    url: `${ORIGIN}/`,
    focus: vi.fn(async () => undefined),
    navigate: vi.fn(),
    postMessage: vi.fn(),
  };
}

describe('a web push button, pressed', () => {
  const approve: PushPress = {
    button: { id: 'approve', kind: 'api' },
    row: { id: 'n1', link: '/requests' },
  };
  const watch: PushPress = {
    button: { id: 'watch', kind: 'link', href: '/movies/ab12' },
    row: { id: 'n1' },
  };

  it('hands a server press to an open tab and leaves it where it is', async () => {
    const tab = aTab();
    const { routes, handOver, openApp } = routesWith(tab, 'takes');

    await pressButton(approve, routes);

    expect(handOver).toHaveBeenCalledWith(tab, 'n1', 'approve');
    expect(tab.focus).not.toHaveBeenCalled();
    expect(openApp).not.toHaveBeenCalled();
  });

  it('brings the tab forward for a link press it took', async () => {
    const tab = aTab();
    const { routes, openApp } = routesWith(tab, 'takes');

    await pressButton(watch, routes);

    expect(tab.focus).toHaveBeenCalledOnce();
    expect(openApp).not.toHaveBeenCalled();
  });

  it('opens the app with the press when the tab stays silent', async () => {
    const { routes, openApp } = routesWith(aTab(), 'silent');

    await pressButton(approve, routes);

    expect(openApp).toHaveBeenCalledWith('https://kroma.test/requests#press=n1/approve');
  });

  it('opens the app with the press when no tab is open', async () => {
    const { routes, handOver, openApp } = routesWith(undefined, 'takes');

    await pressButton(watch, routes);

    expect(handOver).not.toHaveBeenCalled();
    expect(openApp).toHaveBeenCalledWith('https://kroma.test/movies/ab12#press=n1/watch');
  });

  it('opens the link without asking a tab when the push named no row', async () => {
    const { routes, handOver, openApp } = routesWith(aTab(), 'takes');

    await pressButton({ button: watch.button, row: {} }, routes);

    expect(handOver).not.toHaveBeenCalled();
    expect(openApp).toHaveBeenCalledWith('https://kroma.test/movies/ab12');
  });
});
