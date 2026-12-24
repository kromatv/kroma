// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./phone-art', async () => {
  const { ArtVault } = await import('./art-vault');
  const { fakeDisk } = await import('./art-disk.fixture');
  const { disk } = fakeDisk([{ url: 'https://kroma.test/a', file: 'a', bytes: 5000, at: 1 }]);
  return { artVault: new ArtVault(disk) };
});

const { artVault } = await import('./phone-art');
const { useKeptArtBytes } = await import('./kept-art.hook');

describe('useKeptArtBytes', () => {
  it('answers the bytes of the kept pictures once read, and none once cleared', async () => {
    const view = renderHook(() => useKeptArtBytes());
    await act(() => artVault.open());
    const read = view.result.current;

    await act(() => artVault.clear());

    expect(read).toBe(5000);
    expect(view.result.current).toBe(0);
  });
});
