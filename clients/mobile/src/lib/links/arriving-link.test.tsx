import { appLink } from '@kromatv/site-meta';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const FILM = 'https://home.test/movies/m1?t=90';
const LINK = 'https://open.kroma.tv/#home.test/movies/m1?t=90';

async function phone() {
  vi.resetModules();
  const { redirectSystemPath } = await import('../../app/+native-intent');
  const { linkedPage } = await import('./arriving-link');
  const { useHeldLink } = await import('./held-link');
  const { useHeldFilm } = await import('./held-film');
  const { result } = renderHook(useHeldLink);
  const { result: film } = renderHook(useHeldFilm);
  const arrive = (arrival: { path: string; initial: boolean }) => {
    let route: string | null = null;
    act(() => {
      route = redirectSystemPath(arrival);
    });
    return route;
  };
  return { linkedPage, arrive, held: () => result.current, film: () => film.current };
}

let app: Awaited<ReturnType<typeof phone>>;

beforeEach(async () => {
  app = await phone();
});

describe('the page a link leads to', () => {
  it.each([
    ["KROMA's own address", LINK, FILM],
    ['that address, packed', appLink(FILM), FILM],
    [
      'a server on plain http',
      'https://open.kroma.tv/#http://192.168.1.5:4040/',
      'http://192.168.1.5:4040/',
    ],
    ['the page of that address', `kroma://open?page=${encodeURIComponent(FILM)}`, FILM],
    ['a third slash', `kroma:///open?page=${encodeURIComponent(FILM)}`, FILM],
    [
      "a server's invitation page",
      'kroma://join?server=https%3A%2F%2Fhome.test&invite=i1',
      'https://home.test/join?invite=i1',
    ],
    [
      'an invitation that lost its token',
      'kroma://join?server=https%3A%2F%2Fhome.test',
      'https://home.test/join?invite=',
    ],
  ])('is read from %s', (_, link, page) => {
    expect(app.linkedPage(link)?.href).toBe(page);
  });

  it.each([
    ['a page of the app', 'kroma://item/m1'],
    ['an invitation with no server', 'kroma://join?invite=i1'],
    ['no page', 'kroma://open?page='],
    ['a link cut short', 'kroma://open?'],
    [
      'a host behind a name',
      `kroma://open?page=${encodeURIComponent('https://home.test@other.test/')}`,
    ],
    ['another scheme', `kroma://open?page=${encodeURIComponent('file:///etc/hosts')}`],
    ['the address of a server', FILM],
  ])('is none in %s', (_, link) => {
    expect(app.linkedPage(link)).toBeNull();
  });
});

describe('a link the system opens the app for', () => {
  it('starts the app on its first screen, and is held for later', () => {
    const route = app.arrive({ path: LINK, initial: true });

    expect(route).toBe('/');
    expect(app.held()).toEqual({ page: new URL(FILM), approved: false });
  });

  it('leaves an app already open where it is', () => {
    const route = app.arrive({ path: LINK, initial: false });

    expect(route).toBeNull();
    expect(app.held()?.page.href).toBe(FILM);
  });

  it('gives its place to a newer one', () => {
    app.arrive({ path: LINK, initial: true });

    app.arrive({ path: 'https://open.kroma.tv/#other.test/', initial: false });

    expect(app.held()?.page.href).toBe('https://other.test/');
  });

  it('is not followed again when the root is mounted again', () => {
    app.arrive({ path: 'kroma:///', initial: true });

    const route = app.arrive({ path: LINK, initial: true });

    expect(route).toBe('/');
    expect(app.held()).toBeNull();
  });

  it.each(['kroma:///', 'kroma://item/m1', 'kroma://sso?flow=f1&code=c', '/downloads'])(
    'is left to the router when it is %s',
    (path) => {
      expect(app.arrive({ path, initial: true })).toBe(path);
      expect(app.arrive({ path, initial: false })).toBe(path);
      expect(app.held()).toBeNull();
    },
  );

  it.each([
    'https://open.kroma.tv/',
    'https://open.kroma.tv/#',
    'https://open.kroma.tv/join?server=https%3A%2F%2Fother.test&invite=i1',
    'HTTPS://OPEN.KROMA.TV/item/m1',
  ])("never picks a screen through KROMA's own address: %s", (path) => {
    expect(app.arrive({ path, initial: true })).toBe('/');
    expect(app.arrive({ path, initial: false })).toBeNull();
    expect(app.held()).toBeNull();
  });
});

describe('a download opened in Files', () => {
  const HOME = 'file:///private/var/mobile/Containers/Data/Application/1/Documents/';

  it('is held by its name, and starts the app on its first screen', () => {
    const route = app.arrive({ path: `${HOME}Am%C3%A9lie%20(2001).kmov`, initial: true });

    expect(route).toBe('/');
    expect(app.film()).toBe('Amélie (2001).kmov');
    expect(app.held()).toBeNull();
  });

  it('is the same film however its accents are written', () => {
    app.arrive({ path: `${HOME}Ame%CC%81lie%20(2001).KMOV`, initial: false });

    expect(app.film()).toBe('Amélie (2001).KMOV');
  });

  it('is not any other file', () => {
    const route = app.arrive({ path: `${HOME}notes.txt`, initial: false });

    expect(route).toBe(`${HOME}notes.txt`);
    expect(app.film()).toBeNull();
  });
});
