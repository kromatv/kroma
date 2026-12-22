// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { REQUESTED } from './request.fixture';
import { ledgerSeason, requestLedger } from './request-ledger.fixture';
import { type Opening, openShow, routesOf, seasonChip } from './request-search-panel.fixture';
import { isHeld, press, pressButton } from './stage.fixture';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));

async function editShow(opening: Opening = {}) {
  const stage = await openShow(opening);
  pressButton('requests.editCoverage');
  return stage;
}

describe('editing what a request covers', () => {
  it('starts from what the request asks for', async () => {
    await editShow({
      ledger: requestLedger({ coverage: { seasons: null, episodes: [{ season: 1, episode: 2 }] } }),
    });

    expect(screen.getByRole('checkbox', { name: 'E01 Part 1', checked: false })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'E02 Part 2', checked: true })).toBeTruthy();
    expect(screen.getByText('requests.coverageCount {"count":1}')).toBeTruthy();
  });

  it('hides its own button and every search while a pick is in progress', async () => {
    await editShow();

    expect(screen.queryByRole('button', { name: 'requests.editCoverage' })).toBeNull();
    expect(screen.queryByRole('button', { name: /requests\.searchThis/ })).toBeNull();
  });

  it('saves the whole show less the episode dropped from it', async () => {
    const stage = await editShow({ answers: { 'PUT /requests/r1/coverage': REQUESTED } });
    press(screen.getByRole('checkbox', { name: 'E01 Part 1' }));

    pressButton('requests.coverageSave');

    await screen.findByRole('button', { name: 'requests.editCoverage' });
    expect(stage.requests).toContainEqual({
      route: 'PUT /requests/r1/coverage',
      body: { seasons: null, episodes: [{ season: 1, episode: 2 }] },
    });
  });

  it('reads the ledger again once the coverage is saved', async () => {
    const stage = await editShow({ answers: { 'PUT /requests/r1/coverage': REQUESTED } });

    pressButton('requests.coverageSave');

    await waitFor(() =>
      expect(routesOf(stage).filter((route) => route === 'GET /requests/r1/ledger')).toHaveLength(
        2,
      ),
    );
  });

  it('takes or drops a whole season through its chip', async () => {
    await editShow({
      ledger: requestLedger({
        seasons: [ledgerSeason(1), ledgerSeason(2)],
        coverage: { seasons: [1], episodes: null },
      }),
    });

    press(seasonChip(2));
    press(seasonChip(1));

    expect(seasonChip(2).getAttribute('aria-pressed')).toBe('true');
    expect(seasonChip(1).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('requests.coverageCount {"count":10}')).toBeTruthy();
  });

  it('refuses to save a request that covers nothing', async () => {
    await editShow();

    press(seasonChip(1));

    expect(isHeld('requests.coverageSave')).toBe(true);
  });

  it('forgets the pick on cancel', async () => {
    const stage = await editShow();
    press(seasonChip(1));

    pressButton('common.cancel');

    expect(screen.queryByText(/requests\.coverageCount/)).toBeNull();
    expect(routesOf(stage)).not.toContain('PUT /requests/r1/coverage');
  });

  it('keeps the pick and says so when the save fails', async () => {
    await editShow({ answers: { 'PUT /requests/r1/coverage': new Error('locked') } });

    pressButton('requests.coverageSave');

    expect(await screen.findByText('requests.actionFailed')).toBeTruthy();
    expect(screen.getByText('requests.coverageCount {"count":10}')).toBeTruthy();
    expect(isHeld('requests.coverageSave')).toBe(false);
  });

  it('opens the next pick with no word of the save that failed before it', async () => {
    await editShow({ answers: { 'PUT /requests/r1/coverage': new Error('locked') } });
    pressButton('requests.coverageSave');
    await screen.findByText('requests.actionFailed');
    pressButton('common.cancel');

    pressButton('requests.editCoverage');

    expect(screen.getByText('requests.coverageCount {"count":10}')).toBeTruthy();
    expect(screen.queryByText('requests.actionFailed')).toBeNull();
  });
});
