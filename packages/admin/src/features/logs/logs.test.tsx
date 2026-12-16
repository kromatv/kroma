// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { LogsScreen } from '#admin/features/logs/logs.component';

afterEach(cleanup);

const inputHost = createInputTestHost();

const OWNER = User.parse({
  id: 'u-0',
  email: 'owner@example.test',
  username: 'owner',
  permissions: ['settings.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

const KEYBOARD = { entry: { physicalKeyboard: true } };
const MONDAY = Date.UTC(2026, 11, 7, 9, 30);
const TUESDAY = Date.UTC(2026, 11, 8, 9, 30);

function line(seq: number, change: Readonly<Record<string, unknown>> = {}) {
  return {
    seq,
    ts: TUESDAY,
    level: 'info',
    target: '',
    source: 'core',
    message: `line ${seq}`,
    ...change,
  };
}

const SCANNED = line(1, { ts: MONDAY, message: 'Scanned 12 files', target: 'library' });
const STALLED = line(2, {
  level: 'warn',
  message: 'kroma_torrents::queue: Download stalled',
  source: 'tv.kroma.torrents',
});
const FAILED = line(3, { level: 'error', message: 'Disk was not there' });

const ALL = { entries: [SCANNED, STALLED, FAILED], sources: ['core', 'tv.kroma.torrents'] };
const MODULES = [{ id: 'tv.kroma.torrents', name: 'Downloads', enabled: true }];

interface Stage {
  answers?: Readonly<Record<string, unknown>>;
  source?: string;
  onSourceChange?: (source: string) => void;
}

function logs({ answers = {}, source, onSourceChange }: Stage = {}) {
  const heard: string[] = [];
  const client = answeringClient(
    { 'GET /admin/logs': ALL, 'GET /modules': MODULES, ...answers },
    heard,
  );
  inputHost.render(
    <ConsoleStage client={client} user={OWNER}>
      <KitProvider config={KEYBOARD}>
        <LogsScreen source={source} onSourceChange={onSourceChange} />
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

function press(element: Element) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

function choose(field: RegExp, name: string) {
  press(screen.getByRole('combobox', { name: field }));
  press(screen.getByRole('option', { name }));
}

describe('the server log', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  afterEach(() => {
    windowWidth(0);
  });

  it('shows each line with its time, level, source and message, a day at a time', async () => {
    logs();

    expect(await screen.findByText('Disk was not there')).toBeTruthy();
    expect(screen.getByText('Scanned 12 files')).toBeTruthy();
    expect(screen.getByText('library:', { exact: false })).toBeTruthy();
    expect(await screen.findByText('Downloads')).toBeTruthy();
    expect(screen.getByText('kroma_torrents::queue:', { exact: false })).toBeTruthy();
    expect(screen.getByText('warn')).toBeTruthy();
    expect(screen.getByText(/Monday/)).toBeTruthy();
    expect(screen.getByText(/Tuesday/)).toBeTruthy();
  });

  it('says so when no line matches', async () => {
    logs({ answers: { 'GET /admin/logs': { entries: [], sources: [] } } });

    expect(await screen.findByText('No log lines.')).toBeTruthy();
  });

  it('asks the server for one level only', async () => {
    logs({
      answers: {
        'GET /admin/logs?level=error&limit=1000': { entries: [FAILED], sources: ['core'] },
      },
    });
    await screen.findByText('Scanned 12 files');

    choose(/^All levels/, 'Errors');

    await waitFor(() => expect(screen.getByText('Disk was not there')).toBeTruthy());
    expect(screen.queryByText('Scanned 12 files')).toBeNull();
  });

  it('narrows the lines to the text typed, once typing stops', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    logs({
      answers: { 'GET /admin/logs?q=disk&limit=1000': { entries: [FAILED], sources: ['core'] } },
    });
    await screen.findByText('Scanned 12 files');

    fireEvent.change(screen.getByPlaceholderText('Filter lines...'), {
      target: { value: ' disk ' },
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });

    await waitFor(() => expect(screen.getByText('Disk was not there')).toBeTruthy());
    expect(screen.queryByText('Scanned 12 files')).toBeNull();
  });

  it('keeps its own source when the page is not told one', async () => {
    logs({
      answers: {
        'GET /admin/logs?source=tv.kroma.torrents&limit=1000': {
          entries: [STALLED],
          sources: ['core', 'tv.kroma.torrents'],
        },
      },
    });
    await screen.findByText('Scanned 12 files');
    await screen.findByText('Downloads');

    choose(/^All sources/, 'Downloads');

    await waitFor(() => expect(screen.getByText('Download stalled')).toBeTruthy());
    expect(screen.queryByText('Scanned 12 files')).toBeNull();
  });

  it('tells the shell which source was picked, and offers one the server has not seen', async () => {
    const picked: string[] = [];
    logs({ source: 'tv.kroma.vpn', onSourceChange: (next) => picked.push(next) });
    await screen.findByText('Scanned 12 files');

    choose(/^All sources/, 'Server');

    expect(picked).toEqual(['core']);
  });
});

describe('the server log on a phone', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('heads each line with its time, level, source and code path, the message under them', async () => {
    windowWidth(390);
    logs();

    expect(await screen.findByText('Download stalled')).toBeTruthy();
    expect(screen.getByText('kroma_torrents::queue')).toBeTruthy();
    expect(await screen.findByText('Downloads')).toBeTruthy();
    expect(screen.getByText('library')).toBeTruthy();
    expect(screen.getByText('Scanned 12 files')).toBeTruthy();
  });

  it('keeps the search on its line and the level behind the filter button', async () => {
    windowWidth(390);
    logs({
      answers: {
        'GET /admin/logs?level=error&limit=1000': { entries: [FAILED], sources: ['core'] },
      },
    });
    await screen.findByText('Scanned 12 files');

    expect(screen.queryByRole('combobox', { name: /^All levels/ })).toBeNull();
    press(screen.getByRole('button', { name: 'Filters' }));
    press(await screen.findByRole('combobox', { name: /^All levels/ }));
    press(screen.getByRole('option', { name: 'Errors' }));

    await waitFor(() => expect(screen.queryByText('Scanned 12 files')).toBeNull());
    expect(screen.getByRole('button', { name: 'Filters on: 1' })).toBeTruthy();
  });

  it('goes back to every line as it comes from the sheet', async () => {
    windowWidth(390);
    logs({
      answers: {
        'GET /admin/logs?level=error&limit=1000': { entries: [FAILED], sources: ['core'] },
      },
    });
    await screen.findByText('Scanned 12 files');
    press(screen.getByRole('button', { name: 'Filters' }));
    choose(/^All levels/, 'Errors');
    await waitFor(() => expect(screen.queryByText('Scanned 12 files')).toBeNull());

    press(screen.getByRole('button', { name: 'Reset' }));

    expect(await screen.findByText('Scanned 12 files')).toBeTruthy();
  });
});
