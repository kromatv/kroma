// @vitest-environment jsdom
import { User } from '@kromatv/client/accounts';
import { JobInfo } from '@kromatv/client/jobs';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, rowHolding, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { ConsoleModalHosts } from '#admin/app/console-provider.component';
import { JobCard } from '#admin/features/jobs/jobs-card.component';

afterEach(() => {
  cleanup();
  windowWidth(0);
});

const inputHost = createInputTestHost();

const OWNER = User.parse({
  id: 'u-0',
  email: 'owner@example.test',
  username: 'owner',
  permissions: ['settings.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

function card(schedule: string) {
  const job = JobInfo.parse({
    key: 'update.check',
    name: 'jobs.update.check.name',
    description: 'jobs.update.check.desc',
    category: 'maintenance',
    schedule,
    defaultSchedule: '23 */6 * * *',
    customized: false,
    enabled: true,
    running: false,
    runId: null,
    progressDone: null,
    progressTotal: null,
    nextRunAt: null,
    lastRun: null,
  });
  inputHost.render(
    <ConsoleStage user={OWNER}>
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <JobCard job={job} reload={() => undefined} />
        <ConsoleModalHosts />
      </KitProvider>
    </ConsoleStage>,
  );
}

describe('the schedule on a job card', () => {
  it('says when the job runs in words', () => {
    card('23 */6 * * *');

    expect(screen.getByText('Every 6 hours')).toBeTruthy();
    expect(screen.queryByText('23 */6 * * *')).toBeNull();
  });

  it('shows a schedule it cannot say in words as written', () => {
    card('0 4 * * 1-5');

    expect(screen.getByText('0 4 * * 1-5')).toBeTruthy();
  });

  it('reads the expression being typed back in words, under the raw field', async () => {
    card('23 */6 * * *');
    fireEvent.click(screen.getByText('Every 6 hours'));

    fireEvent.change(await screen.findByDisplayValue('23 */6 * * *'), {
      target: { value: '*/15 * * * *' },
    });

    expect(screen.getByText('Every 15 minutes')).toBeTruthy();
    expect(screen.getByText('Every Sunday at 03:00 AM')).toBeTruthy();
  });
});

describe('what a job card lets its reader do', () => {
  it('is at the end of the job where there is room', () => {
    windowWidth(1200);

    card('23 */6 * * *');

    const line = rowHolding(screen.getByRole('switch'), 'Every 6 hours');
    expect(line?.contains(screen.getByRole('button', { name: 'Run now' }))).toBe(true);
  });

  it('on a phone keeps the switch beside the name and the rest under the job', () => {
    windowWidth(390);

    card('23 */6 * * *');

    const name = screen.getByRole('heading').textContent ?? '';
    expect(rowHolding(screen.getByRole('switch'), name)?.textContent).not.toContain('Run now');
    expect(rowHolding(screen.getByRole('button', { name: 'Run now' }), name)).toBeNull();
  });
});
