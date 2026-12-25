// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { episode, film, removed } from './cleanup.fixture';
import {
  gigabytes,
  openPage,
  openTab,
  pressButton,
  type Server,
  sentTo,
  serverWith,
} from './stage.fixture';

async function openHistory(answers: Server) {
  const page = await openPage(serverWith(answers));
  openTab('history');
  return page;
}

afterEach(cleanup);

describe('the page', () => {
  it('stays closed to an account that does not manage the server', async () => {
    const page = await openPage(serverWith(), null);

    expect(screen.queryByText('cleanup.title')).toBeNull();
    expect(page.requests).toEqual([]);
  });
});

describe('the history', () => {
  it('says nothing was removed yet', async () => {
    await openHistory({});

    expect(screen.getByText('cleanup.historyNone')).toBeTruthy();
  });

  it('names the rule, who confirmed and how long a title can still come back', async () => {
    await openHistory({
      'GET /rules': [{ id: 'films', name: 'Films', days: 30, paused: false }],
      'GET /removals': [removed(1, film('Heat'))],
    });

    expect(screen.getByText(`2010 · ${gigabytes(4)}`)).toBeTruthy();
    expect(
      screen.getByText(/cleanup.rule {"library":"Films","count":30} · cleanup.confirmedBy/),
    ).toBeTruthy();
    expect(screen.getByText('cleanup.daysLeft {"count":10}')).toBeTruthy();
  });

  it('puts back every episode removed together', async () => {
    const page = await openHistory({
      'GET /removals': [removed(1, episode('Dark', 1)), removed(2, episode('Dark', 2))],
      'POST /removals/1/back': null,
      'POST /removals/2/back': null,
    });

    await pressButton('cleanup.putBack');

    await waitFor(() => {
      expect(sentTo(page, 'POST /removals/1/back')).toHaveLength(1);
      expect(sentTo(page, 'POST /removals/2/back')).toHaveLength(1);
    });
  });

  it('offers nothing to put back once a title has left the bin, or never went', async () => {
    await openHistory({
      'GET /removals': [
        removed(1, film('Heat', { library: 'gone' }), { leavesAt: null, size: 0 }),
        removed(2, film('Dune'), { state: 'failed', leavesAt: null, reason: 'notMoved' }),
      ],
    });

    expect(screen.getByText('2010')).toBeTruthy();

    expect(screen.queryByRole('button', { name: 'cleanup.putBack' })).toBeNull();
    expect(screen.getByText('cleanup.stage.deleted')).toBeTruthy();
    expect(screen.getByText('cleanup.reason.notMoved')).toBeTruthy();
    expect(screen.getByText(/"library":"gone"/)).toBeTruthy();
  });
});
