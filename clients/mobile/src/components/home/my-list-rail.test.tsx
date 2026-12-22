// @vitest-environment jsdom

import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seriesCard, showPage } from '#mobile/lib/offline/catalogue.fixture';

vi.mock('#mobile/components/cards', () => ({
  MediaRail: ({ cards }: Readonly<{ cards: { title: string }[] }>) => (
    <p>{cards.map((card) => card.title).join(', ')}</p>
  ),
  sectionCard: (entry: { item?: { title: string }; show?: { title: string } }) => ({
    title: entry.item?.title ?? entry.show?.title,
  }),
}));
vi.mock('#mobile/components/ui', () => ({
  SectionTitle: ({ children }: Readonly<{ children: string }>) => <h2>{children}</h2>,
}));
vi.mock('#mobile/lib/layout', () => ({ usePageWidth: () => 400 }));
vi.mock(
  '#mobile/lib/i18n',
  async () => (await import('#mobile/screens/title-screen.fixture')).i18nStub,
);
vi.mock(
  '#mobile/lib/session',
  async () => (await import('#mobile/screens/title-screen.fixture')).sessionStub,
);

const { MyListRail } = await import('./my-list-rail.component');
const { openPage, phone, resetPhone } = await import('#mobile/screens/title-screen.fixture');
const { film } = await import('#mobile/components/cast/television.fixture');

const DARK = seriesCard('dark', 'Dark');

function saved(...ids: string[]) {
  Object.assign(phone.answers, {
    '/my-list': ids,
    '/items/dune': film(),
    '/shows/dark': showPage(DARK, []),
  });
}

afterEach(() => {
  cleanup();
  resetPhone();
});

describe('MyListRail', () => {
  it('shows the films and the shows saved, in their order', async () => {
    saved('dark', 'dune');

    openPage(<MyListRail filter={null} />);

    expect(await screen.findByText('Dark, Dune')).toBeTruthy();
    expect(screen.getByText('nav.myList')).toBeTruthy();
  });

  it('leaves out a title the server no longer has', async () => {
    saved('gone', 'dune');

    openPage(<MyListRail filter={null} />);

    expect(await screen.findByText('Dune')).toBeTruthy();
  });

  it('keeps to the filter chosen', async () => {
    saved('dark', 'dune');

    openPage(<MyListRail filter="movie" />);

    expect(await screen.findByText('Dune')).toBeTruthy();
  });

  it('is not there with nothing saved, and asks for no title', async () => {
    saved();

    openPage(<MyListRail filter={null} />);
    await waitFor(() => expect(phone.asked).toEqual(['/my-list']));

    expect(screen.queryByText('nav.myList')).toBeNull();
  });

  it('asks for the first twenty-four only', async () => {
    saved(...Array.from({ length: 30 }, (_, at) => `film-${at}`), 'dune');

    openPage(<MyListRail filter={null} />);
    await waitFor(() => expect(phone.asked).toContain('/shows/film-23'));

    expect(phone.asked).not.toContain('/items/film-24');
  });
});
