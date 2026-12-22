// @vitest-environment jsdom
import type { DiscoverEntry } from '@kromatv/client/discovery';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DiscoverCard } from './discover-card.component';
import { discoverFilm, filmRequest } from './requests.fixture';
import { pendingReply, pressWhenShown, refusal, serve, showPage } from './requests-stage.fixture';

const OWNED = { inLibrary: true, localId: 'm1' };

const lists = (over: { list?: string[]; watched?: string[] } = {}) => ({
  'GET /api/my-list': over.list ?? [],
  'GET /api/watched': over.watched ?? [],
});

function ReadAgain({ entry }: Readonly<{ entry: DiscoverEntry }>) {
  const [shown, setShown] = useState(discoverFilm());
  return (
    <>
      <button type="button" onClick={() => setShown(entry)}>
        Read again
      </button>
      <DiscoverCard entry={shown} />
    </>
  );
}

const actions = () =>
  screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the card of a title to discover', () => {
  it('opens the page that describes a title the library does not hold', async () => {
    serve(lists());

    await showPage(
      <>
        <DiscoverCard entry={discoverFilm()} />
        <DiscoverCard entry={discoverFilm({ kind: 'show', tmdbId: 7, title: 'Silo' })} />
      </>,
    );

    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/discover/movie/841',
      '/discover/tv/7',
    ]);
  });

  it('opens the title itself once the library holds it', async () => {
    serve(lists());

    await showPage(
      <>
        <DiscoverCard entry={discoverFilm(OWNED)} />
        <DiscoverCard entry={discoverFilm({ ...OWNED, kind: 'show', localId: 's1' })} />
      </>,
    );

    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/movies/m1',
      '/shows/s1',
    ]);
    expect(screen.getAllByText('Available')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Request' })).toBeNull();
  });

  it('writes its title where the poster is missing or cannot be read', async () => {
    serve(lists());
    const poster = '/api/images/dune.jpg';
    await showPage(<DiscoverCard entry={discoverFilm({ posterUrl: poster })} width={160} />);
    const titles = screen.getAllByText('Dune (1984)').length;
    const picture = document.querySelector('img');
    expect(picture?.getAttribute('src')).toContain('/api/images/dune.jpg');

    fireEvent.error(picture ?? document.body);

    expect(screen.getAllByText('Dune (1984)')).toHaveLength(titles + 1);
    expect(document.querySelector('img')).toBeNull();
  });

  it('says where a request for it stands instead of offering one', async () => {
    serve(lists());

    await showPage(
      <DiscoverCard
        entry={discoverFilm({ requestStatus: 'downloading', requestProgress: 0.42 })}
      />,
    );

    expect(screen.getByText('42%')).toBeTruthy();
    expect(actions()).toEqual(['Add to my list', 'Mark as watched']);
  });
});

describe('requesting a title from its card', () => {
  it('asks for the whole title, then shows where the request stands', async () => {
    const answer = pendingReply();
    const asked = serve({ ...lists(), 'POST /api/requests': answer.promise });
    await showPage(<DiscoverCard entry={discoverFilm()} />);

    await pressWhenShown('Request');

    expect(asked).toHaveBeenCalledWith('POST /api/requests', {
      kind: 'movie',
      tmdbId: 841,
      seasons: null,
    });
    expect(screen.getByRole('button', { name: 'Request' }).getAttribute('aria-disabled')).toBe(
      'true',
    );

    answer.answer(filmRequest({ tmdbId: 841, status: 'approved' }));

    expect(await screen.findByText('Approved')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Request' })).toBeNull();
  });

  it('follows the title when the list is read again', async () => {
    serve({ ...lists(), 'POST /api/requests': filmRequest({ tmdbId: 841 }) });
    await showPage(<ReadAgain entry={discoverFilm({ requestStatus: 'approved' })} />);
    await pressWhenShown('Request');
    expect(await screen.findByText('Pending')).toBeTruthy();

    await pressWhenShown('Read again');

    expect(screen.getByText('Approved')).toBeTruthy();
    expect(screen.queryByText('Pending')).toBeNull();
  });

  it('can be tried again after a refusal, which it says', async () => {
    serve({ ...lists(), 'POST /api/requests': refusal });
    await showPage(<DiscoverCard entry={discoverFilm()} />);

    await pressWhenShown('Request');

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Request' }).getAttribute('aria-disabled'),
      ).not.toBe('true'),
    );
    expect(screen.getByText('Request failed')).toBeTruthy();
  });
});

describe('the marks a card carries', () => {
  it('adds the title to the list and marks it watched under the id it has', async () => {
    const asked = serve({
      ...lists(),
      'PUT /api/my-list/tmdb%3A841': {},
      'PUT /api/watched/tmdb%3A841': {},
    });
    await showPage(<DiscoverCard entry={discoverFilm()} />);

    await pressWhenShown('Add to my list');
    await pressWhenShown('Mark as watched');

    expect(screen.getByRole('button', { name: 'Remove from my list' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mark as unwatched' })).toBeTruthy();
    expect(asked).toHaveBeenCalledWith('PUT /api/my-list/tmdb%3A841', undefined);
    expect(asked).toHaveBeenCalledWith('PUT /api/watched/tmdb%3A841', undefined);
  });

  it('shows what is already on the list and watched', async () => {
    serve(lists({ list: ['m1'], watched: ['m1'] }));

    await showPage(<DiscoverCard entry={discoverFilm(OWNED)} />);

    expect(await screen.findByRole('button', { name: 'Remove from my list' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Mark as unwatched' })).toBeTruthy();
  });
});
