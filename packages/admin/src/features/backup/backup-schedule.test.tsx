// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, rowHolding, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { backupJob } from '#admin/features/backup/backup-job.fixture';
import { BackupScheduleSection } from '#admin/features/backup/backup-schedule.component';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';

afterEach(cleanup);

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };
const SCHEDULE = 'GET /admin/backup/schedule';
const CHANGE = 'PUT /admin/backup/schedule';
const LAST_RUN = 'GET /admin/jobs/backup.save';

function held(over: { enabled?: boolean; chosen?: boolean } = {}) {
  return { enabled: false, folder: '/data/backups', chosen: false, keep: 7, ...over };
}

function showSection(answers: Readonly<Record<string, unknown>> = {}) {
  const heard: string[] = [];
  const client = answeringClient(
    {
      [SCHEDULE]: held(),
      [CHANGE]: held({ enabled: true }),
      [LAST_RUN]: backupJob(null),
      ...answers,
    },
    heard,
  );
  inputHost.render(
    <ConsoleStage client={client}>
      <KitProvider config={KEYBOARD}>
        <BackupScheduleSection />
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

describe('the scheduled backups section', () => {
  it('draws nothing before the server has said how they stand', () => {
    showSection({ [SCHEDULE]: new Response(null, { status: 503 }) });

    expect(screen.queryByText('Scheduled backups')).toBeNull();
  });

  it('says no backup was saved yet on a new server', async () => {
    showSection();

    expect(await screen.findByText('No backup saved yet.')).toBeTruthy();
  });

  it('says when the last backup was saved', async () => {
    showSection({ [LAST_RUN]: backupJob({ status: 'success' }) });

    expect(await screen.findByText(/^Last backup saved/)).toBeTruthy();
  });

  it('shows why the last backup failed', async () => {
    showSection({ [LAST_RUN]: backupJob({ status: 'failed', error: '/mnt/nas is not there' }) });

    expect(await screen.findByText('/mnt/nas is not there')).toBeTruthy();
  });

  it('shows the folder the backups go to', async () => {
    showSection({ [SCHEDULE]: held({ chosen: true }) });

    expect(await screen.findByText('/data/backups')).toBeTruthy();
  });

  it('turns the backups on from the switch', async () => {
    const heard = showSection();

    fireEvent.click(await screen.findByRole('switch'));

    await waitFor(() => expect(heard).toContain(CHANGE));
    await waitFor(() =>
      expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true'),
    );
  });

  it('says why the server refused a change', async () => {
    const refused = { error: 'This folder is not there. Choose it again in the list.' };
    showSection({ [CHANGE]: Response.json(refused, { status: 400 }) });

    fireEvent.click(await screen.findByRole('switch'));

    expect(await screen.findByText(refused.error)).toBeTruthy();
  });
});

describe('on a phone', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('keeps the nightly switch on the line of its label', async () => {
    windowWidth(390);
    showSection();

    const control = await screen.findByRole('switch');

    expect(rowHolding(control, 'Back up every night')).not.toBeNull();
  });

  it('keeps how many backups are kept on the line of its label', async () => {
    windowWidth(390);
    showSection();

    const control = await screen.findByLabelText('Increase');

    expect(rowHolding(control, 'Backups kept')).not.toBeNull();
  });
});
