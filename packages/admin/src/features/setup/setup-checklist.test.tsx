// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import {
  SetupChecklist,
  type SetupLineTarget,
} from '#admin/features/setup/setup-checklist.component';

afterEach(cleanup);

const OWNER = User.parse({
  id: 'u-0',
  email: 'owner@example.test',
  username: 'owner',
  permissions: ['settings.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

const EVERY_LINE = ['media', 'modules', 'people', 'backups', 'privacy', 'import'];

const LEFT = {
  'GET /admin/setup': {
    setup: { start: 'bring', step: 'media', reached: 'people', ended: true, checklist: EVERY_LINE },
  },
};

const wizardStep: SetupLineTarget = (line, setup) => ({
  to: '/setup',
  search: { step: line, start: setup.start },
});

async function openLinks(lineTarget?: SetupLineTarget) {
  render(
    <ConsoleStage client={answeringClient(LEFT)} user={OWNER}>
      <SetupChecklist lineTarget={lineTarget} />
    </ConsoleStage>,
  );
  await screen.findByText('Finish setting up');
  return screen.getAllByRole('link').map((link) => link.getAttribute('href'));
}

describe('the setup checklist', () => {
  it('opens each line on the console page that does its step', async () => {
    const opened = await openLinks();

    expect(opened).toEqual([
      '/admin/libraries',
      '/admin/modules',
      '/admin/users',
      '/admin/backup',
      '/admin/general',
      '/admin/import',
    ]);
  });

  it('names the way in after the step, and takes a line off the list beside it', async () => {
    await openLinks();

    expect(screen.getByRole('link', { name: 'Modules' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove Modules from the list' })).toBeTruthy();
  });

  it('opens each line where the shell sends it, told the setup that left it', async () => {
    const opened = await openLinks(wizardStep);

    expect(opened[0]).toBe('/setup?step=media&start=bring');
    expect(opened[2]).toBe('/setup?step=people&start=bring');
  });
});
