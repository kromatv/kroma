// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { createElement, Suspense } from 'react';
import { expect, it, vi } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';

const FILM = movie('film');

vi.mock('#tv/features/playback/browser/browser-player.component', () => ({
  BrowserPlayer: () => createElement('div', null, 'the player'),
}));
vi.mock('#tv/features/playback/browser/browser-trailer.component', () => ({
  BrowserTrailer: () => createElement('div', null, 'the trailer'),
}));
vi.mock('#tv/features/playback/browser/browser-ahead.component', () => ({
  BrowserAhead: () => createElement('div', null, 'got ready'),
}));

const { BROWSER_PLAYBACK } = await import('#tv/features/playback/browser/browser-playback');

it.each([
  ['the player', createElement(BROWSER_PLAYBACK.Player)],
  ['the trailer', createElement(BROWSER_PLAYBACK.Trailer)],
  ['got ready', createElement(BROWSER_PLAYBACK.Ahead, { item: FILM })],
])('waits for the chunk of %s, then draws it', async (part, element) => {
  const view = render(createElement(Suspense, { fallback: 'loading' }, element));
  expect(view.container.textContent).toBe('loading');

  await vi.waitFor(() => expect(view.container.textContent).toBe(part));
});

it('goes without what gets a title ready when its chunk does not load', async () => {
  vi.resetModules();
  vi.doMock('#tv/features/playback/browser/browser-ahead.component', () => {
    throw new Error('Failed to fetch dynamically imported module');
  });
  const { BROWSER_PLAYBACK: cutOff } =
    await import('#tv/features/playback/browser/browser-playback');

  const element = createElement(cutOff.Ahead, { item: FILM });
  const view = render(createElement(Suspense, { fallback: 'loading' }, element));

  await vi.waitFor(() => expect(view.container.textContent).toBe(''));
});
