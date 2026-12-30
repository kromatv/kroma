import { UserId } from '@kromatv/client/accounts';
import type { FlagValues } from '@kromatv/client/flags';
import type { CardSection } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { FlagsProvider } from '@kromatv/core/react';
import { PreviewClipsProvider } from '@kromatv/ui';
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

const VIEWER = { id: UserId.parse('ada'), audioLanguage: 'fr' };

const client = fakeClient({
  media: {
    item: (id) => Promise.resolve(mediaItem({ id })),
    previewUrl: (id) => `film:${id}`,
    showPreviewUrl: (id) => `show:${id}`,
    artwork: {
      backdropFor: () => 'backdrop',
      logoFor: () => null,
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
        <PreviewClipsProvider user={VIEWER} av1={false} first="sound">
          <TvNavProvider screens={stubScreens()}>
            <NavHandle
              onReady={(nav) => {
                at.nav = nav;
              }}
            />
            {part}
          </TvNavProvider>
        </PreviewClipsProvider>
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
