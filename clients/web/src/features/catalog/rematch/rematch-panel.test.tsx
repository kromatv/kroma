// @vitest-environment jsdom

import type { MatchCandidate, MatchCandidates } from '@kromatv/client/media';
import { act, fireEvent, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createCallable } from 'react-call';
import { describe, expect, it, vi } from 'vitest';
import { serveCatalog, showInCatalog } from '#web/features/catalog/catalog-stage.fixture';
import { RematchPanel } from '#web/features/catalog/rematch/rematch-panel.component';
import {
  pendingAnswer,
  press,
  settled,
  type as write,
} from '#web/shared/lib/providers/page-stage.fixture';

const RematchDialog = createCallable(RematchPanel);

vi.mock('#web/shared/ui/posters/tile-grid.component', () => ({
  TileGrid: ({ children }: { children: (width: number) => ReactNode }) => children(180),
}));

const CANDIDATES = 'GET /rematch/movie/m1/candidates';
const MATCH = 'POST /rematch/movie/m1';
const SEARCH_BOX = 'Search TMDB for another title';

const candidate = (tmdbId: number, over: Partial<MatchCandidate> = {}): MatchCandidate => ({
  tmdbId,
  title: `Tape ${tmdbId}`,
  score: 0.9,
  current: false,
  ...over,
});

const found = (...results: MatchCandidate[]): MatchCandidates => ({
  query: 'Tape three',
  year: null,
  pinned: false,
  results,
});

const refusal = (status: number) => new Response(null, { status });

async function open(answers: Record<string, unknown>, kind: 'movie' | 'show' = 'movie') {
  const asked = serveCatalog(answers);
  await showInCatalog(<RematchDialog />);
  let ended = Promise.resolve('');
  await act(() => {
    ended = RematchDialog.call({ kind, id: 'm1', title: 'Tape three' });
    return settled();
  });
  return { asked, ended };
}

const card = (title: string) => screen.findByRole('button', { name: title });

describe('RematchDialog', () => {
  it('opens on what TMDB finds for the title read off the file', async () => {
    const { asked } = await open({
      [CANDIDATES]: { ...found(candidate(1)), year: 1999 },
    });

    const box = await screen.findByLabelText(SEARCH_BOX);

    expect(await screen.findByText('Detected as Tape three (1999)')).toBeTruthy();
    expect(box).toHaveProperty('value', 'Tape three');
    expect(asked).toHaveBeenCalledWith(CANDIDATES, undefined);
  });

  it('says what is known of a candidate, and how sure the match is', async () => {
    await open({
      [CANDIDATES]: found(
        candidate(7, {
          year: 1999,
          originalTitle: 'La bande',
          overview: 'A tape is found.',
          posterUrl: 'http://kroma.test/7.jpg',
          score: 0.856,
          current: true,
        }),
      ),
    });

    const match = within(await card('Tape 7'));

    expect(match.getByText('1999 · La bande · TMDB #7')).toBeTruthy();
    expect(match.getByText('A tape is found.')).toBeTruthy();
    expect(match.getByText('Current')).toBeTruthy();
    expect(match.getByText('86%')).toBeTruthy();
    expect(match.getByRole('progressbar', { name: '86% confidence' })).toBeTruthy();
  });

  it('leaves out what TMDB does not know, and an original title that says the same', async () => {
    await open({ [CANDIDATES]: found(candidate(7, { originalTitle: 'Tape 7' })) });

    const match = within(await card('Tape 7'));

    expect(match.getByText('TMDB #7')).toBeTruthy();
    expect(match.queryByText('Current')).toBeNull();
  });

  it('sets the long shots apart from the likely matches', async () => {
    await open({ [CANDIDATES]: found(candidate(1), candidate(2, { score: 0.1 })) });

    await card('Tape 1');

    expect(screen.getByText('Likely matches')).toBeTruthy();
    expect(screen.getByText('Other results')).toBeTruthy();
  });

  it('names no band when every candidate is in the same one', async () => {
    await open({ [CANDIDATES]: found(candidate(1), candidate(2)) });

    await card('Tape 1');

    expect(screen.queryByText('Likely matches')).toBeNull();
  });

  it.each([
    ['the button', () => press('Search')],
    [
      'the Enter key',
      () =>
        act(() => {
          fireEvent.submit(screen.getByLabelText(SEARCH_BOX));
          return settled();
        }),
    ],
  ])('searches what was typed once it is sent with %s', async (_, send) => {
    const { asked } = await open({ [CANDIDATES]: found(candidate(1)) });
    await card('Tape 1');

    write(SEARCH_BOX, ' Heat ');
    const typing = asked.mock.calls.length;
    await send();

    expect(asked.mock.calls).toHaveLength(typing + 1);
    expect(asked).toHaveBeenLastCalledWith(`${CANDIDATES}?q=Heat`, undefined);
  });

  it('goes back to the title read off the file once the box is emptied', async () => {
    const { asked } = await open({ [CANDIDATES]: found(candidate(1)) });
    await card('Tape 1');
    write(SEARCH_BOX, 'Heat');
    await press('Search');
    await card('Tape 1');

    write(SEARCH_BOX, ' ');
    await press('Search');

    expect(asked).toHaveBeenLastCalledWith(CANDIDATES, undefined);
  });

  it('waits for TMDB before it takes a search', async () => {
    const reply = pendingAnswer<MatchCandidates>();
    await open({ [CANDIDATES]: reply.promise });

    const waiting = screen.getByRole('button', { name: 'Search' }).getAttribute('aria-disabled');
    reply.answer(found(candidate(1)));
    await card('Tape 1');

    expect(waiting).toBe('true');
    expect(screen.getByRole('button', { name: 'Search' }).getAttribute('aria-disabled')).not.toBe(
      'true',
    );
  });

  it('matches the title to the candidate picked', async () => {
    const { asked, ended } = await open({ [CANDIDATES]: found(candidate(7)), [MATCH]: {} });
    await card('Tape 7');

    await press('Tape 7');

    await expect(ended).resolves.toBe('applied');
    expect(asked).toHaveBeenCalledWith(MATCH, { tmdbId: 7 });
  });

  it('lets no other candidate be picked while one is being applied', async () => {
    const reply = pendingAnswer<object>();
    await open({ [CANDIDATES]: found(candidate(1), candidate(2)), [MATCH]: reply.promise });
    await card('Tape 1');

    await press('Tape 1');

    expect((await card('Tape 2')).getAttribute('aria-disabled')).toBe('true');
    expect((await card('Tape 1')).getAttribute('aria-busy')).toBe('true');
  });

  it('says why a match was refused, and takes another pick', async () => {
    const { asked } = await open({ [CANDIDATES]: found(candidate(7)), [MATCH]: refusal(500) });
    await card('Tape 7');

    await press('Tape 7');
    const reason = await screen.findByText('Could not update the match.');
    await press('Tape 7');

    expect(reason).toBeTruthy();
    expect(asked.mock.calls.filter(([call]) => call === MATCH)).toHaveLength(2);
  });

  it('says that TMDB could not be asked', async () => {
    await open({ [CANDIDATES]: refusal(500) });

    expect(await screen.findByText('Could not load TMDB suggestions.')).toBeTruthy();
  });

  it('hands a title matched by hand back to the automatic match', async () => {
    const { asked, ended } = await open(
      {
        'GET /rematch/show/m1/candidates': { ...found(candidate(7)), pinned: true },
        'POST /rematch/show/m1': {},
      },
      'show',
    );
    await card('Tape 7');

    await press('Restore automatic matching');

    await expect(ended).resolves.toBe('applied');
    expect(asked).toHaveBeenCalledWith('POST /rematch/show/m1', { tmdbId: null });
  });

  it('offers to write the title by hand when TMDB finds nothing', async () => {
    const { ended } = await open({ [CANDIDATES]: found() });
    await screen.findByText('You can write its name, year and summary yourself.');

    await press('Edit info');

    await expect(ended).resolves.toBe('edit');
  });

  it.each([
    ['its button', -1],
    ['a press beside it', 0],
  ])('says it was dismissed when closed by %s', async (_, at) => {
    const { ended } = await open({ [CANDIDATES]: found() });

    const close = screen.getAllByRole('button', { name: 'Close', hidden: true }).at(at);
    fireEvent.click(close ?? document.body);

    await expect(ended).resolves.toBe('dismissed');
  });
});
