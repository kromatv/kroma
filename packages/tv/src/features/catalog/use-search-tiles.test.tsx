import { SearchHit } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { mediaItem, show } from '#tv/shared/media.fixtures';
import { TvClientProvider, TvNavProvider } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { useSearchTiles } from './use-search-tiles.hook';

const client = fakeClient({
  media: { artwork: { posterFor: () => '', showPosterFor: () => '' } },
});

const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
  <TvClientProvider client={client}>
    <I18nProvider locale="en">
      <TvNavProvider screens={stubScreens()}>{children}</TvNavProvider>
    </I18nProvider>
  </TvClientProvider>
);

const SILO = show({ id: 's1', title: 'Silo' });
const DUNE = mediaItem({ id: 'm1', title: 'Dune' });
const PILOT = mediaItem({ id: 'e1', title: 'Silo', kind: 'episode', episodeTitle: 'Freedom Day' });
const UNNAMED = mediaItem({ id: 'e2', title: 'Silo', kind: 'episode' });

it.each([
  ['Silo', { type: 'show', show: SILO }, { kind: 'show', id: 's1' }],
  ['Dune', { type: 'movie', item: DUNE }, { kind: 'movie', id: 'm1' }],
  ['Freedom Day', { type: 'episode', item: PILOT }, { kind: 'episode', id: 'e1' }],
  ['Silo', { type: 'episode', item: UNNAMED }, { kind: 'episode', id: 'e2' }],
])('names a result %s, and hands it over when it is held', (name, hit, held) => {
  const answers = { query: 'si', library: [SearchHit.parse(hit)], people: [], discover: [] };
  const handlers = { remember: vi.fn(), hold: vi.fn() };
  const { result } = renderHook(() => useSearchTiles(answers, handlers), { wrapper });

  const [tile] = result.current.sections.flatMap(({ hits }) => hits);
  tile?.onLongPress?.();

  expect(tile?.title).toBe(name);
  const [title] = handlers.hold.mock.calls.flat();
  expect({ kind: title.kind, id: title.item.id }).toEqual(held);
});

it.each([
  ['over the poster of its series', { type: 'episode', item: PILOT }, 'over'],
  ['nowhere on a poster that says it', { type: 'movie', item: DUNE }, 'fallback'],
])('writes the name of a result %s', (_where, hit, caption) => {
  const answers = { query: 'si', library: [SearchHit.parse(hit)], people: [], discover: [] };
  const handlers = { remember: vi.fn(), hold: vi.fn() };

  const { result } = renderHook(() => useSearchTiles(answers, handlers), { wrapper });

  expect(result.current.sections[0]?.hits[0]?.caption).toBe(caption);
});
