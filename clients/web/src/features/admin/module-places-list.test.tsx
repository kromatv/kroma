// @vitest-environment jsdom
import type { ModulePlaces } from '@kromatv/client/modules';
import { createQueryClient } from '@kromatv/client/query';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { AdminModule } from '#web/features/admin/module-api';
import { PlacesList } from '#web/features/admin/module-places-list.component';
import { createWebRuntime } from '#web/shared/lib/api';
import { WebRuntimeProvider } from '#web/shared/lib/web-runtime';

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
  const runtime = createWebRuntime({
    client: createQueryClient({ baseUrl: 'http://kroma.test', authToken: 't' }),
  });
  vi.spyOn(runtime.client.modules, 'places').mockResolvedValue({ places });
  const arrange = vi
    .spyOn(runtime.client.modules, 'arrangePlaces')
    .mockImplementation(async (next) => ({ places: next }));
  render(
    <QueryClientProvider client={runtime.queryClient}>
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <WebRuntimeProvider value={runtime}>
            <PlacesList modules={modules} />
          </WebRuntimeProvider>
        </I18nProvider>
      </KitProvider>
    </QueryClientProvider>,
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
