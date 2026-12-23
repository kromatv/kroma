import { createTranslator } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';
import { tileActions } from './tile-actions';

const t = createTranslator('en');

describe('the discs of a tile', () => {
  it('are one for the list and one for the history, each saying what pressing it does', () => {
    const onToggleList = vi.fn();
    const onToggleWatched = vi.fn();

    const discs = tileActions(t, { inList: true, onToggleList, watched: false, onToggleWatched });

    expect(discs).toEqual([
      expect.objectContaining({ key: 'list', active: true, onSelect: onToggleList }),
      expect.objectContaining({ key: 'watched', active: false, onSelect: onToggleWatched }),
    ]);
  });

  it('leave out a mark nothing can change', () => {
    expect(tileActions(t, { inList: true, watched: true })).toEqual([]);
  });

  it('leave out a mark not known yet', () => {
    const discs = tileActions(t, {
      inList: null,
      onToggleList: vi.fn(),
      onToggleWatched: vi.fn(),
    });

    expect(discs).toEqual([]);
  });
});
