import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { episode, film, GB, proposed, removed } from './cleanup.fixture';
import {
  chooseIn,
  dialog,
  gigabytes,
  openPage,
  press,
  pressButton,
  sentTo,
  serverWith,
} from './stage.fixture';

const HEAT = proposed(film('Heat'));
const DARK = [1, 2].map((number) => proposed(episode('Dark', number), { frees: GB }));
const RULE = { id: 'films', name: 'Films', days: 30, paused: false };
const LISTED = { 'GET /proposals': [HEAT, ...DARK], 'GET /rules': [RULE] };
const REMOVE = 'cleanup.remove';

const row = (name: string) => screen.getByRole('checkbox', { name });
const checked = (name: string) => row(name).getAttribute('aria-checked');

describe('the list of what could go', () => {
  it('asks for a rule first, and leads to where one is written', async () => {
    await openPage(serverWith({ 'GET /rules': [{ ...RULE, days: null }] }));

    await pressButton('cleanup.writeRule');

    expect(await screen.findByText('cleanup.rulesNote')).toBeTruthy();
  });

  it('says there is nothing to remove once a rule is at work', async () => {
    await openPage(serverWith({ 'GET /rules': [RULE] }));

    expect(screen.getByText('cleanup.nothing')).toBeTruthy();
  });

  it('says the bin just chosen is being opened, until the server has opened it', async () => {
    const folder = '/media/.bin';
    const server = serverWith({ 'GET /bin': { folder, days: 30, problem: 'opening' } });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await openPage(server);
    const notice = /cleanup.bin.opening {"folder":"\/media\/.bin"/;
    const before = screen.queryByText(notice);

    server['GET /bin'] = { folder, days: 30 };
    await vi.advanceTimersByTimeAsync(2000);

    expect(before).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(notice)).toBeNull());
  });

  it('shows a show as one row, with the rule and the space of each title', async () => {
    await openPage(serverWith(LISTED));

    expect(row('Heat').textContent).toContain(`${gigabytes(4)} · 2010 · cleanup.lastPlayed`);
    expect(within(row('Heat')).queryByText(/cleanup.held/)).toBeNull();
    expect(screen.queryByText(/cleanup.partOf/)).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(row('Heat').textContent).toContain('cleanup.rule {"library":"Films","count":30}');
    expect(within(row('Dark')).getByText(gigabytes(2))).toBeTruthy();
  });

  it('says how much a download keeps on the disk', async () => {
    const held = proposed(film('Heat'), { size: 4 * GB, frees: 0 });

    await openPage(serverWith({ 'GET /proposals': [held] }));

    expect(screen.getByText(`cleanup.held ${JSON.stringify({ size: gigabytes(4) })}`)).toBeTruthy();
  });

  it('shows a long list a page at a time', async () => {
    const many = Array.from({ length: 51 }, (_, at) =>
      proposed(film(`Film ${String(at).padStart(2, '0')}`)),
    );
    await openPage(serverWith({ 'GET /proposals': many }));
    const before = screen.queryByRole('checkbox', { name: 'Film 50' });

    press(within(screen.getByRole('navigation')).getByText('2'));

    expect(before).toBeNull();
    expect(row('Film 50')).toBeTruthy();
  });

  it('keeps a film for good from its menu', async () => {
    const page = await openPage(serverWith({ ...LISTED, 'POST /keeps': null }));

    await chooseIn('Heat', 'cleanup.keepFilm');

    await waitFor(() =>
      expect(sentTo(page, 'POST /keeps')).toEqual([{ kind: 'movie', id: 'film-Heat' }]),
    );
  });

  it('says why a show could not be kept', async () => {
    const page = await openPage(
      serverWith({ ...LISTED, 'POST /keeps': new Error('No such title') }),
    );

    await chooseIn('Dark', 'cleanup.keepShow');

    expect(await screen.findByText('No such title')).toBeTruthy();
    expect(sentTo(page, 'POST /keeps')).toEqual([{ kind: 'show', id: 'show-Dark' }]);
  });
});

describe('choosing among the episodes of a show', () => {
  it('takes one episode out, and the row says how many are left', async () => {
    await openPage(serverWith(LISTED));
    press(row('Dark'));
    await chooseIn('Dark', 'cleanup.chooseEpisodes');
    const episodes = await dialog();

    press(episodes.getByRole('checkbox', { name: /S01E02/ }));
    press(episodes.getByRole('button', { name: 'common.done' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(checked('Dark')).toBe('mixed');
    expect(screen.getByText(/cleanup.partOf {"chosen":1,"count":2}/)).toBeTruthy();
    press(row('Dark'));
    expect(checked('Dark')).toBe('true');
    press(row('Dark'));
    expect(checked('Dark')).toBe('false');
  });

  it('keeps a whole season for good', async () => {
    const page = await openPage(serverWith({ ...LISTED, 'POST /keeps': null }));
    await chooseIn('Dark', 'cleanup.chooseEpisodes');
    const episodes = await dialog();

    press(episodes.getByRole('button', { name: 'cleanup.keepSeason' }));

    await waitFor(() =>
      expect(sentTo(page, 'POST /keeps')).toEqual([{ kind: 'season', id: 'show-Dark', season: 1 }]),
    );
  });
});

describe('removing', () => {
  it('sends what was chosen once it is confirmed, then follows it to the end', async () => {
    const server = serverWith({ ...LISTED, 'POST /removals': [1] });
    const page = await openPage(server);
    press(row('Heat'));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await pressButton(REMOVE);
    const question = await dialog();

    server['GET /removals'] = [removed(1, film('Heat'), { state: 'removing', leavesAt: null })];
    press(question.getByRole('button', { name: REMOVE }));

    expect(await screen.findByText('cleanup.underWay {"count":1}')).toBeTruthy();
    expect(sentTo(page, 'POST /removals')).toEqual([{ items: ['film-Heat'] }]);
    expect(checked('Heat')).toBe('false');

    server['GET /removals'] = [removed(1, film('Heat'))];
    server['GET /proposals'] = DARK;
    await vi.advanceTimersByTimeAsync(2000);

    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Heat' })).toBeNull());
    expect(screen.queryByText(/cleanup.underWay/)).toBeNull();
  });

  it('says how much goes, when, and what a download holds back', async () => {
    const held = proposed(film('Dune'), { size: 3 * GB, frees: 0 });
    await openPage(serverWith({ 'GET /proposals': [HEAT, held] }));
    await pressButton('cleanup.selectAll');

    await pressButton(REMOVE);

    const question = await dialog();
    expect(question.getByText(/cleanup.confirmTitle/)).toBeTruthy();
    const freed = `cleanup.confirmBody ${JSON.stringify({ size: gigabytes(4), count: 30 })}`;
    const kept = `cleanup.held ${JSON.stringify({ size: gigabytes(3) })}`;
    expect(question.getByText(`${freed} ${kept}`)).toBeTruthy();
  });

  it('removes nothing when the question is refused', async () => {
    const page = await openPage(serverWith(LISTED));
    press(row('Heat'));
    await pressButton(REMOVE);
    const question = await dialog();
    const body = `cleanup.confirmBody ${JSON.stringify({ size: gigabytes(4), count: 30 })}`;
    const asked = question.queryByText(body);

    press(question.getByRole('button', { name: 'common.cancel' }));

    expect(asked).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentTo(page, 'POST /removals')).toEqual([]);
    expect(checked('Heat')).toBe('true');
  });

  it('keeps the choice and says why when the server refuses', async () => {
    await openPage(serverWith({ ...LISTED, 'POST /removals': new Error('No bin') }));
    press(row('Heat'));
    await pressButton(REMOVE);
    const question = await dialog();

    press(question.getByRole('button', { name: REMOVE }));

    expect(await screen.findByText('No bin')).toBeTruthy();
    expect(checked('Heat')).toBe('true');
  });

  it('tells what stayed and what failed among those just confirmed, and where to read more', async () => {
    const server = serverWith({ ...LISTED, 'POST /removals': [1, 2] });
    await openPage(server);
    press(row('Heat'));
    await pressButton(REMOVE);
    const question = await dialog();
    server['GET /removals'] = [
      removed(1, film('Heat'), { state: 'stayed', leavesAt: null }),
      removed(2, film('Dune'), { state: 'failed', leavesAt: null, reason: 'notMoved' }),
      removed(3, film('Alien'), { state: 'failed', leavesAt: null, reason: 'notMoved' }),
    ];

    press(question.getByRole('button', { name: REMOVE }));

    expect(await screen.findByText('cleanup.stayed {"count":1}')).toBeTruthy();
    expect(screen.getByText('cleanup.failed {"count":1}')).toBeTruthy();
    press(screen.getByRole('button', { name: 'cleanup.tab.history' }));
    expect(screen.getByText('Alien')).toBeTruthy();
  });

  it('waits for a bin that can be used, and opens where one is chosen', async () => {
    const bin = { folder: null, days: 30, problem: 'notChosen' };
    await openPage(serverWith({ ...LISTED, 'GET /bin': bin }));
    press(row('Heat'));

    const held = screen.getByRole('button', { name: REMOVE }).getAttribute('aria-disabled');
    const before = screen.queryByRole('dialog');
    await pressButton('cleanup.chooseBin');
    const choice = await dialog();

    expect(before).toBeNull();
    expect(held).toBe('true');
    expect(screen.getByText(/^cleanup.bin.notChosen/)).toBeTruthy();
    expect(choice.getByLabelText('cleanup.binFolder')).toBeTruthy();
    press(choice.getByRole('button', { name: 'common.cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
