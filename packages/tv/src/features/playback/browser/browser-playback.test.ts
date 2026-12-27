// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { createElement, Suspense } from 'react';
import { expect, it, vi } from 'vitest';

vi.mock('#tv/features/playback/browser/browser-player.component', () => ({
  BrowserPlayer: () => createElement('div', null, 'the player'),
}));
vi.mock('#tv/features/playback/browser/browser-trailer.component', () => ({
  BrowserTrailer: () => createElement('div', null, 'the trailer'),
}));

const { BROWSER_PLAYBACK } = await import('#tv/features/playback/browser/browser-playback');

it.each([
  ['the player', createElement(BROWSER_PLAYBACK.Player)],
  ['the trailer', createElement(BROWSER_PLAYBACK.Trailer)],
])('waits for the chunk of %s, then draws it', async (part, element) => {
  const view = render(createElement(Suspense, { fallback: 'loading' }, element));
  expect(view.container.textContent).toBe('loading');

  await vi.waitFor(() => expect(view.container.textContent).toBe(part));
});
