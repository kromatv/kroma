// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useModuleSearch } from './module-search.hook';
import { listed } from './listed-module.fixture';

const CATALOG = [
  listed('tv.kroma.lights', { name: 'Lights' }),
  listed('tv.kroma.vpn', { name: 'VPN', tagline: 'Your torrents go through a tunnel.' }),
];

describe('useModuleSearch', () => {
  it.each(['', '   '])('finds nothing to show for the query "%s"', (query) => {
    const { result } = renderHook(() => useModuleSearch(CATALOG));

    act(() => result.current.search(query));

    expect(result.current.found).toBeNull();
  });

  it('narrows to the modules whose words answer', () => {
    const { result } = renderHook(() => useModuleSearch(CATALOG));

    act(() => result.current.search('tunnel'));

    expect(result.current.query).toBe('tunnel');
    expect(result.current.found?.map((m) => m.id)).toEqual(['tv.kroma.vpn']);
  });

  it('is empty for a query nothing answers', () => {
    const { result } = renderHook(() => useModuleSearch(CATALOG));

    act(() => result.current.search('whisper'));

    expect(result.current.found).toEqual([]);
  });
});
