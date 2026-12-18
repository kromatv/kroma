// @vitest-environment jsdom

import { DeviceId } from '@kromatv/client';
import { ItemId } from '@kromatv/client/media';
import { type Cast, type CastFailure, I18nProvider } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { castSession, receiver } from '#web/shared/lib/cast/cast.fixture';
import { usePlayOnTv } from './play-on-tv.hook';

const hold = vi.hoisted((): { cast: Cast | null } => ({ cast: null }));
const picker = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => {
    if (!hold.cast) {
      throw new Error('the test gave no cast session');
    }
    return hold.cast;
  },
}));
vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  toast,
}));
vi.mock('#web/shared/ui/cast/cast-picker.component', () => ({ castPicker: picker }));

const inputHost = createInputTestHost();
const ITEM = ItemId.parse('it1');

const tv = (id: string) => receiver({ id: DeviceId.parse(id), name: id });

function setCast(over: Partial<Cast>) {
  hold.cast = castSession({
    playOn: vi.fn(async () => null),
    ...over,
  });
  return hold.cast;
}

function PlayOnTv() {
  const play = usePlayOnTv(ITEM);
  return play ? <Button label="Play on TV" onPress={() => void play()} /> : null;
}

function show() {
  return inputHost.render(
    <I18nProvider locale="en">
      <PlayOnTv />
    </I18nProvider>,
  );
}

function press() {
  fireEvent.click(screen.getByRole('button', { name: 'Play on TV' }));
}

beforeEach(() => {
  inputHost.clearPressGuard();
  picker.mockReset();
  toast.mockReset();
});
afterEach(cleanup);

describe('playing a title on a television', () => {
  it('is not offered while no television is available', () => {
    setCast({ available: false });

    const { container } = show();

    expect(container.querySelector('button')).toBeNull();
  });

  it('plays on the only television without asking', async () => {
    const cast = setCast({ receivers: [tv('tv-salon-01')] });
    show();

    press();

    await waitFor(() =>
      expect(cast.playOn).toHaveBeenCalledWith(DeviceId.parse('tv-salon-01'), ITEM),
    );
    expect(picker).not.toHaveBeenCalled();
  });

  it('plays on the television picked when there are several', async () => {
    const cast = setCast({ receivers: [tv('tv-salon-01'), tv('tv-salon-02')] });
    picker.mockResolvedValue(DeviceId.parse('tv-salon-02'));
    show();

    press();

    await waitFor(() =>
      expect(cast.playOn).toHaveBeenCalledWith(DeviceId.parse('tv-salon-02'), ITEM),
    );
  });

  it('does nothing when the picker is dismissed', async () => {
    const cast = setCast({ receivers: [tv('tv-salon-01'), tv('tv-salon-02')] });
    picker.mockResolvedValue(undefined);
    show();

    press();

    await waitFor(() => expect(picker).toHaveBeenCalled());
    expect(cast.playOn).not.toHaveBeenCalled();
  });

  it('goes straight to the browser chooser when Google Cast is the only choice', async () => {
    const googleCast = receiver({
      id: DeviceId.parse('googlecast.browser'),
      platform: 'googlecast',
    });
    const cast = setCast({ receivers: [googleCast] });
    show();

    press();

    await waitFor(() => expect(cast.playOn).toHaveBeenCalledWith(googleCast.id, ITEM));
    expect(picker).not.toHaveBeenCalled();
  });

  it('says nothing when the person closes the Google Cast chooser', async () => {
    const cast = setCast({
      receivers: [receiver({ id: DeviceId.parse('googlecast.browser'), platform: 'googlecast' })],
      playOn: vi.fn(async (): Promise<CastFailure> => 'cast.notChosen'),
    });
    show();

    press();

    await waitFor(() => expect(cast.playOn).toHaveBeenCalled());
    await Promise.resolve();
    expect(toast).not.toHaveBeenCalled();
  });

  it('tells the person when the television cannot be reached', async () => {
    setCast({ receivers: [tv('tv-salon-01')], playOn: vi.fn(async () => 'cast.gone' as const) });
    show();

    press();

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith({ message: 'That device is no longer available' }),
    );
  });
});
