import { windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { titleServer } from '#web/features/catalog/detail/title-stage.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { visit } from './-catalog-route-stage.fixture';

const session = vi.hoisted(() => ({ signedIn: true }));

vi.mock('#web/shared/lib/connection/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#web/shared/lib/connection/api')>()),
  isAuthed: () => session.signedIn,
}));

const { Route: Person } = await import('./_app.people.$person');

const SHOW = {
  id: 'sh1',
  title: 'Severance',
  year: 2022,
  library: 'lib',
  video: null,
  addedAt: '2026-01-01T00:00:00Z',
  seasonCount: 2,
  episodeCount: 2,
};

const HELD = {
  name: 'Amy Adams',
  results: [
    { type: 'movie', item: mediaItem({ id: 'it1', title: 'Arrival' }) },
    { type: 'show', show: SHOW },
  ],
};

const profileOf = (over: object = {}) => ({
  tmdbId: 9273,
  name: 'Amy Lou Adams',
  tmdbUrl: 'https://www.themoviedb.org/person/9273',
  ...over,
});

const ELSEWHERE = { tmdbId: 1, title: 'Junebug', mediaType: 'movie', year: 2005 };

function open(answers: Record<string, unknown>, address = 'amy-adams') {
  titleServer(answers);
  return visit(Person, '/people/$person', `/people/${address}`);
}

class QuietResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

const heading = (name: string) => screen.findByRole('heading', { name });

beforeEach(() => {
  windowWidth(1280);
  session.signedIn = true;
  vi.stubGlobal('ResizeObserver', QuietResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1046);
});

describe('the page of a person', () => {
  it('is headed by the name the provider gives them', async () => {
    await open({ 'GET /people': HELD, 'GET /people/details': { name: '', person: profileOf() } });

    expect(await heading('Amy Lou Adams')).toBeTruthy();
  });

  it('leads back out of it, home when it was opened directly', async () => {
    await open({ 'GET /people': HELD, 'GET /people/details': { name: '', person: profileOf() } });
    await heading('Amy Lou Adams');

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    await waitFor(() => expect(screen.queryByText('Amy Lou Adams')).toBeNull());
  });

  it('falls back on the name the catalogue credits', async () => {
    await open({ 'GET /people': HELD, 'GET /people/details': { name: '', person: null } });

    expect(await heading('Amy Adams')).toBeTruthy();
  });

  it('never shows a provider id for a name', async () => {
    await open({ 'GET /people': { name: '9273', results: [] } }, '9273');

    expect(await heading('Unnamed person')).toBeTruthy();
    expect(screen.queryByText('9273')).toBeNull();
  });

  it('shows the films and the shows held alone until the provider answers', async () => {
    await open({ 'GET /people': HELD, 'GET /people/details': new Promise(() => undefined) });

    expect((await screen.findByRole('link', { name: /Arrival/ })).getAttribute('href')).toBe(
      '/movies/it1',
    );
    expect(screen.getByRole('link', { name: /Severance/ }).getAttribute('href')).toBe('/shows/sh1');
    expect(screen.queryByText('In your library')).toBeNull();
    expect(screen.queryByText('Filmography')).toBeNull();
  });

  it('lists what they did elsewhere under what is held', async () => {
    const details = { name: '', person: profileOf(), credits: [ELSEWHERE] };

    await open({ 'GET /people': HELD, 'GET /people/details': details });

    expect(await screen.findByText('In your library')).toBeTruthy();
    expect(screen.getByText('Filmography')).toBeTruthy();
  });

  it('lists the filmography alone when nothing is held', async () => {
    const details = { name: '', person: profileOf(), credits: [ELSEWHERE] };

    await open({
      'GET /people': { name: 'Amy Adams', results: [] },
      'GET /people/details': details,
    });

    expect(await screen.findByText('Filmography')).toBeTruthy();
    expect(screen.queryByText('In your library')).toBeNull();
  });

  it('says there is nothing when no title credits them', async () => {
    await open({ 'GET /people': { name: 'Nobody', results: [] } });

    expect(await screen.findByText('No titles found for this person.')).toBeTruthy();
  });
});

it('sends a signed-out visitor home before asking who the person is', async () => {
  session.signedIn = false;

  expect(await open({ 'GET /people': HELD })).toBe('/');
});
