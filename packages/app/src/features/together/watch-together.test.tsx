// @vitest-environment jsdom

import type { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  onTitlePage,
  PEOPLE,
  press,
  stubServer,
  togetherListed,
} from '#app/features/together/start-flow.fixture';
import { WatchTogether } from '#app/features/together/watch-together.component';
import { film } from '#app/shared/catalog/film.fixture';

const open = () => onTitlePage(<WatchTogether item={film('m1', 'Dune')} title="Dune" />);

const listRead = (cache: QueryClient) =>
  waitFor(() => expect(cache.getQueryState(['modules'])?.status).toBe('success'));

describe('the Watch together button', () => {
  it('shows when a module answers together', async () => {
    stubServer({ 'GET /modules': togetherListed({ enabled: true }) });

    open();

    expect(await screen.findByRole('button', { name: 'Watch together' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is absent from a title with nothing to play', async () => {
    stubServer({ 'GET /modules': togetherListed({ enabled: true }) });

    const { cache } = onTitlePage(<WatchTogether item={null} title="Dune" />);
    await listRead(cache);

    expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull();
  });

  it('is absent while the module list loads', async () => {
    stubServer({ 'GET /modules': () => new Promise<Response>(() => {}) });

    const { cache } = open();
    await waitFor(() => expect(cache.isFetching()).toBe(1));

    expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull();
  });

  it('is absent when the module that answers together is disabled', async () => {
    stubServer({ 'GET /modules': togetherListed({ enabled: false }) });

    const { cache } = open();
    await listRead(cache);

    expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull();
  });

  it('is absent when no module answers together', async () => {
    stubServer({ 'GET /modules': () => Response.json([{ id: 'tv.kroma.trailers', name: 'T' }]) });

    const { cache } = open();
    await listRead(cache);

    expect(screen.queryByRole('button', { name: 'Watch together' })).toBeNull();
  });

  it('opens the sheet of people for the title', async () => {
    stubServer({
      'GET /modules': togetherListed({ enabled: true }),
      'GET /together/people': () => Response.json(PEOPLE),
    });
    open();

    press(await screen.findByRole('button', { name: 'Watch together' }));

    expect(await screen.findByRole('checkbox', { name: 'Ana' })).toBeTruthy();
  });

  it('puts the sheet away when it is dismissed', async () => {
    stubServer({
      'GET /modules': togetherListed({ enabled: true }),
      'GET /together/people': () => Response.json(PEOPLE),
    });
    open();
    press(await screen.findByRole('button', { name: 'Watch together' }));

    press(await screen.findByLabelText('Close'));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
