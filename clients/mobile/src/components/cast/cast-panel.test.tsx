// @vitest-environment jsdom

import { DeviceId } from '@kromatv/client';
import type { CastFailure } from '@kromatv/ui';
import { MediaItem } from '@kromatv/client/media';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const hold = vi.hoisted(() => {
  const picker: { current: ((id: DeviceId | null) => void) | null } = { current: null };
  return { playOn: vi.fn(async (): Promise<CastFailure | null> => null), picker };
});

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => ({ playOn: hold.playOn }),
}));
vi.mock('#mobile/player/player-panel.component', () => ({
  PlayerPanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('#mobile/components/cast/cast-device-list.component', () => ({
  CastDeviceList: ({
    onPick,
    more,
  }: {
    onPick: (id: DeviceId | null) => void;
    more?: ReactNode;
  }) => {
    hold.picker.current = onPick;
    return <div>{more}</div>;
  },
}));
vi.mock('#mobile/components/cast/airplay-picker-row.component', () => ({
  HAS_AIRPLAY: true,
  AirPlayPickerRow: ({ active, playing }: { active: boolean; playing: string }) => (
    <p>{active ? `AirPlay plays ${playing}` : 'AirPlay'}</p>
  ),
}));

const { CastPanel } = await import('./cast-panel.component');

const ITEM = MediaItem.parse({
  id: 'it1',
  title: 'Dune',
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
const SALON = DeviceId.parse('tv-salon-01');

function panel({ airPlay }: { airPlay: boolean }) {
  const onClose = vi.fn();
  const onHanded = vi.fn();
  render(
    <CastPanel
      visible
      onClose={onClose}
      item={ITEM}
      positionMs={() => 42_000}
      airPlay={airPlay}
      onHanded={onHanded}
    />,
  );
  return { onClose, onHanded };
}

async function pick(id: DeviceId | null) {
  await act(async () => {
    hold.picker.current?.(id);
    await Promise.resolve();
  });
}

afterEach(() => {
  cleanup();
  hold.playOn.mockClear();
});

describe('the player cast panel', () => {
  it('lists AirPlay with the title it plays once an AirPlay screen has it', () => {
    panel({ airPlay: true });

    expect(screen.getByText('AirPlay plays Dune')).toBeTruthy();
  });

  it('hands the title to a television from where the player is, then leaves', async () => {
    const { onClose, onHanded } = panel({ airPlay: false });

    await pick(SALON);

    expect(onClose).toHaveBeenCalledOnce();
    expect(hold.playOn).toHaveBeenCalledWith(SALON, ITEM.id, { positionMs: 42_000 });
    expect(onHanded).toHaveBeenCalledOnce();
  });

  it('keeps playing here when the television could not take it', async () => {
    hold.playOn.mockResolvedValueOnce('cast.failed');
    const { onHanded } = panel({ airPlay: false });

    await pick(SALON);

    expect(onHanded).not.toHaveBeenCalled();
  });

  it('only closes when nothing was picked', async () => {
    const { onClose, onHanded } = panel({ airPlay: false });

    await pick(null);

    expect(onClose).toHaveBeenCalledOnce();
    expect(hold.playOn).not.toHaveBeenCalled();
    expect(onHanded).not.toHaveBeenCalled();
  });
});
