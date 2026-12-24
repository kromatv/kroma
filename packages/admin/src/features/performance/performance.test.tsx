// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import type { PickedFile } from '@kromatv/admin';
import { KitProvider } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { PerformanceScreen } from '#admin/features/performance/performance.component';
import type { PerfSearch } from '#admin/features/performance/performance-tabs';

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

const SPREAD = { count: 40, totalMs: 900, meanMs: 22, p50Ms: 18, p95Ms: 60, p99Ms: 80, maxMs: 95 };
const NAMED = { kind: 'sql', origin: 'core' };

function scope(kind: string, name: string, parts: readonly unknown[] = []) {
  return {
    ...SPREAD,
    kind,
    name,
    serverErrors: 0,
    clientErrors: 1,
    segmentsPerCall: 3,
    kinds: {},
    maxSegments: 4,
    worstRepeat: null,
    bytesPerCall: 2048,
    parts,
    flags: [],
  };
}

const SELECT_TITLES = {
  ...SPREAD,
  ...NAMED,
  key: '9007199254740993',
  label: 'SELECT id, title FROM items WHERE library_id = ?',
  rowsPerCall: 12,
  fullScanStepsPerCall: 0,
  sorts: 0,
  autoIndexes: 0,
  callers: [{ name: 'GET /api/home', count: 40 }],
  flags: [],
};

const HOME = scope('request', 'GET /api/home', [
  { ...NAMED, key: SELECT_TITLES.key, label: SELECT_TITLES.label, perCall: 2, msPerCall: 4 },
]);
const SCAN = scope('job', 'library.scan');
const BUSY = { ...scope('request', 'GET /api/busy'), count: 90, totalMs: 300 };

function overview(change: Readonly<Record<string, unknown>> = {}) {
  return {
    window: '1h',
    enabled: true,
    switchable: true,
    generatedAtMs: Date.UTC(2026, 11, 11, 7),
    requests: [HOME],
    jobs: [SCAN],
    segments: [SELECT_TITLES],
    ...change,
  };
}

const SLOW = {
  id: 'slow-1',
  atMs: Date.UTC(2026, 11, 11, 6, 58),
  name: 'GET /api/search',
  status: 200,
  totalMs: 812,
  kinds: { sql: { count: 30, ms: 700 } },
  segments: 30,
  bytes: 4096,
  repeats: [],
  droppedSteps: 0,
  waterfall: [],
};

interface Stage {
  answers?: Readonly<Record<string, unknown>>;
  search?: PerfSearch;
  onSearch?: (next: PerfSearch) => void;
  saved?: PickedFile[];
}

function performance({ answers = {}, search, onSearch, saved }: Stage = {}) {
  const heard: string[] = [];
  const client = answeringClient({ 'GET /admin/performance': overview(), ...answers }, heard);
  inputHost.render(
    <KitProvider>
      <ConsoleStage client={client} user={OWNER} saved={saved}>
        <PerformanceScreen search={search} onSearch={onSearch} />
      </ConsoleStage>
    </KitProvider>,
  );
  return heard;
}

function press(element: Element) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

async function pick(select: RegExp, option: string) {
  press(await screen.findByRole('combobox', { name: select }));
  press(await screen.findByRole('option', { name: option }));
}

async function linkOn(tab: string, name: RegExp) {
  await pick(/^Performance/, tab);
  return (await screen.findByRole('link', { name })).getAttribute('href');
}

function names() {
  return screen.getAllByText(/^GET \/api\//).map((name) => name.textContent);
}

describe('where the server spends its time', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('lists the requests of the last hour, and says when nothing was measured', async () => {
    performance();

    expect(await screen.findByText('GET /api/home')).toBeTruthy();
    cleanup();
    performance({ answers: { 'GET /admin/performance': overview({ requests: [] }) } });
    expect(await screen.findByText('Nothing measured in this period yet.')).toBeTruthy();
  });

  it('says what is wrong with a request under its name, and keeps no column for it', async () => {
    const looping = { ...BUSY, flags: ['n_plus_one'] };
    performance({
      answers: { 'GET /admin/performance': overview({ requests: [HOME, looping] }) },
    });

    const cell = (await screen.findByText('GET /api/busy')).closest('[role="cell"]');

    expect(cell?.textContent).toContain('Query in a loop');
    expect(screen.getAllByText('Query in a loop')).toHaveLength(1);
    expect(screen.queryByText('Signals')).toBeNull();
  });

  it('shows the jobs on their tab, and asks for another period', async () => {
    const heard = performance({
      answers: { 'GET /admin/performance?window=24h': overview({ window: '24h', jobs: [] }) },
    });
    await screen.findByText('GET /api/home');

    press(screen.getByRole('radio', { name: 'Jobs' }));
    expect(await screen.findByText('library.scan')).toBeTruthy();
    press(screen.getByRole('radio', { name: '24 hours' }));

    expect(await screen.findByText('Nothing measured in this period yet.')).toBeTruthy();
    expect(heard.filter((said) => said === 'GET /admin/performance').length).toBeGreaterThan(1);
  });

  it('links each request to its drawer, and the drawer to its statements', async () => {
    performance({ search: { scope: 'request:GET /api/home' } });

    const row = (await screen.findAllByText('GET /api/home')).at(0)?.closest('[role="row"]');
    expect(row?.getAttribute('href')).toBe('/admin/performance?scope=request%3AGET+%2Fapi%2Fhome');
    expect(await screen.findByText('What one call runs')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /SELECT id, title FROM items/ }).getAttribute('href'),
    ).toBe('/admin/performance?scope=request%3AGET+%2Fapi%2Fhome&segment=k9007199254740993');
  });

  it('opens a statement over the request that ran it', async () => {
    performance({ search: { scope: 'request:GET /api/home', segment: 'k9007199254740993' } });

    expect(await screen.findByText('sql · core')).toBeTruthy();
  });

  it('tells the shell the tab it moved to, so a link can bring it back', async () => {
    const searched: PerfSearch[] = [];
    performance({ search: {}, onSearch: (next) => searched.push(next) });
    await screen.findByText('GET /api/home');

    press(screen.getByRole('radio', { name: 'Jobs' }));

    expect(searched).toEqual([{ tab: 'jobs' }]);
  });

  it('opens the drawer the shell asks for', async () => {
    performance({ search: { tab: 'jobs', scope: 'job:library.scan' } });

    expect(await screen.findByText('Job')).toBeTruthy();
  });

  it('lists the slow requests', async () => {
    performance({ answers: { 'GET /admin/performance/slow': { requests: [SLOW] } } });
    await screen.findByText('GET /api/home');

    press(screen.getByRole('radio', { name: 'Slow requests' }));

    expect(await screen.findByText('GET /api/search')).toBeTruthy();
  });

  it('saves the measures of the period to a file', async () => {
    const saved: PickedFile[] = [];
    performance({ answers: { 'GET /admin/performance/export': new Response('{}\n') }, saved });
    await screen.findByText('GET /api/home');

    press(screen.getByRole('button', { name: 'Export for analysis' }));

    await waitFor(() =>
      expect(saved.map((file) => file.name)).toEqual(['kroma-performance-1h.jsonl']),
    );
  });

  it('says how to see where the time goes when measuring is off', async () => {
    const heard = performance({
      answers: {
        'GET /admin/performance': overview({ enabled: false }),
        'PUT /admin/performance/enabled': { enabled: true },
      },
    });

    expect(
      await screen.findByText('Measuring is off. Turn it on to see where the time goes.'),
    ).toBeTruthy();
    press(screen.getByRole('switch', { name: 'Measuring' }));

    await waitFor(() => expect(heard).toContain('PUT /admin/performance/enabled'));
  });
});

describe('the performance page on a tablet', () => {
  beforeEach(() => {
    windowWidth(800);
  });

  it('keeps the period, the switch and the export on one line, the period as a list', async () => {
    performance();
    await screen.findByText('GET /api/home');

    expect(screen.queryByRole('radio', { name: '24 hours' })).toBeNull();
    expect(screen.getByRole('combobox', { name: /^Period/ })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Measuring' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export for analysis' })).toBeTruthy();
  });

  it('shows every period at once where its line is wide', async () => {
    performance();
    await screen.findByText('GET /api/home');

    measureEveryBox(document, 1100);

    expect(screen.getByRole('radio', { name: '24 hours' })).toBeTruthy();
  });
});

describe('the performance page on a phone', () => {
  beforeEach(() => {
    windowWidth(390);
  });

  it('picks the tab from a list, since its five do not fit a row', async () => {
    performance();
    await screen.findByText('GET /api/home');

    press(screen.getByRole('combobox', { name: /^Performance/ }));
    press(screen.getByRole('option', { name: 'Jobs' }));

    expect(await screen.findByText('library.scan')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Jobs' })).toBeNull();
  });

  it('keeps the period behind the filter button and the export one press away', async () => {
    performance();
    await screen.findByText('GET /api/home');

    expect(screen.queryByRole('combobox', { name: /^Period/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Export for analysis' })).toBeTruthy();
    press(screen.getByRole('button', { name: 'Filters' }));

    expect(await screen.findByRole('combobox', { name: /^Period/ })).toBeTruthy();
  });

  it('lists each request as a row: its name, then its calls, their total and their p95', async () => {
    performance();

    expect(await screen.findByText('40 calls · 900 ms in total · p95 60.0 ms')).toBeTruthy();
    expect(screen.getByText('GET /api/home')).toBeTruthy();
    expect(screen.queryByText('Calls')).toBeNull();
  });

  it('links each request and each job to its drawer from its row', async () => {
    performance();

    const request = await screen.findByRole('link', { name: /GET \/api\/home/ });

    expect(request.getAttribute('href')).toBe(
      '/admin/performance?scope=request%3AGET+%2Fapi%2Fhome',
    );
    expect(await linkOn('Jobs', /library\.scan/)).toContain('scope=job%3Alibrary.scan');
  });

  it('links each statement and each slow request to its drawer', async () => {
    performance({ answers: { 'GET /admin/performance/slow': { requests: [SLOW] } } });

    expect(await linkOn('SQL', /SELECT id, title/)).toContain('segment=k9007199254740993');
    expect(await linkOn('Slow requests', /GET \/api\/search/)).toContain('slow=kslow-1');
    expect(screen.getByText(/812 ms in total/)).toBeTruthy();
  });

  it('sorts the rows by the column picked, and turns the order around', async () => {
    performance({ answers: { 'GET /admin/performance': overview({ requests: [HOME, BUSY] }) } });
    await screen.findByText('GET /api/home');

    await pick(/^Sort by/, 'Calls');
    const byCalls = names();
    press(screen.getByRole('button', { name: 'Descending' }));

    expect(byCalls).toEqual(['GET /api/busy', 'GET /api/home']);
    expect(names()).toEqual(['GET /api/home', 'GET /api/busy']);
  });
});
