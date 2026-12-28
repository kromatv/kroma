import { type Permission, User } from '@kromatv/client/accounts';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { ConsoleModalHosts } from '#admin/app/console-provider.component';
import { JobsScreen } from '#admin/features/jobs/jobs.component';

beforeEach(() => windowWidth(1280));

const inputHost = createInputTestHost();

const signedIn = (permissions: readonly Permission[]) =>
  User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });

const KEYBOARD = { entry: { physicalKeyboard: true } };
const HOUR = 3_600_000;

function job(key: string, change: Readonly<Record<string, unknown>> = {}) {
  return {
    key,
    name: `jobs.${key}.name`,
    description: `jobs.${key}.desc`,
    category: 'library',
    schedule: '0 4 * * *',
    defaultSchedule: '0 4 * * *',
    customized: false,
    enabled: true,
    running: false,
    runId: null,
    progressDone: null,
    progressTotal: null,
    nextRunAt: Date.now() + 3 * HOUR,
    lastRun: null,
    ...change,
  };
}

function run(id: string, change: Readonly<Record<string, unknown>> = {}) {
  return {
    id,
    jobKey: 'library.scan',
    trigger: 'schedule',
    status: 'success',
    startedAt: Date.now() - 2 * HOUR,
    finishedAt: Date.now() - 2 * HOUR + 4300,
    durationMs: 4300,
    progressDone: null,
    progressTotal: null,
    error: null,
    ...change,
  };
}

const SCAN = job('library.scan', { lastRun: run('r1') });
const CLEANUP = job('cache.cleanup', { category: 'maintenance', schedule: null });
const PROBE = job('pipeline.probe', { category: 'pipeline' });
const RUNNING = job('library.scan', {
  running: true,
  runId: 'r2',
  progressDone: 3,
  progressTotal: 10,
});

const refusedStart = () => ({
  'POST /admin/jobs/library.scan/run': Response.json({ error: 'It already runs' }, { status: 409 }),
});

const sockets: FakeSocket[] = [];

class FakeSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    sockets.push(this);
  }

  close() {
    this.readyState = 3;
  }
}

function announce(frame: Readonly<Record<string, unknown>>) {
  act(() => sockets.at(-1)?.onmessage?.({ data: JSON.stringify(frame) }));
}

interface Server {
  jobs?: readonly unknown[];
  answers?: Readonly<Record<string, unknown>>;
  permissions?: readonly Permission[];
  session?: string;
}

function tasks({ jobs = [SCAN, CLEANUP, PROBE], answers = {}, permissions, session }: Server = {}) {
  const heard: string[] = [];
  const client = answeringClient({ 'GET /admin/jobs': { jobs }, ...answers }, heard, session);
  inputHost.render(
    <ConsoleStage client={client} user={signedIn(permissions ?? ['settings.manage'])}>
      <KitProvider config={KEYBOARD}>
        <JobsScreen />
        <ConsoleModalHosts />
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

function tap(element: Element | undefined) {
  if (element) {
    fireEvent.click(element);
  }
}

function press(name: string | RegExp) {
  tap(screen.getAllByRole('button', { name }).at(-1));
}

async function editingSchedule() {
  tap(await screen.findByText('Every day at 04:00 AM'));
  return screen.findByText('Edit schedule');
}

describe('the background jobs of a server', () => {
  it('groups the jobs by what they work on and leaves the pipeline to its own page', async () => {
    tasks();

    expect(await screen.findByText('Library scan')).toBeTruthy();
    expect(screen.getByText('Cache cleanup')).toBeTruthy();
    expect(screen.getByText('Library')).toBeTruthy();
    expect(screen.getByText('Maintenance')).toBeTruthy();
    expect(screen.getByText('Succeeded')).toBeTruthy();
    expect(screen.getByText('Manual')).toBeTruthy();
    expect(screen.queryByText('Media probing')).toBeNull();
  });

  it('dates the next run on an engine with no relative-time formatter, as on a phone', async () => {
    vi.stubGlobal('Intl', { DateTimeFormat: Intl.DateTimeFormat, NumberFormat: Intl.NumberFormat });
    tasks({ jobs: [SCAN] });

    expect(await screen.findByText(/^Next [A-Z][a-z]{2} \d{1,2}, \d{2}:\d{2}/)).toBeTruthy();
  });

  it('says so when the server has no job to show', async () => {
    tasks({ jobs: [PROBE] });

    expect(await screen.findByText('No jobs registered.')).toBeTruthy();
  });

  it('asks nothing of the server for an account that may not manage settings', () => {
    const heard = tasks({ permissions: ['users.manage'] });

    expect(screen.getByText('Scheduled tasks')).toBeTruthy();
    expect(screen.queryByText('Library scan')).toBeNull();
    expect(heard).toEqual([]);
  });

  it('starts a job now', async () => {
    const heard = tasks({
      jobs: [SCAN],
      answers: { 'POST /admin/jobs/library.scan/run': { runId: 'r2' } },
    });
    await screen.findByText('Library scan');

    press('Run now');

    await waitFor(() => expect(heard).toContain('POST /admin/jobs/library.scan/run'));
  });

  it('says why the server would not start one, last run for a time it never told', async () => {
    const untimed = job('library.scan', { lastRun: run('r1', { durationMs: null }) });
    tasks({ jobs: [untimed], answers: refusedStart() });
    expect(await screen.findByText('Last 2 hours ago')).toBeTruthy();

    press('Run now');

    expect(await screen.findByText('It already runs')).toBeTruthy();
  });

  it('stops a running job', async () => {
    const heard = tasks({
      jobs: [RUNNING],
      answers: { 'POST /admin/jobs/library.scan/cancel': { cancelled: true } },
    });
    await screen.findByText('3/10');

    press('Cancel');

    await waitFor(() => expect(heard).toContain('POST /admin/jobs/library.scan/cancel'));
  });

  it('turns a schedule off', async () => {
    const heard = tasks({ answers: { 'PATCH /admin/jobs/library.scan': {} } });
    await screen.findByText('Library scan');

    tap(screen.getByRole('switch', { name: 'Library scan' }));

    await waitFor(() => expect(heard).toContain('PATCH /admin/jobs/library.scan'));
  });

  it("moves a running job's bar as the server announces its progress", async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    const heard = tasks({ jobs: [RUNNING], session: 'session-1' });
    await screen.findByText('3/10');

    announce({ type: 'job.progress', key: 'library.scan', runId: 'r2', done: 7, total: 10 });
    expect(await screen.findByText('7/10')).toBeTruthy();

    const asked = heard.filter((said) => said === 'GET /admin/jobs').length;
    announce({ type: 'job.finished', key: 'library.scan', runId: 'r2', status: 'success' });
    await waitFor(() =>
      expect(heard.filter((said) => said === 'GET /admin/jobs').length).toBeGreaterThan(asked),
    );
  });
});

describe('the schedule of a job', () => {
  it('saves a new cron expression', async () => {
    const heard = tasks({ answers: { 'PATCH /admin/jobs/library.scan': {} } });
    await editingSchedule();

    fireEvent.change(screen.getByDisplayValue('0 4 * * *'), { target: { value: '0 3 * * 0' } });
    press('Save');

    await waitFor(() => expect(heard).toContain('PATCH /admin/jobs/library.scan'));
    await waitFor(() => expect(screen.queryByText('Edit schedule')).toBeNull());
  });

  it('fills the field from a preset, or leaves the job to manual runs', async () => {
    tasks();
    await editingSchedule();

    tap(screen.getByText('Every hour'));
    expect(screen.getByDisplayValue('0 * * * *')).toBeTruthy();

    tap(screen.getAllByText('Manual').at(-1));
    expect(screen.queryByDisplayValue('0 * * * *')).toBeNull();
  });

  it('offers the default back once the job runs on another schedule', async () => {
    tasks({ jobs: [job('library.scan', { schedule: '0 5 * * *', customized: true })] });
    tap(await screen.findByText('Every day at 05:00 AM'));
    await screen.findByText('Edit schedule');

    press('Reset');

    expect(screen.getByDisplayValue('0 4 * * *')).toBeTruthy();
  });

  it.each([
    [400, 'Invalid cron expression'],
    [500, "Couldn't save"],
  ])('says why the server refused it with a %i', async (status, reason) => {
    tasks({
      answers: { 'PATCH /admin/jobs/library.scan': new Response('{}', { status }) },
    });
    await editingSchedule();

    press('Save');

    expect(await screen.findByText(reason)).toBeTruthy();
    expect(screen.getByText('Edit schedule')).toBeTruthy();
  });

  it('keeps the schedule when the owner cancels', async () => {
    const heard = tasks();
    await editingSchedule();

    press('Cancel');

    await waitFor(() => expect(screen.queryByText('Edit schedule')).toBeNull());
    expect(heard).not.toContain('PATCH /admin/jobs/library.scan');
  });
});

describe('the history of a job', () => {
  it('lists its last runs and shows the log of the newest', async () => {
    tasks({
      jobs: [SCAN],
      answers: {
        'GET /admin/jobs/library.scan': { info: SCAN, runs: [run('r1'), run('r0')] },
        'GET /admin/job-runs/r1/logs': {
          logs: [{ ts: Date.now(), level: 'info', message: 'Scanned 12 files' }],
        },
        'GET /admin/job-runs/r0/logs': {
          logs: [{ ts: Date.now(), level: 'error', message: 'Disk was not there' }],
        },
      },
    });
    await screen.findByText('Library scan');

    press('History');
    expect(await screen.findByText('Scanned 12 files')).toBeTruthy();

    tap(screen.getAllByText(/Succeeded · scheduled/).at(-1));
    expect(await screen.findByText('Disk was not there')).toBeTruthy();
  });

  it('says why a log cannot be read, the runs still listed', async () => {
    tasks({
      jobs: [SCAN],
      answers: {
        'GET /admin/jobs/library.scan': { info: SCAN, runs: [run('r1')] },
        'GET /admin/job-runs/r1/logs': Response.json(
          { error: 'The disk is full' },
          { status: 500 },
        ),
      },
    });
    await screen.findByText('Library scan');

    press('History');

    expect(await screen.findByText('The disk is full')).toBeTruthy();
    expect(screen.getAllByText(/Succeeded · scheduled/)).not.toHaveLength(0);
    expect(screen.queryByText('No logs.')).toBeNull();
  });

  it('says so when a run left no log', async () => {
    tasks({
      jobs: [SCAN],
      answers: {
        'GET /admin/jobs/library.scan': { info: SCAN, runs: [run('r1')] },
        'GET /admin/job-runs/r1/logs': { logs: [] },
      },
    });
    await screen.findByText('Library scan');

    press('History');

    expect(await screen.findByText('No logs.')).toBeTruthy();
  });

  it('says so when it never ran', async () => {
    tasks({ jobs: [SCAN], answers: { 'GET /admin/jobs/library.scan': { info: SCAN, runs: [] } } });
    await screen.findByText('Library scan');

    press('History');

    expect(await screen.findByText('No runs yet.')).toBeTruthy();
    expect(screen.getByText('No logs.')).toBeTruthy();
  });
});

describe('the jobs on a phone', () => {
  const RUNS = {
    'GET /admin/jobs/library.scan': { info: SCAN, runs: [run('r1'), run('r0')] },
    'GET /admin/job-runs/r1/logs': {
      logs: [{ ts: Date.now(), level: 'info', message: 'Scanned 12 files' }],
    },
  };

  async function sheet(server: Server = {}) {
    const heard = tasks({ jobs: [SCAN], ...server, answers: { ...RUNS, ...server.answers } });
    tap(await screen.findByRole('button', { name: 'Library scan' }));
    return { heard, sheet: await screen.findByRole('dialog', { name: 'Library scan' }) };
  }

  beforeEach(() => windowWidth(390));

  it('are a row each, that says when the job runs and no more', async () => {
    tasks({ jobs: [SCAN, CLEANUP] });

    const row = await screen.findByRole('button', { name: 'Library scan' });

    expect(row.textContent).toMatch(/Every day at 04:00 AM · in 3 hours$/);
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByText('Run now')).toBeNull();
  });

  it.each([
    ['one that failed', { lastRun: run('r1', { status: 'failed' }) }, /Failed$/],
    ['one that runs', { running: true, progressDone: 3, progressTotal: 10 }, /3\/10Running$/],
    ['one that runs and has not counted yet', { running: true }, /[^/\d]Running$/],
    ['one whose schedule is off', { enabled: false }, /04:00 AM · paused$/],
    ['one with no date yet', { nextRunAt: null }, /04:00 AM$/],
  ])('say so of %s', async (_, change, said) => {
    tasks({ jobs: [job('library.scan', change)] });

    const row = await screen.findByRole('button', { name: 'Library scan' });

    expect(row.textContent).toMatch(said);
  });

  it('open on what the job does, its dates and its last runs', async () => {
    const { sheet: panel } = await sheet();

    expect(panel.textContent).toContain('Next runin 3 hours');
    expect(panel.textContent).toContain('Last run2 hours ago · 4.3 s');
    expect(await screen.findByText('Scanned 12 files')).toBeTruthy();
  });

  it('open on how far one that runs is, with no date for one started by hand', async () => {
    const { sheet: panel } = await sheet({ jobs: [{ ...RUNNING, schedule: null }] });

    expect(panel.textContent).toContain('3/10');
    expect(panel.textContent).not.toMatch(/Next run|Last run|Run automatically/);
  });

  it('start from the foot of the sheet', async () => {
    const { heard } = await sheet({
      answers: { 'POST /admin/jobs/library.scan/run': { runId: 'r2' } },
    });

    press('Run now');

    await waitFor(() => expect(heard).toContain('POST /admin/jobs/library.scan/run'));
  });

  it('say in the sheet why the server refused', async () => {
    await sheet({ answers: refusedStart() });

    press('Run now');

    expect(await screen.findByText('It already runs')).toBeTruthy();
  });

  it('stop running by themselves from the sheet', async () => {
    const { heard } = await sheet({ answers: { 'PATCH /admin/jobs/library.scan': {} } });

    tap(screen.getByRole('switch', { name: 'Run automatically' }));

    await waitFor(() => expect(heard).toContain('PATCH /admin/jobs/library.scan'));
  });

  it('take another schedule from the sheet', async () => {
    await sheet();

    press('Schedule: Every day at 04:00 AM');

    expect(await screen.findByText('Edit schedule')).toBeTruthy();
  });

  it('close and leave the list', async () => {
    await sheet();

    press('Close');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Library scan' })).toBeTruthy();
  });
});
