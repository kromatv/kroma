import type { TitleEdit } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react';
import { createCallable } from 'react-call';
import { vi } from 'vitest';
import { TitleInfoPanel } from './title-info-panel.component';
import type { TitleShown } from './title-shown';

const TitleInfoDialog = createCallable(TitleInfoPanel);

/** What the form asks of the server. */
export const edits = {
  get: vi.fn(),
  put: vi.fn(),
  people: vi.fn(),
  studios: vi.fn(),
};

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ client: { media: { titleEdits: edits } } }),
}));

const view = (key: string, metadata: object) => () => ({
  queryKey: [key],
  queryFn: () =>
    Promise.resolve([
      { title: key, year: null, addedAt: '', metadata },
      { title: `${key} never matched`, year: null, addedAt: '', metadata: null },
    ]),
});

vi.mock('#web/shared/lib/providers/web-runtime', () => ({
  useWebRuntime: () => ({
    queries: {
      catalogQueries: {
        moviesView: view('movies', {
          genres: ['Thriller', 'Western'],
          tags: ['Noir', 'Christmas', 'Anime'],
        }),
        showsView: view('shows', {
          genres: ['Western', ' '],
          tmdbGenreIds: [37, 27],
          tags: ['christmas'],
        }),
      },
    },
  }),
}));

const inputHost = createInputTestHost();

/** What the server answers about a title nobody wrote about. */
export const NOTHING_WRITTEN: TitleEdit = {
  title: null,
  originalTitle: null,
  sortTitle: null,
  tagline: null,
  overview: null,
  year: null,
  released: null,
  genres: null,
  directors: null,
  contentRating: null,
  cast: null,
  crew: null,
  studios: null,
  countries: null,
  originalLanguage: null,
  runtime: null,
  tags: null,
};

/** What it answers about one with a name, a year and a genre written. */
export const WRITTEN: TitleEdit = {
  ...NOTHING_WRITTEN,
  title: 'Heat',
  year: 1995,
  genres: ['Crime'],
};

/** What the page of a title shows. */
export const SHOWN: TitleShown = {
  title: 'Sehnsucht Nach Youkali',
  originalTitle: 'Sehnsucht nach Youkali',
  tagline: 'Songs for a lost paradise.',
  year: 2020,
  overview: 'A return to nature in songs and dance.',
  genres: ['Drama', 'Music'],
  directors: [{ name: 'Barbara Kusa' }, { name: 'Lotte Lenya' }],
  cast: [
    { name: 'Lotte Lenya', character: 'Jenny' },
    { name: 'Kurt Weill', character: null },
  ],
  crew: [
    { name: 'Barbara Kusa', job: 'Director' },
    { name: 'Roger Fernay', job: 'Screenplay' },
  ],
  ageRating: { label: 'TP' },
  studios: ['Kurt Weill Foundation', 'Arte'],
  countries: ['DE', 'FR'],
  tags: ['Seen at Cannes'],
  originalLanguage: 'de',
  runtimeMin: 52,
};

/** Opens the form on a title, and resolves once it closes. */
export function open(kind: 'item' | 'show' | 'season' | 'episode', id: string, shown?: TitleShown) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  inputHost.render(
    <QueryClientProvider client={queries}>
      <I18nProvider locale="en">
        <KitProvider config={{ entry: { physicalKeyboard: true } }}>
          <TitleInfoDialog />
        </KitProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  let closed: Promise<void> = Promise.resolve();
  act(() => {
    closed = TitleInfoDialog.call({ kind, id, title: 'heat.1995', shown });
  });
  return closed;
}

/** Writes in a plain field. */
export function type(label: string, text: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
}

/** Writes in a field that offers names, and keeps what was written. */
export function add(label: string, name: string) {
  const entry = screen.getByRole('combobox', { name: label });
  fireEvent.change(entry, { target: { value: name } });
  fireEvent.keyDown(entry, { key: 'Enter' });
}

export function press(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

/** The names the form's tags hold. */
export const held = () =>
  screen
    .queryAllByRole('button', { name: /^Remove (?!actor|crew)/ })
    .map((remove) => remove.getAttribute('aria-label')?.slice(7));

export function save() {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
}
