import type { FlagValues } from '@kromatv/client/flags';
import type { CardSection } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { FlagsProvider } from '@kromatv/core/react';
import { onScreen } from '@kromatv/ui/testing';
import type { ReactNode } from 'react';
import { TvClientProvider, type TvNav, TvNavProvider, useNav } from '#tv/shared/navigation/router';
import { mediaItem } from '#tv/shared/media.fixtures';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';

function NavHandle({ onReady }: Readonly<{ onReady: (nav: TvNav) => void }>) {
  const nav = useNav();
  onReady(nav);
  return null;
}

const client = fakeClient({
  media: {
    item: (id) => Promise.resolve(mediaItem({ id })),
    artwork: {
      backdropFor: () => 'backdrop',
      posterFor: (m) => `poster:${m.id}`,
      showPosterFor: (s) => `poster:${s.id}`,
      resolve: (path) => path ?? null,
    },
  },
});

/** Part of the home on a television's screen, and where its presses lead. */
export function homeOnScreen(part: ReactNode, flags: FlagValues = {}) {
  const at: { nav?: TvNav } = {};
  const drawn = onScreen(
    <FlagsProvider value={flags}>
      <TvClientProvider client={client}>
        <TvNavProvider screens={stubScreens()}>
          <NavHandle
            onReady={(nav) => {
              at.nav = nav;
            }}
          />
          {part}
        </TvNavProvider>
      </TvClientProvider>
    </FlagsProvider>,
    { remote: true },
  );
  return { drawn, route: () => at.nav?.route };
}

/** A section of the home as the server sends it, with nothing in it. */
export const homeSection = (over: Partial<CardSection> = {}): CardSection => ({
  id: 'row',
  title: 'Trending now',
  layout: 'rail',
  notes: {},
  arrivals: {},
  items: [],
  ...over,
});
