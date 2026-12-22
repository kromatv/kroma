// @vitest-environment jsdom

import { DeviceId } from '@kromatv/client';
import type { Cast } from '@kromatv/ui';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { castSession, receiver } from '#web/shared/lib/cast/cast.fixture';
import {
  pageHost,
  PageProviders,
  press,
  settled,
} from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const hold = vi.hoisted((): { cast: Partial<Cast> } => ({ cast: {} }));

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => castSession(hold.cast),
}));

const { CastPicker, castPicker } = await import('./cast-picker.component');

const SALON = receiver({ id: 'tv-salon-01', name: 'Salon' });
const CHAMBRE = receiver({ id: 'tv-chambre-1', name: 'Chambre' });

async function ask(cast: Partial<Cast>, props?: Parameters<typeof castPicker>[0]) {
  hold.cast = cast;
  pageHost.render(
    <PageProviders runtime={createWebTestRuntime({})}>
      <CastPicker />
    </PageProviders>,
  );
  const answered = vi.fn();
  await act(() => {
    void castPicker(props).then(answered);
    return settled();
  });
  return answered;
}

const selected = () =>
  screen.queryAllByRole('option', { selected: true }).map((row) => row.textContent);

afterEach(() => {
  cleanup();
});

describe('asking which screen to play on', () => {
  it('answers the television that is pressed', async () => {
    const answered = await ask({ receivers: [SALON, CHAMBRE] });

    await press(/Chambre/, 'option');

    expect(answered).toHaveBeenCalledExactlyOnceWith(DeviceId.parse('tv-chambre-1'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('marks the television that is playing', async () => {
    await ask({ receivers: [SALON, CHAMBRE], active: SALON }, { offerLocal: true });

    expect(selected()).toEqual([expect.stringContaining('Salon')]);
  });

  it('offers this device only where the caller can play here', async () => {
    await ask({ receivers: [SALON] });

    expect(screen.queryByText('This device')).toBeNull();
  });

  it('answers null for this device, which is marked while no television plays', async () => {
    const answered = await ask({ receivers: [SALON] }, { offerLocal: true });
    expect(selected()).toEqual([expect.stringContaining('This device')]);

    await press(/This device/, 'option');

    expect(answered).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('says there is no television, and still offers this device', async () => {
    await ask({}, { offerLocal: true });

    expect(screen.getByText('No TV available')).toBeTruthy();
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('draws no list when there is nothing to pick', async () => {
    await ask({});

    expect(screen.getByText('No TV available')).toBeTruthy();
    expect(screen.queryByRole('option')).toBeNull();
  });

  it('hands over to AirPlay, which answers with no screen', async () => {
    const show = vi.fn();
    const answered = await ask({}, { airPlay: { active: false, show } });
    expect(screen.queryByText('No TV available')).toBeNull();

    await press(/AirPlay/, 'option');

    expect(show).toHaveBeenCalledOnce();
    expect(answered).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it('answers with no screen when it is closed', async () => {
    const answered = await ask({ receivers: [SALON] });

    await act(() => {
      fireEvent.keyDown(document.body, { key: 'Escape' });
      return settled();
    });

    expect(answered).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});
