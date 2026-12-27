import { describe, expect, it } from 'vitest';
import { wayTo } from './way-to';

const HOME = 'https://home.test';
const OTHER = 'https://other.test';
const FILM = new URL(`${HOME}/movies/m1?t=90`);
const INVITATION = new URL(`${HOME}/join?invite=i1`);

const been = (...urls: string[]) => urls.map((url) => ({ url, lastUsedAt: 0 }));

describe('the way to a page', () => {
  it('is that page, on the server the phone is signed in to', () => {
    const way = wayTo({ page: FILM, approved: false }, { signedInTo: HOME, servers: been(HOME) });

    expect(way).toEqual({ kind: 'page', path: '/movies/m1?t=90' });
  });

  it.each([
    ['asks', 'before the first server', { signedInTo: null, servers: been() }],
    [
      'asks',
      'before a server the phone has never been to',
      { signedInTo: OTHER, servers: been(OTHER) },
    ],
    [
      'asks',
      'before the phone leaves the server it is on',
      { signedInTo: OTHER, servers: been(OTHER, HOME) },
    ],
    [
      'waits',
      'for a sign-in on a phone that knows the server',
      { signedInTo: null, servers: been(OTHER, HOME) },
    ],
  ])('%s %s', (verb, _, phone) => {
    const way = wayTo({ page: FILM, approved: false }, phone);

    expect(way.kind).toBe(verb === 'asks' ? 'ask' : 'wait');
  });

  it.each([null, OTHER])('waits for the server the person agreed to, from %s', (signedInTo) => {
    const way = wayTo({ page: FILM, approved: true }, { signedInTo, servers: [] });

    expect(way).toEqual({ kind: 'wait' });
  });

  it('asks on the same host over another scheme', () => {
    const page = new URL('http://home.test/movies/m1');

    const way = wayTo({ page, approved: false }, { signedInTo: HOME, servers: been(HOME) });

    expect(way).toEqual({ kind: 'ask' });
  });
});

describe('the way to an invitation', () => {
  it('is the new account, on a server the phone knows', () => {
    const link = { page: INVITATION, approved: false };

    const way = wayTo(link, { signedInTo: null, servers: been(HOME) });

    expect(way).toEqual({ kind: 'join', invitation: { serverUrl: HOME, token: 'i1' } });
  });

  it.each([null, OTHER])('asks first on any other, from %s', (signedInTo) => {
    const link = { page: INVITATION, approved: false };

    const way = wayTo(link, { signedInTo, servers: been(OTHER) });

    expect(way).toEqual({ kind: 'ask' });
  });
});
