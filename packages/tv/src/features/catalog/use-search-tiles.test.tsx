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
  ['Silo', { type: 'show', show: SILO }, { kind: 'show', item: SILO }],
  ['Dune', { type: 'movie', item: DUNE }, { kind: 'movie', item: DUNE }],
  ['Freedom Day', { type: 'episode', item: PILOT }, { kind: 'episode', item: PILOT }],
  ['Silo', { type: 'episode', item: UNNAMED }, { kind: 'episode', item: UNNAMED }],
])('names a result %s, and hands it over when it is held', (title, hit, held) => {
  const answers = { query: 'si', library: [SearchHit.parse(hit)], people: [], discover: [] };
  const handlers = { remember: vi.fn(), hold: vi.fn() };
  const { result } = renderHook(() => useSearchTiles(answers, handlers), { wrapper });

  const [tile] = result.current.sections.flatMap(({ hits }) => hits);
  tile?.onLongPress?.();

  expect(tile?.title).toBe(title);
  expect(handlers.hold).toHaveBeenCalledWith(held);
});
