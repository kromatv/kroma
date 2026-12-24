// @vitest-environment jsdom
import type { ModulePlaces } from '@kromatv/client/modules';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { PlacesList } from '#admin/features/modules/module-places-list.component';
import { ConsoleStage, offlineClient } from '#admin/shared/platform/console.fixture';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const HOME = { point: 'home-row' };

const installed = (id: string, name: string, extra: Partial<AdminModule>): AdminModule => ({
  id,
  name,
  version: '1.0.0',
  schemaVersion: 3,
  enabled: true,
  removable: true,
  running: true,
  hasSidecar: true,
  ...extra,
});

const MODULES = [
  installed('tv.x.picks', 'Picks', { contributes: [HOME] }),
  installed('tv.x.friends', 'Friends', { contributes: [HOME], ui: { 'title.actions': [] } }),
  installed('tv.x.off', 'Off', { contributes: [HOME], enabled: false }),
];

function drawn(places: ModulePlaces['places'], modules: AdminModule[] = MODULES) {
  const client = offlineClient();
  vi.spyOn(client.modules, 'places').mockResolvedValue({ places });
  const arrange = vi
    .spyOn(client.modules, 'arrangePlaces')
    .mockImplementation((next) => Promise.resolve({ places: next }));
  render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <ConsoleStage client={client}>
        <PlacesList modules={modules} />
      </ConsoleStage>
    </KitProvider>,
  );
  return arrange;
}

function press(label: string, at = 0) {
  clearPressGuard();
  const control = screen.getAllByLabelText(label)[at];
  if (control) {
    fireEvent.click(control);
  }
}

it('lists each place an enabled module fills, its modules in the order the admin set', async () => {
  drawn({
    'home-row': { order: ['tv.x.friends'], hidden: [] },
    'title.actions': { order: [], hidden: ['tv.x.friends'] },
  });

  await screen.findByText('Rows on the home page');

  expect(screen.getByText('More menu of a film or show')).toBeTruthy();
  expect(screen.queryAllByText(/^(Picks|Friends|Off)$/).map((node) => node.textContent)).toEqual([
    'Friends',
    'Picks',
    'Friends',
  ]);
  expect(
    screen.getAllByLabelText('Show Friends here').map((node) => node.getAttribute('aria-checked')),
  ).toEqual(['true', 'false']);
});

it('saves a moved module in its new place, keeping the rank of one switched off', async () => {
  const arrange = drawn({ 'home-row': { order: ['tv.x.off'], hidden: [] } });
  await screen.findByText('Rows on the home page');

  press('More actions');
  press('Move Picks down');

  await waitFor(() =>
    expect(arrange).toHaveBeenCalledWith({
      'home-row': { order: ['tv.x.friends', 'tv.x.picks', 'tv.x.off'], hidden: [] },
    }),
  );
});

it('hides a module from one place and shows it there again', async () => {
  const arrange = drawn({});
  await screen.findByText('More menu of a film or show');

  press('Show Friends here', 1);
  await waitFor(() =>
    expect(arrange).toHaveBeenLastCalledWith({
      'title.actions': { order: [], hidden: ['tv.x.friends'] },
    }),
  );
  press('Show Friends here', 1);

  await waitFor(() =>
    expect(arrange).toHaveBeenLastCalledWith({ 'title.actions': { order: [], hidden: [] } }),
  );
});

it('says why a change was not saved', async () => {
  const arrange = drawn({});
  arrange.mockRejectedValue(new Error('The server refused'));
  await screen.findByText('Rows on the home page');

  press('Show Picks here');

  expect(await screen.findByText('The server refused')).toBeTruthy();
});

it('says so when no enabled module adds anything', async () => {
  drawn({}, [installed('tv.x.off', 'Off', { contributes: [HOME], enabled: false })]);

  expect(await screen.findByText('No enabled module adds anything to the app.')).toBeTruthy();
});
