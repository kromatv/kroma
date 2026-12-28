import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DownloadEntry, DownloadState } from '#mobile/lib/downloads';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import type { DownloadAction } from './download-action.hook';

const held = vi.hoisted(() => {
  const onPress = vi.fn();
  const action: DownloadAction = {
    state: { status: 'none' },
    offered: true,
    icon: 'download',
    label: '',
    progress: 0,
    onPress,
  };
  return { action, onPress };
});
vi.mock('./download-action.hook', () => ({ useDownloadAction: () => held.action }));

const { DownloadButton } = await import('./download-button.component');

const kept: DownloadEntry = {
  itemId: 'itm_1',
  item: movie([]),
  fileUri: 'file:///docs/itm_1.mp4',
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 1,
  downloadedAt: '2026-12-22T10:00:00Z',
};

function drawn(state: DownloadState): string {
  held.action = { ...held.action, state };
  const { container } = render(<DownloadButton item={movie([])} />);
  return container.innerHTML;
}

describe('the download button of a title', () => {
  it('wears a face of its own for a title that waits for its smaller version', () => {
    const waiting = drawn({ status: 'waiting', progress: 0.4 });
    const others = [
      drawn({ status: 'none' }),
      drawn({ status: 'queued' }),
      drawn({ status: 'downloading', progress: 0.4 }),
      drawn({ status: 'paused', progress: 0.4 }),
      drawn({ status: 'done', entry: kept }),
    ];

    const faces = new Set([waiting, ...others]);

    expect(faces.size).toBe(6);
  });

  it('fills a ring while the server prepares the file, as while it downloads', () => {
    drawn({ status: 'preparing', progress: 0.4 });

    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40');
  });

  it('answers a press', () => {
    drawn({ status: 'waiting', progress: null });

    fireEvent.click(screen.getByRole('button'));

    expect(held.onPress).toHaveBeenCalledOnce();
  });

  it('is not drawn for a title that cannot be downloaded', () => {
    held.action = { ...held.action, offered: false };

    expect(drawn({ status: 'none' })).toBe('');
  });
});
