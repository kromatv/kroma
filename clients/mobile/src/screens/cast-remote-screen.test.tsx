// @vitest-environment jsdom

import { CastReceiver } from '@kromatv/client/cast';
import { DeviceId } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { openScreen, resetSignedInPhone, signedInPhone } from './signed-in-phone.fixture';

const cast = vi.hoisted(() => {
  const active: { current: CastReceiver | null } = { current: null };
  return { active, send: vi.fn(async () => null), select: vi.fn(), position: () => 61_400 };
});

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => ({ ...cast, active: cast.active.current }),
  useCastPosition: () => 61_400,
}));
vi.mock('expo-router', () => ({ useRouter: () => signedInPhone.router }));
vi.mock('expo-image', () => ({
  Image: ({ source }: { source: { uri: string } }) => <img src={source.uri} alt="artwork" />,
}));
vi.mock(
  'react-native-safe-area-context',
  async () => (await import('./signed-in-phone.fixture')).safeAreaStub,
);
vi.mock(
  '@gorhom/bottom-sheet',
  async () => (await import('./signed-in-phone.fixture')).bottomSheetStub,
);
vi.mock('#mobile/lib/i18n', async () => (await import('./signed-in-phone.fixture')).i18nStub);
vi.mock('#mobile/lib/session', () => ({
  useClient: () => signedInPhone.client,
  useSession: () => ({ user: null }),
}));
vi.mock('#mobile/player/scrub-bar.component', () => ({
  ScrubBar: ({ buffered, onSeek }: { buffered: number; onSeek: (at: number) => void }) => (
    <button type="button" onClick={() => onSeek(90.0004)}>{`held up to ${buffered}`}</button>
  ),
}));
vi.mock('#mobile/components/cast/cast-device-list.component', () => ({
  CastDeviceList: ({ onPick }: { onPick: (id: DeviceId | null) => void }) => (
    <>
      <button type="button" onClick={() => onPick(DeviceId.parse('tv-kitchen-01'))}>
        Kitchen
      </button>
      <button type="button" onClick={() => onPick(null)}>
        This phone
      </button>
    </>
  ),
}));

const { default: CastRemote } = await import('../app/(app)/cast');

const television = (over: Record<string, unknown> = {}) =>
  CastReceiver.parse({
    id: 'tv-salon-01',
    name: 'Salon',
    platform: 'webos',
    username: 'Ana',
    network: 'LAN',
    ...over,
  });

const playing = (item: MediaItem, over: Record<string, unknown> = {}) => {
  cast.active.current = television({
    nowPlaying: { item, positionMs: 61_400, durationMs: 120_000, state: 'playing', ...over },
  });
};

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  resetSignedInPhone();
  cast.active.current = null;
  cast.send.mockClear();
  cast.select.mockClear();
});

describe('the remote with no television', () => {
  it('says that none is connected', () => {
    openScreen(<CastRemote />);

    expect(screen.getByText('cast.remote')).toBeTruthy();
    expect(screen.getByText('cast.noDevices')).toBeTruthy();
  });

  it('goes back from its header', () => {
    openScreen(<CastRemote />);

    fireEvent.click(screen.getAllByRole('button')[0] ?? document.body);

    expect(signedInPhone.router.back).toHaveBeenCalledTimes(1);
  });
});

describe('the remote of a television that plays nothing', () => {
  beforeEach(() => {
    cast.active.current = television();
  });

  it('names the television and whose it is', () => {
    openScreen(<CastRemote />);

    expect(screen.getByText('cast.connectedTo Salon · Ana')).toBeTruthy();
    expect(screen.getByText('cast.idleHint Salon')).toBeTruthy();
  });

  it('lets go of it and goes back', () => {
    openScreen(<CastRemote />);

    fireEvent.click(screen.getByText('cast.disconnect'));

    expect(cast.select).toHaveBeenCalledWith(null);
    expect(signedInPhone.router.back).toHaveBeenCalledTimes(1);
    expect(cast.send).not.toHaveBeenCalled();
  });
});

describe('the remote of a television that plays', () => {
  it('shows what plays, how far it is and how long is left', () => {
    playing(episodeOf('office'), { bufferedMs: 80_000 });

    openScreen(<CastRemote />);

    expect(screen.getByText('cast.playingOn Salon · Ana')).toBeTruthy();
    expect(screen.getByText('The Dundies')).toBeTruthy();
    expect(screen.getByText('The Office')).toBeTruthy();
    expect(screen.getByText('1:01')).toBeTruthy();
    expect(screen.getByText('-0:58')).toBeTruthy();
    expect(screen.getByText('held up to 80')).toBeTruthy();
  });

  it('gives no time left while the television does not know the length', () => {
    playing(movie([]), { durationMs: null });

    openScreen(<CastRemote />);

    expect(screen.getByText('1:01')).toBeTruthy();
    expect(screen.queryByText(/^-/)).toBeNull();
  });

  it.each([
    ['held up to 0', { type: 'seek', positionMs: 90_000 }],
    ['player.back10', { type: 'skip', deltaMs: -10_000 }],
    ['player.fwd10', { type: 'skip', deltaMs: 10_000 }],
    ['player.pause', { type: 'togglePlay' }],
    ['player.nextEpisode', { type: 'skipNext' }],
  ])('sends the television what %s asks', (name, command) => {
    playing(episodeOf('office'));
    openScreen(<CastRemote />);

    press(name);

    expect(cast.send).toHaveBeenCalledWith(command);
  });

  it('offers to play again once paused, and no next episode for a film', () => {
    playing(movie([]), { state: 'paused' });

    openScreen(<CastRemote />);

    expect(screen.getByRole('button', { name: 'player.play' })).toBeTruthy();
    expect(screen.queryByText('player.nextEpisode')).toBeNull();
  });

  it('draws the transport at the size of the full player', () => {
    playing(movie([]));

    openScreen(<CastRemote />);

    expect(getComputedStyle(screen.getByRole('button', { name: 'player.pause' })).width).toBe(
      '72px',
    );
  });

  it('keeps the pause in reach while the television waits for the network', () => {
    playing(movie([]), { state: 'buffering' });
    openScreen(<CastRemote />);

    press('player.pause');

    expect(cast.send).toHaveBeenCalledWith({ type: 'togglePlay' });
  });

  it('stops the television, lets go of it and goes back', () => {
    playing(movie([]));
    openScreen(<CastRemote />);

    fireEvent.click(screen.getByText('cast.stop'));

    expect(cast.send).toHaveBeenCalledWith({ type: 'stop' });
    expect(cast.select).toHaveBeenCalledWith(null);
    expect(signedInPhone.router.back).toHaveBeenCalledTimes(1);
  });

  it('carries on here from the second the television was at', () => {
    playing(movie([]));
    openScreen(<CastRemote />);

    fireEvent.click(screen.getByText('cast.continueHere'));

    expect(cast.send).toHaveBeenCalledWith({ type: 'stop' });
    expect(cast.select).toHaveBeenCalledWith(null);
    expect(signedInPhone.router.replace).toHaveBeenCalledWith('/player/i1?start=61');
  });

  it('carries on here in the room of the television, which nothing stops', () => {
    playing(movie([]), { roomId: 'room-1' });
    openScreen(<CastRemote />);

    fireEvent.click(screen.getByText('cast.continueHere'));

    expect(cast.send).not.toHaveBeenCalled();
    expect(cast.select).toHaveBeenCalledWith(null);
    expect(signedInPhone.router.replace).toHaveBeenCalledWith('/player/i1?room=room-1');
  });
});

describe('the sheets of the remote', () => {
  const AUDIO = [
    { index: 1, label: 'French' },
    { index: 2, label: 'English' },
  ];

  it('moves to another television', () => {
    cast.active.current = television();
    openScreen(<CastRemote />);

    fireEvent.click(screen.getByText('cast.connectedTo Salon · Ana'));
    press('Kitchen');

    expect(cast.select).toHaveBeenCalledWith('tv-kitchen-01');
    expect(signedInPhone.router.back).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('goes back once the phone is picked instead of a television', () => {
    cast.active.current = television();
    openScreen(<CastRemote />);

    fireEvent.click(screen.getByText('cast.connectedTo Salon · Ana'));
    press('This phone');

    expect(cast.select).toHaveBeenCalledWith(null);
    expect(signedInPhone.router.back).toHaveBeenCalledTimes(1);
  });

  it('changes the audio track to the one picked', () => {
    playing(movie([]), { audioTracks: AUDIO, audioIndex: 1 });
    openScreen(<CastRemote />);

    fireEvent.click(screen.getByText('player.audioTrack'));
    const sheet = within(screen.getByRole('dialog'));
    const ticked = sheet.getAllByRole('button').map((row) => row.querySelector('svg') !== null);
    fireEvent.click(sheet.getByText('English'));

    expect(ticked).toEqual([true, false]);
    expect(cast.send).toHaveBeenCalledWith({ type: 'setAudio', index: 2 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('names the tracks the television plays', () => {
    playing(movie([]), { audioTracks: AUDIO, audioIndex: 2, subtitles: AUDIO.slice(0, 1) });

    openScreen(<CastRemote />);

    expect(screen.getByRole('button', { name: 'player.audioTrack: English' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'player.subtitles: player.subtitlesOff' }),
    ).toBeTruthy();
  });

  it('offers no choice of one audio track, nor of no subtitles', () => {
    playing(movie([]), { audioTracks: AUDIO.slice(0, 1) });

    openScreen(<CastRemote />);

    expect(screen.queryByText('player.audioTrack')).toBeNull();
    expect(screen.queryByText('player.subtitles')).toBeNull();
  });

  it.each([
    ['French', 1],
    ['player.subtitlesOff', null],
  ])('sets the subtitles to %s', (label, index) => {
    playing(movie([]), { subtitles: AUDIO, subtitleIndex: 2 });
    openScreen(<CastRemote />);

    fireEvent.click(screen.getByText('player.subtitles'));
    fireEvent.click(within(screen.getByRole('dialog')).getByText(label));

    expect(cast.send).toHaveBeenCalledWith({ type: 'setSubtitle', index });
  });
});
