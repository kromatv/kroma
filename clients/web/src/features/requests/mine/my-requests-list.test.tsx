// @vitest-environment jsdom
import { type MediaRequest, RequestId } from '@kromatv/client/requests';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  announce,
  type EventSocket,
  openedSockets,
} from '#web/shared/lib/events/event-socket.fixture';
import { MyRequestsList } from './my-requests-list.component';
import { filmRequest } from '../requests.fixture';
import { pendingReply, pressWhenShown, refusal, serve, showPage } from '../requests-stage.fixture';

const COUNTS = { total: 0, pending: 0, active: 0, available: 0, denied: 0, failed: 0 };

const mine = (...requests: MediaRequest[]) => ({
  'GET /api/requests': { requests, counts: COUNTS },
});

let sockets: EventSocket[] = [];

const hear = (frame: object) => act(() => announce(sockets.at(-1), frame));

const downloading = (requestId: string | null, progress: number) => ({
  type: 'download.progress',
  id: 'd1',
  requestId,
  progress,
});

const isHeld = () =>
  screen.getByRole('button', { name: 'Cancel request' }).getAttribute('aria-disabled') === 'true';

beforeEach(() => {
  sockets = openedSockets();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the requests of the reader', () => {
  it('send someone who asked for nothing to find a title', async () => {
    const list = pendingReply();
    serve({ 'GET /api/requests': list.promise });
    await showPage(<MyRequestsList />);

    expect(screen.queryByText('You have no requests.')).toBeNull();

    list.answer({ requests: [], counts: COUNTS });

    expect(await screen.findByText('You have no requests.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Discover titles' }).getAttribute('href')).toMatch(
      /^\/search\?/,
    );
  });

  it('say what each one asks for and where it stands', async () => {
    serve(
      mine(
        filmRequest(),
        filmRequest({ id: RequestId.parse('r2'), kind: 'show', title: 'Silo', tmdbId: 7 }),
        filmRequest({
          id: RequestId.parse('r3'),
          kind: 'show',
          title: 'Severance',
          year: null,
          seasons: [1, 3],
          status: 'denied',
          note: 'No room left',
        }),
      ),
    );
    await showPage(<MyRequestsList />);

    expect(await screen.findByText('2024')).toBeTruthy();
    expect(screen.getByText('2024 · All seasons')).toBeTruthy();
    expect(screen.getByText('S1, S3')).toBeTruthy();
    expect(screen.getByText('No room left')).toBeTruthy();
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual([
      'Dune · Pending',
      'Silo · Pending',
      'Severance · Denied',
    ]);
  });

  it('open on the page of the title, and on the search once the library has it', async () => {
    serve(
      mine(
        filmRequest(),
        filmRequest({ id: RequestId.parse('r2'), kind: 'show', title: 'Silo', tmdbId: 7 }),
        filmRequest({ id: RequestId.parse('r3'), title: 'Tenet', status: 'available' }),
      ),
    );
    await showPage(<MyRequestsList />);

    const [film, show, held] = await screen.findAllByRole('link');

    expect(film?.getAttribute('href')).toBe('/discover/movie/693134');
    expect(show?.getAttribute('href')).toBe('/discover/tv/7');
    expect(held?.getAttribute('href')).toMatch(/^\/search\?/);
  });

  it('say when a title is due, and nothing of a date gone by', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-14T12:00:00Z') });
    serve(
      mine(
        filmRequest({ nextAirDate: '2027-01-14' }),
        filmRequest({ id: RequestId.parse('r2'), kind: 'show', nextAirDate: '2027-02-03' }),
        filmRequest({ id: RequestId.parse('r3'), nextAirDate: '2027-01-13' }),
      ),
    );
    await showPage(<MyRequestsList />);

    expect(await screen.findByText('Available 1/14/2027')).toBeTruthy();
    expect(screen.getByText('Next episode 2/3/2027')).toBeTruthy();
    expect(screen.queryByText(/1\/13\/2027/)).toBeNull();
  });
});

describe('the progress of a request', () => {
  it('follows the download that carries it, and no other', async () => {
    serve(mine(filmRequest({ status: 'downloading', progress: 0.1 })));
    await showPage(<MyRequestsList />);
    expect(await screen.findByText('10%')).toBeTruthy();

    hear(downloading('r2', 0.9));
    hear(downloading(null, 0.8));
    hear({ type: 'library.updated' });

    expect(screen.getByText('10%')).toBeTruthy();

    hear(downloading('r1', 0.42));

    expect(screen.getByText('42%')).toBeTruthy();
  });
});

describe('a request the server changed', () => {
  it('is read again, once for the updates that come together', async () => {
    const asked = serve(mine(filmRequest()));
    await showPage(<MyRequestsList />);
    await screen.findByText('Dune');
    const reads = asked.mock.calls.length;

    hear({ type: 'request.updated' });
    hear({ type: 'request.updated' });

    await waitFor(() => expect(asked).toHaveBeenCalledTimes(reads + 1));
  });

  it('is read again when it changes later', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1_800_000_000_000 });
    const asked = serve(mine(filmRequest()));
    await showPage(<MyRequestsList />);
    await screen.findByText('Dune');
    hear({ type: 'request.updated' });
    await waitFor(() => expect(asked.mock.calls.length).toBeGreaterThan(1));
    const reads = asked.mock.calls.length;

    vi.setSystemTime(1_800_000_001_201);
    hear({ type: 'request.updated' });

    await waitFor(() => expect(asked).toHaveBeenCalledTimes(reads + 1));
  });

  it('is still heard after the server turned the session away', async () => {
    serve(mine(filmRequest()));
    const { client } = await showPage(<MyRequestsList />);
    const refreshed = vi.spyOn(client, 'refreshSession').mockResolvedValue('fresh-access');
    const opened = sockets.length;

    await act(async () => {
      Reflect.get(sockets.at(-1) ?? {}, 'onclose')();
    });

    expect(refreshed).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(opened + 1);
  });

  it('is listened for no more once the page is left', async () => {
    const closed = vi.fn();
    serve(mine(filmRequest()));
    await showPage(<MyRequestsList />);
    await screen.findByText('Dune');
    Reflect.set(sockets.at(-1) ?? {}, 'close', closed);

    cleanup();

    expect(closed).toHaveBeenCalled();
  });
});

describe('cancelling a request', () => {
  it('is offered while nobody has reviewed it', async () => {
    serve(mine(filmRequest({ status: 'approved' })));
    await showPage(<MyRequestsList />);

    expect(await screen.findByText('Dune')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
  });

  it('holds its button until the server has done it, then reads the list again', async () => {
    const gone = pendingReply();
    const asked = serve({ ...mine(filmRequest()), 'DELETE /api/requests/r1': gone.promise });
    await showPage(<MyRequestsList />);

    await pressWhenShown('Cancel request');

    expect(isHeld()).toBe(true);
    expect(asked).toHaveBeenCalledWith('DELETE /api/requests/r1', undefined);
    const reads = asked.mock.calls.length;

    gone.answer({});

    await waitFor(() => expect(asked).toHaveBeenCalledTimes(reads + 1));
    await waitFor(() => expect(isHeld()).toBe(false));
  });

  it('can be tried again after a refusal', async () => {
    serve({ ...mine(filmRequest()), 'DELETE /api/requests/r1': refusal });
    await showPage(<MyRequestsList />);

    await pressWhenShown('Cancel request');

    await waitFor(() => expect(isHeld()).toBe(false));
    expect(screen.getByText('Dune')).toBeTruthy();
  });
});
