// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import type { DownloadEntry } from '#mobile/lib/downloads/store';

const state = vi.hoisted(() => {
  const found: DownloadEntry[] = [];
  return { found, clear: vi.fn(), arrival: vi.fn() };
});

vi.mock('@kromatv/ui/kit', () => ({
  IconButton: ({ label, onPress }: { label: string; onPress: () => void }) => (
    <button type="button" aria-label={label} onClick={onPress} />
  ),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/downloads/use-clear-watched.hook', () => ({
  useWatchedDownloads: () => state.found,
  useClearWatched: () => state.clear,
  useClearOnArrival: state.arrival,
}));

const { useClearWatchedAction } = await import('./clear-watched-action.hook');

const Action = () => useClearWatchedAction();

const entry = (itemId: string): DownloadEntry => ({
  itemId,
  item: movie([]),
  fileUri: `file:///downloads/${itemId}.mp4`,
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 1,
  downloadedAt: '2026-12-18T10:00:00Z',
});

beforeEach(() => {
  vi.clearAllMocks();
  state.found = [];
});

afterEach(cleanup);

describe('the delete watched downloads button', () => {
  it('stays away while nothing watched is on the phone', () => {
    render(<Action />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('asks to delete the watched downloads when pressed', () => {
    const found = [entry('m1')];
    state.found = found;

    render(<Action />);
    fireEvent.click(screen.getByRole('button', { name: 'offline.clearWatched' }));

    expect(state.clear).toHaveBeenCalledWith(found);
    expect(state.arrival).toHaveBeenCalledWith(found, state.clear);
  });
});
