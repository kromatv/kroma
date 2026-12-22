// @vitest-environment jsdom
import { type CalendarEntry, RequestId } from '@kromatv/client/requests';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MissingList } from './missing-list.component';
import { missingEntry } from '../requests.fixture';
import { pendingReply, pressWhenShown, refusal, serve, showPage } from '../requests-stage.fixture';

const MANAGER = ['library.manage', 'requests.manage'];

const STARTED = { started: true };

const requested = (over: Partial<CalendarEntry> = {}) =>
  missingEntry({ requestId: RequestId.parse('r1'), tmdbId: 7, title: 'Silo', ...over });

const missing = (entries: CalendarEntry[]) => ({ 'GET /api/requests/missing': entries });

const names = (role: string) =>
  screen.queryAllByRole(role).map((node) => node.getAttribute('aria-label') ?? node.textContent);

const checked = (name: string) =>
  screen.getByRole('checkbox', { name }).getAttribute('aria-checked');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the missing titles', () => {
  it('draw their placeholder until the server answers', async () => {
    const list = pendingReply();
    serve({ 'GET /api/requests/missing': list.promise });
    await showPage(<MissingList />);

    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();

    list.answer([]);

    expect(await screen.findByText('Nothing missing')).toBeTruthy();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
    expect(screen.getByRole('link', { name: 'Discover titles' }).getAttribute('href')).toMatch(
      /^\/search\?/,
    );
  });

  it('say nothing when the server cannot tell', async () => {
    const asked = serve({ 'GET /api/requests/missing': refusal });
    await showPage(<MissingList />);

    await waitFor(() => expect(asked).toHaveBeenCalledWith('GET /api/requests/missing', undefined));

    expect(screen.queryByText('Nothing missing')).toBeNull();
    expect(screen.queryByText('Followed')).toBeNull();
  });

  it('stand under whether the server is looking for them', async () => {
    serve(missing([requested(), missingEntry()]));
    await showPage(<MissingList />);

    const sections = await screen.findAllByRole('heading');

    expect(sections.map((node) => node.textContent)).toEqual(['Followed', 'Not followed']);
    expect(names('link')).toEqual(['Silo · 1 missing', 'Le Trône de fer · 1 missing']);
  });

  it('leave out the heading of the part that holds none', async () => {
    serve(missing([missingEntry()]));
    await showPage(<MissingList />);

    expect(await screen.findByText('Not followed')).toBeTruthy();
    expect(screen.queryByText('Followed')).toBeNull();
  });
});

describe('searching everything missing', () => {
  it('counts what the server is looking for, then says it began', async () => {
    const search = pendingReply();
    serve({
      ...missing([requested(), requested({ episode: 3 }), missingEntry()]),
      'POST /api/requests/search-missing': search.promise,
    });
    await showPage(<MissingList />, ['requests.manage']);

    await pressWhenShown('Search the 2 missing');

    expect(
      screen.getByRole('button', { name: 'Search the 2 missing' }).getAttribute('aria-busy'),
    ).toBe('true');

    search.answer({ runId: 'run1' });

    const started = await screen.findByRole('button', { name: 'Search started' });
    expect(started.getAttribute('aria-disabled')).toBe('true');
  });

  it('can be tried again after a refusal', async () => {
    serve({ ...missing([requested()]), 'POST /api/requests/search-missing': refusal });
    await showPage(<MissingList />, ['requests.manage']);

    await pressWhenShown('Search the missing one');

    const again = await screen.findByRole('button', { name: 'Search the missing one' });
    expect(again.getAttribute('aria-busy')).not.toBe('true');
    expect(again.getAttribute('aria-disabled')).not.toBe('true');
  });

  it('is not offered to a member who may not manage requests', async () => {
    serve(missing([requested()]));
    await showPage(<MissingList />, ['library.manage']);

    expect(await screen.findByText('Followed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Search the missing one' })).toBeNull();
  });
});

describe('picking missing titles', () => {
  it('picks the title with its last episode, and says some until then', async () => {
    serve(missing([missingEntry({ episode: 1 }), missingEntry({ episode: 2 })]));
    await showPage(<MissingList />);

    await pressWhenShown('Select Le Trône de fer · S01E01', 'checkbox');

    expect(checked('Select Le Trône de fer · S01E01')).toBe('true');
    expect(checked('Select Le Trône de fer')).toBe('mixed');

    await pressWhenShown('Select Le Trône de fer · S01E02', 'checkbox');

    expect(checked('Select Le Trône de fer')).toBe('true');
    expect(screen.getByRole('button', { name: 'Request the selection, 2 picked' })).toBeTruthy();
  });

  it('picks and drops every episode with the title', async () => {
    serve(missing([missingEntry({ episode: 1 }), missingEntry({ episode: 2 })]));
    await showPage(<MissingList />);

    await pressWhenShown('Select Le Trône de fer', 'checkbox');

    expect(checked('Select Le Trône de fer · S01E02')).toBe('true');

    await pressWhenShown('Select Le Trône de fer', 'checkbox');

    expect(checked('Select Le Trône de fer · S01E02')).toBe('false');
    expect(screen.queryByRole('button', { name: /picked/ })).toBeNull();
  });

  it('forgets the selection when cleared', async () => {
    serve(missing([missingEntry()]));
    await showPage(<MissingList />);
    await pressWhenShown('Select Le Trône de fer', 'checkbox');

    await pressWhenShown('Clear');

    expect(checked('Select Le Trône de fer')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  it('names what the selection would do, or none when its titles differ', async () => {
    serve(missing([requested(), missingEntry()]));
    await showPage(<MissingList />, MANAGER);

    await pressWhenShown('Select Silo', 'checkbox');
    expect(screen.getByRole('button', { name: 'Search the selection, 1 picked' })).toBeTruthy();

    await pressWhenShown('Select Le Trône de fer', 'checkbox');
    expect(screen.getByRole('button', { name: 'Apply to the selection, 2 picked' })).toBeTruthy();

    await pressWhenShown('Select Silo', 'checkbox');
    expect(screen.getByRole('button', { name: 'Follow the selection, 1 picked' })).toBeTruthy();
  });

  it('runs the selection', async () => {
    const asked = serve({
      ...missing([requested(), missingEntry()]),
      'POST /api/monitoring/show/7/search': STARTED,
    });
    await showPage(<MissingList />, MANAGER);
    await pressWhenShown('Select Silo', 'checkbox');

    await pressWhenShown('Search the selection, 1 picked');

    expect(asked).toHaveBeenCalledWith('POST /api/monitoring/show/7/search', {
      units: [{ season: 1, episode: 2 }],
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: /picked/ })).toBeNull());
  });
});
