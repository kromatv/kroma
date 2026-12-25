// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { usePlayerAhead } from '#web/features/playback/ahead/use-player-ahead.hook';
import { memoryRouter } from '#web/shared/lib/navigation/memory-router.fixture';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';

vi.mock('#web/features/playback/engine/shaka-engine', () => ({ prepareShaka: vi.fn() }));

const FILM = ItemId.parse('it1');

function Page() {
  return <p>{usePlayerAhead(FILM) ? 'ready' : 'on its way'}</p>;
}

afterEach(cleanup);

it('tells when the player and its page are in', async () => {
  const router = await memoryRouter({ '/start': Page }, { at: '/start' });
  const { promise, answer } = pendingAnswer<undefined>();
  vi.spyOn(router, 'preloadRoute').mockReturnValue(promise);
  render(<RouterProvider router={router} />);
  await screen.findByText('on its way');

  answer(undefined);

  expect(await screen.findByText('ready')).toBeTruthy();
});
