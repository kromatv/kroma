// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { useSetupChecklist } from '#admin/features/setup/use-setup-checklist.hook';

function account(permissions: string[]) {
  return User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });
}

const OWNER = account(['settings.manage']);

function ended(checklist: string[]) {
  return { setup: { start: 'fresh', step: 'media', reached: 'media', ended: true, checklist } };
}

async function settled(work: Promise<unknown> = Promise.resolve()) {
  await act(async () => {
    await work;
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

async function renderChecklist(
  answers: Readonly<Record<string, unknown>>,
  user: User = OWNER,
  heard: string[] = [],
) {
  const client = answeringClient(answers, heard);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ConsoleStage client={client} user={user}>
      {children}
    </ConsoleStage>
  );
  const rendered = renderHook(() => useSetupChecklist(), { wrapper });
  await settled();
  return rendered;
}

describe('the dashboard checklist', () => {
  it('holds one line per step the setup left', async () => {
    const { result } = await renderChecklist({ 'GET /admin/setup': ended(['media', 'people']) });

    expect(result.current.setup?.checklist).toEqual(['media', 'people']);
  });

  it('loses a line the owner dismissed', async () => {
    const { result } = await renderChecklist({
      'GET /admin/setup': ended(['media', 'people']),
      'POST /admin/setup/dismiss/people': ended(['media']),
    });

    await settled(result.current.dismiss('people'));

    expect(result.current.setup?.checklist).toEqual(['media']);
  });

  it('is gone once its last line is dismissed', async () => {
    const { result } = await renderChecklist({
      'GET /admin/setup': ended(['people']),
      'POST /admin/setup/dismiss/people': ended([]),
    });

    await settled(result.current.dismiss('people'));

    expect(result.current.setup).toBeNull();
  });

  it('is absent on a server whose owner came before the setup', async () => {
    const { result } = await renderChecklist({ 'GET /admin/setup': { setup: null } });

    expect(result.current.setup).toBeNull();
  });

  it('is never asked for by an account that does not manage the server', async () => {
    const heard: string[] = [];

    await renderChecklist({ 'GET /admin/setup': ended(['media']) }, account(['playback']), heard);

    expect(heard).toEqual([]);
  });
});
