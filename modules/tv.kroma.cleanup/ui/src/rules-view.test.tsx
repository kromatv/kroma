// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  dialog,
  openPage,
  openTab,
  pick,
  press,
  pressButton,
  type Server,
  sentTo,
  serverWith,
} from './stage.fixture';

const FILMS = { id: 'films', name: 'Films', days: 45, paused: false };
const SHOWS = { id: 'shows', name: 'Shows', days: null, paused: false };
const SETTINGS = 'PUT /admin/settings';

const ruleOf = (library: string) => `cleanup.ruleOf {"library":"${library}"}`;
const after = (count: number) => `cleanup.afterDays {"count":${count}}`;

async function openRules(answers: Server = {}) {
  const page = await openPage(serverWith({ 'GET /rules': [FILMS, SHOWS], ...answers }));
  openTab('rules');
  await screen.findByText('cleanup.rulesNote');
  return page;
}

afterEach(cleanup);

describe('the rule of a library', () => {
  it('is written by choosing after how many days', async () => {
    const page = await openRules({ 'PUT /rules/shows': null });

    await pick(ruleOf('Shows'), after(90));

    await waitFor(() =>
      expect(sentTo(page, 'PUT /rules/shows')).toEqual([{ days: 90, paused: false }]),
    );
  });

  it('is taken off by choosing none', async () => {
    const page = await openRules({ 'DELETE /rules/films': null });

    await pick(ruleOf('Films'), 'cleanup.noRule');

    await waitFor(() => expect(sentTo(page, 'DELETE /rules/films')).toHaveLength(1));
  });

  it('offers a number of days the list has not, when that is the rule', async () => {
    await openRules();

    press(screen.getByRole('combobox', { name: (name) => name.startsWith(ruleOf('Films')) }));

    expect(screen.getByRole('option', { name: after(45) })).toBeTruthy();
  });

  it('pauses without losing its days, and only where there is one', async () => {
    const page = await openRules({ 'PUT /rules/films': null });

    press(screen.getByRole('switch', { name: 'cleanup.ruleOn {"library":"Films"}' }));

    await waitFor(() =>
      expect(sentTo(page, 'PUT /rules/films')).toEqual([{ days: 45, paused: true }]),
    );
    expect(screen.getAllByRole('switch')).toHaveLength(1);
  });

  it('says so while it is paused, and why a change was refused', async () => {
    await openRules({
      'GET /rules': [{ ...FILMS, paused: true }, SHOWS],
      'PUT /rules/shows': new Error('Not now'),
    });

    await pick(ruleOf('Shows'), after(7));

    expect(screen.getByText('cleanup.paused')).toBeTruthy();
    expect(await screen.findByText('Not now')).toBeTruthy();
  });
});

describe('the recycle bin', () => {
  it('is chosen by its folder', async () => {
    const page = await openRules({ [SETTINGS]: { updated: [] } });
    const before = screen.queryByRole('dialog');
    await pressButton('cleanup.binFolder');
    const bin = await dialog();

    fireEvent.change(bin.getByLabelText('cleanup.binFolder'), { target: { value: ' /tank/bin ' } });
    press(bin.getByRole('button', { name: 'common.save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(before).toBeNull();
    expect(sentTo(page, SETTINGS)).toEqual([{ acqRecycleBin: '/tank/bin' }]);
  });

  it('stays open on a folder the server refuses, with its reason', async () => {
    await openRules({ [SETTINGS]: new Error('A library reads this folder') });
    await pressButton('cleanup.binFolder');
    const bin = await dialog();

    press(bin.getByRole('button', { name: 'common.save' }));

    expect(await bin.findByText('A library reads this folder')).toBeTruthy();
  });

  it('says what is wrong with the one in use', async () => {
    const bin = { folder: '/films/bin', days: 30, problem: 'inLibrary', library: 'Films' };

    await openRules({ 'GET /bin': bin });

    expect(
      screen.getByText('cleanup.bin.inLibrary {"folder":"/films/bin","library":"Films"}'),
    ).toBeTruthy();
  });

  it('keeps files for as many days as chosen, one the list has not included', async () => {
    const page = await openRules({
      'GET /bin': { folder: '/bin', days: 45 },
      [SETTINGS]: { updated: [] },
    });

    press(screen.getByRole('combobox', { name: /^admin.acqRecycleDays/ }));
    const offered = await screen.findAllByRole('option');
    const days = offered.map((option) => option.textContent);
    press(screen.getByRole('option', { name: '90' }));

    expect(days).toEqual(['1', '7', '14', '30', '45', '90']);
    await waitFor(() => expect(sentTo(page, SETTINGS)).toEqual([{ acqRecycleDays: 90 }]));
  });
});

describe('what is always kept', () => {
  const DARK = { key: 'show:1:1', kind: 'season', title: 'Dark', season: 1, keptAt: 1 };

  it('names the season or the episode a mark is on', async () => {
    await openRules({
      'GET /keeps': [
        DARK,
        { ...DARK, key: 'e', kind: 'episode', episode: 3 },
        { key: 'f', kind: 'movie', title: 'Heat', keptAt: 1 },
      ],
    });

    expect(screen.getByText('content.season {"number":1}')).toBeTruthy();
    expect(screen.getByText('S01E03')).toBeTruthy();
    expect(screen.getByText('Heat')).toBeTruthy();
  });

  it('says how to mark a title while nothing is', async () => {
    await openRules();

    expect(screen.getByText('cleanup.keptNone')).toBeTruthy();
  });

  it('takes a mark off', async () => {
    const server = serverWith({ 'GET /keeps': [DARK], 'DELETE /keeps/show%3A1%3A1': null });
    await openPage(server);
    openTab('rules');
    const stop = 'cleanup.stopKeeping {"title":"Dark content.season {\\"number\\":1}"}';
    const button = await screen.findByRole('button', { name: stop });

    server['GET /keeps'] = [];
    press(button);

    expect(await screen.findByText('cleanup.keptNone')).toBeTruthy();
  });
});
