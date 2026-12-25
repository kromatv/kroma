// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Connection } from '#tv/shared/providers/connection';
import { answering, openStage, press, remote, settle, type } from './account-stage.fixture';
import { TvConnect } from './tv-connect.component';

const open = (connection: Partial<Connection> = {}) =>
  openStage({ screens: { connect: TvConnect }, enter: (nav) => nav.go('connect'), connection });

const TYPING_PAUSE_MS = 700;

beforeEach(() => {
  vi.useFakeTimers();
  answering({});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

describe('adding a server by its address', () => {
  it('returns to the picker on Back', async () => {
    await open();

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('fills in the host of a server found while the screen is up', async () => {
    const { connect } = await open();

    await connect({ discovered: ['http://nas:4040'] });

    expect(screen.getByText('nas:4040')).toBeTruthy();
  });

  it('fills in the last of several servers found at once', async () => {
    const { connect } = await open();

    await connect({ discovered: ['http://nas:4040', 'http://attic:4040'] });

    expect(screen.getByText('attic:4040')).toBeTruthy();
  });

  it('fills in a found address it cannot read as it is', async () => {
    const { connect } = await open();

    await connect({ discovered: ['nas'] });

    expect(screen.getByText('nas')).toBeTruthy();
  });

  it('keeps what was typed when a server is found', async () => {
    const { connect } = await open();
    await type('tv');

    await connect({ discovered: ['http://nas:4040'] });

    expect(screen.getByText('tv')).toBeTruthy();
    expect(screen.queryByText('nas:4040')).toBeNull();
  });

  it('leaves the address empty when the last found server is gone', async () => {
    const { connect } = await open({ discovered: ['http://nas:4040'] });

    await connect({ discovered: [] });

    expect(screen.queryByText('nas:4040')).toBeNull();
  });

  it('says nothing about the connection until an address is typed', async () => {
    await open();

    await settle(TYPING_PAUSE_MS);

    expect(screen.queryByText('No server answered yet')).toBeNull();
  });

  it('asks the address once the typing pauses', async () => {
    const fetch = answering({});
    await open();
    await type('nas');

    await settle(TYPING_PAUSE_MS - 1);

    expect(screen.getByText('No server answered yet')).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says an address is being checked until it answers', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => undefined));
    await open();
    await type('nas');

    await settle(TYPING_PAUSE_MS);

    expect(screen.getByText('Checking the address…')).toBeTruthy();
  });

  it.each([
    ['https://nas', 'Encrypted connection (HTTPS)'],
    ['http://nas', 'Unencrypted connection (HTTP)'],
    ['http://other', 'No server answered at this address'],
  ])('tells what a server on %s answers for "nas"', async (origin, words) => {
    answering({ [origin]: {} });
    await open();
    await type('nas');

    await settle(TYPING_PAUSE_MS);

    expect(screen.getByText(words)).toBeTruthy();
  });

  it('drops the answer of an address as soon as it changes', async () => {
    answering({ 'https://nas': {} });
    await open();
    await type('nas');
    await settle(TYPING_PAUSE_MS);

    await press('2');

    expect(screen.queryByText('Encrypted connection (HTTPS)')).toBeNull();
    expect(screen.getByText('No server answered yet')).toBeTruthy();
  });

  it('stops checking once the address is cleared', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => undefined));
    await open();
    await type('nas');
    await settle(TYPING_PAUSE_MS);

    await press('Clear');

    expect(screen.queryByText('Checking the address…')).toBeNull();
  });
});

describe('Connect', () => {
  const addServer = vi.fn();

  afterEach(() => addServer.mockClear());

  it('saves the server that answered and goes on to Quick Connect', async () => {
    const fetch = answering({ 'http://nas:4040': {} });
    await open({ addServer });
    await type('nas');
    await settle(TYPING_PAUSE_MS);
    const asked = fetch.mock.calls.length;

    await press('Connect');

    expect(addServer).toHaveBeenCalledExactlyOnceWith('http://nas:4040');
    expect(screen.getByText('screen:quick')).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(asked);
  });

  it('asks the address itself when it is pressed before the typing pauses', async () => {
    answering({ 'http://nas:4040': {} });
    await open({ addServer });
    await type('nas');

    await press('Connect');

    expect(addServer).toHaveBeenCalledExactlyOnceWith('http://nas:4040');
    expect(screen.getByText('screen:quick')).toBeTruthy();
  });

  it('stays on the screen and says why when nothing answers', async () => {
    await open({ addServer });
    await type('nas');

    await press('Connect');

    expect(screen.getByText('No server answered at this address')).toBeTruthy();
    expect(addServer).not.toHaveBeenCalled();
  });

  it('goes on when it is pressed again and the server is back', async () => {
    await open({ addServer });
    await type('nas');
    await press('Connect');
    answering({ 'https://nas': {} });
    await type('2');
    await press('Delete');

    await press('Connect');

    expect(addServer).toHaveBeenCalledExactlyOnceWith('https://nas');
  });

  it('asks once however many times it is pressed', async () => {
    const fetch = vi.fn(() => new Promise(() => undefined));
    vi.stubGlobal('fetch', fetch);
    await open({ addServer });
    await type('nas');
    await press('Connect');
    const asked = fetch.mock.calls.length;

    await press('Connect');

    expect(screen.getByText('Checking the address…')).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(asked);
  });

  it('saves nothing when the answer comes after Back', async () => {
    const answer = answering({ 'http://nas:4040': {} });
    vi.stubGlobal('fetch', async (url: string) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return answer(url);
    });
    await open({ addServer });
    await type('nas');
    await press('Connect');

    await remote('Escape');
    await settle(10_000);

    expect(addServer).not.toHaveBeenCalled();
    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('does nothing without an address', async () => {
    const fetch = answering({});
    await open({ addServer });

    await press('Connect');

    expect(fetch).not.toHaveBeenCalled();
    expect(addServer).not.toHaveBeenCalled();
  });
});
