// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TreatmentsStatus } from './treatments-status.component';

const seen = vi.hoisted(() => ({ reprocess: vi.fn() }));

vi.mock('#web/shared/lib/auth', () => ({
  useAuth: () => ({ client: { pipeline: { reprocessSubject: seen.reprocess } } }),
}));

const inputHost = createInputTestHost();

const TREATMENTS = [
  { key: 'probe', status: 'done' },
  { key: 'markers', status: 'running' },
  { key: 'embed', status: 'failed', error: 'model missing' },
  { key: 'subtitles', status: 'pending' },
];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function show(kind: 'item' | 'show', onChanged = vi.fn()) {
  inputHost.render(
    <I18nProvider locale="en">
      <KitProvider>
        <TreatmentsStatus kind={kind} id="t1" treatments={TREATMENTS} onChanged={onChanged} />
      </KitProvider>
    </I18nProvider>,
  );
  return onChanged;
}

async function open() {
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name: 'Treatments' }));
  return screen.findByRole('dialog');
}

it('names each treatment, its status and why it failed in the popup', async () => {
  show('item');

  const popup = await open();

  expect(within(popup).getByText('Media')).toBeTruthy();
  expect(within(popup).getByText('In progress')).toBeTruthy();
  expect(within(popup).getByText('Failed')).toBeTruthy();
  expect(within(popup).getByText('model missing')).toBeTruthy();
});

it.each(['item', 'show'] as const)('reprocesses a %s and says it changed', async (kind) => {
  seen.reprocess.mockResolvedValue(undefined);
  const onChanged = show(kind);
  const popup = await open();

  inputHost.clearPressGuard();
  fireEvent.click(within(popup).getByRole('button', { name: 'Reprocess' }));

  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(seen.reprocess).toHaveBeenCalledWith(kind, 't1');
});
