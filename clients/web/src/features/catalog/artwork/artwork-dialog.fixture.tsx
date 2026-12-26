import type { ArtKind, ArtOffer, ArtRole } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react';
import { createCallable } from 'react-call';
import { beforeEach, vi } from 'vitest';
import { ArtworkPanel } from './artwork-panel.component';

const ArtworkDialog = createCallable(ArtworkPanel);

const calls = vi.hoisted(() => ({
  get: vi.fn(),
  offers: vi.fn(),
  choose: vi.fn(),
  chooseLink: vi.fn(),
  chooseOffered: vi.fn(),
  reset: vi.fn(),
}));

/** What the dialog asks of the server. */
export const art = calls;

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({
    client: {
      media: {
        chosenArt: calls,
        artwork: { resolve: (url: string | null) => url },
      },
    },
  }),
}));

const inputHost = createInputTestHost();

const NOTHING = { poster: null, backdrop: null, logo: null, still: null };
const NO_OFFERS = { poster: [], backdrop: [], logo: [], still: [] };

type Urls = Partial<Record<ArtRole, string>>;

/** What the server answers about a title: the pictures chosen for it, and the
 * ones it shows, which the chosen ones are among. */
export const pictures = (chosen: Urls, shown: Urls = {}) => ({
  ...NOTHING,
  ...chosen,
  shown: { ...NOTHING, ...shown, ...chosen },
});

/** One picture TMDB has, in English unless `more` says otherwise. */
export const offer = (file: string, more: Partial<ArtOffer> = {}): ArtOffer => ({
  file,
  previewUrl: `/api/images/${file}`,
  language: 'en',
  width: 1000,
  height: 1500,
  current: false,
  ...more,
});

/** What TMDB has for a title, nothing for a picture `some` does not name. */
export const offersOf = (some: Partial<Record<ArtRole, ArtOffer[]>>) => ({ ...NO_OFFERS, ...some });

beforeEach(() => {
  art.get.mockResolvedValue(pictures({}));
  art.offers.mockResolvedValue(NO_OFFERS);
});

/** Opens the dialog on a title named Heat. */
export function openArtwork(kind: ArtKind, id: string, roles?: readonly ArtRole[]) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  inputHost.render(
    <QueryClientProvider client={queries}>
      <I18nProvider locale="en">
        <KitProvider config={{ entry: { physicalKeyboard: true } }}>
          <ArtworkDialog />
        </KitProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  act(() => {
    void ArtworkDialog.call({ kind, id, title: 'Heat', roles });
  });
}

export const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

/** Turns to another of the title's pictures. */
export const turnTo = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
