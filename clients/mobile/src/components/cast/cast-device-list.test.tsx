// @vitest-environment jsdom

import { CastNowPlaying, CastReceiver } from '@kromatv/client/cast';
import { MediaItem } from '@kromatv/client/media';
import type { Cast } from '@kromatv/ui';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';

const hold = vi.hoisted((): { cast: Cast | null } => ({ cast: null }));

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => {
    if (!hold.cast) {
      throw new Error('the test gave no cast session');
    }
    return hold.cast;
  },
}));
vi.mock('@kromatv/app', () => ({ CheckPrompt: () => null }));
vi.mock('#mobile/components/ui', () => ({
  SheetTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({ useClient: () => ({}) }));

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

function playing(title: string): CastNowPlaying {
  const item = MediaItem.parse({
    id: 'it1',
    title,
    kind: 'movie',
    year: null,
    library: 'lib',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    container: 'mkv',
    durationMs: null,
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    files: [],
  });
  return CastNowPlaying.parse({ item, positionMs: 0, durationMs: 600_000, state: 'playing' });
}

function list(receivers: CastReceiver[], more?: ReactNode) {
  hold.cast = {
    receivers,
    waking: null,
    wakingNeedsPower: false,
    pairable: [],
    active: null,
    available: receivers.length > 0,
    position: () => 0,
    select: vi.fn(),
    playOn: vi.fn(async () => null),
    send: vi.fn(async () => null),
    error: null,
  };
  render(<CastDeviceList onPick={vi.fn()} more={more} />);
}

afterEach(cleanup);

describe('the cast device list', () => {
  it('says what a ready Google Cast device is, since it has no account to name', () => {
    list([receiver({})]);

    expect(screen.getByText('Living room')).toBeTruthy();
    expect(screen.getByText('cast.googleCastHint')).toBeTruthy();
  });

  it('names the title a Google Cast device plays', () => {
    list([receiver({ nowPlaying: playing('Dune') })]);

    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('still names the account of a ready KROMA television', () => {
    list([receiver({ id: 'tv-salon-01', name: 'Salon', platform: 'Tizen', username: 'alice' })]);

    expect(screen.getByText('alice · cast.idle')).toBeTruthy();
  });

  it('lists a row of the caller after the televisions and keeps looking for more', () => {
    list([], <p>AirPlay</p>);

    expect(screen.getByText('AirPlay')).toBeTruthy();
    expect(screen.getByText('cast.searching')).toBeTruthy();
    expect(screen.queryByText('cast.noDevices')).toBeNull();
  });

  it('says no television is there when the roster is empty and nothing else is listed', () => {
    list([]);

    expect(screen.getByText('cast.noDevices')).toBeTruthy();
  });
});
