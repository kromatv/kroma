// @vitest-environment jsdom

import { CastReceiver } from '@kromatv/client/cast';
import type { Cast } from '@kromatv/ui';
import { KromaApiError } from '@kromatv/client';
import { HandoffHandle } from '@kromatv/client/handoff';
import type { DiscoveredTv, GrantResult } from '@kromatv/core';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { deferred } from '#mobile/lib/deferred.fixture';
import { filmPlaying, television } from './television.fixture';

const hold = vi.hoisted((): { cast: Cast | null } => ({ cast: null }));
const grant = vi.hoisted(() => vi.fn<(handle: string, proofs: object) => Promise<void>>());

interface PromptProps {
  device: DiscoveredTv;
  onGrant: (device: DiscoveredTv, check: string) => Promise<GrantResult>;
  onCancel: () => void;
}

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => {
    if (!hold.cast) {
      throw new Error('the test gave no cast session');
    }
    return hold.cast;
  },
}));
vi.mock('@kromatv/app', () => ({
  CheckPrompt: ({ device, onGrant, onCancel }: Readonly<PromptProps>) => (
    <form aria-label={`code of ${device.name}`}>
      <button type="button" onClick={() => onGrant(device, 'AB123')}>
        send the code
      </button>
      <button type="button" onClick={onCancel}>
        cancel
      </button>
    </form>
  ),
}));
vi.mock('#mobile/components/ui', () => ({
  SheetTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({ useClient: () => ({ handoff: { grant } }) }));

const { CastDeviceList } = await import('./cast-device-list.component');

function receiver(over: Partial<z.input<typeof CastReceiver>>): CastReceiver {
  return CastReceiver.parse({
    id: 'googlecast.living-room',
    name: 'Living room',
    platform: 'googlecast',
    username: '',
    network: 'LAN',
    ...over,
  });
}

interface Listed extends Partial<Pick<Cast, 'receivers' | 'pairable' | 'active'>> {
  more?: ReactNode;
  offerLocal?: boolean;
}

function list({ receivers = [], pairable = [], active = null, ...props }: Listed) {
  const onPick = vi.fn();
  hold.cast = {
    receivers,
    waking: null,
    wakingNeedsPower: false,
    pairable,
    active,
    available: receivers.length > 0,
    position: () => 0,
    select: vi.fn(),
    playOn: vi.fn(async () => null),
    send: vi.fn(async () => null),
    error: null,
  };
  render(<CastDeviceList onPick={onPick} {...props} />);
  return onPick;
}

const attic = (over: Partial<DiscoveredTv> = {}): DiscoveredTv => ({
  handle: HandoffHandle.parse('attic-handle'),
  name: 'Attic',
  platform: 'Tizen',
  check: '',
  confirmRequired: false,
  via: 'lan',
  ...over,
});

const prompt = () => screen.queryByRole('form', { name: 'code of Attic' });

const refusal = (status: number) => new KromaApiError(status, 'refused');

const SALON = television();

afterEach(() => {
  cleanup();
  grant.mockReset();
});

describe('the cast device list', () => {
  it('says what a ready Google Cast device is, since it has no account to name', () => {
    list({ receivers: [receiver({})] });

    expect(screen.getByText('Living room')).toBeTruthy();
    expect(screen.getByText('cast.googleCastHint')).toBeTruthy();
  });

  it('names the title a Google Cast device plays', () => {
    list({ receivers: [receiver({ nowPlaying: filmPlaying() })] });

    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('still names the account of a ready KROMA television', () => {
    list({ receivers: [SALON] });

    expect(screen.getByText('alice · cast.idle')).toBeTruthy();
  });

  it('lists a row of the caller after the televisions and keeps looking for more', () => {
    list({ more: <p>AirPlay</p> });

    expect(screen.getByText('AirPlay')).toBeTruthy();
    expect(screen.getByText('cast.searching')).toBeTruthy();
    expect(screen.queryByText('cast.noDevices')).toBeNull();
  });

  it('says no television is there when the roster is empty and nothing else is listed', () => {
    list({});

    expect(screen.getByText('cast.noDevices')).toBeTruthy();
  });

  it('hands back the television pressed', () => {
    const onPick = list({ receivers: [SALON] });

    fireEvent.click(screen.getByText('Salon'));

    expect(onPick).toHaveBeenCalledExactlyOnceWith('tv-salon-01');
  });

  it('plays here on a press of this device, chosen while no television is', () => {
    const onPick = list({ receivers: [SALON] });

    fireEvent.click(screen.getByText('cast.thisDevice'));

    expect(screen.getByText('cast.playHere')).toBeTruthy();
    expect(document.querySelectorAll('.tabler-icon-check')).toHaveLength(1);
    expect(onPick).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('offers to leave the television being driven', () => {
    list({ receivers: [SALON], active: SALON });

    expect(screen.getByText('cast.disconnect')).toBeTruthy();
    expect(screen.queryByText('cast.playHere')).toBeNull();
  });

  it('leaves this device out where it means nothing', () => {
    list({ receivers: [SALON], offerLocal: false });

    expect(screen.queryByText('cast.thisDevice')).toBeNull();
  });
});

describe('a television nobody is signed in on', () => {
  it('shows the code it prints, so it can be told from another', () => {
    list({ pairable: [attic({ check: 'AB123' })] });

    expect(screen.getByText('cast.signInThisTv')).toBeTruthy();
    expect(screen.getByText('AB123')).toBeTruthy();
    expect(screen.queryByText('cast.noDevices')).toBeNull();
  });

  it('signs in on a press, and is spent', async () => {
    const { promise, resolve } = deferred();
    grant.mockReturnValue(promise);
    list({ pairable: [attic({ check: 'AB123', proof: 'seen-on-the-link' })] });

    fireEvent.click(screen.getByText('Attic'));
    const during = screen.queryByText('handoff.connecting');
    await act(async () => {
      resolve();
      await promise;
    });
    fireEvent.click(screen.getByText('Attic'));

    expect(during).toBeTruthy();
    expect(screen.getByText('handoff.rowDone')).toBeTruthy();
    expect(screen.queryByText('AB123')).toBeNull();
    expect(grant).toHaveBeenCalledExactlyOnceWith('attic-handle', {
      proof: 'seen-on-the-link',
      check: undefined,
    });
  });

  it('is asked once however fast it is pressed', () => {
    grant.mockReturnValue(new Promise(() => undefined));
    list({ pairable: [attic()] });

    fireEvent.click(screen.getByText('Attic'));
    fireEvent.click(screen.getByText('Attic'));

    expect(grant).toHaveBeenCalledOnce();
  });

  it('leaves the next one to be signed in once it ended', async () => {
    grant.mockRejectedValueOnce(refusal(410)).mockResolvedValueOnce();
    const cellar = attic({ handle: HandoffHandle.parse('cellar-handle'), name: 'Cellar' });
    list({ pairable: [attic(), cellar] });

    fireEvent.click(screen.getByText('Attic'));
    await screen.findByText('handoff.gone');
    fireEvent.click(screen.getByText('Cellar'));

    expect(await screen.findByText('handoff.rowDone')).toBeTruthy();
    expect(screen.queryByText('handoff.gone')).toBeNull();
  });

  it('is asked for its code first when it is known to want one', async () => {
    grant.mockResolvedValue();
    list({ pairable: [attic({ confirmRequired: true })] });

    fireEvent.click(screen.getByText('Attic'));
    const asked = prompt();
    fireEvent.click(screen.getByText('send the code'));

    expect(asked).toBeTruthy();
    expect(await screen.findByText('handoff.rowDone')).toBeTruthy();
    expect(grant).toHaveBeenCalledExactlyOnceWith('attic-handle', {
      proof: undefined,
      check: 'AB123',
    });
  });

  it('is asked for its code when the server turns out to want one', async () => {
    grant.mockRejectedValue(refusal(400));
    list({ pairable: [attic()] });

    fireEvent.click(screen.getByText('Attic'));

    await waitFor(() => expect(prompt()).toBeTruthy());
  });

  it('keeps asking after a wrong code', async () => {
    grant.mockRejectedValue(refusal(403));
    list({ pairable: [attic({ confirmRequired: true })] });
    fireEvent.click(screen.getByText('Attic'));

    await act(async () => fireEvent.click(screen.getByText('send the code')));

    expect(prompt()).toBeTruthy();
  });

  it('is a row to press again once the code is given up', () => {
    list({ pairable: [attic({ confirmRequired: true })] });
    fireEvent.click(screen.getByText('Attic'));

    fireEvent.click(screen.getByText('cancel'));

    expect(prompt()).toBeNull();
    expect(screen.getByText('cast.signInThisTv')).toBeTruthy();
  });

  it.each([
    ['gone', refusal(410)],
    ['gone', new TypeError('Network request failed')],
    ['checkTooMany', refusal(429)],
  ])('says %s when that is how it ended, the prompt closed', async (ending, cause) => {
    grant.mockRejectedValue(cause);
    list({ pairable: [attic({ confirmRequired: true })] });
    fireEvent.click(screen.getByText('Attic'));

    fireEvent.click(screen.getByText('send the code'));

    expect(await screen.findByText(`handoff.${ending}`)).toBeTruthy();
    expect(prompt()).toBeNull();
  });
});
