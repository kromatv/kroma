// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ModuleNetwork } from '#admin/features/modules/module-network.component';
import { flowOf, RULES_VIEW } from '#admin/shared/network/network.fixture';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';

const NOTHING = 'No connection since the server started.';

afterEach(cleanup);

function show(flows: ReturnType<typeof flowOf>[]) {
  const client = answeringClient({
    '/admin/network/flows': { flows, total: flows.length },
    '/admin/network/rules': RULES_VIEW,
  });
  render(
    <ConsoleStage client={client} user={null}>
      <ModuleNetwork id="tv.kroma.torrents" />
    </ConsoleStage>,
  );
}

it('says a module that reached nothing made no connection', async () => {
  show([]);

  expect(await screen.findByText(NOTHING)).toBeTruthy();
});

it('lists the one connection a module made', async () => {
  show([flowOf({ caller: 'tv.kroma.torrents', host: 'tracker.example.test' })]);

  expect(await screen.findByText(/tracker\.example\.test/)).toBeTruthy();
  expect(screen.queryByText(NOTHING)).toBeNull();
});
